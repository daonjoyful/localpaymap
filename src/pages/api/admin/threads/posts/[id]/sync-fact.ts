import type { APIRoute } from 'astro';
import { verifyAdminSession } from '../../../../../../lib/auth';
import { recheckOrSyncPostFact } from '../../../../../../lib/threads/orchestrator';

export const POST: APIRoute = async ({ params, request, locals }) => {
  const env = locals.runtime?.env;
  const session = await verifyAdminSession(request, env);
  if (!session.authenticated) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }
  const id = params.id;
  if (!id) return new Response(JSON.stringify({ error: 'Post ID required' }), { status: 400 });

  try {
    const body = (await request.json().catch(() => ({}))) as { action?: 'recheck' | 'sync_and_regenerate' };
    const action = body.action === 'sync_and_regenerate' ? 'sync_and_regenerate' : 'recheck';
    const result = await recheckOrSyncPostFact(env, id, {
      action,
      actor: session.username || 'admin',
    });
    return new Response(JSON.stringify(result), {
      status: result.ok ? 200 : 400,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ ok: false, error: err?.message || '팩트체크 처리 실패' }), { status: 500 });
  }
};
