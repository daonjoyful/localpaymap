import type { APIRoute } from 'astro';
import { recordAnalyticsEvent, type TrackEventPayload } from '../../lib/store';

export const POST: APIRoute = async ({ request, locals }) => {
  try {
    const body = (await request.json()) as TrackEventPayload;
    if (!body || !body.type) {
      return new Response(JSON.stringify({ ok: false }), { status: 400 });
    }
    const env = locals.runtime?.env;
    const promise = recordAnalyticsEvent(env, body);
    if (locals.runtime?.ctx?.waitUntil) {
      locals.runtime.ctx.waitUntil(promise);
    } else {
      await promise;
    }
    return new Response(JSON.stringify({ ok: true }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch {
    return new Response(JSON.stringify({ ok: false }), { status: 400 });
  }
};
