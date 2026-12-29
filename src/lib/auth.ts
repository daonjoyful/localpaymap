import type { AdminAuthConfig } from './types';

const COOKIE_NAME = 'lpm_admin_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const REMEMBER_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days
const MIN_SECRET_LENGTH = 16;

function toHex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function timingSafeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  const maxLen = Math.max(ab.length, bb.length);
  let diff = ab.length ^ bb.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (ab[i] ?? 0) ^ (bb[i] ?? 0);
  }
  return diff === 0;
}

export async function sha256(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return toHex(hash);
}

async function hmacSign(payload: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  return toHex(sig);
}

/**
 * Fail-closed session signing secret resolver.
 * Never falls back to a hardcoded string in source code.
 */
export function getSessionSecret(env?: any): string | null {
  const raw = String(env?.SESSION_SECRET ?? (typeof process !== 'undefined' ? process.env?.SESSION_SECRET : '') ?? '').trim();
  if (raw.length < MIN_SECRET_LENGTH) return null;
  return raw;
}

export function isAdminAuthConfigured(
  env?: any,
  kvAuth?: AdminAuthConfig | null
): { ok: boolean; reason?: string } {
  if (!getSessionSecret(env)) {
    return {
      ok: false,
      reason: '보안 설정(SESSION_SECRET)이 설정되지 않아 관리자 로그인이 차단되었습니다. Cloudflare Pages 환경변수를 확인해 주세요.',
    };
  }
  const hasPassword = Boolean(
    kvAuth?.passwordHash ||
      String(env?.ADMIN_PASSWORD_HASH || '').trim() ||
      String(env?.ADMIN_PASSWORD || '').trim()
  );
  if (!hasPassword) {
    return {
      ok: false,
      reason: '관리자 비밀번호가 설정되지 않아 로그인이 차단되었습니다. 환경변수(ADMIN_PASSWORD) 또는 KV 인증 설정이 필요합니다.',
    };
  }
  return { ok: true };
}

export async function verifyAdminCredentials(
  username: string,
  password: string,
  env?: any,
  kvAuth?: AdminAuthConfig | null
): Promise<boolean> {
  const check = isAdminAuthConfigured(env, kvAuth);
  if (!check.ok) return false;

  const targetUser = String(kvAuth?.username || env?.ADMIN_USERNAME || 'admin').trim();
  if (!timingSafeEqual(username.trim(), targetUser)) return false;

  if (kvAuth?.passwordHash) {
    const incomingHash = await sha256(password);
    return timingSafeEqual(incomingHash, kvAuth.passwordHash);
  }

  const envHash = String(env?.ADMIN_PASSWORD_HASH || '').trim();
  if (envHash) {
    const incomingHash = await sha256(password);
    return timingSafeEqual(incomingHash, envHash);
  }

  const envPass = String(env?.ADMIN_PASSWORD || '');
  if (envPass) {
    return timingSafeEqual(password, envPass);
  }

  return false;
}

export async function createSessionCookie(
  username: string,
  env?: any,
  isHttps = true,
  remember = false
): Promise<string> {
  const secret = getSessionSecret(env);
  if (!secret) {
    throw new Error('SESSION_SECRET is not configured');
  }
  const ttl = remember ? REMEMBER_TTL_SECONDS : SESSION_TTL_SECONDS;
  const exp = Math.floor(Date.now() / 1000) + ttl;
  const payload = btoa(JSON.stringify({ u: username, exp }));
  const sig = await hmacSign(payload, secret);
  const token = `${payload}.${sig}`;
  const secureFlag = isHttps ? 'Secure; ' : '';
  return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; ${secureFlag}Max-Age=${ttl}`;
}

export function clearSessionCookie(isHttps = true): string {
  const secureFlag = isHttps ? 'Secure; ' : '';
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; ${secureFlag}Max-Age=0`;
}

export function parseCookies(cookieHeader: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = v;
  }
  return out;
}

export async function verifyAdminSession(
  request: Request,
  env?: any
): Promise<{ authenticated: boolean; username?: string }> {
  const secret = getSessionSecret(env);
  if (!secret) return { authenticated: false };

  const cookies = parseCookies(request.headers.get('cookie'));
  const token = cookies[COOKIE_NAME];
  if (!token || !token.includes('.')) return { authenticated: false };
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return { authenticated: false };

  try {
    const expectedSig = await hmacSign(payload, secret);
    if (!timingSafeEqual(sig, expectedSig)) return { authenticated: false };
    const decoded = JSON.parse(atob(payload)) as { u?: string; exp?: number };
    if (!decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) {
      return { authenticated: false };
    }
    return { authenticated: true, username: decoded.u || 'admin' };
  } catch {
    return { authenticated: false };
  }
}

export function isSameOriginRequest(request: Request): boolean {
  const expectedOrigin = new URL(request.url).origin;
  const origin = request.headers.get('origin');
  if (origin) {
    return origin === expectedOrigin;
  }
  const referer = request.headers.get('referer');
  if (referer) {
    try {
      return new URL(referer).origin === expectedOrigin;
    } catch {
      return false;
    }
  }
  return false;
}
