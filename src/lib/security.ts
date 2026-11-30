import crypto from 'node:crypto';

const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  const envSecret = (process.env.ADMIN_SESSION_SECRET || '').trim();
  if (envSecret.length >= 16) return envSecret;

  const dbEntropy = [
    process.env.SQL_PASSWORD || '',
    process.env.SQL_DB_NAME || '',
    process.env.SQL_HOST || '',
  ]
    .filter(Boolean)
    .join(':');

  if (dbEntropy.length >= 12) {
    return crypto
      .createHash('sha256')
      .update(`wh-store-admin-session-v1:${dbEntropy}`)
      .digest('hex');
  }

  return EPHEMERAL_SESSION_SECRET;
}

export function hashPassword(password: string): string {
  const clean = password.trim();
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(clean, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasswordHash(password: string, storedHash: string): boolean {
  const clean = password.trim();
  if (!clean || !storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  try {
    const actualBuf = crypto.scryptSync(clean, salt, 64);
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (actualBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(actualBuf, expectedBuf);
  } catch {
    return false;
  }
}

export function verifyConstantTimeString(input: string, expected: string): boolean {
  const a = Buffer.from(input.trim(), 'utf8');
  const b = Buffer.from(expected.trim(), 'utf8');
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export interface AdminSessionClaims {
  typ: 'wh_admin_session';
  email: string;
  name: string;
  role: string;
  deviceId: string;
  slotNumber: number;
  iat: number;
  exp: number;
}

export function signAdminSessionToken(
  payload: Omit<AdminSessionClaims, 'typ' | 'iat' | 'exp'>,
  ttlSeconds = 60 * 60 * 24 * 7
): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const claims: AdminSessionClaims = {
    typ: 'wh_admin_session',
    ...payload,
    iat: nowSec,
    exp: nowSec + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(claims), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `whadm.${encoded}.${sig}`;
}

export function verifyAdminSessionToken(token: string): AdminSessionClaims | null {
  if (!token || !token.startsWith('whadm.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as AdminSessionClaims;
    if (parsed.typ !== 'wh_admin_session') return null;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!parsed.exp || parsed.exp < nowSec) return null;
    if (!parsed.email || !parsed.deviceId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function parseAuthorizedEmails(raw: string | null | undefined, fallbackOwner = 'wellysondasilva92@gmail.com'): string[] {
  const defaults = [fallbackOwner.toLowerCase(), 'whstore081@gmail.com'];
  if (!raw) return defaults;
  try {
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return defaults;
    const clean = Array.from(
      new Set(
        arr
          .map((e) => String(e || '').trim().toLowerCase())
          .filter((e) => e.includes('@') && e.length <= 160)
      )
    );
    return clean.length > 0 ? clean : defaults;
  } catch {
    return defaults;
  }
}

export function sanitizeDeviceId(raw: string | undefined | null): string {
  if (!raw) return '';
  const clean = String(raw).trim();
  if (!/^[a-zA-Z0-9_-]{8,128}$/.test(clean)) return '';
  return clean;
}

// Simple sliding-window login rate limiter per IP
const loginAttempts = new Map<string, number[]>();

export function checkAuthRateLimit(ip: string, maxAttempts = 12, windowMs = 15 * 60 * 1000): boolean {
  const now = Date.now();
  const key = ip || 'unknown';
  const list = (loginAttempts.get(key) || []).filter((ts) => now - ts < windowMs);
  if (list.length >= maxAttempts) {
    loginAttempts.set(key, list);
    return false;
  }
  list.push(now);
  loginAttempts.set(key, list);
  return true;
}
