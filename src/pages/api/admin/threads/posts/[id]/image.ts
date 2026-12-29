import type { APIRoute } from 'astro';
import { verifyAdminSession } from '../../../../../../lib/auth';
import { getSiteSettings } from '../../../../../../lib/store';
import { addThreadsLog, getNeonSql } from '../../../../../../lib/threads/db';

const MAX_BYTES = 8 * 1024 * 1024; // 8MB Threads limit

export const POST: APIRoute = async ({ params, request, locals }) => {
  const env = locals.runtime?.env;
  const session = await verifyAdminSession(request, env);
  if (!session.authenticated) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }
  const id = params.id;
  if (!id) return new Response(JSON.stringify({ error: 'Post ID required' }), { status: 400 });

  const bucket = env?.THREADS_MEDIA;
  if (!bucket) {
    return new Response(JSON.stringify({ error: 'R2 버킷(THREADS_MEDIA)이 바인딩되지 않았습니다.' }), { status: 503 });
  }

  try {
    const contentType = request.headers.get('content-type') || '';
    let bytes: Uint8Array;
    let mime = 'image/png';

    if (contentType.includes('multipart/form-data')) {
      const form = await request.formData();
      const file = form.get('file');
      if (!file || !(file instanceof File)) {
        return new Response(JSON.stringify({ error: '이미지 파일이 필요합니다.' }), { status: 400 });
      }
      mime = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
      bytes = new Uint8Array(await file.arrayBuffer());
    } else {
      const body = (await request.json()) as { dataUrl?: string };
      const match = String(body.dataUrl || '').match(/^data:(image\/(?:png|jpeg));base64,(.+)$/);
      if (!match) {
        return new Response(JSON.stringify({ error: 'PNG 또는 JPEG 이미지 dataUrl이 필요합니다.' }), { status: 400 });
      }
      mime = match[1];
      const bin = atob(match[2]);
      bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    }

    if (bytes.byteLength === 0 || bytes.byteLength > MAX_BYTES) {
      return new Response(JSON.stringify({ error: '이미지 크기는 8MB 이하이어야 합니다.' }), { status: 400 });
    }

    const ext = mime === 'image/jpeg' ? 'jpg' : 'png';
    const key = `card-${id.slice(0, 8)}-${Date.now().toString(36)}.${ext}`;
    await bucket.put(key, bytes, {
      httpMetadata: { contentType: mime, cacheControl: 'public, max-age=31536000, immutable' },
    });

    const settings = await getSiteSettings(env);
    const baseUrl = settings.siteUrl.replace(/\/$/, '');
    const publicUrl = `${baseUrl}/media/threads/${key}`;

    // Save to Neon if this is a real post UUID (not 'preview')
    if (/^[0-9a-f-]{36}$/i.test(id)) {
      const sql = getNeonSql(env);
      await sql`
        UPDATE threads_posts
        SET media_url = ${publicUrl}, media_type = 'IMAGE', updated_at = NOW()
        WHERE id = ${id}::uuid
      `;
      await addThreadsLog(env, {
        postId: id,
        eventType: 'image_upload',
        level: 'info',
        message: `카드 이미지 R2 업로드 완료 (${Math.round(bytes.byteLength / 1024)}KB)`,
        metadata: { key, publicUrl },
      });
    }

    return new Response(JSON.stringify({ ok: true, media_url: publicUrl, key }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ ok: false, error: err?.message || '이미지 업로드 실패' }), { status: 500 });
  }
};
