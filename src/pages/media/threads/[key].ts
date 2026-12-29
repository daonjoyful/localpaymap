import type { APIRoute } from 'astro';

export const GET: APIRoute = async ({ params, locals }) => {
  const key = String(params.key || '').trim();
  if (!key || !/^[a-zA-Z0-9._-]+$/.test(key)) {
    return new Response('Not Found', { status: 404 });
  }

  const bucket = locals.runtime?.env?.THREADS_MEDIA;
  if (!bucket) {
    return new Response('Media storage unavailable', { status: 503 });
  }

  const obj = await bucket.get(key);
  if (!obj) {
    return new Response('Not Found', { status: 404 });
  }

  const headers = new Headers();
  headers.set('Content-Type', obj.httpMetadata?.contentType || (key.endsWith('.jpg') ? 'image/jpeg' : 'image/png'));
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  headers.set('ETag', obj.httpEtag);
  return new Response(obj.body, { headers });
};
