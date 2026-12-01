import type { DomainRoutingConfig, HostContext } from '../types';

export type AppZone = 'landing' | 'blog' | 'portal' | 'admin';

export const DEFAULT_DOMAIN_ROUTING_CLIENT: DomainRoutingConfig = {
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

export function normalizeDomainClient(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//i, '')
    .replace(/^\/\//, '')
    .split('/')[0]
    .split('?')[0]
    .split('#')[0]
    .replace(/:\d+$/, '')
    .replace(/\.+$/, '');
}

export function getDomainConfig(settings?: Record<string, any>): DomainRoutingConfig {
  const raw = settings?.domain_routing || {};
  const landingDom = normalizeDomainClient(raw.landing_domain) || DEFAULT_DOMAIN_ROUTING_CLIENT.landing_domain;
  const fallbackBlog = landingDom ? `blog.${landingDom.replace(/^www\./, '')}` : DEFAULT_DOMAIN_ROUTING_CLIENT.blog_domain;
  return {
    landing_domain: landingDom,
    blog_domain: normalizeDomainClient(raw.blog_domain) || fallbackBlog,
    portal_domain: normalizeDomainClient(raw.portal_domain) || DEFAULT_DOMAIN_ROUTING_CLIENT.portal_domain,
    admin_domain: normalizeDomainClient(raw.admin_domain) || DEFAULT_DOMAIN_ROUTING_CLIENT.admin_domain,
    protocol: raw.protocol === 'http' ? 'http' : 'https',
    strict_subdomain_routing: raw.strict_subdomain_routing !== false,
    auto_rewrite_links: raw.auto_rewrite_links !== false,
    hide_admin_link_on_landing: Boolean(raw.hide_admin_link_on_landing),
    previous_domains: Array.isArray(raw.previous_domains) ? raw.previous_domains : ['restavo.ru'],
  };
}

export function buildZoneUrl(cfg: DomainRoutingConfig, zone: AppZone, pathOrHash = ''): string {
  const proto = cfg.protocol === 'http' ? 'http' : 'https';
  const host =
    zone === 'portal'
      ? cfg.portal_domain
      : zone === 'admin'
      ? cfg.admin_domain
      : zone === 'blog'
      ? cfg.blog_domain
      : cfg.landing_domain;
  const suffix = pathOrHash
    ? pathOrHash.startsWith('/') || pathOrHash.startsWith('#') || pathOrHash.startsWith('?')
      ? pathOrHash
      : `/${pathOrHash}`
    : '';
  return `${proto}://${host}${suffix}`;
}

export function getZoneHostLabel(cfg: DomainRoutingConfig, zone: AppZone): string {
  if (zone === 'portal') return cfg.portal_domain;
  if (zone === 'admin') return cfg.admin_domain;
  if (zone === 'blog') return cfg.blog_domain;
  return cfg.landing_domain;
}

export function extractBlogSlugFromLocation(hostContext?: HostContext): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const qPost = params.get('post');
    if (qPost && qPost.trim()) return qPost.trim();

    const path = window.location.pathname.replace(/\/+$/, '');
    if (path.startsWith('/blog/')) {
      const rest = path.slice('/blog/'.length);
      if (rest && !rest.startsWith('category/')) return decodeURIComponent(rest.split('/')[0]);
    }
    if (hostContext?.isCustomDomainActive && hostContext.detectedZone === 'blog') {
      const clean = path.replace(/^\/+/, '');
      if (clean && !clean.startsWith('category/')) return decodeURIComponent(clean.split('/')[0]);
    }
  } catch {
    // ignore
  }
  return null;
}

export function resolveInitialZone(hostContext?: HostContext): AppZone {
  if (hostContext?.isCustomDomainActive && hostContext.detectedZone !== 'preview') {
    return hostContext.detectedZone;
  }
  try {
    const params = new URLSearchParams(window.location.search);
    const qZone = params.get('zone');
    if (qZone === 'portal' || qZone === 'admin' || qZone === 'landing' || qZone === 'blog') {
      return qZone;
    }
    const path = window.location.pathname.toLowerCase();
    if (path === '/admin' || path.startsWith('/admin/')) return 'admin';
    if (path === '/app' || path.startsWith('/app/') || path === '/portal' || path.startsWith('/portal/')) {
      return 'portal';
    }
    if (path === '/blog' || path.startsWith('/blog/')) return 'blog';
  } catch {
    // ignore URL parse errors
  }
  return 'landing';
}

export function shouldCrossSubdomainNavigate(
  targetZone: AppZone,
  hostContext?: HostContext,
  cfg?: DomainRoutingConfig
): boolean {
  if (!hostContext?.isCustomDomainActive) return false;
  if (cfg && !cfg.strict_subdomain_routing) return false;
  return hostContext.detectedZone !== targetZone;
}

export function syncCanonicalMeta(cfg: DomainRoutingConfig, zone: AppZone, hostContext?: HostContext) {
  try {
    const targetUrl = hostContext?.isCustomDomainActive
      ? buildZoneUrl(cfg, zone, window.location.pathname === '/' ? '' : window.location.pathname)
      : buildZoneUrl(cfg, zone);

    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = targetUrl;

    let ogUrl = document.querySelector<HTMLMetaElement>('meta[property="og:url"]');
    if (!ogUrl) {
      ogUrl = document.createElement('meta');
      ogUrl.setAttribute('property', 'og:url');
      document.head.appendChild(ogUrl);
    }
    ogUrl.content = targetUrl;
  } catch {
    // ignore DOM meta errors
  }
}
