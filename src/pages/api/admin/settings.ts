import type { APIRoute } from 'astro';
import { sha256, verifyAdminSession } from '../../../lib/auth';
import { getSiteSettings, saveAdminAuthConfig, saveSiteSettings } from '../../../lib/store';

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
      if (newPassword.length < 8) {
        return new Response(JSON.stringify({ error: '비밀번호는 최소 8자 이상이어야 합니다.' }), { status: 400 });
      }
      const passwordHash = await sha256(newPassword);
      await saveAdminAuthConfig(env, { username: newUsername, passwordHash });
      return new Response(JSON.stringify({ ok: true }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const existing = await getSiteSettings(env);
    const incoming = body.settings || {};
    const incomingSa = typeof incoming.ga4ServiceAccountJson === 'string' ? incoming.ga4ServiceAccountJson.trim() : '';

    const nextPatch = {
      ...incoming,
      ...(incoming.ga4PropertyId !== undefined ? { ga4PropertyId: String(incoming.ga4PropertyId).trim() } : {}),
      ga4ServiceAccountJson:
        incomingSa === '__CLEAR__'
          ? ''
          : incomingSa
            ? incomingSa
            : existing.ga4ServiceAccountJson || '',
      ga4ServiceAccountConfigured: undefined,
    };

    const updated = await saveSiteSettings(env, nextPatch);
    const safeUpdated = {
      ...updated,
      ga4ServiceAccountConfigured: Boolean(updated.ga4ServiceAccountJson || env?.GA4_SERVICE_ACCOUNT_JSON),
      ga4ServiceAccountJson: undefined,
    };
    return new Response(JSON.stringify({ ok: true, settings: safeUpdated }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err?.message || 'Error' }), { status: 500 });
  }
};
