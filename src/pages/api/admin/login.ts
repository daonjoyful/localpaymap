import type { APIRoute } from 'astro';
import { createSessionCookie, verifyAdminCredentials } from '../../../lib/auth';
import { getAdminAuthConfig } from '../../../lib/store';

export const POST: APIRoute = async ({ request, locals }) => {
  try {
    const { username, password, remember } = (await request.json()) as {
      username?: string;
      password?: string;
      remember?: boolean;
    };
    const env = locals.runtime?.env;
    const kvAuth = await getAdminAuthConfig(env);
    const valid = await verifyAdminCredentials(username || '', password || '', env, kvAuth);

    if (!valid) {
      return new Response(JSON.stringify({ ok: false, error: '아이디 또는 비밀번호가 올바르지 않습니다.' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const isHttps = request.url.startsWith('https://');
    const cookie = await createSessionCookie(username || 'admin', env, isHttps, Boolean(remember));
    return new Response(JSON.stringify({ ok: true }), {
      headers: {
        'Content-Type': 'application/json',
        'Set-Cookie': cookie,
      },
    });
  } catch {
    return new Response(JSON.stringify({ ok: false, error: '잘못된 요청입니다.' }), { status: 400 });
  }
};
