import type { APIRoute } from 'astro';
import { verifyAdminSession } from '../../../../../../lib/auth';
import { publishPostSafely } from '../../../../../../lib/threads/orchestrator';

export const POST: APIRoute = async ({ params, request, locals }) => {
  const env = locals.runtime?.env;
  const session = await verifyAdminSession(request, env);
  if (!session.authenticated) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }
  const id = params.id;
  if (!id) return new Response(JSON.stringify({ error: 'Post ID required' }), { status: 400 });

  const result = await publishPostSafely(env, id, { actor: session.username || 'admin' });
  return new Response(JSON.stringify(result), {
    status: result.ok ? 200 : result.rateLimited ? 429 : 400,
    headers: { 'Content-Type': 'application/json' },
  });
};
