import type { APIRoute } from 'astro';
import { verifyAdminSession } from '../../../lib/auth';
import { deleteArticle, upsertArticle } from '../../../lib/store';
import type { ArticleItem } from '../../../lib/types';

export const POST: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime?.env;
  const session = await verifyAdminSession(request, env);
  if (!session.authenticated) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  try {
    const body = (await request.json()) as any;
    if (body.action === 'delete' && body.id) {
      await deleteArticle(env, String(body.id));
      return new Response(JSON.stringify({ ok: true }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (body.article) {
      const saved = await upsertArticle(env, body.article as ArticleItem);
      return new Response(JSON.stringify({ ok: true, article: saved }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ error: 'Invalid payload' }), { status: 400 });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err?.message || 'Error' }), { status: 500 });
  }
};
