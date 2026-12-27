import type { APIRoute } from 'astro';
import { verifyAdminSession } from '../../../lib/auth';
import { updateReportStatus } from '../../../lib/store';

export const POST: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime?.env;
  const session = await verifyAdminSession(request, env);
  if (!session.authenticated) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  try {
    const { id, status, applyToRegion } = (await request.json()) as any;
    if (!id || !['approved', 'rejected'].includes(status)) {
      return new Response(JSON.stringify({ error: 'Invalid request' }), { status: 400 });
    }
    const updated = await updateReportStatus(env, String(id), status, Boolean(applyToRegion));
    return new Response(JSON.stringify({ ok: true, report: updated }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err?.message || 'Error' }), { status: 500 });
  }
};
