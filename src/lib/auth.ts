import type { AdminAuthConfig } from './types';

const COOKIE_NAME = 'lpm_admin_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

function toHex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');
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

function getSecret(env?: App.Locals['runtime'] extends infer R ? R extends { env: infer E } ? E : never : never): string {
  return env?.SESSION_SECRET || env?.ADMIN_PASSWORD || 'localpaymap-default-session-secret-2026';
}

export function getExpectedCredentials(env?: any): { username: string; password: string } {
  return {
    username: env?.ADMIN_USERNAME || 'admin',
    password: env?.ADMIN_PASSWORD || 'localpay2026!',
  };
}

export async function verifyAdminCredentials(
  username: string,
  password: string,
  env?: any,
  kvAuth?: AdminAuthConfig | null
): Promise<boolean> {
  const expected = getExpectedCredentials(env);
  const targetUser = kvAuth?.username || expected.username;
  if (username.trim() !== targetUser) return false;

  if (kvAuth?.passwordHash) {
    const incomingHash = await sha256(password);
    return incomingHash === kvAuth.passwordHash;
  }
  return password === expected.password;
}

export async function createSessionCookie(
  username: string,
  env?: any,
  isHttps = true,
  remember = false
): Promise<string> {
  const ttl = remember ? 60 * 60 * 24 * 30 : SESSION_TTL_SECONDS;
  const exp = Math.floor(Date.now() / 1000) + ttl;
  const payload = btoa(JSON.stringify({ u: username, exp }));
  const sig = await hmacSign(payload, getSecret(env));
  const token = `${payload}.${sig}`;
  const secureFlag = isHttps ? 'Secure; ' : '';
  return `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; ${secureFlag}Max-Age=${ttl}`;
}

export function clearSessionCookie(): string {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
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

export async function verifyAdminSession(request: Request, env?: any): Promise<{ authenticated: boolean; username?: string }> {
  const cookies = parseCookies(request.headers.get('cookie'));
  const token = cookies[COOKIE_NAME];
  if (!token || !token.includes('.')) return { authenticated: false };
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return { authenticated: false };

  try {
    const expectedSig = await hmacSign(payload, getSecret(env));
    if (sig !== expectedSig) return { authenticated: false };
    const decoded = JSON.parse(atob(payload)) as { u?: string; exp?: number };
    if (!decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) {
      return { authenticated: false };
    }
    return { authenticated: true, username: decoded.u || 'admin' };
  } catch {
    return { authenticated: false };
  }
}
