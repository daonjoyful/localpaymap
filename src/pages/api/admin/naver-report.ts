import type { APIRoute } from 'astro';
import { verifyAdminSession } from '../../../lib/auth';
import { saveNaverSearchReport } from '../../../lib/store';
import type { NaverSearchReport } from '../../../lib/types';

export const POST: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime?.env;
  const session = await verifyAdminSession(request, env);
  if (!session.authenticated) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  try {
    const body = (await request.json()) as { report?: NaverSearchReport };
    if (!body?.report) {
      return new Response(JSON.stringify({ error: 'Invalid report payload' }), { status: 400 });
    }
    const saved = await saveNaverSearchReport(env, body.report);
    return new Response(JSON.stringify({ ok: true, report: saved }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err?.message || 'Error' }), { status: 500 });
  }
};
