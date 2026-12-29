import type { APIRoute } from 'astro';
import { verifyAdminSession } from '../../../../../../lib/auth';
import { addThreadsLog, getNeonSql } from '../../../../../../lib/threads/db';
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
    const body = (await request.json().catch(() => ({}))) as { reason?: string };
    const sql = getNeonSql(env);
    const rows = (await sql`
      UPDATE threads_posts
      SET status = 'rejected', last_error = ${body.reason || '관리자 반려'}, updated_at = NOW()
      WHERE id = ${id}::uuid
      RETURNING *
    `) as ThreadsPost[];

    await addThreadsLog(env, {
      postId: id,
      eventType: 'reject',
      level: 'info',
      message: `관리자(${session.username})가 게시물을 반려했습니다.${body.reason ? ` (${body.reason})` : ''}`,
    });

    return new Response(JSON.stringify({ ok: true, post: rows[0] }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ ok: false, error: err?.message || '반려 실패' }), { status: 500 });
  }
};
