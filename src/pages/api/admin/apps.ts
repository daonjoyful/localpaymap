import type { APIRoute } from 'astro';
import { verifyAdminSession } from '../../../lib/auth';
import { upsertApp } from '../../../lib/store';
import type { AppMaster } from '../../../lib/types';

export const POST: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime?.env;
  const session = await verifyAdminSession(request, env);
  if (!session.authenticated) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  try {
    const body = (await request.json()) as any;
    if (!body?.app?.id) {
      return new Response(JSON.stringify({ error: 'App id required' }), { status: 400 });
    }
    const saved = await upsertApp(env, body.app as AppMaster);
    return new Response(JSON.stringify({ ok: true, app: saved }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err?.message || 'Error' }), { status: 500 });
  }
};
