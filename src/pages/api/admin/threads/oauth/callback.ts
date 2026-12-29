import type { APIRoute } from 'astro';
import { parseCookies, timingSafeEqual, verifyAdminSession } from '../../../../../lib/auth';
import { encryptSecret } from '../../../../../lib/threads/crypto';
import { addThreadsLog, upsertThreadsAccount } from '../../../../../lib/threads/db';
import { exchangeCodeForLongLivedToken, fetchThreadsProfile } from '../../../../../lib/threads/threadsApi';

export const GET: APIRoute = async ({ request, locals, url }) => {
  const env = locals.runtime?.env;
  const session = await verifyAdminSession(request, env);
  if (!session.authenticated) {
    return new Response(null, { status: 302, headers: { Location: '/admin/login' } });
  }

  const clearStateCookie = 'lpm_threads_oauth_state=; Path=/api/admin/threads/oauth; HttpOnly; SameSite=Lax; Max-Age=0';
  const redirectWith = (param: string) =>
    new Response(null, {
      status: 302,
      headers: { Location: `/admin?tab=threads&${param}`, 'Set-Cookie': clearStateCookie },
    });

  const errorParam = url.searchParams.get('error_description') || url.searchParams.get('error');
  if (errorParam) {
    return redirectWith(`threads_err=${encodeURIComponent(errorParam)}`);
  }

  const code = url.searchParams.get('code') || '';
  const state = url.searchParams.get('state') || '';
  const cookies = parseCookies(request.headers.get('cookie'));
  const expectedState = cookies['lpm_threads_oauth_state'] || '';

  if (!code || !state || !expectedState || !timingSafeEqual(state, expectedState)) {
    return redirectWith(`threads_err=${encodeURIComponent('OAuth state 검증에 실패했습니다. 다시 연결을 시도하세요.')}`);
  }

  const encKey = String(env?.TOKEN_ENCRYPTION_KEY || '').trim();
  if (encKey.length < 16) {
    return redirectWith(`threads_err=${encodeURIComponent('TOKEN_ENCRYPTION_KEY 환경변수가 설정되지 않았습니다.')}`);
  }

  try {
    const tokenRes = await exchangeCodeForLongLivedToken(env, code);
    const profile = await fetchThreadsProfile(tokenRes.accessToken);
    const encrypted = await encryptSecret(tokenRes.accessToken, encKey);
    const expiresAt = new Date(Date.now() + tokenRes.expiresIn * 1000).toISOString();

    const account = await upsertThreadsAccount(env, {
      threadsUserId: profile.id || tokenRes.userId,
      username: profile.username,
      displayName: profile.name,
      accessTokenEncrypted: encrypted,
      tokenExpiresAt: expiresAt,
      scopes: 'threads_basic,threads_content_publish,threads_manage_insights',
    });

    await addThreadsLog(env, {
      accountId: account.id,
      eventType: 'oauth_connect',
      level: 'info',
      message: `Threads 계정(@${account.username}) OAuth 연결 완료 (만료일: ${expiresAt.slice(0, 10)})`,
    });

    return redirectWith(`threads_ok=${encodeURIComponent(`@${account.username} 계정이 연결되었습니다.`)}`);
  } catch (err: any) {
    await addThreadsLog(env, {
      eventType: 'oauth_failed',
      level: 'error',
      message: err?.message || 'Threads OAuth 연결 실패',
    });
    return redirectWith(`threads_err=${encodeURIComponent(err?.message || 'Threads 계정 연결 실패')}`);
  }
};
