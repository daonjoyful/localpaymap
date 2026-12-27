import type { APIRoute } from 'astro';
import { sha256, verifyAdminSession } from '../../../lib/auth';
import { saveAdminAuthConfig, saveSiteSettings } from '../../../lib/store';

export const POST: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime?.env;
  const session = await verifyAdminSession(request, env);
  if (!session.authenticated) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  try {
    const body = (await request.json()) as any;
    if (body.action === 'change_password') {
      const newPassword = String(body.newPassword || '').trim();
      const newUsername = String(body.username || session.username || 'admin').trim();
      if (newPassword.length < 6) {
        return new Response(JSON.stringify({ error: '비밀번호는 최소 6자 이상이어야 합니다.' }), { status: 400 });
      }
      const passwordHash = await sha256(newPassword);
      await saveAdminAuthConfig(env, { username: newUsername, passwordHash });
      return new Response(JSON.stringify({ ok: true }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const updated = await saveSiteSettings(env, body.settings || {});
    return new Response(JSON.stringify({ ok: true, settings: updated }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err?.message || 'Error' }), { status: 500 });
  }
};
