import crypto from 'node:crypto';
import net from 'node:net';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function sha256(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

export function generateSecureToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

export function timingSafeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function generateEd25519KeyPair(): { publicKeyPem: string; privateKeyPem: string } {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  return { publicKeyPem: publicKey, privateKeyPem: privateKey };
}

export interface LicenseLeasePayload {
  iss: 'restavo-central';
  instanceId: string;
  siteId: number;
  domain: string;
  planCode: string;
  systemStatus: string;
  enforcementMode: string;
  addons: string[];
  subscriptionEndsAt: string;
  issuedAt: string;
  offlineValidUntil: string;
}

export function signLicenseLease(
  payload: LicenseLeasePayload,
  privateKeyPem: string
): { payload: LicenseLeasePayload; signature: string; token: string } {
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .sign(null, Buffer.from(encodedPayload, 'utf8'), privateKeyPem)
    .toString('base64url');
  return {
    payload,
    signature,
    token: `${encodedPayload}.${signature}`,
  };
}

export function verifyLicenseLease(
  token: string,
  publicKeyPem: string
): { valid: boolean; payload?: LicenseLeasePayload; expired?: boolean; reason?: string } {
  try {
    const [encodedPayload, signature] = token.split('.');
    if (!encodedPayload || !signature) {
      return { valid: false, reason: 'Некорректный формат лицензионного токена' };
    }
    const ok = crypto.verify(
      null,
      Buffer.from(encodedPayload, 'utf8'),
      publicKeyPem,
      Buffer.from(signature, 'base64url')
    );
    if (!ok) {
      return { valid: false, reason: 'Криптографическая подпись Ed25519 не подтверждена' };
    }
    const payload = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as LicenseLeasePayload;
    const expired = new Date(payload.offlineValidUntil).getTime() < Date.now();
    return { valid: !expired, payload, expired, reason: expired ? 'Срок автономной лицензии истёк' : undefined };
  } catch {
    return { valid: false, reason: 'Ошибка разбора лицензии' };
  }
}

export function computeWebhookSignature(body: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(body).digest('hex');
}

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
  if (parts[0] === 10) return true;
  if (parts[0] === 127) return true;
  if (parts[0] === 0) return true;
  if (parts[0] === 169 && parts[1] === 254) return true;
  if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
  if (parts[0] === 192 && parts[1] === 168) return true;
  if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
  return false;
}

export function validateExternalHttpUrl(rawUrl: string): { ok: boolean; normalized?: string; error?: string } {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { ok: false, error: 'Разрешены только протоколы http:// и https://' };
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === '::1' ||
      host === '[::1]' ||
      host === 'metadata.google.internal'
    ) {
      return { ok: false, error: 'Внутренние и локальные адреса запрещены' };
    }
    const ipType = net.isIP(host.replace(/^\[|\]$/g, ''));
    if (ipType === 4 && isPrivateIpv4(host)) {
      return { ok: false, error: 'Приватные IPv4-диапазоны запрещены' };
    }
    if (ipType === 6) {
      const clean = host.replace(/^\[|\]$/g, '');
      if (clean === '::1' || clean.startsWith('fc') || clean.startsWith('fd') || clean.startsWith('fe80')) {
        return { ok: false, error: 'Приватные IPv6-диапазоны запрещены' };
      }
    }
    return { ok: true, normalized: parsed.toString() };
  } catch {
    return { ok: false, error: 'Некорректный формат URL' };
  }
}

export function sanitizeLinkUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '#';
  if (trimmed.startsWith('#') || trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:' || parsed.protocol === 'tel:') {
      return trimmed;
    }
    return '#';
  } catch {
    return '#';
  }
}

// Simple in-memory sliding window rate limiter for auth & public forms
const rateBuckets = new Map<string, number[]>();

export function checkRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const hits = (rateBuckets.get(key) || []).filter((t) => now - t < windowMs);
  if (hits.length >= maxRequests) {
    rateBuckets.set(key, hits);
    return false;
  }
  hits.push(now);
  rateBuckets.set(key, hits);
  return true;
}
