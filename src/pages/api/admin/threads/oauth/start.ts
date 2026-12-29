import type { APIRoute } from 'astro';
import { verifyAdminSession } from '../../../../../lib/auth';
import { buildThreadsAuthorizeUrl } from '../../../../../lib/threads/threadsApi';

export const GET: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime?.env;
  const session = await verifyAdminSession(request, env);
  if (!session.authenticated) {
    return new Response(null, { status: 302, headers: { Location: '/admin/login' } });
  }

  try {
    const state = crypto.randomUUID().replace(/-/g, '');
    const authUrl = buildThreadsAuthorizeUrl(env, state);
    const isHttps = request.url.startsWith('https://');
    const cookie = `lpm_threads_oauth_state=${state}; Path=/api/admin/threads/oauth; HttpOnly; SameSite=Lax; ${
      isHttps ? 'Secure; ' : ''
    }Max-Age=600`;

    return new Response(null, {
      status: 302,
      headers: {
        Location: authUrl,
        'Set-Cookie': cookie,
      },
    });
  } catch (err: any) {
    const msg = encodeURIComponent(err?.message || 'Threads OAuth 설정이 필요합니다.');
    return new Response(null, {
      status: 302,
      headers: { Location: `/admin?tab=threads&threads_err=${msg}` },
    });
  }
};
