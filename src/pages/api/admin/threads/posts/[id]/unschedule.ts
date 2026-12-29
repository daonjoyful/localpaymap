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
    if (existing.status === 'published' || existing.status === 'publishing') {
      return new Response(JSON.stringify({ error: '이미 발행되었거나 발행 중인 게시물은 예약 해제할 수 없습니다.' }), { status: 400 });
    }

    const sql = getNeonSql(env);
    const rows = (await sql`
      UPDATE threads_posts
      SET status = 'draft', scheduled_at = NULL, approved_at = NULL, updated_at = NOW()
      WHERE id = ${id}::uuid
      RETURNING *
    `) as ThreadsPost[];

    await addThreadsLog(env, {
      postId: id,
      eventType: 'unschedule',
      level: 'info',
      message: `관리자(${session.username})가 게시물 예약을 해제했습니다 (${existing.title})`,
    });

    return new Response(JSON.stringify({ ok: true, post: rows[0] }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ ok: false, error: err?.message || '예약 해제 실패' }), { status: 500 });
  }
};
