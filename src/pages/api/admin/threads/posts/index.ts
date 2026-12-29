import type { APIRoute } from 'astro';
import { verifyAdminSession } from '../../../../../lib/auth';
import { getThreadsEnvHealth, listPosts } from '../../../../../lib/threads/db';

export const GET: APIRoute = async ({ request, locals, url }) => {
  const env = locals.runtime?.env;
  const session = await verifyAdminSession(request, env);
  if (!session.authenticated) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  const health = await getThreadsEnvHealth(env);
  if (!health.databaseConnected || !health.schemaReady) {
    return new Response(JSON.stringify({ ok: true, posts: [], health }), {
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const status = url.searchParams.get('status') || undefined;
    const from = url.searchParams.get('from') || undefined;
    const to = url.searchParams.get('to') || undefined;
    const posts = await listPosts(env, { status, from, to, limit: 150 });
    return new Response(JSON.stringify({ ok: true, posts }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ ok: false, error: err?.message || '목록 조회 실패' }), { status: 500 });
  }
};
