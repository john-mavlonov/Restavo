import express, { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { db, getEd25519Keys } from './db.ts';
import {
  checkRateLimit,
  computeWebhookSignature,
  generateSecureToken,
  hashPassword,
  sanitizeLinkUrl,
  sha256,
  signLicenseLease,
  timingSafeCompare,
  validateExternalHttpUrl,
  verifyLicenseLease,
  verifyPassword,
} from './security.ts';
import {
  buildZoneUrls,
  checkDomainDnsStatus,
  getDomainRoutingConfig,
  resolveRequestHostContext,
  syncPlatformLinksInDb,
  validateDomainHostname,
} from './domains.ts';
import { registerBlogRoutes } from './blogRoutes.ts';

export const apiRouter = express.Router();

interface AuthedUser {
  id: number;
  email: string;
  role: string;
  first_name: string;
  last_name: string;
  phone: string;
  telegram_username: string;
  company_name: string;
  client_type: string;
  company_requisites: string;
  preferred_contact: string;
  notification_channels: string;
  two_factor_enabled: number;
}

interface AuthedRequest extends Request {
  user?: AuthedUser;
  sessionId?: number;
}

function logAudit(actorId: number | null, actorEmail: string, action: string, entityType: string, entityId: string, details: unknown = {}) {
  db.prepare(
    'INSERT INTO audit_logs (actor_id, actor_email, action, entity_type, entity_id, details_json) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(actorId, actorEmail, action, entityType, entityId, JSON.stringify(details));
}

function logErrorEvent(params: {
  level?: 'error' | 'warn' | 'info';
  source?: string;
  method?: string;
  path?: string;
  statusCode?: number;
  message: string;
  stackTrace?: string;
  context?: unknown;
  userEmail?: string;
  ipAddress?: string;
}) {
  try {
    db.prepare(`
      INSERT INTO error_logs (level, source, method, path, status_code, message, stack_trace, context_json, user_email, ip_address)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      params.level || 'error',
      params.source || 'backend',
      params.method || '',
      params.path || '',
      params.statusCode ?? 500,
      String(params.message || 'Неизвестная ошибка').slice(0, 1000),
      String(params.stackTrace || '').slice(0, 6000),
      JSON.stringify(params.context ?? {}).slice(0, 4000),
      params.userEmail || 'anonymous',
      params.ipAddress || ''
    );
  } catch {
    // never crash main request path on logger error
  }
}

// Intercept all 4xx / 5xx JSON responses on apiRouter to record detailed diagnostics
apiRouter.use((req: AuthedRequest, res: Response, next: NextFunction) => {
  const origJson = res.json.bind(res);
  res.json = ((body: any) => {
    if (res.statusCode >= 400 && !req.path.includes('/public/client-error')) {
      const msg =
        (body && typeof body === 'object' && (body.error || body.message)) ||
        `HTTP ${res.statusCode} на ${req.method} ${req.originalUrl}`;
      const safeBodyKeys = req.body && typeof req.body === 'object' ? Object.keys(req.body).filter((k) => !/pass|secret|token/i.test(k)) : [];
      const source = req.path.includes('/auth')
        ? 'auth'
        : req.path.includes('/payment') || req.path.includes('/checkout')
        ? 'payment'
        : req.path.includes('/instance')
        ? 'instance'
        : 'backend';
      logErrorEvent({
        level: res.statusCode >= 500 ? 'error' : 'warn',
        source,
        method: req.method,
        path: req.originalUrl,
        statusCode: res.statusCode,
        message: String(msg),
        stackTrace: new Error(String(msg)).stack || '',
        context: { query: req.query, bodyFields: safeBodyKeys, responseBody: body },
        userEmail: req.user?.email || 'anonymous',
        ipAddress: String(req.ip || req.socket.remoteAddress || '').slice(0, 64),
      });
    }
    return origJson(body);
  }) as any;
  next();
});

// Frontend runtime/API error reporting endpoint
apiRouter.post('/public/client-error', (req: AuthedRequest, res: Response) => {
  const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
  if (!checkRateLimit(`client_err:${ip}`, 30, 60_000)) {
    return res.status(429).json({ ok: false });
  }
  const parsed = z.object({
    level: z.enum(['error', 'warn', 'info']).default('error'),
    source: z.string().max(40).default('frontend'),
    path: z.string().max(300).default(''),
    message: z.string().min(1).max(1000),
    stackTrace: z.string().max(5000).optional(),
    context: z.record(z.string(), z.unknown()).optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ ok: false });
  logErrorEvent({
    level: parsed.data.level,
    source: parsed.data.source,
    method: 'CLIENT',
    path: parsed.data.path,
    statusCode: 0,
    message: parsed.data.message,
    stackTrace: parsed.data.stackTrace || '',
    context: parsed.data.context || {},
    userEmail: req.user?.email || 'browser-client',
    ipAddress: ip.slice(0, 64),
  });
  res.json({ ok: true });
});

function getSetting<T>(key: string, fallback: T): T {
  const row = db.prepare('SELECT value_json FROM platform_settings WHERE key = ?').get(key) as { value_json: string } | undefined;
  if (!row) return fallback;
  try {
    return JSON.parse(row.value_json) as T;
  } catch {
    return fallback;
  }
}

function sanitizeSvgServer(raw: string): string {
  if (!raw || typeof raw !== 'string') return '';
  let s = raw.trim().slice(0, 60_000);
  const startIdx = s.search(/<svg[\s>]/i);
  const endIdx = s.toLowerCase().lastIndexOf('</svg>');
  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) return '';
  s = s.slice(startIdx, endIdx + 6);
  s = s.replace(/<script[\s\S]*?<\/script>/gi, '');
  s = s.replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '');
  s = s.replace(/<(iframe|object|embed|applet|link|meta)[^>]*>([\s\S]*?<\/\1>)?/gi, '');
  s = s.replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  s = s.replace(/(href|xlink:href)\s*=\s*(['"])\s*(javascript:|data:text\/html)[^'"]*\2/gi, '');
  return s;
}

function maskSecretValue(val: unknown): string {
  const s = String(val || '').trim();
  if (!s) return '';
  if (s.length <= 4) return '••••';
  return `••••${s.slice(-4)}`;
}

function maskIntegrationRow(row: any) {
  let config: Record<string, any> = {};
  let secrets: Record<string, any> = {};
  try { config = JSON.parse(row.config_json || '{}'); } catch {}
  try { secrets = JSON.parse(row.secrets_json || '{}'); } catch {}
  const secretMeta: Record<string, { configured: boolean; masked: string }> = {};
  for (const [k, v] of Object.entries(secrets)) {
    const str = String(v || '').trim();
    secretMeta[k] = { configured: Boolean(str), masked: maskSecretValue(str) };
  }
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    category: row.category,
    provider_type: row.provider_type,
    description: row.description,
    is_enabled: Boolean(row.is_enabled),
    is_builtin: Boolean(row.is_builtin),
    config,
    secretMeta,
    last_test_status: row.last_test_status || 'untested',
    last_test_message: row.last_test_message || '',
    last_tested_at: row.last_tested_at || null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function getPaymentProviderConfig(code: string): {
  code: string;
  name: string;
  enabled: boolean;
  feePercent: number;
  minAmount: number;
  maxAmount: number;
} | null {
  const row = db.prepare("SELECT * FROM integrations WHERE code = ? AND category = 'payment'").get(code) as any;
  if (row) {
    let cfg: Record<string, any> = {};
    try { cfg = JSON.parse(row.config_json || '{}'); } catch {}
    return {
      code: row.code,
      name: row.name,
      enabled: Boolean(row.is_enabled),
      feePercent: Number(cfg.feePercent ?? 0),
      minAmount: Number(cfg.minAmount ?? 100),
      maxAmount: Number(cfg.maxAmount ?? 5000000),
    };
  }
  const billingSettings = getSetting<any>('billing', { providers: [] });
  const legacy = (billingSettings.providers || []).find((p: any) => p.code === code);
  if (legacy) {
    return {
      code: legacy.code,
      name: legacy.name || legacy.code,
      enabled: Boolean(legacy.enabled),
      feePercent: Number(legacy.feePercent ?? 0),
      minAmount: Number(legacy.minAmount ?? 100),
      maxAmount: Number(legacy.maxAmount ?? 5000000),
    };
  }
  return null;
}

function getEnabledTelegramBot(): { token: string; adminChatId: string; botUsername: string } | null {
  const row = db.prepare("SELECT * FROM integrations WHERE provider_type = 'telegram' AND is_enabled = 1 ORDER BY id ASC LIMIT 1").get() as any;
  if (row) {
    let cfg: Record<string, any> = {};
    let sec: Record<string, any> = {};
    try { cfg = JSON.parse(row.config_json || '{}'); } catch {}
    try { sec = JSON.parse(row.secrets_json || '{}'); } catch {}
    const token = String(sec.botToken || '').trim();
    if (token) {
      return {
        token,
        adminChatId: String(cfg.adminChatId || '').trim(),
        botUsername: String(cfg.botUsername || '').trim(),
      };
    }
  }
  const envToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  if (envToken) {
    return {
      token: envToken,
      adminChatId: (process.env.TELEGRAM_ADMIN_CHAT_ID || '').trim(),
      botUsername: '',
    };
  }
  return null;
}

async function sendTelegramBotMessage(token: string, chatId: string, text: string): Promise<{ ok: boolean; error?: string }> {
  if (!token || !chatId) return { ok: false, error: 'Не указан токен бота или Chat ID получателя' };
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const resp = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    const data = (await resp.json().catch(() => ({}))) as any;
    if (!resp.ok || !data.ok) {
      return { ok: false, error: data.description || `HTTP ${resp.status}` };
    }
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.name === 'AbortError' ? 'Таймаут ответа Telegram API (6с)' : err?.message || 'Ошибка сети' };
  }
}

function createSession(userId: number, req: Request): string {
  const rawToken = generateSecureToken(32);
  const tokenHash = sha256(rawToken);
  const ua = String(req.headers['user-agent'] || 'Web Browser').slice(0, 140);
  const ip = String(req.ip || req.socket.remoteAddress || '').slice(0, 64);
  const expiresAt = new Date(Date.now() + 7 * 86400_000).toISOString();
  db.prepare(
    'INSERT INTO user_sessions (user_id, token_hash, device_info, ip_address, expires_at) VALUES (?, ?, ?, ?, ?)'
  ).run(userId, tokenHash, ua, ip, expiresAt);
  return rawToken;
}

function attachUser(req: AuthedRequest, _res: Response, next: NextFunction) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) {
    return next();
  }
  const token = auth.slice(7).trim();
  if (!token) return next();
  const tokenHash = sha256(token);
  const session = db.prepare(`
    SELECT s.id as session_id, u.id, u.email, u.role, u.first_name, u.last_name, u.phone,
           u.telegram_username, u.company_name, u.client_type, u.company_requisites,
           u.preferred_contact, u.notification_channels, u.two_factor_enabled
    FROM user_sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND datetime(s.expires_at) > datetime('now')
  `).get(tokenHash) as (AuthedUser & { session_id: number }) | undefined;

  if (session) {
    req.user = session;
    req.sessionId = session.session_id;
    db.prepare("UPDATE user_sessions SET last_active_at = datetime('now') WHERE id = ?").run(session.session_id);
  }
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.user) {
    return res.status(401).json({ error: 'Требуется авторизация' });
  }
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  const domainCfg = getDomainRoutingConfig(db);
  const hostCtx = resolveRequestHostContext(req, domainCfg);
  if (hostCtx.strictActive && hostCtx.detectedZone !== 'admin') {
    return res.status(403).json({
      error: `Доступ к API админ-панели разрешён только с домена ${domainCfg.admin_domain}`,
    });
  }
  if (!req.user) {
    return res.status(401).json({ error: 'Требуется авторизация' });
  }
  if (!['admin', 'super_admin', 'manager'].includes(req.user.role)) {
    return res.status(403).json({ error: 'Недостаточно прав доступа' });
  }
  next();
}

apiRouter.use(attachUser);

// Enforce strict subdomain isolation on client portal APIs when accessed on custom production domains
apiRouter.use('/portal', (req: AuthedRequest, res: Response, next: NextFunction) => {
  const domainCfg = getDomainRoutingConfig(db);
  const hostCtx = resolveRequestHostContext(req, domainCfg);
  if (hostCtx.strictActive && hostCtx.detectedZone === 'landing') {
    return res.status(403).json({
      error: `Личный кабинет доступен по адресу ${domainCfg.portal_domain}`,
    });
  }
  next();
});

// ============================================================
// 1. AUTHENTICATION, FIRST-RUN ADMIN SETUP & SESSIONS
// ============================================================

apiRouter.get('/auth/status', (req: AuthedRequest, res) => {
  const envAdminPass = (process.env.RESTAVO_ADMIN_PASSWORD || '').trim();
  const adminExists = !!(db.prepare("SELECT id FROM users WHERE role IN ('admin', 'super_admin') LIMIT 1").get());
  res.json({
    needsAdminSetup: !envAdminPass && !adminExists,
    envAdminConfigured: !!envAdminPass,
    user: req.user || null,
  });
});

apiRouter.post('/auth/setup-admin', (req: Request, res: Response) => {
  const ip = String(req.ip || 'local');
  if (!checkRateLimit(`setup:${ip}`, 10, 60_000)) {
    return res.status(429).json({ error: 'Слишком много попыток. Повторите позже.' });
  }
  const envAdminPass = (process.env.RESTAVO_ADMIN_PASSWORD || '').trim();
  const existing = db.prepare("SELECT id FROM users WHERE role IN ('admin', 'super_admin') LIMIT 1").get();
  if (envAdminPass || existing) {
    return res.status(403).json({ error: 'Первичная настройка администратора уже завершена' });
  }
  const parsed = z.object({
    email: z.string().email(),
    password: z.string().min(8, 'Пароль должен быть не менее 8 символов'),
    firstName: z.string().min(1).max(80).default('Администратор'),
  }).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Неверные данные' });
  }

  const email = parsed.data.email.toLowerCase().trim();
  const passHash = hashPassword(parsed.data.password);
  try {
    const info = db.prepare(`
      INSERT INTO users (email, password_hash, role, first_name, last_name, company_name)
      VALUES (?, ?, 'super_admin', ?, 'RESTAVO', 'RESTAVO HQ')
    `).run(email, passHash, parsed.data.firstName.trim());
    const userId = Number(info.lastInsertRowid);
    const token = createSession(userId, req);
    logAudit(userId, email, 'admin_bootstrap', 'user', String(userId), { role: 'super_admin' });
    const user = db.prepare('SELECT id, email, role, first_name, last_name, phone, telegram_username, company_name, client_type, company_requisites, preferred_contact, notification_channels, two_factor_enabled FROM users WHERE id = ?').get(userId);
    res.json({ token, user });
  } catch {
    return res.status(409).json({ error: 'Пользователь с таким email уже существует' });
  }
});

apiRouter.post('/auth/admin-login', (req: Request, res: Response) => {
  const ip = String(req.ip || 'local');
  if (!checkRateLimit(`admin-login:${ip}`, 15, 60_000)) {
    return res.status(429).json({ error: 'Слишком много попыток входа. Подождите минуту.' });
  }
  const parsed = z.object({
    email: z.union([z.string().trim().email(), z.literal('')]).optional(),
    password: z.string().min(1),
  }).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Укажите корректный email и пароль администратора' });
  }

  const requestedEmail = (parsed.data.email || '').toLowerCase().trim();
  const envPass = (process.env.RESTAVO_ADMIN_PASSWORD || '').trim();
  const matchesEnvPass = Boolean(envPass) && timingSafeCompare(parsed.data.password, envPass);

  let admin: (AuthedUser & { password_hash: string }) | undefined;

  if (matchesEnvPass) {
    if (requestedEmail) {
      admin = db.prepare("SELECT * FROM users WHERE email = ? AND role IN ('admin', 'super_admin', 'manager')")
        .get(requestedEmail) as (AuthedUser & { password_hash: string }) | undefined;
    }
    if (!admin) {
      admin = db.prepare("SELECT * FROM users WHERE role IN ('admin', 'super_admin') ORDER BY id ASC LIMIT 1")
        .get() as (AuthedUser & { password_hash: string }) | undefined;
    }
    if (!admin) {
      const requestedTaken = requestedEmail
        ? Boolean(db.prepare('SELECT id FROM users WHERE email = ?').get(requestedEmail))
        : true;
      const targetEmail = requestedEmail && !requestedTaken ? requestedEmail : 'admin@restavo.ru';
      const existingTarget = db.prepare('SELECT * FROM users WHERE email = ?')
        .get(targetEmail) as (AuthedUser & { password_hash: string }) | undefined;

      if (existingTarget) {
        db.prepare("UPDATE users SET role = 'super_admin', password_hash = ?, updated_at = datetime('now') WHERE id = ?")
          .run(hashPassword(envPass), existingTarget.id);
        admin = db.prepare('SELECT * FROM users WHERE id = ?').get(existingTarget.id) as AuthedUser & { password_hash: string };
      } else {
        const id = Number(
          db.prepare("INSERT INTO users (email, password_hash, role, first_name, last_name, company_name) VALUES (?, ?, 'super_admin', 'Администратор', 'RESTAVO', 'RESTAVO HQ')")
            .run(targetEmail, hashPassword(envPass)).lastInsertRowid
        );
        admin = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as AuthedUser & { password_hash: string };
      }
    }
  } else {
    const candidate = requestedEmail
      ? (db.prepare("SELECT * FROM users WHERE email = ? AND role IN ('admin', 'super_admin', 'manager')").get(requestedEmail) as (AuthedUser & { password_hash: string }) | undefined)
      : (db.prepare("SELECT * FROM users WHERE role IN ('admin', 'super_admin') ORDER BY id ASC LIMIT 1").get() as (AuthedUser & { password_hash: string }) | undefined);

    if (candidate && verifyPassword(parsed.data.password, candidate.password_hash)) {
      admin = candidate;
    }
  }

  if (!admin) {
    return res.status(401).json({ error: 'Неверные учётные данные администратора' });
  }

  const token = createSession(admin.id, req);
  logAudit(admin.id, admin.email, 'admin_login', 'session', String(admin.id));
  const { password_hash: _ph, ...safeUser } = admin;
  res.json({ token, user: safeUser });
});

apiRouter.post('/auth/register', (req: Request, res: Response) => {
  const ip = String(req.ip || 'local');
  if (!checkRateLimit(`reg:${ip}`, 10, 60_000)) {
    return res.status(429).json({ error: 'Превышен лимит регистраций. Попробуйте позже.' });
  }
  const regSettings = getSetting<{ allowPublicRegistration: boolean; requirePhone: boolean }>('registration', {
    allowPublicRegistration: true,
    requirePhone: false,
  });
  if (!regSettings.allowPublicRegistration) {
    return res.status(403).json({ error: 'Самостоятельная регистрация временно отключена администратором' });
  }
  const parsed = z.object({
    email: z.string().email('Некорректный email'),
    password: z.string().min(6, 'Минимум 6 символов'),
    firstName: z.string().min(1, 'Укажите имя').max(80),
    lastName: z.string().max(80).default(''),
    phone: z.string().max(40).default(''),
    companyName: z.string().max(120).default(''),
    telegram: z.string().max(64).default(''),
  }).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Ошибка валидации' });
  }
  if (regSettings.requirePhone && !parsed.data.phone.trim()) {
    return res.status(400).json({ error: 'Поле «Телефон» обязательно для регистрации' });
  }

  const email = parsed.data.email.toLowerCase().trim();
  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (exists) {
    return res.status(409).json({ error: 'Аккаунт с этим email уже зарегистрирован' });
  }
  const info = db.prepare(`
    INSERT INTO users (email, password_hash, role, first_name, last_name, phone, company_name, telegram_username)
    VALUES (?, ?, 'customer', ?, ?, ?, ?, ?)
  `).run(
    email,
    hashPassword(parsed.data.password),
    parsed.data.firstName.trim(),
    parsed.data.lastName.trim(),
    parsed.data.phone.trim(),
    parsed.data.companyName.trim(),
    parsed.data.telegram.trim()
  );
  const userId = Number(info.lastInsertRowid);
  const token = createSession(userId, req);
  db.prepare(`
    INSERT INTO notifications (user_id, event_code, channel, title, body)
    VALUES (?, 'registration', 'in_app', 'Добро пожаловать в RESTAVO', 'Ваш личный кабинет создан. Вы можете оформить подписку на сайт доставки или заполнить анкету заведения.')
  `).run(userId);
  logAudit(userId, email, 'user_registered', 'user', String(userId));
  const user = db.prepare('SELECT id, email, role, first_name, last_name, phone, telegram_username, company_name, client_type, company_requisites, preferred_contact, notification_channels, two_factor_enabled FROM users WHERE id = ?').get(userId);
  res.json({ token, user });
});

apiRouter.post('/auth/login', (req: Request, res: Response) => {
  const ip = String(req.ip || 'local');
  if (!checkRateLimit(`login:${ip}`, 20, 60_000)) {
    return res.status(429).json({ error: 'Слишком много попыток входа. Подождите минуту.' });
  }
  const parsed = z.object({
    email: z.string().email(),
    password: z.string().min(1),
  }).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Укажите email и пароль' });
  }
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(parsed.data.email.toLowerCase().trim()) as (AuthedUser & { password_hash: string }) | undefined;
  if (!user || !verifyPassword(parsed.data.password, user.password_hash)) {
    return res.status(401).json({ error: 'Неверный email или пароль' });
  }
  const token = createSession(user.id, req);
  const { password_hash: _ph, ...safeUser } = user;
  res.json({ token, user: safeUser });
});

apiRouter.post('/auth/logout', requireAuth, (req: AuthedRequest, res) => {
  if (req.sessionId) {
    db.prepare('DELETE FROM user_sessions WHERE id = ?').run(req.sessionId);
  }
  res.json({ ok: true });
});

apiRouter.get('/auth/sessions', requireAuth, (req: AuthedRequest, res) => {
  const sessions = db.prepare(`
    SELECT id, device_info, ip_address, created_at, last_active_at, expires_at,
           CASE WHEN id = ? THEN 1 ELSE 0 END as is_current
    FROM user_sessions WHERE user_id = ? ORDER BY last_active_at DESC
  `).all(req.sessionId || -1, req.user!.id);
  res.json({ sessions });
});

apiRouter.delete('/auth/sessions/:id', requireAuth, (req: AuthedRequest, res) => {
  const sid = Number(req.params.id);
  db.prepare('DELETE FROM user_sessions WHERE id = ? AND user_id = ?').run(sid, req.user!.id);
  res.json({ ok: true });
});

apiRouter.patch('/auth/profile', requireAuth, (req: AuthedRequest, res) => {
  const parsed = z.object({
    first_name: z.string().max(80).optional(),
    last_name: z.string().max(80).optional(),
    phone: z.string().max(40).optional(),
    telegram_username: z.string().max(64).optional(),
    company_name: z.string().max(120).optional(),
    client_type: z.enum(['ip', 'ooo', 'individual']).optional(),
    company_requisites: z.string().max(500).optional(),
    preferred_contact: z.enum(['telegram', 'phone', 'email']).optional(),
    notification_channels: z.record(z.string(), z.boolean()).optional(),
    two_factor_enabled: z.boolean().optional(),
  }).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Некорректные данные профиля' });
  }
  const d = parsed.data;
  db.prepare(`
    UPDATE users SET
      first_name = COALESCE(?, first_name),
      last_name = COALESCE(?, last_name),
      phone = COALESCE(?, phone),
      telegram_username = COALESCE(?, telegram_username),
      company_name = COALESCE(?, company_name),
      client_type = COALESCE(?, client_type),
      company_requisites = COALESCE(?, company_requisites),
      preferred_contact = COALESCE(?, preferred_contact),
      notification_channels = COALESCE(?, notification_channels),
      two_factor_enabled = COALESCE(?, two_factor_enabled)
    WHERE id = ?
  `).run(
    d.first_name ?? null,
    d.last_name ?? null,
    d.phone ?? null,
    d.telegram_username ?? null,
    d.company_name ?? null,
    d.client_type ?? null,
    d.company_requisites ?? null,
    d.preferred_contact ?? null,
    d.notification_channels ? JSON.stringify(d.notification_channels) : null,
    typeof d.two_factor_enabled === 'boolean' ? (d.two_factor_enabled ? 1 : 0) : null,
    req.user!.id
  );
  const user = db.prepare('SELECT id, email, role, first_name, last_name, phone, telegram_username, company_name, client_type, company_requisites, preferred_contact, notification_channels, two_factor_enabled FROM users WHERE id = ?').get(req.user!.id);
  res.json({ user });
});

// ============================================================
// 2. PUBLIC BOOTSTRAP, CMS, THEME, PRICE CALC & LEADS
// ============================================================

apiRouter.get('/public/bootstrap', (req, res) => {
  const domainCfg = getDomainRoutingConfig(db);
  const hostContext = resolveRequestHostContext(req, domainCfg);
  const cmsSections = db.prepare('SELECT * FROM cms_sections ORDER BY sort_order ASC').all().map((s: any) => ({
    ...s,
    is_visible: Boolean(s.is_visible),
    draft: JSON.parse(s.draft_json),
    published: JSON.parse(s.published_json),
  }));

  const themesRaw = db.prepare('SELECT * FROM theme_configs').all() as Array<{ scope: string; light_tokens_json: string; dark_tokens_json: string }>;
  const themes: Record<string, { light: Record<string, any>; dark: Record<string, any> }> = {};
  for (const t of themesRaw) {
    themes[t.scope] = {
      light: JSON.parse(t.light_tokens_json),
      dark: JSON.parse(t.dark_tokens_json),
    };
  }

  const products = db.prepare('SELECT * FROM products ORDER BY sort_order ASC').all().map((p: any) => ({
    ...p,
    features: JSON.parse(p.features_json),
  }));

  const plans = db.prepare('SELECT * FROM plans ORDER BY sort_order ASC').all().map((p: any) => ({
    ...p,
    is_visible: Boolean(p.is_visible),
    is_purchasable: Boolean(p.is_purchasable),
    period_discounts: JSON.parse(p.period_discounts_json),
    features: JSON.parse(p.features_json),
    limits: JSON.parse(p.limits_json),
  }));

  const addons = db.prepare('SELECT * FROM addons ORDER BY sort_order ASC').all();
  const stages = db.prepare('SELECT * FROM launch_stages ORDER BY sort_order ASC').all();
  const knowledge = db.prepare('SELECT * FROM knowledge_articles WHERE is_published = 1 ORDER BY id ASC').all();

  const publicSettingsRows = db.prepare('SELECT key, value_json FROM platform_settings WHERE is_public = 1').all() as Array<{ key: string; value_json: string }>;
  const settings: Record<string, any> = {};
  for (const row of publicSettingsRows) {
    settings[row.key] = JSON.parse(row.value_json);
  }

  const paymentProviders = db.prepare("SELECT code, name, provider_type, description, config_json FROM integrations WHERE category = 'payment' AND is_enabled = 1 ORDER BY id ASC").all().map((row: any) => {
    let cfg: Record<string, any> = {};
    try { cfg = JSON.parse(row.config_json || '{}'); } catch {}
    return {
      code: row.code,
      name: row.name,
      provider_type: row.provider_type,
      description: row.description,
      feePercent: Number(cfg.feePercent ?? 0),
      minAmount: Number(cfg.minAmount ?? 100),
      maxAmount: Number(cfg.maxAmount ?? 5000000),
    };
  });

  settings.domain_routing = domainCfg;

  res.json({
    cmsSections,
    themes,
    products,
    plans,
    addons,
    stages,
    knowledge,
    settings,
    paymentProviders,
    hostContext,
  });
});

function calculateOrderPricing(planCode: string, periodMonths: number, addonCodes: string[], promoCode?: string) {
  const plan = db.prepare('SELECT * FROM plans WHERE code = ?').get(planCode) as any;
  if (!plan || !plan.is_purchasable) {
    throw new Error('Выбранный тариф недоступен для покупки');
  }
  const periodDiscounts = JSON.parse(plan.period_discounts_json) as Record<string, number>;
  const periodDiscountPct = periodDiscounts[String(periodMonths)] ?? 0;

  const baseSubscription = plan.monthly_price * periodMonths;
  const periodDiscountAmount = Math.round((baseSubscription * periodDiscountPct) / 100);
  const setupFee = plan.setup_fee || 0;

  let addonsTotal = 0;
  const resolvedAddons: Array<{ code: string; name: string; billing_type: string; price: number; total: number }> = [];
  for (const code of addonCodes) {
    const addon = db.prepare('SELECT * FROM addons WHERE code = ?').get(code) as any;
    if (addon && addon.status === 'active') {
      const total = addon.billing_type === 'recurring' ? addon.price * periodMonths : addon.price;
      addonsTotal += total;
      resolvedAddons.push({ code: addon.code, name: addon.name, billing_type: addon.billing_type, price: addon.price, total });
    }
  }

  const subtotal = baseSubscription + setupFee + addonsTotal;
  let promoDiscountAmount = 0;
  let promoApplied: string | null = null;

  if (promoCode && promoCode.trim()) {
    const promo = db.prepare('SELECT * FROM promocodes WHERE UPPER(code) = UPPER(?) AND is_active = 1').get(promoCode.trim()) as any;
    if (promo && promo.used_count < promo.max_uses) {
      const afterPeriod = subtotal - periodDiscountAmount;
      if (promo.discount_type === 'percent') {
        promoDiscountAmount = Math.round((afterPeriod * promo.discount_value) / 100);
      } else {
        promoDiscountAmount = Math.min(afterPeriod, promo.discount_value);
      }
      promoApplied = promo.code;
    }
  }

  const totalDiscount = periodDiscountAmount + promoDiscountAmount;
  const totalAmount = Math.max(0, subtotal - totalDiscount);

  return {
    plan,
    periodMonths,
    baseSubscription,
    setupFee,
    addons: resolvedAddons,
    addonsTotal,
    subtotal,
    periodDiscountPct,
    periodDiscountAmount,
    promoApplied,
    promoDiscountAmount,
    totalDiscount,
    totalAmount,
    currency: plan.currency,
  };
}

apiRouter.post('/public/calculate-price', (req, res) => {
  const parsed = z.object({
    planCode: z.string(),
    periodMonths: z.number().int().min(1).max(24).default(1),
    addonCodes: z.array(z.string()).default([]),
    promocode: z.string().optional(),
  }).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Неверные параметры расчёта' });
  }
  try {
    const result = calculateOrderPricing(parsed.data.planCode, parsed.data.periodMonths, parsed.data.addonCodes, parsed.data.promocode);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

apiRouter.post('/public/leads', (req, res) => {
  const ip = String(req.ip || 'local');
  if (!checkRateLimit(`lead:${ip}`, 8, 60_000)) {
    return res.status(429).json({ error: 'Слишком частая отправка заявок. Попробуйте через минуту.' });
  }
  const parsed = z.object({
    name: z.string().min(2, 'Укажите ваше имя').max(100),
    phone: z.string().min(6, 'Укажите корректный телефон').max(40),
    email: z.string().email('Некорректный email').or(z.literal('')).default(''),
    telegram: z.string().max(64).default(''),
    venueName: z.string().max(120).default(''),
    interestedProducts: z.string().max(120).default('RESTAVO Site'),
    comment: z.string().max(1000).default(''),
    utm: z.record(z.string(), z.string()).default({}),
  }).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Проверьте заполнение формы' });
  }
  const d = parsed.data;
  const info = db.prepare(`
    INSERT INTO crm_leads (name, phone, email, telegram, venue_name, interested_products, comment, source, utm_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'landing', ?)
  `).run(d.name.trim(), d.phone.trim(), d.email.trim(), d.telegram.trim(), d.venueName.trim(), d.interestedProducts, d.comment.trim(), JSON.stringify(d.utm));

  logAudit(null, d.email || 'visitor', 'lead_created', 'crm_lead', String(info.lastInsertRowid), { venueName: d.venueName });
  res.json({ ok: true, id: Number(info.lastInsertRowid) });
});

// ============================================================
// 3. CHECKOUT, BILLING & SERVER-VERIFIED PAYMENT CONFIRMATION
// ============================================================

apiRouter.post('/checkout/calculate', (req, res) => {
  const parsed = z.object({
    planCode: z.string(),
    periodMonths: z.number().int().min(1).max(24).default(1),
    addonCodes: z.array(z.string()).default([]),
    promoCode: z.string().optional(),
    promocode: z.string().optional(),
  }).safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Неверные параметры расчёта' });
  }
  try {
    const promo = (parsed.data.promoCode ?? parsed.data.promocode ?? '').trim() || undefined;
    const calc = calculateOrderPricing(parsed.data.planCode, parsed.data.periodMonths, parsed.data.addonCodes, promo);
    res.json({
      basePrice: calc.baseSubscription,
      setupFee: calc.setupFee,
      addonsTotal: calc.addonsTotal,
      periodDiscount: calc.periodDiscountAmount,
      promoDiscount: calc.promoDiscountAmount,
      promoError: promo && !calc.promoApplied ? 'Промокод не найден или исчерпан' : null,
      total: calc.totalAmount,
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

apiRouter.post('/checkout', requireAuth, (req: AuthedRequest, res) => {
  const parsed = z.object({
    siteName: z.string().min(2, 'Укажите название заведения').max(120),
    venueType: z.string().max(80).default('Ресторан доставки'),
    planCode: z.string(),
    periodMonths: z.number().int().min(1).max(24).default(1),
    addonCodes: z.array(z.string()).default([]),
    promocode: z.string().optional(),
    provider: z.string().min(2).max(60).default('yookassa'),
  }).safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Неверные данные заказа' });
  }

  try {
    const allowLandingPurchase = getSetting<boolean>('allow_landing_purchase', true);
    if (!allowLandingPurchase) {
      return res.status(403).json({
        error: 'Онлайн-покупка напрямую через лендинг отключена. Оставьте заявку — менеджер согласует условия, выдаст доступ в кабинет и выставит персональную подписку к оплате.',
      });
    }

    const billingSettings = getSetting<any>('billing', { defaultStartMode: 'on_publish', defaultGraceDays: 5, defaultEnforcementMode: 'orders_disabled' });
    const providerCfg = getPaymentProviderConfig(parsed.data.provider);
    if (!providerCfg || !providerCfg.enabled) {
      return res.status(400).json({ error: 'Выбранный способ оплаты временно отключён' });
    }

    const calc = calculateOrderPricing(parsed.data.planCode, parsed.data.periodMonths, parsed.data.addonCodes, parsed.data.promocode);
    if (calc.totalAmount < providerCfg.minAmount || calc.totalAmount > providerCfg.maxAmount) {
      return res.status(400).json({ error: `Сумма заказа должна быть от ${providerCfg.minAmount} до ${providerCfg.maxAmount} ₽ для выбранного способа оплаты` });
    }

    const tx = db.transaction(() => {
      const siteId = Number(
        db.prepare(`
          INSERT INTO sites (user_id, name, venue_type, stage_code, system_status)
          VALUES (?, ?, ?, 'awaiting_payment', 'pending_payment')
        `).run(req.user!.id, parsed.data.siteName.trim(), parsed.data.venueType).lastInsertRowid
      );

      db.prepare(`INSERT INTO onboarding_forms (site_id, status, data_json) VALUES (?, 'draft', ?)`).run(
        siteId,
        JSON.stringify({ venue_name: parsed.data.siteName.trim(), venue_type: parsed.data.venueType })
      );

      db.prepare(`INSERT INTO site_stage_history (site_id, stage_code, comment, changed_by) VALUES (?, 'awaiting_payment', 'Создан заказ на подключение сайта', ?)`).run(siteId, req.user!.id);

      const endsAt = new Date(Date.now() + parsed.data.periodMonths * 30 * 86400_000).toISOString();
      db.prepare(`
        INSERT INTO subscriptions (site_id, user_id, plan_code, status, start_mode, period_months, monthly_price, grace_days, enforcement_mode, addons_json, ends_at)
        VALUES (?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?)
      `).run(
        siteId,
        req.user!.id,
        calc.plan.code,
        billingSettings.defaultStartMode || 'on_publish',
        parsed.data.periodMonths,
        calc.plan.monthly_price,
        billingSettings.defaultGraceDays ?? 5,
        billingSettings.defaultEnforcementMode || 'orders_disabled',
        JSON.stringify(calc.addons.map((a) => a.code)),
        endsAt
      );

      const orderNumber = `RST-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const orderId = Number(
        db.prepare(`
          INSERT INTO orders (order_number, user_id, site_id, order_type, plan_code, period_months, addons_json, promocode, subtotal, discount_amount, total_amount, currency, status)
          VALUES (?, ?, ?, 'initial', ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
        `).run(
          orderNumber,
          req.user!.id,
          siteId,
          calc.plan.code,
          parsed.data.periodMonths,
          JSON.stringify(calc.addons.map((a) => a.code)),
          calc.promoApplied || '',
          calc.subtotal,
          calc.totalDiscount,
          calc.totalAmount,
          calc.currency
        ).lastInsertRowid
      );

      const providerFee = Math.round((calc.totalAmount * (providerCfg.feePercent || 0)) / 100);
      const idempotencyKey = `pay_${orderNumber}_${Date.now()}`;
      const externalId = `${parsed.data.provider}_${generateSecureToken(6)}`;
      const paymentId = Number(
        db.prepare(`
          INSERT INTO payments (order_id, user_id, provider, external_id, idempotency_key, amount, provider_fee, currency, status)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')
        `).run(orderId, req.user!.id, parsed.data.provider, externalId, idempotencyKey, calc.totalAmount, providerFee, calc.currency).lastInsertRowid
      );

      if (calc.promoApplied) {
        db.prepare('UPDATE promocodes SET used_count = used_count + 1 WHERE code = ?').run(calc.promoApplied);
      }

      return { siteId, orderId, orderNumber, paymentId, externalId, idempotencyKey, totalAmount: calc.totalAmount, provider: parsed.data.provider };
    });

    const result = tx();
    logAudit(req.user!.id, req.user!.email, 'order_created', 'order', result.orderNumber, { totalAmount: result.totalAmount, provider: result.provider });
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

function settlePaymentTransaction(paymentId: number, actorId: number | null, actorEmail: string, source: string) {
  return db.transaction(() => {
    const payment = db.prepare('SELECT * FROM payments WHERE id = ?').get(paymentId) as any;
    if (!payment) throw new Error('Платёж не найден');
    if (payment.status === 'succeeded') {
      return { alreadySettled: true, payment };
    }
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(payment.order_id) as any;
    if (!order) throw new Error('Заказ не найден');

    db.prepare("UPDATE payments SET status = 'succeeded', confirmed_at = datetime('now') WHERE id = ?").run(paymentId);
    db.prepare("UPDATE orders SET status = 'paid' WHERE id = ?").run(order.id);

    const sub = db.prepare('SELECT * FROM subscriptions WHERE site_id = ?').get(order.site_id) as any;
    if (sub) {
      const nowMs = Date.now();
      const existingEndMs = new Date(sub.ends_at).getTime();
      const orderAddons = JSON.parse(order.addons_json || '[]') as string[];
      const currentAddons = JSON.parse(sub.addons_json || '[]') as string[];
      const mergedAddons = Array.from(new Set([...currentAddons, ...orderAddons]));

      if (order.order_type === 'renewal') {
        // Early renewal preserves remaining paid days!
        const baseMs = existingEndMs > nowMs ? existingEndMs : nowMs;
        const newEndsAt = new Date(baseMs + order.period_months * 30 * 86400_000).toISOString();
        db.prepare("UPDATE subscriptions SET status = 'active', ends_at = ?, addons_json = ? WHERE id = ?").run(newEndsAt, JSON.stringify(mergedAddons), sub.id);
        db.prepare("UPDATE sites SET system_status = 'active' WHERE id = ?").run(order.site_id);
        db.prepare("UPDATE site_instances SET connectivity_status = 'online' WHERE site_id = ? AND connectivity_status = 'suspended_unpaid'").run(order.site_id);
      } else if (order.order_type === 'addon') {
        db.prepare('UPDATE subscriptions SET addons_json = ? WHERE id = ?').run(JSON.stringify(mergedAddons), sub.id);
      } else {
        // Initial purchase
        const newEndsAt = new Date(nowMs + order.period_months * 30 * 86400_000).toISOString();
        db.prepare("UPDATE subscriptions SET status = 'active', starts_at = datetime('now'), ends_at = ?, addons_json = ? WHERE id = ?").run(newEndsAt, JSON.stringify(mergedAddons), sub.id);
        db.prepare("UPDATE sites SET stage_code = 'awaiting_onboarding', system_status = 'active' WHERE id = ?").run(order.site_id);
        db.prepare("INSERT INTO site_stage_history (site_id, stage_code, comment, changed_by) VALUES (?, 'paid', 'Оплата подтверждена сервером. Открыта анкета подключения.', ?)").run(order.site_id, actorId);
      }
    }

    db.prepare(`
      INSERT INTO notifications (user_id, event_code, channel, title, body)
      VALUES (?, 'payment_succeeded', 'in_app', ?, ?)
    `).run(
      order.user_id,
      `Оплата заказа ${order.order_number} подтверждена`,
      `Сумма ${order.total_amount.toLocaleString('ru-RU')} ₽ зачислена (${source}). Подписка и доступ в кабинете обновлены.`
    );

    logAudit(actorId, actorEmail, 'payment_confirmed', 'payment', String(paymentId), { orderNumber: order.order_number, amount: payment.amount, source });
    return { alreadySettled: false, paymentId, orderId: order.id, siteId: order.site_id };
  })();
}

// Server-verified provider webhook / confirmation endpoint with idempotency protection
apiRouter.post('/payments/:id/confirm-webhook', requireAuth, (req: AuthedRequest, res) => {
  const paymentId = Number(req.params.id);
  const payment = db.prepare('SELECT * FROM payments WHERE id = ?').get(paymentId) as any;
  if (!payment) return res.status(404).json({ error: 'Платёж не найден' });
  const isAdmin = ['admin', 'super_admin', 'manager'].includes(req.user!.role);
  if (!isAdmin && payment.user_id !== req.user!.id) {
    return res.status(403).json({ error: 'Нет доступа к платежу' });
  }
  // Verify webhook signature when provider secret is configured in env
  const secret = payment.provider === 'yookassa' ? process.env.YOOKASSA_SECRET_KEY : process.env.TBANK_SECRET_KEY;
  if (secret && req.headers['x-webhook-signature']) {
    const expected = computeWebhookSignature(JSON.stringify(req.body || {}), secret);
    if (!timingSafeCompare(String(req.headers['x-webhook-signature']), expected)) {
      return res.status(401).json({ error: 'Недействительная подпись вебхука платёжного провайдера' });
    }
  }
  try {
    const result = settlePaymentTransaction(paymentId, req.user!.id, req.user!.email, `webhook:${payment.provider}`);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// ============================================================
// 4. CLIENT PORTAL (ISOLATED PER USER)
// ============================================================

apiRouter.get('/client/dashboard', requireAuth, (req: AuthedRequest, res) => {
  const uid = req.user!.id;
  const sites = db.prepare(`
    SELECT s.*,
           sub.id as subscription_id, sub.plan_code, sub.status as sub_status, sub.start_mode,
           sub.period_months, sub.monthly_price, sub.personal_price, sub.custom_title, sub.custom_terms,
           sub.grace_days, sub.enforcement_mode, sub.auto_renew, sub.addons_json, sub.starts_at, sub.ends_at,
           of.status as onboarding_status, of.data_json as onboarding_data_json, of.admin_request_note,
           si.app_version, si.available_version, si.connectivity_status, si.ssl_valid_days, si.last_backup_at
    FROM sites s
    LEFT JOIN subscriptions sub ON sub.site_id = s.id
    LEFT JOIN onboarding_forms of ON of.site_id = s.id
    LEFT JOIN site_instances si ON si.site_id = s.id
    WHERE s.user_id = ?
    ORDER BY s.created_at DESC
  `).all(uid).map((row: any) => {
    const history = db.prepare('SELECT * FROM site_stage_history WHERE site_id = ? ORDER BY created_at DESC').all(row.id);
    const maintenance = db.prepare('SELECT * FROM maintenance_logs WHERE site_id = ? ORDER BY created_at DESC').all(row.id);
    return {
      ...row,
      addons: JSON.parse(row.addons_json || '[]'),
      onboarding_data: JSON.parse(row.onboarding_data_json || '{}'),
      history,
      maintenance,
    };
  });

  const payments = db.prepare(`
    SELECT p.*, o.order_number, o.order_type, o.plan_code, o.period_months, o.site_id,
           s.name as site_name, sub.custom_title, sub.custom_terms, sub.personal_price, sub.monthly_price as sub_monthly_price
    FROM payments p
    JOIN orders o ON o.id = p.order_id
    LEFT JOIN sites s ON s.id = o.site_id
    LEFT JOIN subscriptions sub ON sub.site_id = o.site_id
    WHERE p.user_id = ?
    ORDER BY p.created_at DESC
  `).all(uid).map((p: any) => ({
    ...p,
    metadata: (() => {
      try {
        return JSON.parse(p.metadata_json || '{}');
      } catch {
        return {};
      }
    })(),
  }));

  const notifications = db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 30').all(uid);
  const tickets = db.prepare(`
    SELECT t.*, s.name as site_name,
           (SELECT COUNT(*) FROM ticket_messages tm WHERE tm.ticket_id = t.id AND tm.is_internal = 0) as message_count
    FROM support_tickets t
    LEFT JOIN sites s ON s.id = t.site_id
    WHERE t.user_id = ?
    ORDER BY t.updated_at DESC
  `).all(uid);

  res.json({ sites, payments, notifications, tickets });
});

// Client pays a pre-assigned pending subscription / invoice right from their portal
apiRouter.post('/client/payments/:id/pay', requireAuth, (req: AuthedRequest, res) => {
  const paymentId = Number(req.params.id);
  const parsed = z.object({
    provider: z.string().min(2).max(60).optional(),
  }).safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'Некорректный способ оплаты' });
  }

  const payment = db.prepare('SELECT * FROM payments WHERE id = ? AND user_id = ?').get(paymentId, req.user!.id) as any;
  if (!payment) {
    return res.status(404).json({ error: 'Счёт на оплату не найден' });
  }
  if (payment.status !== 'pending') {
    return res.status(400).json({ error: 'Этот счёт уже оплачен или отменён' });
  }

  try {
    const selectedProvider = parsed.data.provider || payment.provider || 'yookassa';
    const providerCfg = getPaymentProviderConfig(selectedProvider);
    if (providerCfg && !providerCfg.enabled) {
      return res.status(400).json({ error: 'Выбранный способ оплаты временно отключён' });
    }
    const fee = Math.round((payment.amount * (providerCfg?.feePercent || 0)) / 100);
    db.prepare('UPDATE payments SET provider = ?, provider_fee = ? WHERE id = ?').run(selectedProvider, fee, paymentId);

    const result = settlePaymentTransaction(paymentId, req.user!.id, req.user!.email, `client_portal:${selectedProvider}`);
    res.json({ ok: true, ...result });
  } catch (err: any) {
    logErrorEvent({
      level: 'error',
      source: 'payment',
      method: req.method,
      path: req.originalUrl,
      statusCode: 400,
      message: err.message || 'Ошибка оплаты счёта в кабинете',
      stackTrace: err.stack || '',
      context: { paymentId },
      userEmail: req.user!.email,
      ipAddress: String(req.ip || req.socket.remoteAddress || '').slice(0, 64),
    });
    res.status(400).json({ error: err.message || 'Ошибка оплаты счёта' });
  }
});

apiRouter.put('/client/sites/:id/onboarding', requireAuth, (req: AuthedRequest, res) => {
  const siteId = Number(req.params.id);
  const site = db.prepare('SELECT * FROM sites WHERE id = ? AND user_id = ?').get(siteId, req.user!.id) as any;
  if (!site) return res.status(404).json({ error: 'Сайт не найден' });

  const parsed = z.object({
    status: z.enum(['draft', 'submitted']),
    data: z.record(z.string(), z.any()),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Неверные данные анкеты' });

  db.prepare(`
    INSERT INTO onboarding_forms (site_id, status, data_json, updated_at)
    VALUES (?, ?, ?, datetime('now'))
    ON CONFLICT(site_id) DO UPDATE SET status = excluded.status, data_json = excluded.data_json, updated_at = datetime('now')
  `).run(siteId, parsed.data.status, JSON.stringify(parsed.data.data));

  if (parsed.data.status === 'submitted' && ['paid', 'awaiting_onboarding', 'awaiting_materials'].includes(site.stage_code)) {
    db.prepare("UPDATE sites SET stage_code = 'in_development' WHERE id = ?").run(siteId);
    db.prepare("INSERT INTO site_stage_history (site_id, stage_code, comment, changed_by) VALUES (?, 'in_development', 'Анкета заведения отправлена клиентом. Передано в разработку.', ?)").run(siteId, req.user!.id);
  }
  logAudit(req.user!.id, req.user!.email, 'onboarding_saved', 'site', String(siteId), { status: parsed.data.status });
  res.json({ ok: true });
});

apiRouter.post('/client/sites/:id/approve-demo', requireAuth, (req: AuthedRequest, res) => {
  const siteId = Number(req.params.id);
  const site = db.prepare('SELECT * FROM sites WHERE id = ? AND user_id = ?').get(siteId, req.user!.id) as any;
  if (!site) return res.status(404).json({ error: 'Сайт не найден' });

  const parsed = z.object({
    decision: z.enum(['approved', 'changes_requested']),
    feedback: z.string().max(1500).default(''),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Некорректные данные согласования' });

  const nextStage = parsed.data.decision === 'approved' ? 'ready_to_publish' : 'revisions';
  db.prepare('UPDATE sites SET demo_approval_status = ?, demo_client_feedback = ?, stage_code = ? WHERE id = ?').run(
    parsed.data.decision,
    parsed.data.feedback.trim(),
    nextStage,
    siteId
  );
  db.prepare('INSERT INTO site_stage_history (site_id, stage_code, comment, changed_by) VALUES (?, ?, ?, ?)').run(
    siteId,
    nextStage,
    parsed.data.decision === 'approved' ? 'Клиент согласовал демо-версию к публикации.' : `Замечания клиента: ${parsed.data.feedback.trim()}`,
    req.user!.id
  );
  res.json({ ok: true, stage_code: nextStage });
});

apiRouter.post('/client/sites/:id/renew', requireAuth, (req: AuthedRequest, res) => {
  const siteId = Number(req.params.id);
  const site = db.prepare('SELECT * FROM sites WHERE id = ? AND user_id = ?').get(siteId, req.user!.id) as any;
  const sub = db.prepare('SELECT * FROM subscriptions WHERE site_id = ?').get(siteId) as any;
  if (!site || !sub) return res.status(404).json({ error: 'Подписка не найдена' });

  const parsed = z.object({
    periodMonths: z.number().int().min(1).max(12).default(1),
    provider: z.string().min(2).max(60).default('yookassa'),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Некорректный период продления' });

  const plan = db.prepare('SELECT * FROM plans WHERE code = ?').get(sub.plan_code) as any;
  const discounts = JSON.parse(plan?.period_discounts_json || '{}') as Record<string, number>;
  const pct = discounts[String(parsed.data.periodMonths)] ?? 0;
  const unitPrice = sub.personal_price ?? sub.monthly_price;
  const activeAddons = JSON.parse(sub.addons_json || '[]') as string[];
  let recurringAddonsMonthly = 0;
  for (const ac of activeAddons) {
    const a = db.prepare("SELECT price FROM addons WHERE code = ? AND billing_type = 'recurring'").get(ac) as { price: number } | undefined;
    if (a) recurringAddonsMonthly += a.price;
  }
  const subtotal = (unitPrice + recurringAddonsMonthly) * parsed.data.periodMonths;
  const discount = Math.round((subtotal * pct) / 100);
  const totalAmount = Math.max(0, subtotal - discount);

  const orderNumber = `RNW-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
  const orderId = Number(
    db.prepare(`
      INSERT INTO orders (order_number, user_id, site_id, order_type, plan_code, period_months, addons_json, subtotal, discount_amount, total_amount, status)
      VALUES (?, ?, ?, 'renewal', ?, ?, ?, ?, ?, ?, 'pending')
    `).run(orderNumber, req.user!.id, siteId, sub.plan_code, parsed.data.periodMonths, sub.addons_json, subtotal, discount, totalAmount).lastInsertRowid
  );
  const paymentId = Number(
    db.prepare(`
      INSERT INTO payments (order_id, user_id, provider, external_id, idempotency_key, amount, provider_fee, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')
    `).run(orderId, req.user!.id, parsed.data.provider, `${parsed.data.provider}_${generateSecureToken(5)}`, `rnw_${orderNumber}_${Date.now()}`, totalAmount, Math.round(totalAmount * 0.025)).lastInsertRowid
  );

  res.json({ orderId, orderNumber, paymentId, totalAmount });
});

apiRouter.post('/client/sites/:id/addons', requireAuth, (req: AuthedRequest, res) => {
  const siteId = Number(req.params.id);
  const site = db.prepare('SELECT * FROM sites WHERE id = ? AND user_id = ?').get(siteId, req.user!.id) as any;
  const sub = db.prepare('SELECT * FROM subscriptions WHERE site_id = ?').get(siteId) as any;
  if (!site || !sub) return res.status(404).json({ error: 'Сайт не найден' });

  const parsed = z.object({
    addonCode: z.string(),
    provider: z.string().min(2).max(60).default('yookassa'),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Некорректная услуга' });

  const addon = db.prepare("SELECT * FROM addons WHERE code = ? AND status = 'active'").get(parsed.data.addonCode) as any;
  if (!addon) return res.status(404).json({ error: 'Дополнительная услуга недоступна' });

  const orderNumber = `ADD-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
  const orderId = Number(
    db.prepare(`
      INSERT INTO orders (order_number, user_id, site_id, order_type, plan_code, period_months, addons_json, subtotal, discount_amount, total_amount, status)
      VALUES (?, ?, ?, 'addon', ?, 1, ?, ?, 0, ?, 'pending')
    `).run(orderNumber, req.user!.id, siteId, sub.plan_code, JSON.stringify([addon.code]), addon.price, addon.price).lastInsertRowid
  );
  const paymentId = Number(
    db.prepare(`
      INSERT INTO payments (order_id, user_id, provider, external_id, idempotency_key, amount, provider_fee, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')
    `).run(orderId, req.user!.id, parsed.data.provider, `${parsed.data.provider}_${generateSecureToken(5)}`, `add_${orderNumber}_${Date.now()}`, addon.price, Math.round(addon.price * 0.025)).lastInsertRowid
  );
  res.json({ orderId, orderNumber, paymentId, totalAmount: addon.price, addonName: addon.name });
});

apiRouter.post('/client/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user!.id);
  res.json({ ok: true });
});

// ============================================================
// 5. INDEPENDENT RICE-ROLL INSTANCE REGISTRATION & LICENSING
// ============================================================

function issueFreshLeaseForSite(siteId: number, instanceUid: string, domain: string) {
  const site = db.prepare('SELECT * FROM sites WHERE id = ?').get(siteId) as any;
  const sub = db.prepare('SELECT * FROM subscriptions WHERE site_id = ?').get(siteId) as any;
  const keys = getEd25519Keys();
  const payload = {
    iss: 'restavo-central' as const,
    instanceId: instanceUid,
    siteId,
    domain: domain || site.domain || '',
    planCode: sub?.plan_code || 'start',
    systemStatus: site?.system_status || 'active',
    enforcementMode: sub?.enforcement_mode || 'orders_disabled',
    addons: JSON.parse(sub?.addons_json || '[]') as string[],
    subscriptionEndsAt: sub?.ends_at || new Date(Date.now() + 30 * 86400_000).toISOString(),
    issuedAt: new Date().toISOString(),
    offlineValidUntil: new Date(Date.now() + 72 * 3600_000).toISOString(),
  };
  const signed = signLicenseLease(payload, keys.privateKeyPem);
  db.prepare('UPDATE site_instances SET last_lease_token = ? WHERE instance_uid = ?').run(signed.token, instanceUid);
  return { ...signed, publicKeyPem: keys.publicKeyPem };
}

apiRouter.post('/admin/sites/:id/enrollment-token', requireAdmin, (req: AuthedRequest, res) => {
  const siteId = Number(req.params.id);
  const site = db.prepare('SELECT * FROM sites WHERE id = ?').get(siteId) as any;
  if (!site) return res.status(404).json({ error: 'Сайт не найден' });

  // Revoke any previous unused tokens for this site
  db.prepare("UPDATE instance_tokens SET revoked_at = datetime('now') WHERE site_id = ? AND used_at IS NULL AND revoked_at IS NULL").run(siteId);

  const rawToken = `rst_enroll_${generateSecureToken(20)}`;
  const tokenHash = sha256(rawToken);
  const expiresAt = new Date(Date.now() + 24 * 3600_000).toISOString();
  db.prepare('INSERT INTO instance_tokens (site_id, token_hash, token_prefix, expires_at) VALUES (?, ?, ?, ?)').run(
    siteId,
    tokenHash,
    rawToken.slice(0, 18),
    expiresAt
  );
  logAudit(req.user!.id, req.user!.email, 'enrollment_token_issued', 'site', String(siteId));
  res.json({
    token: rawToken,
    expiresAt,
    publicKeyPem: getEd25519Keys().publicKeyPem,
  });
});

// Called by independent Rice-Roll Node.js/Next.js server upon first deployment or server migration
apiRouter.post('/instances/register', (req, res) => {
  const parsed = z.object({
    enrollmentToken: z.string().min(10),
    domain: z.string().min(3).max(200),
    adminUrl: z.string().max(250).default(''),
    appVersion: z.string().max(40).default('1.4.2'),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Некорректные параметры регистрации экземпляра' });

  const tokenHash = sha256(parsed.data.enrollmentToken.trim());
  const tok = db.prepare('SELECT * FROM instance_tokens WHERE token_hash = ?').get(tokenHash) as any;
  if (!tok || tok.used_at || tok.revoked_at || new Date(tok.expires_at).getTime() < Date.now()) {
    return res.status(401).json({ error: 'Одноразовый токен недействителен, истёк или уже использован' });
  }

  const instanceUid = `inst_${tok.site_id}_${generateSecureToken(4)}`;
  const instanceSecret = `rst_sec_${generateSecureToken(24)}`;
  const secretHash = sha256(instanceSecret);
  const cleanDomain = parsed.data.domain.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  const cleanAdminUrl = parsed.data.adminUrl ? sanitizeLinkUrl(parsed.data.adminUrl) : `https://${cleanDomain}/admin`;

  db.transaction(() => {
    db.prepare("UPDATE instance_tokens SET used_at = datetime('now') WHERE id = ?").run(tok.id);
    db.prepare(`
      INSERT INTO site_instances (instance_uid, site_id, secret_hash, domain, admin_url, app_version, connectivity_status, last_heartbeat_at)
      VALUES (?, ?, ?, ?, ?, ?, 'online', datetime('now'))
      ON CONFLICT(site_id) DO UPDATE SET
        instance_uid = excluded.instance_uid,
        secret_hash = excluded.secret_hash,
        domain = excluded.domain,
        admin_url = excluded.admin_url,
        app_version = excluded.app_version,
        connectivity_status = 'online',
        last_heartbeat_at = datetime('now')
    `).run(instanceUid, tok.site_id, secretHash, cleanDomain, cleanAdminUrl, parsed.data.appVersion);

    db.prepare('UPDATE sites SET domain = ?, admin_url = ? WHERE id = ?').run(cleanDomain, cleanAdminUrl, tok.site_id);
  })();

  const lease = issueFreshLeaseForSite(tok.site_id, instanceUid, cleanDomain);
  logAudit(null, `instance:${instanceUid}`, 'instance_registered', 'site', String(tok.site_id), { domain: cleanDomain, version: parsed.data.appVersion });
  res.json({
    instanceUid,
    instanceSecret,
    licenseLease: lease.token,
    leasePayload: lease.payload,
    publicKeyPem: lease.publicKeyPem,
  });
});

apiRouter.post('/instances/heartbeat', (req, res) => {
  const parsed = z.object({
    instanceUid: z.string(),
    instanceSecret: z.string(),
    appVersion: z.string().max(40).optional(),
    cpuPercent: z.number().min(0).max(100).optional(),
    ramPercent: z.number().min(0).max(100).optional(),
    diskFreeGb: z.number().min(0).max(100000).optional(),
    sslValidDays: z.number().int().min(0).max(1000).optional(),
    backupStatus: z.enum(['ok', 'warning', 'failed']).optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Неверные данные heartbeat' });

  const inst = db.prepare('SELECT * FROM site_instances WHERE instance_uid = ?').get(parsed.data.instanceUid) as any;
  if (!inst || !timingSafeCompare(sha256(parsed.data.instanceSecret), inst.secret_hash)) {
    return res.status(401).json({ error: 'Авторизация экземпляра отклонена' });
  }
  db.prepare(`
    UPDATE site_instances SET
      app_version = COALESCE(?, app_version),
      cpu_percent = COALESCE(?, cpu_percent),
      ram_percent = COALESCE(?, ram_percent),
      disk_free_gb = COALESCE(?, disk_free_gb),
      ssl_valid_days = COALESCE(?, ssl_valid_days),
      backup_status = COALESCE(?, backup_status),
      connectivity_status = 'online',
      last_heartbeat_at = datetime('now')
    WHERE id = ?
  `).run(
    parsed.data.appVersion ?? null,
    parsed.data.cpuPercent ?? null,
    parsed.data.ramPercent ?? null,
    parsed.data.diskFreeGb ?? null,
    parsed.data.sslValidDays ?? null,
    parsed.data.backupStatus ?? null,
    inst.id
  );
  const lease = issueFreshLeaseForSite(inst.site_id, inst.instance_uid, inst.domain);
  res.json({ ok: true, licenseLease: lease.token, leasePayload: lease.payload });
});

apiRouter.post('/instances/verify-lease', (req, res) => {
  const token = String(req.body?.token || '');
  const keys = getEd25519Keys();
  const result = verifyLicenseLease(token, keys.publicKeyPem);
  res.json({ ...result, publicKeyPem: keys.publicKeyPem });
});

apiRouter.post('/admin/instances/:id/probe', requireAdmin, async (req: AuthedRequest, res) => {
  const inst = db.prepare('SELECT * FROM site_instances WHERE id = ?').get(Number(req.params.id)) as any;
  if (!inst) return res.status(404).json({ error: 'Экземпляр не найден' });
  const targetUrl = inst.domain.startsWith('http') ? inst.domain : `https://${inst.domain}`;
  const checked = validateExternalHttpUrl(targetUrl);
  if (!checked.ok || !checked.normalized) {
    return res.status(400).json({ error: checked.error || 'Недопустимый домен для проверки' });
  }
  const started = Date.now();
  let status: 'online' | 'offline' = 'online';
  let httpCode = 0;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const resp = await fetch(checked.normalized, { method: 'HEAD', signal: controller.signal, redirect: 'manual' });
    clearTimeout(timer);
    httpCode = resp.status;
    status = resp.status < 500 ? 'online' : 'offline';
  } catch {
    status = 'offline';
  }
  const elapsed = Date.now() - started;
  db.prepare("UPDATE site_instances SET response_time_ms = ?, last_probe_at = datetime('now') WHERE id = ?").run(elapsed, inst.id);
  res.json({ ok: true, status, httpCode, responseTimeMs: elapsed, checkedUrl: checked.normalized });
});

// ============================================================
// 6. SUPPORT TICKETS (ISOLATED FOR CLIENTS, FULL FOR ADMIN)
// ============================================================

apiRouter.get('/tickets', requireAuth, (req: AuthedRequest, res) => {
  const isAdmin = ['admin', 'super_admin', 'manager'].includes(req.user!.role);
  const rows = isAdmin
    ? db.prepare(`
        SELECT t.*, u.email as user_email, u.first_name, u.last_name, s.name as site_name
        FROM support_tickets t
        JOIN users u ON u.id = t.user_id
        LEFT JOIN sites s ON s.id = t.site_id
        ORDER BY t.updated_at DESC
      `).all()
    : db.prepare(`
        SELECT t.*, s.name as site_name
        FROM support_tickets t
        LEFT JOIN sites s ON s.id = t.site_id
        WHERE t.user_id = ?
        ORDER BY t.updated_at DESC
      `).all(req.user!.id);
  res.json({ tickets: rows });
});

apiRouter.get('/tickets/:id/messages', requireAuth, (req: AuthedRequest, res) => {
  const tid = Number(req.params.id);
  const ticket = db.prepare('SELECT * FROM support_tickets WHERE id = ?').get(tid) as any;
  if (!ticket) return res.status(404).json({ error: 'Обращение не найдено' });
  const isAdmin = ['admin', 'super_admin', 'manager'].includes(req.user!.role);
  if (!isAdmin && ticket.user_id !== req.user!.id) {
    return res.status(403).json({ error: 'Нет доступа к обращению' });
  }
  const messages = isAdmin
    ? db.prepare('SELECT m.*, u.first_name, u.last_name, u.email FROM ticket_messages m JOIN users u ON u.id = m.sender_id WHERE m.ticket_id = ? ORDER BY m.created_at ASC').all(tid)
    : db.prepare('SELECT m.*, u.first_name, u.last_name FROM ticket_messages m JOIN users u ON u.id = m.sender_id WHERE m.ticket_id = ? AND m.is_internal = 0 ORDER BY m.created_at ASC').all(tid);
  res.json({ ticket, messages });
});

apiRouter.post('/tickets', requireAuth, (req: AuthedRequest, res) => {
  const parsed = z.object({
    siteId: z.number().int().nullable().optional(),
    subject: z.string().min(3, 'Укажите тему обращения').max(180),
    category: z.enum(['technical', 'billing', 'onboarding', 'addon', 'design']).default('technical'),
    priority: z.enum(['low', 'normal', 'high', 'critical']).default('normal'),
    message: z.string().min(3, 'Опишите вопрос').max(4000),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });

  if (parsed.data.siteId) {
    const owns = db.prepare('SELECT id FROM sites WHERE id = ? AND user_id = ?').get(parsed.data.siteId, req.user!.id);
    if (!owns) return res.status(403).json({ error: 'Указанный сайт не принадлежит аккаунту' });
  }
  const ticketId = Number(
    db.prepare('INSERT INTO support_tickets (user_id, site_id, subject, category, priority) VALUES (?, ?, ?, ?, ?)')
      .run(req.user!.id, parsed.data.siteId ?? null, parsed.data.subject.trim(), parsed.data.category, parsed.data.priority).lastInsertRowid
  );
  db.prepare('INSERT INTO ticket_messages (ticket_id, sender_id, sender_role, body, is_internal) VALUES (?, ?, ?, ?, 0)')
    .run(ticketId, req.user!.id, req.user!.role, parsed.data.message.trim());
  res.json({ ok: true, id: ticketId });
});

apiRouter.post('/tickets/:id/messages', requireAuth, (req: AuthedRequest, res) => {
  const tid = Number(req.params.id);
  const ticket = db.prepare('SELECT * FROM support_tickets WHERE id = ?').get(tid) as any;
  if (!ticket) return res.status(404).json({ error: 'Обращение не найдено' });
  const isAdmin = ['admin', 'super_admin', 'manager'].includes(req.user!.role);
  if (!isAdmin && ticket.user_id !== req.user!.id) {
    return res.status(403).json({ error: 'Нет доступа' });
  }
  const parsed = z.object({
    body: z.string().min(1).max(4000),
    isInternal: z.boolean().default(false),
    status: z.enum(['open', 'in_progress', 'waiting_client', 'resolved', 'closed']).optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Введите текст сообщения' });

  const internalFlag = isAdmin && parsed.data.isInternal ? 1 : 0;
  db.prepare('INSERT INTO ticket_messages (ticket_id, sender_id, sender_role, body, is_internal) VALUES (?, ?, ?, ?, ?)')
    .run(tid, req.user!.id, req.user!.role, parsed.data.body.trim(), internalFlag);
  db.prepare("UPDATE support_tickets SET status = COALESCE(?, status), updated_at = datetime('now') WHERE id = ?")
    .run(parsed.data.status ?? (isAdmin ? 'waiting_client' : 'open'), tid);

  if (isAdmin && !internalFlag) {
    db.prepare(`INSERT INTO notifications (user_id, event_code, channel, title, body) VALUES (?, 'support_reply', 'in_app', ?, ?)`).run(
      ticket.user_id,
      `Ответ по обращению #${tid}`,
      parsed.data.body.trim().slice(0, 180)
    );
  }
  res.json({ ok: true });
});

// ============================================================
// 7. ADMIN CONSOLE — ANALYTICS, CLIENTS, SITES, BILLING, CRM, CMS, THEMES, NOTIFICATIONS
// ============================================================

apiRouter.get('/admin/overview', requireAdmin, (_req, res) => {
  // 100% SQL-calculated real financial & operational metrics
  const revRow = db.prepare("SELECT COALESCE(SUM(amount - refunded_amount), 0) as total_revenue, COALESCE(SUM(provider_fee), 0) as total_fees, COALESCE(SUM(refunded_amount), 0) as total_refunds FROM payments WHERE status IN ('succeeded', 'partially_refunded')").get() as any;
  const unpaidRow = db.prepare("SELECT COALESCE(SUM(amount), 0) as unpaid_amount, COUNT(*) as unpaid_count FROM payments WHERE status = 'pending'").get() as any;

  const financeSummary = db.prepare(`
    SELECT
      COALESCE(SUM(CASE WHEN type = 'expense' AND is_recurring = 1 THEN amount ELSE 0 END), 0) as recurring_expenses,
      COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as total_expenses,
      COALESCE(SUM(CASE WHEN type = 'income' AND is_recurring = 1 THEN amount ELSE 0 END), 0) as recurring_income,
      COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) as total_manual_income
    FROM finance_entries
  `).get() as any;

  const activeSubs = db.prepare("SELECT * FROM subscriptions WHERE status IN ('active', 'trial')").all() as any[];
  const graceSubs = db.prepare("SELECT * FROM subscriptions WHERE status = 'grace_period'").all() as any[];
  const suspendedSubs = db.prepare("SELECT * FROM subscriptions WHERE status IN ('suspended', 'archived')").all() as any[];
  const allAddons = db.prepare("SELECT code, price FROM addons WHERE billing_type = 'recurring'").all() as Array<{ code: string; price: number }>;
  const addonPriceMap = new Map(allAddons.map((a) => [a.code, a.price]));

  let mrr = 0;
  let addonsMrr = 0;
  for (const s of activeSubs) {
    const base = s.personal_price ?? s.monthly_price;
    mrr += base;
    for (const ac of JSON.parse(s.addons_json || '[]') as string[]) {
      const ap = addonPriceMap.get(ac) || 0;
      addonsMrr += ap;
      mrr += ap;
    }
  }
  const arr = mrr * 12;
  const customerCount = (db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'customer'").get() as { c: number }).c;
  const arpu = customerCount > 0 ? Math.round(mrr / customerCount) : 0;
  const monthlyExpenses = financeSummary.recurring_expenses || 0;
  const netMonthlyProfit = mrr + (financeSummary.recurring_income || 0) - monthlyExpenses;
  const churnRate = activeSubs.length + suspendedSubs.length > 0
    ? Number(((suspendedSubs.length / (activeSubs.length + suspendedSubs.length)) * 100).toFixed(1))
    : 0;

  const sites = db.prepare(`
    SELECT s.*, u.email as owner_email, u.first_name, u.last_name, u.phone, u.telegram_username, u.company_name,
           sub.id as subscription_id, sub.plan_code, sub.status as sub_status, sub.start_mode, sub.monthly_price, sub.personal_price,
           sub.custom_title, sub.custom_terms,
           sub.grace_days, sub.enforcement_mode, sub.addons_json, sub.starts_at, sub.ends_at,
           of.status as onboarding_status, of.data_json as onboarding_data_json, of.admin_request_note,
           si.id as instance_id, si.instance_uid, si.app_version, si.available_version, si.connectivity_status,
           si.response_time_ms, si.ssl_valid_days, si.cpu_percent, si.ram_percent, si.disk_free_gb,
           si.backup_status, si.last_heartbeat_at, si.last_probe_at, si.last_lease_token, si.vps_renewal_date, si.domain_expires_at,
           (SELECT COALESCE(SUM(fe.amount), 0) FROM finance_entries fe WHERE fe.site_id = s.id AND fe.type = 'expense') as site_monthly_cost
    FROM sites s
    JOIN users u ON u.id = s.user_id
    LEFT JOIN subscriptions sub ON sub.site_id = s.id
    LEFT JOIN onboarding_forms of ON of.site_id = s.id
    LEFT JOIN site_instances si ON si.site_id = s.id
    ORDER BY s.created_at DESC
  `).all().map((row: any) => ({
    ...row,
    addons: JSON.parse(row.addons_json || '[]'),
    onboarding_data: JSON.parse(row.onboarding_data_json || '{}'),
  }));

  const users = db.prepare(`
    SELECT u.id, u.email, u.role, u.first_name, u.last_name, u.phone, u.telegram_username, u.company_name, u.client_type, u.created_at,
           (SELECT COUNT(*) FROM sites s WHERE s.user_id = u.id) as sites_count,
           (SELECT COUNT(*) FROM payments p WHERE p.user_id = u.id AND p.status = 'pending') as pending_payments_count,
           (SELECT COALESCE(SUM(p.amount - p.refunded_amount), 0) FROM payments p WHERE p.user_id = u.id AND p.status IN ('succeeded', 'partially_refunded')) as total_paid
    FROM users u
    ORDER BY u.created_at DESC
  `).all();

  const clients = users.filter((u: any) => u.role === 'customer');

  const products = db.prepare('SELECT * FROM products ORDER BY sort_order ASC, id ASC').all().map((p: any) => ({
    ...p,
    features: (() => { try { return JSON.parse(p.features_json || '[]'); } catch { return []; } })(),
  }));

  const plans = db.prepare('SELECT * FROM plans ORDER BY sort_order ASC, id ASC').all().map((pl: any) => ({
    ...pl,
    period_discounts: JSON.parse(pl.period_discounts_json || '{}'),
    features: JSON.parse(pl.features_json || '[]'),
    limits: JSON.parse(pl.limits_json || '{}'),
    is_visible: Boolean(pl.is_visible),
    is_purchasable: Boolean(pl.is_purchasable),
  }));

  const payments = db.prepare(`
    SELECT p.*, o.order_number, o.order_type, o.plan_code, o.period_months, u.email as owner_email, u.first_name, u.last_name, s.name as site_name
    FROM payments p
    JOIN orders o ON o.id = p.order_id
    JOIN users u ON u.id = p.user_id
    LEFT JOIN sites s ON s.id = o.site_id
    ORDER BY p.created_at DESC
  `).all();

  const expenses = db.prepare(`
    SELECT ce.*, s.name as site_name
    FROM client_expenses ce
    LEFT JOIN sites s ON s.id = ce.site_id
    ORDER BY ce.created_at DESC
  `).all();

  const financeCategories = db.prepare('SELECT * FROM finance_categories ORDER BY type ASC, is_system DESC, name ASC').all().map((c: any) => ({
    ...c,
    kind: c.type,
    is_default: Boolean(c.is_system),
  }));

  const financeEntries = db.prepare(`
    SELECT fe.*, s.name as site_name, fc.color as category_color
    FROM finance_entries fe
    LEFT JOIN sites s ON s.id = fe.site_id
    LEFT JOIN finance_categories fc ON fc.id = fe.category_id
    ORDER BY fe.entry_date DESC, fe.id DESC
  `).all().map((e: any) => ({
    ...e,
    entry_type: e.type,
    is_recurring: Boolean(e.is_recurring),
  }));

  const integrations = db.prepare('SELECT * FROM integrations ORDER BY category ASC, is_builtin DESC, id ASC').all().map(maskIntegrationRow);

  const broadcasts = db.prepare('SELECT * FROM broadcast_campaigns ORDER BY id DESC LIMIT 40').all().map((b: any) => ({
    ...b,
    subject: b.subject || b.title,
    status: b.status || 'sent',
    created_by: b.created_by || b.created_by_email || 'admin',
    channels: (() => { try { return JSON.parse(b.channels_json || '[]'); } catch { return []; } })(),
    segment: (() => { try { return JSON.parse(b.segment_json || '{}'); } catch { return {}; } })(),
  }));

  const leads = db.prepare('SELECT * FROM crm_leads ORDER BY created_at DESC').all().map((l: any) => ({
    ...l,
    utm: JSON.parse(l.utm_json || '{}'),
  }));

  const templates = db.prepare('SELECT * FROM notification_templates ORDER BY id ASC').all().map((t: any) => ({
    ...t,
    title: t.name,
    is_enabled: Boolean(t.is_enabled),
    channels: JSON.parse(t.channels_json),
    buttons: JSON.parse(t.buttons_json),
    schedule_days: JSON.parse(t.schedule_days_json),
    allowed_variables: JSON.parse(t.allowed_variables_json),
    admin_contact_fields: JSON.parse(t.admin_contact_fields_json),
  }));

  const promocodes = db.prepare('SELECT * FROM promocodes ORDER BY id DESC').all();
  const cmsRevisions = db.prepare('SELECT id, note, created_at FROM cms_revisions ORDER BY id DESC LIMIT 15').all();
  const themeHistory = db.prepare('SELECT id, label, created_at FROM theme_history ORDER BY id DESC LIMIT 15').all();
  const auditLogs = db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 120').all();
  const errorLogs = db.prepare('SELECT * FROM error_logs ORDER BY id DESC LIMIT 120').all().map((e: any) => ({
    ...e,
    context: (() => {
      try {
        return JSON.parse(e.context_json || '{}');
      } catch {
        return {};
      }
    })(),
  }));

  const unifiedLogs = [
    ...errorLogs.map((e: any) => ({
      uid: `err-${e.id}`,
      kind: 'error' as const,
      id: e.id,
      level: e.level || 'error',
      source: e.source || 'backend',
      title: e.message || 'Ошибка системы',
      method: e.method || '',
      path: e.path || '',
      status_code: e.status_code || 0,
      actor_email: e.user_email || 'anonymous',
      ip_address: e.ip_address || '',
      entity_type: '',
      entity_id: '',
      stack_trace: e.stack_trace || '',
      context: e.context || {},
      created_at: e.created_at,
    })),
    ...auditLogs.map((a: any) => {
      let details: Record<string, any> = {};
      try { details = JSON.parse(a.details_json || '{}'); } catch {}
      return {
        uid: `aud-${a.id}`,
        kind: 'audit' as const,
        id: a.id,
        level: 'info' as const,
        source: 'audit',
        title: a.action,
        method: 'AUDIT',
        path: a.entity_type ? `${a.entity_type}${a.entity_id ? ` #${a.entity_id}` : ''}` : '',
        status_code: 200,
        actor_email: a.actor_email || 'system',
        ip_address: '',
        entity_type: a.entity_type || '',
        entity_id: a.entity_id || '',
        stack_trace: '',
        context: details,
        created_at: a.created_at,
      };
    }),
  ]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 200);

  const allSettingsRows = db.prepare('SELECT key, value_json, is_public FROM platform_settings').all() as Array<{ key: string; value_json: string; is_public: number }>;
  const settings: Record<string, any> = {};
  for (const r of allSettingsRows) settings[r.key] = JSON.parse(r.value_json);

  res.json({
    metrics: {
      totalRevenue: revRow.total_revenue,
      totalFees: revRow.total_fees,
      totalRefunds: revRow.total_refunds,
      unpaidAmount: unpaidRow.unpaid_amount,
      unpaidCount: unpaidRow.unpaid_count,
      monthlyExpenses,
      totalExpenses: financeSummary.total_expenses || 0,
      totalManualIncome: financeSummary.total_manual_income || 0,
      recurringIncome: financeSummary.recurring_income || 0,
      mrr,
      addonsMrr,
      arr,
      arpu,
      netMonthlyProfit,
      churnRate,
      activeSubscriptions: activeSubs.length,
      graceSubscriptions: graceSubs.length,
      suspendedSubscriptions: suspendedSubs.length,
      totalClients: customerCount,
      openTickets: (db.prepare("SELECT COUNT(*) as c FROM support_tickets WHERE status NOT IN ('resolved', 'closed')").get() as { c: number }).c,
      newLeads: (db.prepare("SELECT COUNT(*) as c FROM crm_leads WHERE status IN ('new', 'payment_promised')").get() as { c: number }).c,
    },
    sites,
    users,
    clients,
    products,
    plans,
    payments,
    expenses,
    financeCategories,
    financeEntries,
    integrations,
    broadcasts,
    leads,
    templates,
    promocodes,
    cmsRevisions,
    themeHistory,
    auditLogs,
    errorLogs,
    unifiedLogs,
    settings,
    publicKeyPem: getEd25519Keys().publicKeyPem,
  });
});

// Admin creates a new user account (customer, manager, admin, super_admin)
apiRouter.post('/admin/users', requireAdmin, (req: AuthedRequest, res) => {
  const parsed = z.object({
    email: z.string().email('Укажите корректный email'),
    password: z.string().min(6, 'Пароль должен быть не менее 6 символов').max(100).optional().or(z.literal('')),
    role: z.enum(['customer', 'manager', 'admin', 'super_admin']).default('customer'),
    first_name: z.string().min(1, 'Укажите имя').max(80),
    last_name: z.string().max(80).default(''),
    phone: z.string().max(40).default(''),
    telegram_username: z.string().max(64).default(''),
    company_name: z.string().max(120).default(''),
    client_type: z.enum(['ip', 'ooo', 'individual']).default('ip'),
  }).safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Неверные данные пользователя' });
  }

  // Role escalation guard: only super_admin can create admin or super_admin
  const targetRole = parsed.data.role;
  if ((targetRole === 'super_admin' || targetRole === 'admin') && req.user!.role !== 'super_admin') {
    return res.status(403).json({ error: 'Только суперадминистратор может назначать роли admin и super_admin' });
  }

  const normalizedEmail = parsed.data.email.trim().toLowerCase();
  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  if (exists) {
    return res.status(409).json({ error: 'Пользователь с таким email уже существует' });
  }

  const rawPassword = parsed.data.password && parsed.data.password.trim().length >= 6
    ? parsed.data.password.trim()
    : `Rst-${generateSecureToken(5)}`;
  const passwordHash = hashPassword(rawPassword);

  const userId = Number(
    db.prepare(`
      INSERT INTO users (email, password_hash, role, first_name, last_name, phone, telegram_username, company_name, client_type)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      normalizedEmail,
      passwordHash,
      targetRole,
      parsed.data.first_name.trim(),
      parsed.data.last_name.trim(),
      parsed.data.phone.trim(),
      parsed.data.telegram_username.trim(),
      parsed.data.company_name.trim(),
      parsed.data.client_type
    ).lastInsertRowid
  );

  logAudit(req.user!.id, req.user!.email, 'admin_user_created', 'user', String(userId), {
    email: normalizedEmail,
    role: targetRole,
    company_name: parsed.data.company_name.trim(),
  });

  const created = db.prepare(
    'SELECT id, email, role, first_name, last_name, phone, telegram_username, company_name, client_type, created_at FROM users WHERE id = ?'
  ).get(userId);

  res.status(201).json({
    ok: true,
    user: created,
    issuedPassword: rawPassword,
  });
});

// Admin updates user role / profile / optional password reset
apiRouter.patch('/admin/users/:id', requireAdmin, (req: AuthedRequest, res) => {
  const targetId = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId) as any;
  if (!existing) {
    return res.status(404).json({ error: 'Пользователь не найден' });
  }

  const parsed = z.object({
    role: z.enum(['customer', 'manager', 'admin', 'super_admin']).optional(),
    first_name: z.string().min(1).max(80).optional(),
    last_name: z.string().max(80).optional(),
    phone: z.string().max(40).optional(),
    telegram_username: z.string().max(64).optional(),
    company_name: z.string().max(120).optional(),
    newPassword: z.string().min(6, 'Новый пароль минимум 6 символов').max(100).optional().or(z.literal('')),
  }).safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Некорректные данные' });
  }

  if (parsed.data.role && parsed.data.role !== existing.role) {
    if (req.user!.id === targetId) {
      return res.status(400).json({ error: 'Нельзя изменить собственную роль' });
    }
    if ((parsed.data.role === 'super_admin' || parsed.data.role === 'admin' || existing.role === 'super_admin') && req.user!.role !== 'super_admin') {
      return res.status(403).json({ error: 'Только суперадминистратор может менять административные роли' });
    }
  }

  const nextPasswordHash = parsed.data.newPassword && parsed.data.newPassword.trim().length >= 6
    ? hashPassword(parsed.data.newPassword.trim())
    : existing.password_hash;

  db.prepare(`
    UPDATE users
    SET role = ?, first_name = ?, last_name = ?, phone = ?, telegram_username = ?, company_name = ?, password_hash = ?
    WHERE id = ?
  `).run(
    parsed.data.role ?? existing.role,
    parsed.data.first_name?.trim() ?? existing.first_name,
    parsed.data.last_name?.trim() ?? existing.last_name,
    parsed.data.phone?.trim() ?? existing.phone,
    parsed.data.telegram_username?.trim() ?? existing.telegram_username,
    parsed.data.company_name?.trim() ?? existing.company_name,
    nextPasswordHash,
    targetId
  );

  logAudit(req.user!.id, req.user!.email, 'admin_user_updated', 'user', String(targetId), {
    email: existing.email,
    role: parsed.data.role ?? existing.role,
    passwordReset: Boolean(parsed.data.newPassword && parsed.data.newPassword.trim().length >= 6),
  });

  res.json({ ok: true });
});

// Admin creates & assigns a custom or standard subscription (with personal price/terms & ready invoice) to a user
apiRouter.post('/admin/users/:id/assign-subscription', requireAdmin, (req: AuthedRequest, res) => {
  const userId = Number(req.params.id);
  const targetUser = db.prepare('SELECT id, email, first_name, last_name FROM users WHERE id = ?').get(userId) as any;
  if (!targetUser) {
    return res.status(404).json({ error: 'Пользователь не найден' });
  }

  const parsed = z.object({
    siteName: z.string().min(2, 'Укажите название заведения / проекта').max(120),
    venueType: z.string().max(80).default('Ресторан доставки'),
    domain: z.string().max(120).default(''),
    planCode: z.string().min(1).default('custom'),
    customTitle: z.string().max(120).default(''),
    customTerms: z.string().max(1000).default(''),
    monthlyPrice: z.number().int().min(0).max(5000000),
    setupFee: z.number().int().min(0).max(5000000).default(0),
    periodMonths: z.number().int().min(1).max(36).default(1),
    includeMini: z.boolean().default(false),
    provider: z.string().min(2).max(60).default('yookassa'),
    initialStatus: z.enum(['pending', 'active']).default('pending'),
  }).safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Некорректные параметры подписки' });
  }

  const d = parsed.data;
  const planRow = d.planCode !== 'custom'
    ? (db.prepare('SELECT * FROM plans WHERE code = ?').get(d.planCode) as any)
    : null;
  const effectiveTitle = d.customTitle.trim() || planRow?.name || 'Персональная подписка';
  const addonsList = d.includeMini ? ['restavo_mini'] : [];
  const totalAmount = d.monthlyPrice * d.periodMonths + d.setupFee;

  try {
    const billingSettings = getSetting<any>('billing', { defaultStartMode: 'on_publish', defaultGraceDays: 5, defaultEnforcementMode: 'orders_disabled' });
    const providerCfg = getPaymentProviderConfig(d.provider);
    const providerFee = Math.round((totalAmount * (providerCfg?.feePercent || 0)) / 100);

    const tx = db.transaction(() => {
      const isPaidNow = d.initialStatus === 'active';
      const siteId = Number(
        db.prepare(`
          INSERT INTO sites (user_id, name, venue_type, domain, stage_code, system_status)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(
          userId,
          d.siteName.trim(),
          d.venueType.trim() || 'Ресторан доставки',
          d.domain.trim(),
          isPaidNow ? 'awaiting_onboarding' : 'awaiting_payment',
          isPaidNow ? 'active' : 'pending_payment'
        ).lastInsertRowid
      );

      db.prepare('INSERT INTO onboarding_forms (site_id, status, data_json) VALUES (?, ?, ?)').run(
        siteId,
        'draft',
        JSON.stringify({ venue_name: d.siteName.trim(), venue_type: d.venueType.trim(), domain: d.domain.trim() })
      );

      db.prepare('INSERT INTO site_stage_history (site_id, stage_code, comment, changed_by) VALUES (?, ?, ?, ?)').run(
        siteId,
        isPaidNow ? 'paid' : 'awaiting_payment',
        isPaidNow
          ? `Менеджер назначил и активировал подписку «${effectiveTitle}» (${d.monthlyPrice.toLocaleString('ru-RU')} ₽/мес).`
          : `Менеджер подготовил персональную подписку «${effectiveTitle}» (${d.monthlyPrice.toLocaleString('ru-RU')} ₽/мес). Ожидается оплата в кабинете.`,
        req.user!.id
      );

      const endsAt = new Date(Date.now() + d.periodMonths * 30 * 86400_000).toISOString();
      const subId = Number(
        db.prepare(`
          INSERT INTO subscriptions (
            site_id, user_id, plan_code, status, start_mode, period_months,
            monthly_price, personal_price, custom_title, custom_terms,
            grace_days, enforcement_mode, addons_json, starts_at, ends_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          siteId,
          userId,
          planRow ? planRow.code : 'custom',
          isPaidNow ? 'active' : 'pending',
          billingSettings.defaultStartMode || 'on_publish',
          d.periodMonths,
          planRow ? planRow.monthly_price : d.monthlyPrice,
          d.monthlyPrice,
          effectiveTitle,
          d.customTerms.trim(),
          billingSettings.defaultGraceDays ?? 5,
          billingSettings.defaultEnforcementMode || 'orders_disabled',
          JSON.stringify(addonsList),
          isPaidNow ? new Date().toISOString() : null,
          endsAt
        ).lastInsertRowid
      );

      const orderNumber = `PRS-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const orderId = Number(
        db.prepare(`
          INSERT INTO orders (order_number, user_id, site_id, order_type, plan_code, period_months, addons_json, promocode, subtotal, discount_amount, total_amount, currency, status)
          VALUES (?, ?, ?, 'initial', ?, ?, ?, '', ?, 0, ?, 'RUB', ?)
        `).run(
          orderNumber,
          userId,
          siteId,
          planRow ? planRow.code : 'custom',
          d.periodMonths,
          JSON.stringify(addonsList),
          totalAmount,
          totalAmount,
          isPaidNow ? 'paid' : 'pending'
        ).lastInsertRowid
      );

      const idempotencyKey = `assign_${orderNumber}_${Date.now()}`;
      const externalId = `${d.provider}_${generateSecureToken(6)}`;
      const paymentMeta = {
        assignedBy: req.user!.email,
        customTitle: effectiveTitle,
        customTerms: d.customTerms.trim(),
        monthlyPrice: d.monthlyPrice,
        setupFee: d.setupFee,
        periodMonths: d.periodMonths,
        includeMini: d.includeMini,
      };
      const paymentId = Number(
        db.prepare(`
          INSERT INTO payments (order_id, user_id, provider, external_id, idempotency_key, amount, provider_fee, currency, status, metadata_json, confirmed_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, 'RUB', ?, ?, ?)
        `).run(
          orderId,
          userId,
          d.provider,
          externalId,
          idempotencyKey,
          totalAmount,
          providerFee,
          isPaidNow ? 'succeeded' : 'pending',
          JSON.stringify(paymentMeta),
          isPaidNow ? new Date().toISOString() : null
        ).lastInsertRowid
      );

      db.prepare(`
        INSERT INTO notifications (user_id, event_code, channel, title, body)
        VALUES (?, 'personal_subscription_assigned', 'in_app', ?, ?)
      `).run(
        userId,
        isPaidNow ? `Подключена подписка «${effectiveTitle}»` : `Подписка «${effectiveTitle}» готова к оплате`,
        isPaidNow
          ? `Проект «${d.siteName.trim()}» активирован. Перейдите к заполнению анкеты заведения.`
          : `Для проекта «${d.siteName.trim()}» подготовлен персональный счёт ${orderNumber} на сумму ${totalAmount.toLocaleString('ru-RU')} ₽. Нажмите «Оплатить» в личном кабинете.`
      );

      return { siteId, subId, orderId, orderNumber, paymentId, totalAmount };
    });

    const result = tx();
    logAudit(req.user!.id, req.user!.email, 'subscription_assigned_manually', 'subscription', String(result.subId), {
      targetUserEmail: targetUser.email,
      siteName: d.siteName.trim(),
      customTitle: effectiveTitle,
      monthlyPrice: d.monthlyPrice,
      setupFee: d.setupFee,
      periodMonths: d.periodMonths,
      totalAmount: result.totalAmount,
      initialStatus: d.initialStatus,
      orderNumber: result.orderNumber,
    });

    res.status(201).json({ ok: true, ...result });
  } catch (err: any) {
    logErrorEvent({
      level: 'error',
      source: 'backend',
      method: req.method,
      path: req.originalUrl,
      statusCode: 500,
      message: err.message || 'Ошибка назначения персональной подписки',
      stackTrace: err.stack || '',
      context: { userId, siteName: d.siteName },
      userEmail: req.user!.email,
      ipAddress: String(req.ip || req.socket.remoteAddress || '').slice(0, 64),
    });
    res.status(500).json({ error: err.message || 'Не удалось назначить подписку' });
  }
});

// Update site launch stage, demo link, domain, system status or onboarding revision note
apiRouter.patch('/admin/sites/:id', requireAdmin, (req: AuthedRequest, res) => {
  const siteId = Number(req.params.id);
  const site = db.prepare('SELECT * FROM sites WHERE id = ?').get(siteId) as any;
  if (!site) return res.status(404).json({ error: 'Сайт не найден' });

  const parsed = z.object({
    stage_code: z.string().optional(),
    system_status: z.enum(['pending_payment', 'active', 'grace_period', 'restricted', 'suspended', 'maintenance', 'archived']).optional(),
    domain: z.string().max(200).optional(),
    admin_url: z.string().max(250).optional(),
    demo_url: z.string().max(250).optional(),
    estimated_launch_date: z.string().max(30).optional(),
    comment: z.string().max(500).optional(),
    onboarding_revision_note: z.string().max(500).optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Неверные параметры обновления сайта' });

  const d = parsed.data;
  const isPublishingNow = d.stage_code === 'published' && site.stage_code !== 'published';

  db.prepare(`
    UPDATE sites SET
      stage_code = COALESCE(?, stage_code),
      system_status = COALESCE(?, system_status),
      domain = COALESCE(?, domain),
      admin_url = COALESCE(?, admin_url),
      demo_url = COALESCE(?, demo_url),
      estimated_launch_date = COALESCE(?, estimated_launch_date),
      published_at = CASE WHEN ? = 1 AND published_at IS NULL THEN datetime('now') ELSE published_at END
    WHERE id = ?
  `).run(
    d.stage_code ?? null,
    d.system_status ?? null,
    d.domain ?? null,
    d.admin_url ? sanitizeLinkUrl(d.admin_url) : null,
    d.demo_url ? sanitizeLinkUrl(d.demo_url) : null,
    d.estimated_launch_date ?? null,
    isPublishingNow ? 1 : 0,
    siteId
  );

  // If subscription starts on_publish, reset subscription start & end from publication moment
  if (isPublishingNow) {
    const sub = db.prepare("SELECT * FROM subscriptions WHERE site_id = ? AND start_mode = 'on_publish'").get(siteId) as any;
    if (sub) {
      const endsAt = new Date(Date.now() + sub.period_months * 30 * 86400_000).toISOString();
      db.prepare("UPDATE subscriptions SET starts_at = datetime('now'), ends_at = ?, status = 'active' WHERE id = ?").run(endsAt, sub.id);
    }
  }

  if (d.stage_code && d.stage_code !== site.stage_code) {
    const stageRow = db.prepare('SELECT name FROM launch_stages WHERE code = ?').get(d.stage_code) as { name: string } | undefined;
    db.prepare('INSERT INTO site_stage_history (site_id, stage_code, comment, demo_url, changed_by) VALUES (?, ?, ?, ?, ?)').run(
      siteId,
      d.stage_code,
      d.comment || `Этап изменён на «${stageRow?.name || d.stage_code}»`,
      d.demo_url || '',
      req.user!.id
    );
    db.prepare("INSERT INTO notifications (user_id, event_code, channel, title, body) VALUES (?, 'stage_changed', 'in_app', ?, ?)").run(
      site.user_id,
      `Этап сайта «${site.name}»: ${stageRow?.name || d.stage_code}`,
      d.comment || 'Проверьте статус и детали в личном кабинете RESTAVO.'
    );
  }

  if (d.onboarding_revision_note) {
    db.prepare("UPDATE onboarding_forms SET status = 'revision_requested', admin_request_note = ?, updated_at = datetime('now') WHERE site_id = ?")
      .run(d.onboarding_revision_note, siteId);
    db.prepare("INSERT INTO notifications (user_id, event_code, channel, title, body) VALUES (?, 'onboarding_revision', 'in_app', ?, ?)").run(
      site.user_id,
      `Запрос уточнений по анкете «${site.name}»`,
      d.onboarding_revision_note
    );
  }

  logAudit(req.user!.id, req.user!.email, 'site_updated', 'site', String(siteId), d);
  res.json({ ok: true });
});

// Subscription operations (+days, freeze, status, enforcement, personal price, addons)
apiRouter.patch('/admin/subscriptions/:id', requireAdmin, (req: AuthedRequest, res) => {
  const subId = Number(req.params.id);
  const sub = db.prepare('SELECT * FROM subscriptions WHERE id = ?').get(subId) as any;
  if (!sub) return res.status(404).json({ error: 'Подписка не найдена' });

  const parsed = z.object({
    addDays: z.number().int().min(-365).max(365).optional(),
    status: z.enum(['pending', 'trial', 'active', 'grace_period', 'frozen', 'suspended', 'archived']).optional(),
    enforcement_mode: z.enum(['notify_only', 'grace_period', 'owner_banner', 'orders_disabled', 'addon_disabled', 'suspended']).optional(),
    grace_days: z.number().int().min(0).max(60).optional(),
    personal_price: z.number().int().min(0).nullable().optional(),
    addons: z.array(z.string()).optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Неверные параметры подписки' });

  const d = parsed.data;
  let newEndsAt = sub.ends_at;
  if (typeof d.addDays === 'number' && d.addDays !== 0) {
    newEndsAt = new Date(new Date(sub.ends_at).getTime() + d.addDays * 86400_000).toISOString();
  }

  db.prepare(`
    UPDATE subscriptions SET
      ends_at = ?,
      status = COALESCE(?, status),
      enforcement_mode = COALESCE(?, enforcement_mode),
      grace_days = COALESCE(?, grace_days),
      personal_price = CASE WHEN ? = 1 THEN ? ELSE personal_price END,
      addons_json = COALESCE(?, addons_json)
    WHERE id = ?
  `).run(
    newEndsAt,
    d.status ?? null,
    d.enforcement_mode ?? null,
    d.grace_days ?? null,
    d.personal_price !== undefined ? 1 : 0,
    d.personal_price ?? null,
    d.addons ? JSON.stringify(d.addons) : null,
    subId
  );

  // Sync system status on site & refresh Ed25519 lease if instance connected
  if (d.status) {
    const mappedSiteStatus = d.status === 'active' || d.status === 'trial' ? 'active' : d.status === 'grace_period' ? 'grace_period' : d.status === 'suspended' ? 'suspended' : d.status === 'archived' ? 'archived' : 'active';
    db.prepare('UPDATE sites SET system_status = ? WHERE id = ?').run(mappedSiteStatus, sub.site_id);
  }
  const inst = db.prepare('SELECT instance_uid, domain FROM site_instances WHERE site_id = ?').get(sub.site_id) as any;
  if (inst) {
    issueFreshLeaseForSite(sub.site_id, inst.instance_uid, inst.domain);
  }

  logAudit(req.user!.id, req.user!.email, 'subscription_updated', 'subscription', String(subId), d);
  res.json({ ok: true, ends_at: newEndsAt });
});

// Admin manual payment confirm or refund
apiRouter.post('/admin/payments/:id/action', requireAdmin, (req: AuthedRequest, res) => {
  const paymentId = Number(req.params.id);
  const parsed = z.object({
    action: z.enum(['confirm', 'refund']),
    refundAmount: z.number().int().positive().optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Некорректное действие' });

  if (parsed.data.action === 'confirm') {
    const out = settlePaymentTransaction(paymentId, req.user!.id, req.user!.email, 'admin_manual');
    return res.json(out);
  }

  const payment = db.prepare('SELECT * FROM payments WHERE id = ?').get(paymentId) as any;
  if (!payment || payment.status !== 'succeeded') {
    return res.status(400).json({ error: 'Возврат возможен только для подтверждённого платежа' });
  }
  const amount = Math.min(payment.amount - payment.refunded_amount, parsed.data.refundAmount || payment.amount);
  const nextRefunded = payment.refunded_amount + amount;
  const nextStatus = nextRefunded >= payment.amount ? 'refunded' : 'partially_refunded';
  db.prepare('UPDATE payments SET refunded_amount = ?, status = ? WHERE id = ?').run(nextRefunded, nextStatus, paymentId);
  logAudit(req.user!.id, req.user!.email, 'payment_refunded', 'payment', String(paymentId), { amount, nextStatus });
  res.json({ ok: true, status: nextStatus, refunded_amount: nextRefunded });
});

// Client Expenses CRUD (for real P&L)
apiRouter.post('/admin/expenses', requireAdmin, (req: AuthedRequest, res) => {
  const parsed = z.object({
    siteId: z.number().int().nullable().optional(),
    category: z.enum(['vps', 'domain', 'service', 'support']),
    title: z.string().min(2).max(160),
    monthlyCost: z.number().int().min(0),
    renewalDate: z.string().max(30).default(''),
    notes: z.string().max(400).default(''),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Проверьте данные расхода' });
  const info = db.prepare('INSERT INTO client_expenses (site_id, category, title, monthly_cost, renewal_date, notes) VALUES (?, ?, ?, ?, ?, ?)')
    .run(parsed.data.siteId ?? null, parsed.data.category, parsed.data.title.trim(), parsed.data.monthlyCost, parsed.data.renewalDate, parsed.data.notes);
  logAudit(req.user!.id, req.user!.email, 'expense_created', 'expense', String(info.lastInsertRowid), parsed.data);
  res.json({ ok: true, id: Number(info.lastInsertRowid) });
});

apiRouter.delete('/admin/expenses/:id', requireAdmin, (req: AuthedRequest, res) => {
  db.prepare('DELETE FROM client_expenses WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// Products full CRUD (name, subtitle, description, status, features)
apiRouter.post('/admin/products', requireAdmin, (req: AuthedRequest, res) => {
  const parsed = z.object({
    code: z.string().min(2).max(50).regex(/^[a-z0-9_-]+$/i, 'Код: латиница, цифры, _ или -'),
    name: z.string().min(2, 'Укажите название продукта').max(120),
    subtitle: z.string().max(160).default(''),
    description: z.string().max(1000).default(''),
    status: z.enum(['active', 'in_development', 'hidden', 'sale_disabled']).default('active'),
    features: z.array(z.string().min(1)).default([]),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Неверные данные продукта' });
  const d = parsed.data;
  const normCode = d.code.trim().toLowerCase();
  const maxOrder = (db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM products').get() as { m: number }).m;
  try {
    db.prepare(`
      INSERT INTO products (code, name, subtitle, description, status, features_json, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(normCode, d.name.trim(), d.subtitle.trim(), d.description.trim(), d.status, JSON.stringify(d.features), maxOrder + 1);
    logAudit(req.user!.id, req.user!.email, 'product_created', 'product', normCode, { name: d.name.trim(), status: d.status });
    res.status(201).json({ ok: true, code: normCode });
  } catch {
    res.status(409).json({ error: `Продукт с кодом «${normCode}» уже существует` });
  }
});

apiRouter.patch('/admin/products/:code', requireAdmin, (req: AuthedRequest, res) => {
  const parsed = z.object({
    name: z.string().min(2).max(120).optional(),
    subtitle: z.string().max(160).optional(),
    description: z.string().max(1000).optional(),
    status: z.enum(['active', 'in_development', 'hidden', 'sale_disabled']).optional(),
    features: z.array(z.string().min(1)).optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Неверные данные продукта' });
  const d = parsed.data;
  db.prepare(`
    UPDATE products SET
      name = COALESCE(?, name),
      subtitle = COALESCE(?, subtitle),
      description = COALESCE(?, description),
      status = COALESCE(?, status),
      features_json = COALESCE(?, features_json)
    WHERE code = ?
  `).run(
    d.name?.trim() ?? null,
    d.subtitle?.trim() ?? null,
    d.description?.trim() ?? null,
    d.status ?? null,
    d.features ? JSON.stringify(d.features) : null,
    req.params.code
  );
  logAudit(req.user!.id, req.user!.email, 'product_updated', 'product', String(req.params.code), d);
  res.json({ ok: true });
});

apiRouter.delete('/admin/products/:code', requireAdmin, (req: AuthedRequest, res) => {
  const code = String(req.params.code);
  const linkedPlans = (db.prepare('SELECT COUNT(*) as c FROM plans WHERE product_code = ?').get(code) as { c: number }).c;
  if (linkedPlans > 0) {
    return res.status(409).json({ error: `Нельзя удалить продукт «${code}», пока к нему привязаны тарифы (${linkedPlans}). Скройте его на витрине.` });
  }
  const info = db.prepare('DELETE FROM products WHERE code = ?').run(code);
  if (info.changes === 0) return res.status(404).json({ error: 'Продукт не найден' });
  logAudit(req.user!.id, req.user!.email, 'product_deleted', 'product', code);
  res.json({ ok: true });
});

apiRouter.post('/admin/plans', requireAdmin, (req: AuthedRequest, res) => {
  const parsed = z.object({
    code: z.string().min(2).max(40).regex(/^[a-z0-9_-]+$/i, 'Код тарифа: латиница, цифры, _ или -'),
    name: z.string().min(2).max(80),
    target_audience: z.string().max(120).optional().default('Для заведений и доставки'),
    description: z.string().max(260).optional().default(''),
    monthly_price: z.number().int().min(0),
    setup_fee: z.number().int().min(0).default(0),
    features: z.array(z.string().min(1)).min(1),
    is_visible: z.boolean().default(true),
    is_featured: z.boolean().default(false),
    note: z.string().max(260).optional().default(''),
  }).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Неверные параметры нового тарифа' });
  }
  const d = parsed.data;
  const normalizedCode = d.code.trim().toLowerCase();
  const maxOrderRow = db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM plans').get() as { m: number };
  try {
    db.prepare(`
      INSERT INTO plans (
        product_code, code, name, target_audience, description,
        monthly_price, setup_fee, currency, trial_days,
        period_discounts_json, features_json, limits_json,
        is_visible, is_purchasable, apply_changes_to_existing, sort_order
      ) VALUES ('restavo_site', ?, ?, ?, ?, ?, ?, 'RUB', 0, ?, ?, ?, ?, 1, 0, ?)
    `).run(
      normalizedCode,
      d.name.trim(),
      d.target_audience.trim(),
      d.description.trim(),
      d.monthly_price,
      d.setup_fee,
      JSON.stringify({ '3': 5, '6': 10, '12': 15 }),
      JSON.stringify(d.features),
      JSON.stringify({ featured: d.is_featured, note: d.note.trim() }),
      d.is_visible ? 1 : 0,
      maxOrderRow.m + 1
    );
    logAudit(req.user!.id, req.user!.email, 'plan_created', 'plan', normalizedCode, { name: d.name, monthly_price: d.monthly_price });
    res.status(201).json({ ok: true, code: normalizedCode });
  } catch {
    res.status(409).json({ error: `Тариф с кодом «${normalizedCode}» уже существует` });
  }
});

apiRouter.patch('/admin/plans/:code', requireAdmin, (req: AuthedRequest, res) => {
  const parsed = z.object({
    name: z.string().min(2).optional(),
    target_audience: z.string().optional(),
    description: z.string().optional(),
    monthly_price: z.number().int().min(0).optional(),
    setup_fee: z.number().int().min(0).optional(),
    features: z.array(z.string().min(1)).optional(),
    is_visible: z.boolean().optional(),
    is_purchasable: z.boolean().optional(),
    is_featured: z.boolean().optional(),
    note: z.string().optional(),
    apply_changes_to_existing: z.boolean().optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Неверные параметры тарифа' });
  const d = parsed.data;
  const existing = db.prepare('SELECT limits_json FROM plans WHERE code = ?').get(req.params.code) as { limits_json: string } | undefined;
  if (!existing) return res.status(404).json({ error: 'Тариф не найден' });
  let limits: Record<string, any> = {};
  try { limits = JSON.parse(existing.limits_json || '{}'); } catch {}
  if (typeof d.is_featured === 'boolean') limits.featured = d.is_featured;
  if (typeof d.note === 'string') limits.note = d.note;

  db.prepare(`
    UPDATE plans SET
      name = COALESCE(?, name),
      target_audience = COALESCE(?, target_audience),
      description = COALESCE(?, description),
      monthly_price = COALESCE(?, monthly_price),
      setup_fee = COALESCE(?, setup_fee),
      features_json = COALESCE(?, features_json),
      limits_json = ?,
      is_visible = COALESCE(?, is_visible),
      is_purchasable = COALESCE(?, is_purchasable),
      apply_changes_to_existing = COALESCE(?, apply_changes_to_existing)
    WHERE code = ?
  `).run(
    d.name ?? null,
    d.target_audience ?? null,
    d.description ?? null,
    d.monthly_price ?? null,
    d.setup_fee ?? null,
    d.features ? JSON.stringify(d.features) : null,
    JSON.stringify(limits),
    typeof d.is_visible === 'boolean' ? (d.is_visible ? 1 : 0) : null,
    typeof d.is_purchasable === 'boolean' ? (d.is_purchasable ? 1 : 0) : null,
    typeof d.apply_changes_to_existing === 'boolean' ? (d.apply_changes_to_existing ? 1 : 0) : null,
    req.params.code
  );
  if (d.apply_changes_to_existing && typeof d.monthly_price === 'number') {
    db.prepare('UPDATE subscriptions SET monthly_price = ? WHERE plan_code = ? AND personal_price IS NULL').run(d.monthly_price, req.params.code);
  }
  logAudit(req.user!.id, req.user!.email, 'plan_updated', 'plan', String(req.params.code), d);
  res.json({ ok: true });
});

apiRouter.delete('/admin/plans/:code', requireAdmin, (req: AuthedRequest, res) => {
  const code = String(req.params.code);
  const subCount = (db.prepare('SELECT COUNT(*) as c FROM subscriptions WHERE plan_code = ?').get(code) as { c: number }).c;
  if (subCount > 0) {
    return res.status(409).json({
      error: `Нельзя удалить тариф «${code}», пока к нему привязаны подписки (${subCount}). Скройте его с витрины вместо удаления.`,
    });
  }
  const info = db.prepare('DELETE FROM plans WHERE code = ?').run(code);
  if (info.changes === 0) return res.status(404).json({ error: 'Тариф не найден' });
  logAudit(req.user!.id, req.user!.email, 'plan_deleted', 'plan', code);
  res.json({ ok: true });
});

apiRouter.post('/admin/promocodes', requireAdmin, (req: AuthedRequest, res) => {
  const parsed = z.object({
    code: z.string().min(3).max(32),
    discount_type: z.enum(['percent', 'fixed']),
    discount_value: z.number().int().positive(),
    max_uses: z.number().int().positive().default(100),
    expires_at: z.string().optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Неверные данные промокода' });
  try {
    db.prepare('INSERT INTO promocodes (code, discount_type, discount_value, max_uses, expires_at) VALUES (UPPER(?), ?, ?, ?, ?)')
      .run(parsed.data.code.trim(), parsed.data.discount_type, parsed.data.discount_value, parsed.data.max_uses, parsed.data.expires_at || '2027-12-31');
    logAudit(req.user!.id, req.user!.email, 'promocode_created', 'promocode', parsed.data.code.toUpperCase());
    res.json({ ok: true });
  } catch {
    res.status(409).json({ error: 'Такой промокод уже существует' });
  }
});

// CRM Leads management
apiRouter.patch('/admin/leads/:id', requireAdmin, (req: AuthedRequest, res) => {
  const leadId = Number(req.params.id);
  const parsed = z.object({
    status: z.enum(['new', 'contacted', 'demo', 'negotiation', 'payment_promised', 'converted', 'lost']).optional(),
    next_contact_at: z.string().max(40).optional(),
    promised_payment_date: z.string().max(40).optional(),
    internal_notes: z.string().max(2000).optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Неверные данные заявки' });
  const d = parsed.data;
  db.prepare(`
    UPDATE crm_leads SET
      status = COALESCE(?, status),
      next_contact_at = COALESCE(?, next_contact_at),
      promised_payment_date = COALESCE(?, promised_payment_date),
      internal_notes = COALESCE(?, internal_notes)
    WHERE id = ?
  `).run(d.status ?? null, d.next_contact_at ?? null, d.promised_payment_date ?? null, d.internal_notes ?? null, leadId);
  logAudit(req.user!.id, req.user!.email, 'lead_updated', 'crm_lead', String(leadId), d);
  res.json({ ok: true });
});

// CMS Section Draft / Reorder / Visibility / Publish / Rollback
apiRouter.patch('/admin/cms/sections/:key', requireAdmin, (req: AuthedRequest, res) => {
  const parsed = z.object({
    title: z.string().min(1).max(120).optional(),
    nav_label: z.string().max(60).optional(),
    is_visible: z.boolean().optional(),
    sort_order: z.number().int().optional(),
    draft: z.record(z.string(), z.any()).optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Неверные данные секции CMS' });
  const d = parsed.data;
  db.prepare(`
    UPDATE cms_sections SET
      title = COALESCE(?, title),
      nav_label = COALESCE(?, nav_label),
      is_visible = COALESCE(?, is_visible),
      sort_order = COALESCE(?, sort_order),
      draft_json = COALESCE(?, draft_json),
      updated_at = datetime('now')
    WHERE section_key = ?
  `).run(
    d.title ?? null,
    d.nav_label ?? null,
    typeof d.is_visible === 'boolean' ? (d.is_visible ? 1 : 0) : null,
    d.sort_order ?? null,
    d.draft ? JSON.stringify(d.draft) : null,
    req.params.key
  );
  res.json({ ok: true });
});

apiRouter.post('/admin/cms/publish', requireAdmin, (req: AuthedRequest, res) => {
  const note = String(req.body?.note || 'Публикация изменений лендинга').slice(0, 160);
  db.transaction(() => {
    db.prepare("UPDATE cms_sections SET published_json = draft_json, updated_at = datetime('now')").run();
    const all = db.prepare('SELECT * FROM cms_sections ORDER BY sort_order ASC').all();
    db.prepare('INSERT INTO cms_revisions (note, snapshot_json, created_by) VALUES (?, ?, ?)').run(note, JSON.stringify(all), req.user!.id);
  })();
  logAudit(req.user!.id, req.user!.email, 'cms_published', 'cms', 'home', { note });
  res.json({ ok: true });
});

apiRouter.post('/admin/cms/rollback/:revId', requireAdmin, (req: AuthedRequest, res) => {
  const rev = db.prepare('SELECT * FROM cms_revisions WHERE id = ?').get(Number(req.params.revId)) as any;
  if (!rev) return res.status(404).json({ error: 'Версия не найдена' });
  const snapshot = JSON.parse(rev.snapshot_json) as any[];
  db.transaction(() => {
    for (const s of snapshot) {
      const contentJson = s.published_json || JSON.stringify(s.content || {});
      db.prepare('UPDATE cms_sections SET is_visible = ?, sort_order = ?, draft_json = ?, published_json = ? WHERE section_key = ?')
        .run(s.is_visible ?? 1, s.sort_order ?? s.order ?? 1, contentJson, contentJson, s.section_key || s.key);
    }
  })();
  logAudit(req.user!.id, req.user!.email, 'cms_rollback', 'cms', String(rev.id));
  res.json({ ok: true });
});

// Visual Theme Engine (Multi-scope cascade, Presets, History & Rollback, Import/Export)
apiRouter.put('/admin/theme/:scope', requireAdmin, (req: AuthedRequest, res) => {
  const scope = String(req.params.scope);
  const parsed = z.object({
    light: z.record(z.string(), z.any()),
    dark: z.record(z.string(), z.any()),
    label: z.string().max(120).optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Неверные токены темы' });

  db.prepare(`
    INSERT INTO theme_configs (scope, light_tokens_json, dark_tokens_json, updated_at)
    VALUES (?, ?, ?, datetime('now'))
    ON CONFLICT(scope) DO UPDATE SET
      light_tokens_json = excluded.light_tokens_json,
      dark_tokens_json = excluded.dark_tokens_json,
      updated_at = datetime('now')
  `).run(scope, JSON.stringify(parsed.data.light), JSON.stringify(parsed.data.dark));

  const allThemes = db.prepare('SELECT scope, light_tokens_json, dark_tokens_json FROM theme_configs').all() as any[];
  const snap: Record<string, any> = {};
  for (const t of allThemes) snap[t.scope] = { light: JSON.parse(t.light_tokens_json), dark: JSON.parse(t.dark_tokens_json) };
  db.prepare('INSERT INTO theme_history (label, snapshot_json) VALUES (?, ?)').run(
    parsed.data.label || `Изменение области «${scope}»`,
    JSON.stringify(snap)
  );
  logAudit(req.user!.id, req.user!.email, 'theme_updated', 'theme', scope);
  res.json({ ok: true });
});

apiRouter.post('/admin/theme/rollback/:historyId', requireAdmin, (req: AuthedRequest, res) => {
  const row = db.prepare('SELECT * FROM theme_history WHERE id = ?').get(Number(req.params.historyId)) as any;
  if (!row) return res.status(404).json({ error: 'Версия темы не найдена' });
  const snap = JSON.parse(row.snapshot_json) as Record<string, { light: any; dark: any }>;
  db.transaction(() => {
    for (const [scope, data] of Object.entries(snap)) {
      db.prepare(`
        INSERT INTO theme_configs (scope, light_tokens_json, dark_tokens_json, updated_at)
        VALUES (?, ?, ?, datetime('now'))
        ON CONFLICT(scope) DO UPDATE SET light_tokens_json = excluded.light_tokens_json, dark_tokens_json = excluded.dark_tokens_json, updated_at = datetime('now')
      `).run(scope, JSON.stringify(data.light || {}), JSON.stringify(data.dark || {}));
    }
  })();
  logAudit(req.user!.id, req.user!.email, 'theme_rollback', 'theme', String(row.id));
  res.json({ ok: true });
});

// Notification Templates Editor + Test Dispatch
apiRouter.patch('/admin/notifications/templates/:eventCode', requireAdmin, (req: AuthedRequest, res) => {
  const parsed = z.object({
    is_enabled: z.boolean().optional(),
    channels: z.array(z.string()).optional(),
    subject: z.string().max(240).optional(),
    body: z.string().max(4000).optional(),
    telegram_emoji_id: z.string().max(40).optional(),
    buttons: z.array(z.object({ label: z.string(), type: z.string(), value: z.string() })).optional(),
    schedule_days: z.array(z.number().int()).optional(),
    admin_contact_fields: z.array(z.string()).optional(),
    resetToDefault: z.boolean().optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Некорректные данные шаблона уведомления' });

  const tpl = db.prepare('SELECT * FROM notification_templates WHERE event_code = ?').get(req.params.eventCode) as any;
  if (!tpl) return res.status(404).json({ error: 'Шаблон не найден' });

  const d = parsed.data;
  const nextBody = d.resetToDefault ? tpl.default_body : d.body ?? tpl.body;
  db.prepare(`
    UPDATE notification_templates SET
      is_enabled = COALESCE(?, is_enabled),
      channels_json = COALESCE(?, channels_json),
      subject = COALESCE(?, subject),
      body = ?,
      telegram_emoji_id = COALESCE(?, telegram_emoji_id),
      buttons_json = COALESCE(?, buttons_json),
      schedule_days_json = COALESCE(?, schedule_days_json),
      admin_contact_fields_json = COALESCE(?, admin_contact_fields_json),
      updated_at = datetime('now')
    WHERE event_code = ?
  `).run(
    typeof d.is_enabled === 'boolean' ? (d.is_enabled ? 1 : 0) : null,
    d.channels ? JSON.stringify(d.channels) : null,
    d.subject ?? null,
    nextBody,
    d.telegram_emoji_id ?? null,
    d.buttons ? JSON.stringify(d.buttons) : null,
    d.schedule_days ? JSON.stringify(d.schedule_days) : null,
    d.admin_contact_fields ? JSON.stringify(d.admin_contact_fields) : null,
    req.params.eventCode
  );
  logAudit(req.user!.id, req.user!.email, 'notification_template_updated', 'notification_template', String(req.params.eventCode));
  res.json({ ok: true });
});

// Notification Templates CRUD + Test Dispatch + Segmented Broadcasts
apiRouter.post('/admin/notifications/templates', requireAdmin, (req: AuthedRequest, res) => {
  const parsed = z.object({
    event_code: z.string().min(2).max(60).regex(/^[a-z0-9_]+$/i, 'Код события: латиница, цифры и _'),
    title: z.string().min(2, 'Укажите название уведомления').max(140),
    recipient_type: z.enum(['client', 'admin_group', 'all']).default('client'),
    channels: z.array(z.string()).min(1).default(['in_app', 'telegram']),
    subject: z.string().min(1, 'Укажите заголовок').max(240),
    body: z.string().min(1, 'Укажите текст уведомления').max(4000),
    telegram_emoji_id: z.string().max(40).default(''),
    allowed_variables: z.array(z.object({ key: z.string(), desc: z.string(), example: z.string() })).optional(),
  }).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Неверные параметры уведомления' });
  }
  const d = parsed.data;
  const code = d.event_code.trim().toLowerCase();
  const defaultVars = d.allowed_variables?.length
    ? d.allowed_variables
    : [
        { key: '{{first_name}}', desc: 'Имя пользователя', example: 'Андрей' },
        { key: '{{site_name}}', desc: 'Название заведения', example: 'Неаполь Пицца' },
        { key: '{{plan_name}}', desc: 'Тариф', example: 'Бизнес' },
        { key: '{{amount}}', desc: 'Сумма', example: '9 900 ₽' },
        { key: '{{domain}}', desc: 'Домен сайта', example: 'neapol-pizza.ru' },
      ];
  try {
    db.prepare(`
      INSERT INTO notification_templates (
        event_code, name, description, recipient_type, is_enabled, channels_json,
        subject, body, default_body, telegram_emoji_id, buttons_json,
        schedule_days_json, allowed_variables_json, admin_contact_fields_json
      ) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?, '[]', '[]', ?, '[]')
    `).run(
      code,
      d.title.trim(),
      `Пользовательское уведомление для события ${code}`,
      d.recipient_type,
      JSON.stringify(d.channels),
      d.subject.trim(),
      d.body,
      d.body,
      d.telegram_emoji_id.trim(),
      JSON.stringify(defaultVars)
    );
    logAudit(req.user!.id, req.user!.email, 'notification_template_created', 'notification_template', code, { title: d.title.trim() });
    res.status(201).json({ ok: true, event_code: code });
  } catch {
    res.status(409).json({ error: `Уведомление с кодом события «${code}» уже существует` });
  }
});

apiRouter.delete('/admin/notifications/templates/:eventCode', requireAdmin, (req: AuthedRequest, res) => {
  const code = String(req.params.eventCode);
  const info = db.prepare('DELETE FROM notification_templates WHERE event_code = ?').run(code);
  if (info.changes === 0) return res.status(404).json({ error: 'Шаблон не найден' });
  logAudit(req.user!.id, req.user!.email, 'notification_template_deleted', 'notification_template', code);
  res.json({ ok: true });
});

apiRouter.post('/admin/notifications/test-dispatch', requireAdmin, async (req: AuthedRequest, res) => {
  const eventCode = String(req.body?.eventCode || '');
  const tpl = db.prepare('SELECT * FROM notification_templates WHERE event_code = ?').get(eventCode) as any;
  if (!tpl) return res.status(404).json({ error: 'Шаблон не найден' });

  const vars = JSON.parse(tpl.allowed_variables_json || '[]') as Array<{ key: string; example: string }>;
  let rendered = tpl.body as string;
  for (const v of vars) {
    rendered = rendered.split(v.key).join(v.example);
  }
  db.prepare('INSERT INTO notifications (user_id, event_code, channel, title, body) VALUES (?, ?, ?, ?, ?)').run(
    req.user!.id,
    eventCode,
    'telegram',
    `[ТЕСТ] ${tpl.subject}`,
    rendered
  );

  let telegramDelivered = false;
  let telegramError = '';
  const bot = getEnabledTelegramBot();
  if (bot && bot.adminChatId) {
    const sent = await sendTelegramBotMessage(bot.token, bot.adminChatId, `🧪 [ТЕСТ] ${tpl.subject}\n\n${rendered}`);
    telegramDelivered = sent.ok;
    if (!sent.ok) telegramError = sent.error || '';
  }

  logAudit(req.user!.id, req.user!.email, 'notification_test_sent', 'notification_template', eventCode, { telegramDelivered });
  res.json({
    ok: true,
    rendered,
    telegramConfigured: Boolean(bot && bot.adminChatId),
    telegramDelivered,
    telegramError,
  });
});

function queryBroadcastRecipients(segment: { roles?: string[]; subStatus?: string; search?: string }) {
  const roles = segment.roles && segment.roles.length > 0 ? segment.roles : ['customer'];
  const placeholders = roles.map(() => '?').join(',');
  const users = db.prepare(`
    SELECT u.id, u.email, u.role, u.first_name, u.last_name, u.phone, u.telegram_username, u.company_name,
           (SELECT s.name FROM sites s WHERE s.user_id = u.id ORDER BY s.id DESC LIMIT 1) as site_name,
           (SELECT sub.status FROM subscriptions sub WHERE sub.user_id = u.id ORDER BY sub.id DESC LIMIT 1) as sub_status,
           (SELECT sub.plan_code FROM subscriptions sub WHERE sub.user_id = u.id ORDER BY sub.id DESC LIMIT 1) as plan_code,
           (SELECT COUNT(*) FROM sites s WHERE s.user_id = u.id) as sites_count
    FROM users u
    WHERE u.role IN (${placeholders})
    ORDER BY u.id DESC
  `).all(...roles) as any[];

  return users.filter((u) => {
    if (segment.subStatus && segment.subStatus !== 'all') {
      if (segment.subStatus === 'no_sites' && u.sites_count > 0) return false;
      if (segment.subStatus !== 'no_sites' && u.sub_status !== segment.subStatus) return false;
    }
    if (segment.search && segment.search.trim()) {
      const q = segment.search.trim().toLowerCase();
      const hay = `${u.email} ${u.first_name} ${u.last_name} ${u.company_name} ${u.site_name || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

apiRouter.post('/admin/notifications/broadcast/preview', requireAdmin, (req: AuthedRequest, res) => {
  const parsed = z.object({
    roles: z.array(z.enum(['customer', 'manager', 'admin', 'super_admin'])).default(['customer']),
    subStatus: z.enum(['all', 'active', 'pending', 'grace_period', 'suspended', 'no_sites']).default('all'),
    search: z.string().max(120).optional(),
  }).safeParse(req.body || {});
  if (!parsed.success) return res.status(400).json({ error: 'Некорректные фильтры сегмента' });
  const recipients = queryBroadcastRecipients(parsed.data);
  res.json({
    count: recipients.length,
    sample: recipients.slice(0, 8).map((u) => ({
      id: u.id,
      email: u.email,
      name: `${u.first_name} ${u.last_name}`.trim() || u.email,
      company_name: u.company_name,
      role: u.role,
      sub_status: u.sub_status || 'none',
    })),
  });
});

apiRouter.post('/admin/notifications/broadcast', requireAdmin, async (req: AuthedRequest, res) => {
  const parsed = z.object({
    title: z.string().min(2, 'Укажите название рассылки').max(140),
    subject: z.string().min(2, 'Укажите заголовок сообщения').max(240),
    body: z.string().min(2, 'Введите текст рассылки').max(4000),
    channels: z.array(z.enum(['in_app', 'telegram', 'email'])).min(1).default(['in_app']),
    segment: z.object({
      roles: z.array(z.enum(['customer', 'manager', 'admin', 'super_admin'])).default(['customer']),
      subStatus: z.enum(['all', 'active', 'pending', 'grace_period', 'suspended', 'no_sites']).default('all'),
      search: z.string().max(120).optional(),
    }).default({ roles: ['customer'], subStatus: 'all' }),
  }).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Неверные параметры рассылки' });
  }
  const d = parsed.data;
  const recipients = queryBroadcastRecipients(d.segment);
  const brandName = getSetting<string>('brand_name', 'RESTAVO');

  const insertNotif = db.prepare(`
    INSERT INTO notifications (user_id, event_code, channel, title, body)
    VALUES (?, 'broadcast', ?, ?, ?)
  `);

  const interpolate = (tpl: string, u: any) =>
    tpl
      .replaceAll('{{first_name}}', u.first_name || 'Клиент')
      .replaceAll('{{last_name}}', u.last_name || '')
      .replaceAll('{{email}}', u.email || '')
      .replaceAll('{{phone}}', u.phone || '')
      .replaceAll('{{company_name}}', u.company_name || 'Ваше заведение')
      .replaceAll('{{telegram}}', u.telegram_username || '')
      .replaceAll('{{site_name}}', u.site_name || u.company_name || 'Ваш проект')
      .replaceAll('{{plan_name}}', u.plan_code || 'Стандарт')
      .replaceAll('{{brand_name}}', brandName);

  const tx = db.transaction(() => {
    for (const u of recipients) {
      insertNotif.run(u.id, d.channels.join(','), interpolate(d.subject, u), interpolate(d.body, u));
    }
    const info = db.prepare(`
      INSERT INTO broadcast_campaigns (
        title, subject, body, segment_role, segment_sub_status, segment_json,
        channels_json, recipients_count, status, created_by, created_by_email
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'sent', ?, ?)
    `).run(
      d.title.trim(),
      d.subject.trim(),
      d.body,
      (d.segment.roles || ['customer']).join(','),
      d.segment.subStatus || 'all',
      JSON.stringify(d.segment),
      JSON.stringify(d.channels),
      recipients.length,
      req.user!.email,
      req.user!.email
    );
    return Number(info.lastInsertRowid);
  });

  const campaignId = tx();
  let telegramSummarySent = false;
  if (d.channels.includes('telegram')) {
    const bot = getEnabledTelegramBot();
    if (bot && bot.adminChatId) {
      const sent = await sendTelegramBotMessage(
        bot.token,
        bot.adminChatId,
        `📣 Рассылка «${d.title.trim()}» отправлена (${recipients.length} получателей).\n\n${d.subject.trim()}\n${d.body.slice(0, 600)}`
      );
      telegramSummarySent = sent.ok;
    }
  }

  logAudit(req.user!.id, req.user!.email, 'broadcast_sent', 'broadcast', String(campaignId), {
    title: d.title.trim(),
    recipientsCount: recipients.length,
    channels: d.channels,
    segment: d.segment,
  });

  res.status(201).json({ ok: true, id: campaignId, recipientsCount: recipients.length, telegramSummarySent });
});

// ============================================================
// 8. INTEGRATIONS (TELEGRAM BOT, PAYMENT GATEWAYS & CUSTOM)
// ============================================================

apiRouter.post('/admin/integrations', requireAdmin, (req: AuthedRequest, res) => {
  const parsed = z.object({
    code: z.string().min(2).max(50).regex(/^[a-z0-9_-]+$/i, 'Код: латиница, цифры, _ или -'),
    name: z.string().min(2, 'Укажите название интеграции').max(120),
    category: z.enum(['messaging', 'payment', 'crm', 'analytics', 'webhook']).default('payment'),
    provider_type: z.enum(['telegram', 'yookassa', 'tribute', 'lava', 'platega', 'tbank', 'invoice', 'webhook', 'custom']).default('custom'),
    description: z.string().max(400).default(''),
    is_enabled: z.boolean().default(true),
    config: z.record(z.string(), z.any()).default({}),
    secrets: z.record(z.string(), z.string()).default({}),
  }).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Некорректные данные интеграции' });
  }
  const d = parsed.data;
  const normCode = d.code.trim().toLowerCase();
  const cleanSecrets: Record<string, string> = {};
  for (const [k, v] of Object.entries(d.secrets)) {
    if (String(v || '').trim()) cleanSecrets[k] = String(v).trim();
  }
  try {
    const info = db.prepare(`
      INSERT INTO integrations (code, name, category, provider_type, description, is_enabled, is_builtin, config_json, secrets_json)
      VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)
    `).run(
      normCode,
      d.name.trim(),
      d.category,
      d.provider_type,
      d.description.trim(),
      d.is_enabled ? 1 : 0,
      JSON.stringify(d.config),
      JSON.stringify(cleanSecrets)
    );
    logAudit(req.user!.id, req.user!.email, 'integration_created', 'integration', normCode, { name: d.name.trim(), category: d.category });
    const row = db.prepare('SELECT * FROM integrations WHERE id = ?').get(Number(info.lastInsertRowid));
    res.status(201).json({ ok: true, integration: maskIntegrationRow(row) });
  } catch {
    res.status(409).json({ error: `Интеграция с кодом «${normCode}» уже существует` });
  }
});

apiRouter.patch('/admin/integrations/:id', requireAdmin, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM integrations WHERE id = ?').get(id) as any;
  if (!existing) return res.status(404).json({ error: 'Интеграция не найдена' });

  const parsed = z.object({
    name: z.string().min(2).max(120).optional(),
    description: z.string().max(400).optional(),
    is_enabled: z.boolean().optional(),
    config: z.record(z.string(), z.any()).optional(),
    secrets: z.record(z.string(), z.string()).optional(),
    clearSecrets: z.array(z.string()).optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Некорректные данные интеграции' });

  const d = parsed.data;
  let currentCfg: Record<string, any> = {};
  let currentSec: Record<string, string> = {};
  try { currentCfg = JSON.parse(existing.config_json || '{}'); } catch {}
  try { currentSec = JSON.parse(existing.secrets_json || '{}'); } catch {}

  const nextCfg = d.config ? { ...currentCfg, ...d.config } : currentCfg;
  const nextSec = { ...currentSec };
  if (d.clearSecrets) {
    for (const k of d.clearSecrets) delete nextSec[k];
  }
  if (d.secrets) {
    for (const [k, v] of Object.entries(d.secrets)) {
      if (String(v || '').trim()) nextSec[k] = String(v).trim();
    }
  }

  db.prepare(`
    UPDATE integrations SET
      name = COALESCE(?, name),
      description = COALESCE(?, description),
      is_enabled = COALESCE(?, is_enabled),
      config_json = ?,
      secrets_json = ?,
      updated_at = datetime('now')
    WHERE id = ?
  `).run(
    d.name?.trim() ?? null,
    d.description?.trim() ?? null,
    typeof d.is_enabled === 'boolean' ? (d.is_enabled ? 1 : 0) : null,
    JSON.stringify(nextCfg),
    JSON.stringify(nextSec),
    id
  );

  logAudit(req.user!.id, req.user!.email, 'integration_updated', 'integration', existing.code, {
    name: d.name?.trim() ?? existing.name,
    is_enabled: typeof d.is_enabled === 'boolean' ? d.is_enabled : Boolean(existing.is_enabled),
    secretsUpdated: Boolean(d.secrets && Object.values(d.secrets).some((v) => String(v || '').trim())),
  });

  const updated = db.prepare('SELECT * FROM integrations WHERE id = ?').get(id);
  res.json({ ok: true, integration: maskIntegrationRow(updated) });
});

apiRouter.delete('/admin/integrations/:id', requireAdmin, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM integrations WHERE id = ?').get(id) as any;
  if (!existing) return res.status(404).json({ error: 'Интеграция не найдена' });
  if (existing.is_builtin) {
    return res.status(400).json({ error: 'Системную интеграцию нельзя удалить — вы можете отключить её переключателем' });
  }
  db.prepare('DELETE FROM integrations WHERE id = ?').run(id);
  logAudit(req.user!.id, req.user!.email, 'integration_deleted', 'integration', existing.code, { name: existing.name });
  res.json({ ok: true });
});

// Safe, non-payment live connectivity & credential verification
apiRouter.post('/admin/integrations/:id/test', requireAdmin, async (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const row = db.prepare('SELECT * FROM integrations WHERE id = ?').get(id) as any;
  if (!row) return res.status(404).json({ error: 'Интеграция не найдена' });

  let cfg: Record<string, any> = {};
  let sec: Record<string, string> = {};
  try { cfg = JSON.parse(row.config_json || '{}'); } catch {}
  try { sec = JSON.parse(row.secrets_json || '{}'); } catch {}

  const sendTestMsg = Boolean(req.body?.sendTestMessage);
  let testOk = false;
  let message = '';
  let details: Record<string, any> = {};

  const safeFetch = async (url: string, init: RequestInit = {}) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      return await fetch(url, { ...init, signal: controller.signal, redirect: 'manual' });
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    switch (row.provider_type) {
      case 'telegram': {
        const token = String(sec.botToken || '').trim();
        if (!token) {
          message = 'Укажите токен Telegram-бота (от @BotFather) и сохраните настройки перед проверкой.';
          break;
        }
        const resp = await safeFetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/getMe`);
        const data = (await resp.json().catch(() => ({}))) as any;
        if (!resp.ok || !data.ok) {
          message = `Telegram API отклонил токен: ${data.description || `HTTP ${resp.status}`}`;
          break;
        }
        const username = data.result?.username ? `@${data.result.username}` : data.result?.first_name || 'Bot';
        cfg.botUsername = username;
        db.prepare('UPDATE integrations SET config_json = ? WHERE id = ?').run(JSON.stringify(cfg), id);
        testOk = true;
        message = `Бот ${username} (ID: ${data.result?.id}) успешно подключён и отвечает.`;
        details = { botId: data.result?.id, username };

        if (sendTestMsg) {
          const chatId = String(req.body?.chatId || cfg.adminChatId || '').trim();
          if (!chatId) {
            message += ' Укажите Admin Chat ID, чтобы отправить тестовое сообщение.';
          } else {
            const msgRes = await sendTelegramBotMessage(
              token,
              chatId,
              `✅ RESTAVO: проверка связи с ботом ${username} прошла успешно (${new Date().toLocaleString('ru-RU')}).`
            );
            if (msgRes.ok) {
              message += ` Тестовое сообщение доставлено в чат ${chatId}.`;
            } else {
              testOk = false;
              message = `Токен валиден (${username}), но отправка в чат ${chatId} не удалась: ${msgRes.error}`;
            }
          }
        }
        break;
      }

      case 'yookassa': {
        const shopId = String(cfg.shopId || '').trim();
        const secretKey = String(sec.secretKey || '').trim();
        if (!shopId || !secretKey) {
          message = 'Заполните Shop ID и Секретный ключ ЮKassa для проверки подключения (без проведения платежа).';
          break;
        }
        const basic = Buffer.from(`${shopId}:${secretKey}`).toString('base64');
        const resp = await safeFetch('https://api.yookassa.ru/v3/me', {
          method: 'GET',
          headers: { Authorization: `Basic ${basic}` },
        });
        const data = (await resp.json().catch(() => ({}))) as any;
        if (resp.ok) {
          testOk = true;
          message = `Подключение к ЮKassa подтверждено (аккаунт ${data.account_id || shopId}, статус: ${data.status || 'активен'}). Списания не выполнялись.`;
          details = { accountId: data.account_id, status: data.status, testMode: data.test };
        } else {
          message = `ЮKassa вернула HTTP ${resp.status}: ${data.description || 'проверьте Shop ID и Secret Key'}`;
        }
        break;
      }

      case 'tribute': {
        const apiKey = String(sec.apiKey || '').trim();
        if (!apiKey) {
          message = 'Укажите API-ключ Tribute перед проверкой подключения.';
          break;
        }
        const resp = await safeFetch('https://tribute.tg/api/v1/products', {
          method: 'GET',
          headers: { 'Api-Key': apiKey, Accept: 'application/json' },
        });
        if (resp.ok) {
          testOk = true;
          message = 'Подключение к Tribute API успешно проверено (read-only запрос каталога, без платежа).';
        } else if (resp.status === 401 || resp.status === 403) {
          message = `Tribute API отклонил ключ (HTTP ${resp.status}). Проверьте API-ключ в настройках кабинета Tribute.`;
        } else {
          message = `Tribute API ответил HTTP ${resp.status}. Сервер доступен, проверьте права токена.`;
        }
        break;
      }

      case 'lava': {
        const shopId = String(cfg.shopId || '').trim();
        const secretKey = String(sec.secretKey || sec.apiKey || '').trim();
        if (!shopId || !secretKey) {
          message = 'Заполните Shop ID и Секретный ключ Lava перед проверкой подключения.';
          break;
        }
        const resp = await safeFetch('https://api.lava.ru/business/shop/get-balance', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ shopId }),
        });
        if (resp.ok) {
          testOk = true;
          message = 'Подключение к Lava API подтверждено (запрос баланса без проведения платежа).';
        } else if (resp.status === 401 || resp.status === 403 || resp.status === 422) {
          message = `Шлюз Lava доступен (HTTP ${resp.status}), но требуется проверка подписи/ключа магазина ${shopId}.`;
        } else {
          message = `Lava API ответил HTTP ${resp.status}. Проверьте параметры магазина.`;
        }
        break;
      }

      case 'platega': {
        const merchantId = String(cfg.merchantId || '').trim();
        const secretKey = String(sec.secretKey || '').trim();
        if (!merchantId || !secretKey) {
          message = 'Заполните Merchant ID и Secret Key Platega для проверки интеграции.';
          break;
        }
        const resp = await safeFetch('https://app.platega.io', { method: 'HEAD' });
        if (resp.status < 500) {
          testOk = true;
          message = `Шлюз Platega доступен (HTTP ${resp.status}), реквизиты мерчанта ${merchantId} сохранены. Платёж не создавался.`;
        } else {
          message = `Шлюз Platega временно недоступен (HTTP ${resp.status}).`;
        }
        break;
      }

      case 'tbank': {
        const terminalKey = String(cfg.terminalKey || '').trim();
        const password = String(sec.password || '').trim();
        if (!terminalKey || !password) {
          message = 'Заполните Terminal Key и Пароль терминала Т-Банк перед проверкой.';
          break;
        }
        const resp = await safeFetch('https://securepay.tinkoff.ru/v2/CheckOrder', { method: 'HEAD' });
        if (resp.status < 500) {
          testOk = true;
          message = `Шлюз Т-Банк Эквайринг доступен (HTTP ${resp.status}), терминал ${terminalKey} настроен. Списания не выполнялись.`;
        } else {
          message = `Шлюз Т-Банк вернул HTTP ${resp.status}.`;
        }
        break;
      }

      case 'invoice': {
        const inn = String(cfg.inn || '').trim();
        const companyName = String(cfg.companyName || '').trim();
        if (!companyName && !inn) {
          testOk = true;
          message = 'Выставление безналичных счетов активно. Рекомендуем заполнить ИНН и реквизиты юрлица.';
        } else {
          testOk = true;
          message = `Реквизиты для счетов готовы (${companyName || 'Юрлицо'}${inn ? `, ИНН ${inn}` : ''}).`;
        }
        break;
      }

      default: {
        const webhookUrl = String(cfg.webhookUrl || cfg.apiUrl || '').trim();
        if (!webhookUrl) {
          testOk = true;
          message = 'Конфигурация пользовательской интеграции валидна (URL для сетевой проверки не указан).';
          break;
        }
        const checked = validateExternalHttpUrl(webhookUrl);
        if (!checked.ok || !checked.normalized || !checked.normalized.startsWith('https://')) {
          message = checked.error || 'Для безопасности разрешены только публичные HTTPS-адреса (локальные сети запрещены).';
          break;
        }
        const resp = await safeFetch(checked.normalized, { method: 'HEAD' });
        if (resp.status < 500) {
          testOk = true;
          message = `Удалённый узел ответил HTTP ${resp.status}. Подключение работает.`;
        } else {
          message = `Удалённый узел вернул ошибку HTTP ${resp.status}.`;
        }
        break;
      }
    }
  } catch (err: any) {
    testOk = false;
    message = err?.name === 'AbortError'
      ? 'Превышено время ожидания ответа от внешнего сервиса (6 сек).'
      : `Ошибка сетевого подключения: ${err?.message || 'не удалось выполнить запрос'}`;
  }

  const nextStatus = testOk ? 'ok' : 'error';
  db.prepare(`
    UPDATE integrations SET last_test_status = ?, last_test_message = ?, last_tested_at = datetime('now'), updated_at = datetime('now')
    WHERE id = ?
  `).run(nextStatus, message, id);

  if (testOk) {
    logAudit(req.user!.id, req.user!.email, 'integration_test_ok', 'integration', row.code, { message, details });
  } else {
    logErrorEvent({
      level: 'warn',
      source: 'integration',
      method: 'POST',
      path: `/api/admin/integrations/${id}/test`,
      statusCode: 400,
      message: `Проверка интеграции «${row.name}»: ${message}`,
      context: { code: row.code, provider_type: row.provider_type },
      userEmail: req.user!.email,
      ipAddress: String(req.ip || req.socket.remoteAddress || '').slice(0, 64),
    });
  }

  const updated = db.prepare('SELECT * FROM integrations WHERE id = ?').get(id);
  res.json({ ok: testOk, status: nextStatus, message, details, integration: maskIntegrationRow(updated) });
});

// ============================================================
// 9. FINANCE: INCOME & EXPENSES + CUSTOM CATEGORIES
// ============================================================

apiRouter.post('/admin/finance/categories', requireAdmin, (req: AuthedRequest, res) => {
  const parsed = z.object({
    kind: z.enum(['income', 'expense']),
    name: z.string().min(2, 'Укажите название категории').max(80),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#64748B'),
  }).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Неверные данные категории' });
  }
  const d = parsed.data;
  try {
    const info = db.prepare('INSERT INTO finance_categories (type, name, color, is_system) VALUES (?, ?, ?, 0)').run(
      d.kind,
      d.name.trim(),
      d.color
    );
    logAudit(req.user!.id, req.user!.email, 'finance_category_created', 'finance_category', String(info.lastInsertRowid), { kind: d.kind, name: d.name.trim() });
    res.status(201).json({ ok: true, id: Number(info.lastInsertRowid) });
  } catch {
    res.status(409).json({ error: 'Категория с таким названием уже существует' });
  }
});

apiRouter.delete('/admin/finance/categories/:id', requireAdmin, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const cat = db.prepare('SELECT * FROM finance_categories WHERE id = ?').get(id) as any;
  if (!cat) return res.status(404).json({ error: 'Категория не найдена' });
  db.prepare('UPDATE finance_entries SET category_id = NULL WHERE category_id = ?').run(id);
  db.prepare('DELETE FROM finance_categories WHERE id = ?').run(id);
  logAudit(req.user!.id, req.user!.email, 'finance_category_deleted', 'finance_category', String(id), { name: cat.name });
  res.json({ ok: true });
});

apiRouter.post('/admin/finance/entries', requireAdmin, (req: AuthedRequest, res) => {
  const parsed = z.object({
    entry_type: z.enum(['income', 'expense']),
    category_id: z.number().int().nullable().optional(),
    category_name: z.string().min(1).max(80).optional(),
    site_id: z.number().int().nullable().optional(),
    title: z.string().min(2, 'Укажите описание операции').max(180),
    amount: z.number().int().min(1, 'Сумма должна быть больше 0').max(100_000_000),
    is_recurring: z.boolean().default(false),
    entry_date: z.string().max(30).default(() => new Date().toISOString().slice(0, 10)),
    notes: z.string().max(500).default(''),
  }).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Проверьте данные операции' });
  }
  const d = parsed.data;
  let resolvedCatName = (d.category_name || '').trim() || 'Прочее';
  if (d.category_id) {
    const cat = db.prepare('SELECT name FROM finance_categories WHERE id = ?').get(d.category_id) as { name: string } | undefined;
    if (cat) resolvedCatName = cat.name;
  }
  const info = db.prepare(`
    INSERT INTO finance_entries (type, category_id, category_name, site_id, title, amount, is_recurring, entry_date, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    d.entry_type,
    d.category_id ?? null,
    resolvedCatName,
    d.site_id ?? null,
    d.title.trim(),
    d.amount,
    d.is_recurring ? 1 : 0,
    d.entry_date || new Date().toISOString().slice(0, 10),
    d.notes.trim()
  );
  logAudit(req.user!.id, req.user!.email, 'finance_entry_created', 'finance_entry', String(info.lastInsertRowid), {
    entry_type: d.entry_type,
    category: resolvedCatName,
    amount: d.amount,
    title: d.title.trim(),
  });
  res.status(201).json({ ok: true, id: Number(info.lastInsertRowid) });
});

apiRouter.delete('/admin/finance/entries/:id', requireAdmin, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM finance_entries WHERE id = ?').get(id) as any;
  if (!existing) return res.status(404).json({ error: 'Операция не найдена' });
  db.prepare('DELETE FROM finance_entries WHERE id = ?').run(id);
  logAudit(req.user!.id, req.user!.email, 'finance_entry_deleted', 'finance_entry', String(id), { title: existing.title, amount: existing.amount });
  res.json({ ok: true });
});

// Unified Logs management
apiRouter.delete('/admin/error-logs', requireAdmin, (req: AuthedRequest, res) => {
  db.prepare('DELETE FROM error_logs').run();
  logAudit(req.user!.id, req.user!.email, 'error_logs_cleared', 'error_logs', 'all');
  res.json({ ok: true });
});

apiRouter.post('/admin/error-logs/test', requireAdmin, (req: AuthedRequest, res) => {
  logErrorEvent({
    level: 'error',
    source: 'backend',
    method: 'POST',
    path: '/api/admin/error-logs/test',
    statusCode: 500,
    message: 'Тестовое диагностическое событие: проверка единого журнала аудита и ошибок',
    stackTrace: new Error('DiagnosticTestException: Проверка полного стека вызовов RESTAVO').stack || '',
    context: { triggeredBy: req.user!.email, nodeVersion: process.version, uptimeSec: Math.round(process.uptime()) },
    userEmail: req.user!.email,
    ipAddress: String(req.ip || req.socket.remoteAddress || '').slice(0, 64),
  });
  res.json({ ok: true });
});

// Global Settings update (supports public brand, theme, partners SVG & landing block order)
const PUBLIC_SETTING_KEYS = new Set([
  'brand_name',
  'brand_tagline',
  'allow_dark_theme',
  'allow_light_theme',
  'default_theme_mode',
  'allow_landing_purchase',
  'support_telegram',
  'support_email',
  'onboarding_schema',
  'landing_partners',
  'landing_blocks',
  'domain_routing',
]);

apiRouter.put('/admin/settings/:key', requireAdmin, (req: AuthedRequest, res) => {
  const key = String(req.params.key);
  const existing = db.prepare('SELECT is_public FROM platform_settings WHERE key = ?').get(key) as { is_public: number } | undefined;
  const isPublic = PUBLIC_SETTING_KEYS.has(key) ? 1 : existing ? existing.is_public : 0;
  let payload =
    req.body && typeof req.body === 'object' && 'value' in req.body && Object.keys(req.body).length === 1
      ? req.body.value
      : req.body;

  if (key === 'landing_partners' && Array.isArray(payload)) {
    payload = payload
      .slice(0, 40)
      .map((item: any, idx: number) => ({
        id: String(item.id || `partner_${Date.now()}_${idx}`).slice(0, 60),
        name: String(item.name || 'Партнёр').trim().slice(0, 80),
        height: Math.min(96, Math.max(16, Number(item.height) || 34)),
        is_visible: item.is_visible !== false,
        svg: sanitizeSvgServer(String(item.svg || '')),
      }))
      .filter((item: any) => Boolean(item.svg));
  }

  if (key === 'landing_blocks' && Array.isArray(payload)) {
    payload = payload.slice(0, 30).map((b: any) => ({
      key: String(b.key || '').slice(0, 60),
      title: String(b.title || b.key || '').slice(0, 100),
      is_visible: b.is_visible !== false,
    })).filter((b: any) => Boolean(b.key));
  }

  db.prepare(`
    INSERT INTO platform_settings (key, value_json, is_public, updated_at)
    VALUES (?, ?, ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, is_public = excluded.is_public, updated_at = datetime('now')
  `).run(key, JSON.stringify(payload), isPublic);
  logAudit(req.user!.id, req.user!.email, 'setting_updated', 'setting', key, {
    summary: Array.isArray(payload) ? `Обновлён список (${payload.length} эл.)` : payload,
  });
  res.json({ ok: true });
});

// Dedicated Subdomain & Domain Routing Configuration
apiRouter.put('/admin/domains', requireAdmin, (req: AuthedRequest, res) => {
  const body = req.body || {};
  const landingCheck = validateDomainHostname(String(body.landing_domain || ''));
  if (!landingCheck.ok) {
    return res.status(400).json({ error: `Основной домен лендинга: ${landingCheck.error}` });
  }
  const blogFallback = `blog.${landingCheck.normalized.replace(/^www\./, '')}`;
  const blogCheck = validateDomainHostname(String(body.blog_domain || blogFallback));
  if (!blogCheck.ok) {
    return res.status(400).json({ error: `Поддомен блога и базы знаний: ${blogCheck.error}` });
  }
  const portalCheck = validateDomainHostname(String(body.portal_domain || ''));
  if (!portalCheck.ok) {
    return res.status(400).json({ error: `Поддомен кабинета клиента: ${portalCheck.error}` });
  }
  const adminCheck = validateDomainHostname(String(body.admin_domain || ''));
  if (!adminCheck.ok) {
    return res.status(400).json({ error: `Поддомен админ-панели: ${adminCheck.error}` });
  }

  const strictRouting = body.strict_subdomain_routing !== false;
  if (strictRouting) {
    const distinct = new Set([
      landingCheck.normalized,
      blogCheck.normalized,
      portalCheck.normalized,
      adminCheck.normalized,
    ]);
    if (distinct.size < 4) {
      return res.status(400).json({
        error: 'Для строгого разделения зон основной домен, блог (blog.*), кабинет (app.*) и админка (admin.*) должны различаться.',
      });
    }
  }

  const prevCfg = getDomainRoutingConfig(db);
  const prevDomainsSet = new Set<string>(prevCfg.previous_domains || ['restavo.ru']);
  if (prevCfg.landing_domain && prevCfg.landing_domain !== landingCheck.normalized) {
    prevDomainsSet.add(prevCfg.landing_domain);
  }
  prevDomainsSet.delete(landingCheck.normalized);
  prevDomainsSet.delete(blogCheck.normalized);
  prevDomainsSet.delete(portalCheck.normalized);
  prevDomainsSet.delete(adminCheck.normalized);

  const nextCfg = {
    landing_domain: landingCheck.normalized,
    blog_domain: blogCheck.normalized,
    portal_domain: portalCheck.normalized,
    admin_domain: adminCheck.normalized,
    protocol: body.protocol === 'http' ? ('http' as const) : ('https' as const),
    strict_subdomain_routing: strictRouting,
    auto_rewrite_links: body.auto_rewrite_links !== false,
    hide_admin_link_on_landing: Boolean(body.hide_admin_link_on_landing),
    previous_domains: Array.from(prevDomainsSet).slice(0, 20),
  };

  db.prepare(`
    INSERT INTO platform_settings (key, value_json, is_public, updated_at)
    VALUES ('domain_routing', ?, 1, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, is_public = 1, updated_at = datetime('now')
  `).run(JSON.stringify(nextCfg));

  let rewriteStats = { cmsUpdated: 0, templatesUpdated: 0, articlesUpdated: 0, totalReplaced: 0 };
  if (nextCfg.auto_rewrite_links) {
    rewriteStats = syncPlatformLinksInDb(db, nextCfg, prevCfg);
  }

  logAudit(req.user!.id, req.user!.email, 'domains_updated', 'setting', 'domain_routing', {
    landing_domain: nextCfg.landing_domain,
    blog_domain: nextCfg.blog_domain,
    portal_domain: nextCfg.portal_domain,
    admin_domain: nextCfg.admin_domain,
    protocol: nextCfg.protocol,
    strict_subdomain_routing: nextCfg.strict_subdomain_routing,
    auto_rewrite_links: nextCfg.auto_rewrite_links,
    hide_admin_link_on_landing: nextCfg.hide_admin_link_on_landing,
    rewriteStats,
  });

  res.json({
    ok: true,
    config: nextCfg,
    urls: buildZoneUrls(nextCfg),
    rewriteStats,
  });
});

apiRouter.post('/admin/domains/check', requireAdmin, async (req: AuthedRequest, res) => {
  const current = getDomainRoutingConfig(db);
  const landingDomain = String(req.body?.landing_domain || current.landing_domain);
  const blogDomain = String(req.body?.blog_domain || current.blog_domain);
  const portalDomain = String(req.body?.portal_domain || current.portal_domain);
  const adminDomain = String(req.body?.admin_domain || current.admin_domain);

  const results = await Promise.all([
    checkDomainDnsStatus(landingDomain, 'landing'),
    checkDomainDnsStatus(blogDomain, 'blog'),
    checkDomainDnsStatus(portalDomain, 'portal'),
    checkDomainDnsStatus(adminDomain, 'admin'),
  ]);

  res.json({ ok: true, results });
});

// Mount Blog & Knowledge Base CMS + Public API
registerBlogRoutes(apiRouter, requireAdmin, logAudit);

// Global API Error Handler — logs any uncaught backend exception with stack trace & returns clean JSON
apiRouter.use((err: any, req: AuthedRequest, res: Response, _next: NextFunction) => {
  const status = typeof err?.status === 'number' && err.status >= 400 && err.status < 600 ? err.status : 500;
  const message = String(err?.message || 'Внутренняя ошибка сервера');
  logErrorEvent({
    level: status >= 500 ? 'error' : 'warn',
    source: 'backend',
    method: req.method,
    path: req.originalUrl || req.path,
    statusCode: status,
    message,
    stackTrace: String(err?.stack || ''),
    context: { params: req.params, query: req.query },
    userEmail: req.user?.email || 'anonymous',
    ipAddress: String(req.ip || req.socket?.remoteAddress || '').slice(0, 64),
  });
  if (res.headersSent) return;
  res.status(status).json({
    error: status >= 500 ? 'Внутренняя ошибка сервера. Подробности записаны в журнал аудита.' : message,
  });
});
