import type { APIRoute } from 'astro';
import { verifyAdminSession } from '../../../../../../lib/auth';
import { addThreadsLog, getNeonSql, getPostById } from '../../../../../../lib/threads/db';
import type { ThreadsPost } from '../../../../../../lib/threads/types';

export const PATCH: APIRoute = async ({ params, request, locals }) => {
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
      return new Response(JSON.stringify({ error: '이미 발행되었거나 발행 중인 게시물은 수정할 수 없습니다.' }), { status: 400 });
    }

    const body = (await request.json()) as Partial<ThreadsPost>;
    const nextBody = body.body_text !== undefined ? String(body.body_text).trim() : existing.body_text;
    const splitParts = nextBody.split(/\r?\n---\r?\n/).map((s) => s.trim()).filter(Boolean);
    for (const part of splitParts) {
      if (part.length > 500) {
        return new Response(JSON.stringify({ error: '각 타래(--- 구분)는 500자를 초과할 수 없습니다.' }), { status: 400 });
      }
    }
    const nextTags = Array.isArray(body.hashtags)
      ? body.hashtags.map((t) => String(t).replace(/^#+/, '').trim()).filter(Boolean).slice(0, 5)
      : existing.hashtags;
    const nextMediaUrl = body.media_url !== undefined ? String(body.media_url).trim() : existing.media_url;
    const nextMediaType = nextMediaUrl ? 'IMAGE' : 'TEXT';

    const nextSourceData = {
      ...(existing.source_data || {}),
      ...(body.source_data && typeof body.source_data === 'object'
        ? { attachLinkReply: Boolean(body.source_data.attachLinkReply) }
        : {}),
      threadParts: splitParts.length >= 2 ? splitParts : undefined,
      manuallyReviewed: true,
    };

    const sql = getNeonSql(env);
    const rows = (await sql`
      UPDATE threads_posts
      SET
        title = ${body.title !== undefined ? String(body.title).trim() : existing.title},
        body_text = ${nextBody},
        hashtags = ${JSON.stringify(nextTags)}::jsonb,
        alt_text = ${body.alt_text !== undefined ? String(body.alt_text).trim() : existing.alt_text},
        target_url = ${body.target_url !== undefined ? String(body.target_url).trim() : existing.target_url},
        media_url = ${nextMediaUrl},
        media_type = ${nextMediaType},
        source_data = ${JSON.stringify(nextSourceData)}::jsonb,
        scheduled_at = ${body.scheduled_at !== undefined ? body.scheduled_at : existing.scheduled_at}::timestamptz,
        updated_at = NOW()
      WHERE id = ${id}::uuid
      RETURNING *
    `) as ThreadsPost[];

    await addThreadsLog(env, {
      postId: id,
      eventType: 'edit',
      level: 'info',
      message: `관리자(${session.username})가 게시물 문구/예약/이미지를 수정했습니다.`,
    });

    return new Response(JSON.stringify({ ok: true, post: rows[0] }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ ok: false, error: err?.message || '수정 실패' }), { status: 500 });
  }
};

export const DELETE: APIRoute = async ({ params, request, locals }) => {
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
    if (existing.status === 'publishing') {
      return new Response(JSON.stringify({ error: '현재 발행 중인 게시물은 삭제할 수 없습니다.' }), { status: 400 });
    }

    // Clean up R2 card image if attached
    if (existing.media_url && env?.THREADS_MEDIA) {
      const m = existing.media_url.match(/\/media\/threads\/([^/?#]+)$/);
      if (m?.[1]) {
        try {
          await env.THREADS_MEDIA.delete(`threads/${m[1]}`);
        } catch {
          // ignore R2 cleanup errors
        }
      }
    }

    const sql = getNeonSql(env);
    await sql`DELETE FROM threads_posts WHERE id = ${id}::uuid`;

    await addThreadsLog(env, {
      postId: null,
      eventType: 'delete',
      level: 'info',
      message: `관리자(${session.username})가 게시물 초안을 삭제했습니다: ${existing.title} (${existing.region_name})`,
    });

    return new Response(JSON.stringify({ ok: true, deletedId: id }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ ok: false, error: err?.message || '삭제 실패' }), { status: 500 });
  }
};
