import type { APIRoute } from 'astro';
import { verifyAdminSession } from '../../../../../../lib/auth';
import { addThreadsLog, getNeonSql, getPostById } from '../../../../../../lib/threads/db';
import type { ThreadsPost } from '../../../../../../lib/threads/types';

export const POST: APIRoute = async ({ params, request, locals }) => {
  const env = locals.runtime?.env;
  const session = await verifyAdminSession(request, env);
  if (!session.authenticated) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }
  const id = params.id;
  if (!id) return new Response(JSON.stringify({ error: 'Post ID required' }), { status: 400 });

  try {
    const existing = await getPostById(env, id);
    if (!existing) return new Response(JSON.stringify({ error: '게시물을 찾을 수 없습니다.' }), { status: 404 });
    const body = (await request.json().catch(() => ({}))) as { scheduled_at?: string };
    const nextStatus = body.scheduled_at || existing.scheduled_at ? 'scheduled' : 'approved';
    const nextSched = body.scheduled_at || existing.scheduled_at;

    const sql = getNeonSql(env);
    const rows = (await sql`
      UPDATE threads_posts
      SET
        status = ${nextStatus},
        approved_at = NOW(),
        approved_by = ${session.username || 'admin'},
        scheduled_at = ${nextSched}::timestamptz,
        last_error = NULL,
        updated_at = NOW()
      WHERE id = ${id}::uuid
      RETURNING *
    `) as ThreadsPost[];

    await addThreadsLog(env, {
      postId: id,
      eventType: 'approve',
      level: 'info',
      message: `관리자(${session.username})가 게시물을 승인했습니다 (${nextStatus}).`,
    });

    return new Response(JSON.stringify({ ok: true, post: rows[0] }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ ok: false, error: err?.message || '승인 실패' }), { status: 500 });
  }
};
