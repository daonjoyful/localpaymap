import type { APIRoute } from 'astro';
import { verifyAdminSession } from '../../../../lib/auth';
import { getThreadsEnvHealth, listLogs } from '../../../../lib/threads/db';

export const GET: APIRoute = async ({ request, locals, url }) => {
  const env = locals.runtime?.env;
  const session = await verifyAdminSession(request, env);
  if (!session.authenticated) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  const health = await getThreadsEnvHealth(env);
  if (!health.databaseConnected || !health.schemaReady) {
    return new Response(JSON.stringify({ ok: true, logs: [], health }), {
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const limit = Number(url.searchParams.get('limit') || '120') || 120;
  const logs = await listLogs(env, limit);
  return new Response(JSON.stringify({ ok: true, logs }), {
    headers: { 'Content-Type': 'application/json' },
  });
};
