import type { Database as BetterSqliteDatabase } from 'better-sqlite3';
import dns from 'node:dns';
import net from 'node:net';
import type { Request } from 'express';

export interface DomainRoutingConfig {
  landing_domain: string;
  blog_domain: string;
  portal_domain: string;
  admin_domain: string;
  protocol: 'https' | 'http';
  strict_subdomain_routing: boolean;
  auto_rewrite_links: boolean;
  hide_admin_link_on_landing: boolean;
  previous_domains: string[];
}

export interface ZoneUrls {
  landing: string;
  blog: string;
  portal: string;
  admin: string;
}

export interface HostContext {
  currentHost: string;
  detectedZone: 'landing' | 'blog' | 'portal' | 'admin' | 'preview';
  isCustomDomainActive: boolean;
  strictActive: boolean;
  urls: ZoneUrls;
}

export const DEFAULT_DOMAIN_ROUTING: DomainRoutingConfig = {
  landing_domain: 'example.com',
  blog_domain: 'blog.example.com',
  portal_domain: 'app.example.com',
  admin_domain: 'admin.example.com',
  protocol: 'https',
  strict_subdomain_routing: true,
  auto_rewrite_links: true,
  hide_admin_link_on_landing: false,
  previous_domains: ['restavo.ru'],
};

const HOSTNAME_RE =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

export function normalizeDomainInput(raw: string): string {
  let s = String(raw || '').trim().toLowerCase();
  if (!s) return '';
  s = s.replace(/^https?:\/\//i, '');
  s = s.replace(/^\/\//, '');
  s = s.split('/')[0] || '';
  s = s.split('?')[0] || '';
  s = s.split('#')[0] || '';
  // Remove port if provided
  s = s.replace(/:\d+$/, '');
  // Remove trailing dot
  s = s.replace(/\.+$/, '');
  return s.trim();
}

export function validateDomainHostname(raw: string): { ok: boolean; normalized: string; error?: string } {
  const normalized = normalizeDomainInput(raw);
  if (!normalized) {
    return { ok: false, normalized: '', error: 'Укажите доменное имя (например, example.com)' };
  }
  if (normalized.length > 253) {
    return { ok: false, normalized, error: 'Доменное имя слишком длинное' };
  }
  if (
    normalized === 'localhost' ||
    normalized.endsWith('.localhost') ||
    normalized.endsWith('.local') ||
    normalized.endsWith('.internal') ||
    net.isIP(normalized) !== 0
  ) {
    return { ok: false, normalized, error: 'Укажите публичное доменное имя, а не IP или локальный адрес' };
  }
  if (!HOSTNAME_RE.test(normalized)) {
    return {
      ok: false,
      normalized,
      error: `Некорректный формат домена «${normalized}». Используйте латиницу, цифры, дефисы и точки (например, app.example.com)`,
    };
  }
  return { ok: true, normalized };
}

export function getDomainRoutingConfig(db: BetterSqliteDatabase): DomainRoutingConfig {
  try {
    const row = db
      .prepare("SELECT value_json FROM platform_settings WHERE key = 'domain_routing'")
      .get() as { value_json: string } | undefined;
    if (!row?.value_json) return { ...DEFAULT_DOMAIN_ROUTING };
    const parsed = JSON.parse(row.value_json);
    const landingDom = normalizeDomainInput(parsed.landing_domain) || DEFAULT_DOMAIN_ROUTING.landing_domain;
    const derivedBlogDom = landingDom ? `blog.${landingDom.replace(/^www\./, '')}` : DEFAULT_DOMAIN_ROUTING.blog_domain;
    return {
      landing_domain: landingDom,
      blog_domain: normalizeDomainInput(parsed.blog_domain) || derivedBlogDom,
      portal_domain: normalizeDomainInput(parsed.portal_domain) || DEFAULT_DOMAIN_ROUTING.portal_domain,
      admin_domain: normalizeDomainInput(parsed.admin_domain) || DEFAULT_DOMAIN_ROUTING.admin_domain,
      protocol: parsed.protocol === 'http' ? 'http' : 'https',
      strict_subdomain_routing: parsed.strict_subdomain_routing !== false,
      auto_rewrite_links: parsed.auto_rewrite_links !== false,
      hide_admin_link_on_landing: Boolean(parsed.hide_admin_link_on_landing),
      previous_domains: Array.isArray(parsed.previous_domains)
        ? parsed.previous_domains.map((d: unknown) => normalizeDomainInput(String(d || ''))).filter(Boolean).slice(0, 20)
        : ['restavo.ru'],
    };
  } catch {
    return { ...DEFAULT_DOMAIN_ROUTING };
  }
}

export function buildZoneUrls(cfg: DomainRoutingConfig): ZoneUrls {
  const proto = cfg.protocol === 'http' ? 'http' : 'https';
  return {
    landing: `${proto}://${cfg.landing_domain}`,
    blog: `${proto}://${cfg.blog_domain}`,
    portal: `${proto}://${cfg.portal_domain}`,
    admin: `${proto}://${cfg.admin_domain}`,
  };
}

export function getAllowedOrigins(cfg: DomainRoutingConfig): Set<string> {
  const origins = new Set<string>();
  const domains = [
    cfg.landing_domain,
    `www.${cfg.landing_domain}`,
    cfg.blog_domain,
    cfg.portal_domain,
    cfg.admin_domain,
  ].filter(Boolean);
  for (const d of domains) {
    origins.add(`https://${d}`);
    if (cfg.protocol === 'http') {
      origins.add(`http://${d}`);
    }
  }
  return origins;
}

export function extractRequestHostname(req: Request): string {
  const forwardedHost = typeof req.headers['x-forwarded-host'] === 'string'
    ? req.headers['x-forwarded-host'].split(',')[0]?.trim()
    : '';
  const rawHost = forwardedHost || req.hostname || String(req.headers.host || '');
  return normalizeDomainInput(rawHost);
}

export function resolveRequestHostContext(req: Request, cfg: DomainRoutingConfig): HostContext {
  const currentHost = extractRequestHostname(req);
  const urls = buildZoneUrls(cfg);

  let detectedZone: 'landing' | 'blog' | 'portal' | 'admin' | 'preview' = 'preview';
  if (currentHost) {
    if (currentHost === cfg.admin_domain) {
      detectedZone = 'admin';
    } else if (currentHost === cfg.portal_domain) {
      detectedZone = 'portal';
    } else if (currentHost === cfg.blog_domain) {
      detectedZone = 'blog';
    } else if (currentHost === cfg.landing_domain || currentHost === `www.${cfg.landing_domain}`) {
      detectedZone = 'landing';
    }
  }

  const isCustomDomainActive = detectedZone !== 'preview';
  return {
    currentHost,
    detectedZone,
    isCustomDomainActive,
    strictActive: isCustomDomainActive && cfg.strict_subdomain_routing,
    urls,
  };
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function rewriteLegacyPlatformUrls(
  input: string,
  nextCfg: DomainRoutingConfig,
  prevCfg?: DomainRoutingConfig
): { text: string; replacements: number } {
  if (!input || typeof input !== 'string') return { text: input, replacements: 0 };
  const nextUrls = buildZoneUrls(nextCfg);
  let out = input;
  let replacements = 0;

  const replacePattern = (pattern: RegExp, target: string) => {
    out = out.replace(pattern, (match) => {
      if (match === target) return match;
      replacements += 1;
      return target;
    });
  };

  // Collect all old root domains to rewrite legacy /portal and /admin links into new subdomains
  const oldRoots = new Set<string>(['restavo.ru', 'example.com', ...(nextCfg.previous_domains || [])]);
  if (prevCfg?.landing_domain) oldRoots.add(prevCfg.landing_domain);

  // 1. Replace old blog, portal & admin subdomains explicitly if prevCfg exists
  if (prevCfg?.blog_domain && prevCfg.blog_domain !== nextCfg.blog_domain) {
    const bEsc = escapeRegExp(prevCfg.blog_domain);
    replacePattern(new RegExp(`https?:\\/\\/${bEsc}(?![a-z0-9.-])`, 'gi'), nextUrls.blog);
  }
  if (prevCfg?.portal_domain && prevCfg.portal_domain !== nextCfg.portal_domain) {
    const pEsc = escapeRegExp(prevCfg.portal_domain);
    replacePattern(new RegExp(`https?:\\/\\/${pEsc}(?![a-z0-9.-])`, 'gi'), nextUrls.portal);
  }
  if (prevCfg?.admin_domain && prevCfg.admin_domain !== nextCfg.admin_domain) {
    const aEsc = escapeRegExp(prevCfg.admin_domain);
    replacePattern(new RegExp(`https?:\\/\\/${aEsc}(?![a-z0-9.-])`, 'gi'), nextUrls.admin);
  }

  // 2. Rewrite old root/blog, root/portal and root/admin paths on all known platform domains
  const rootsWithCurrent = new Set<string>([...oldRoots, nextCfg.landing_domain]);
  for (const root of rootsWithCurrent) {
    if (!root) continue;
    const esc = escapeRegExp(root);
    out = out.replace(new RegExp(`https?:\\/\\/(?:www\\.)?${esc}\\/blog(\\/[^\\s"'<>)]*)?`, 'gi'), (_m, tail = '') => {
      replacements += 1;
      return `${nextUrls.blog}${tail}`;
    });
    out = out.replace(new RegExp(`https?:\\/\\/(?:www\\.)?${esc}\\/portal(\\/[^\\s"'<>)]*)?`, 'gi'), (_m, tail = '') => {
      replacements += 1;
      return `${nextUrls.portal}${tail}`;
    });
    out = out.replace(new RegExp(`https?:\\/\\/(?:www\\.)?${esc}\\/admin(\\/[^\\s"'<>)]*)?`, 'gi'), (_m, tail = '') => {
      replacements += 1;
      return `${nextUrls.admin}${tail}`;
    });
  }

  // 3. Rewrite bare old root domains (that differ from current landing_domain)
  for (const root of oldRoots) {
    if (!root || root === nextCfg.landing_domain) continue;
    if (root === nextCfg.blog_domain || root === nextCfg.portal_domain || root === nextCfg.admin_domain) continue;
    const esc = escapeRegExp(root);
    replacePattern(new RegExp(`https?:\\/\\/(?:www\\.)?${esc}(?![a-z0-9.-])`, 'gi'), nextUrls.landing);
  }

  return { text: out, replacements };
}

export function syncPlatformLinksInDb(
  db: BetterSqliteDatabase,
  nextCfg: DomainRoutingConfig,
  prevCfg: DomainRoutingConfig
): { cmsUpdated: number; templatesUpdated: number; articlesUpdated: number; totalReplaced: number } {
  let cmsUpdated = 0;
  let templatesUpdated = 0;
  let articlesUpdated = 0;
  let totalReplaced = 0;

  const runTx = db.transaction(() => {
    // 1. Update CMS sections (draft + published)
    const cmsRows = db.prepare('SELECT id, draft_json, published_json FROM cms_sections').all() as Array<{
      id: number;
      draft_json: string;
      published_json: string;
    }>;
    const updateCms = db.prepare(
      "UPDATE cms_sections SET draft_json = ?, published_json = ?, updated_at = datetime('now') WHERE id = ?"
    );
    for (const row of cmsRows) {
      const d = rewriteLegacyPlatformUrls(row.draft_json, nextCfg, prevCfg);
      const p = rewriteLegacyPlatformUrls(row.published_json, nextCfg, prevCfg);
      if (d.replacements > 0 || p.replacements > 0) {
        updateCms.run(d.text, p.text, row.id);
        cmsUpdated += 1;
        totalReplaced += d.replacements + p.replacements;
      }
    }

    // 2. Update Notification Templates (subject, body, variables_json, buttons_json)
    const tplRows = db
      .prepare('SELECT id, subject, body, variables_json, buttons_json FROM notification_templates')
      .all() as Array<{
      id: number;
      subject: string;
      body: string;
      variables_json: string;
      buttons_json: string;
    }>;
    const updateTpl = db.prepare(
      'UPDATE notification_templates SET subject = ?, body = ?, variables_json = ?, buttons_json = ? WHERE id = ?'
    );
    for (const row of tplRows) {
      const s = rewriteLegacyPlatformUrls(row.subject || '', nextCfg, prevCfg);
      const b = rewriteLegacyPlatformUrls(row.body || '', nextCfg, prevCfg);
      const v = rewriteLegacyPlatformUrls(row.variables_json || '[]', nextCfg, prevCfg);
      const btn = rewriteLegacyPlatformUrls(row.buttons_json || '[]', nextCfg, prevCfg);
      const count = s.replacements + b.replacements + v.replacements + btn.replacements;
      if (count > 0) {
        updateTpl.run(s.text, b.text, v.text, btn.text, row.id);
        templatesUpdated += 1;
        totalReplaced += count;
      }
    }

    // 3. Update Knowledge Articles & Blog Posts
    const artRows = db.prepare('SELECT id, content FROM knowledge_articles').all() as Array<{
      id: number;
      content: string;
    }>;
    const updateArt = db.prepare('UPDATE knowledge_articles SET content = ? WHERE id = ?');
    for (const row of artRows) {
      const c = rewriteLegacyPlatformUrls(row.content || '', nextCfg, prevCfg);
      if (c.replacements > 0) {
        updateArt.run(c.text, row.id);
        articlesUpdated += 1;
        totalReplaced += c.replacements;
      }
    }

    try {
      const blogRows = db.prepare('SELECT id, content_html, sources_json FROM blog_posts').all() as Array<{
        id: number;
        content_html: string;
        sources_json: string;
      }>;
      const updateBlog = db.prepare("UPDATE blog_posts SET content_html = ?, sources_json = ?, updated_at = datetime('now') WHERE id = ?");
      for (const row of blogRows) {
        const h = rewriteLegacyPlatformUrls(row.content_html || '', nextCfg, prevCfg);
        const s = rewriteLegacyPlatformUrls(row.sources_json || '[]', nextCfg, prevCfg);
        if (h.replacements > 0 || s.replacements > 0) {
          updateBlog.run(h.text, s.text, row.id);
          articlesUpdated += 1;
          totalReplaced += h.replacements + s.replacements;
        }
      }
    } catch {
      // blog_posts may not exist yet during early boot
    }
  });

  runTx();
  return { cmsUpdated, templatesUpdated, articlesUpdated, totalReplaced };
}

export interface DomainDnsCheckResult {
  domain: string;
  role: 'landing' | 'blog' | 'portal' | 'admin';
  valid: boolean;
  status: 'ready' | 'pending' | 'invalid';
  records: string[];
  cname: string[];
  message: string;
}

export async function checkDomainDnsStatus(
  domain: string,
  role: 'landing' | 'blog' | 'portal' | 'admin'
): Promise<DomainDnsCheckResult> {
  const checked = validateDomainHostname(domain);
  if (!checked.ok) {
    return {
      domain,
      role,
      valid: false,
      status: 'invalid',
      records: [],
      cname: [],
      message: checked.error || 'Некорректный домен',
    };
  }

  const host = checked.normalized;
  try {
    const [aRecords, cnameRecords] = await Promise.all([
      dns.promises.resolve4(host).catch(() => [] as string[]),
      dns.promises.resolveCname(host).catch(() => [] as string[]),
    ]);

    if (aRecords.length > 0 || cnameRecords.length > 0) {
      return {
        domain: host,
        role,
        valid: true,
        status: 'ready',
        records: aRecords,
        cname: cnameRecords,
        message:
          aRecords.length > 0
            ? `DNS активен (A: ${aRecords.slice(0, 2).join(', ')})`
            : `DNS активен (CNAME: ${cnameRecords[0]})`,
      };
    }

    return {
      domain: host,
      role,
      valid: true,
      status: 'pending',
      records: [],
      cname: [],
      message: 'A/CNAME-записи ещё не найдены — добавьте их в DNS-панели регистратора',
    };
  } catch {
    return {
      domain: host,
      role,
      valid: true,
      status: 'pending',
      records: [],
      cname: [],
      message: 'DNS-записи не обнаружены или ещё обновляются',
    };
  }
}
