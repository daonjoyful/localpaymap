import type { APIRoute } from 'astro';
import { verifyAdminSession } from '../../../lib/auth';
import { deleteMonthlyNotice, upsertMonthlyNotice } from '../../../lib/store';
import type { MonthlyNotice } from '../../../lib/types';

export const POST: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime?.env;
  const session = await verifyAdminSession(request, env);
  if (!session.authenticated) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  try {
    const body = (await request.json()) as any;
    if (body.action === 'delete' && body.id) {
      await deleteMonthlyNotice(env, String(body.id));
      return new Response(JSON.stringify({ ok: true }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (body.notice) {
      const saved = await upsertMonthlyNotice(env, body.notice as MonthlyNotice);
      return new Response(JSON.stringify({ ok: true, notice: saved }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ error: 'Invalid payload' }), { status: 400 });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err?.message || 'Error' }), { status: 500 });
  }
};
