import type { APIRoute } from 'astro';
import { classifyReferrer, recordAnalyticsEvent, recordVisitLog, type TrackEventPayload } from '../../lib/store';

export const POST: APIRoute = async ({ request, locals }) => {
  try {
    const body = (await request.json()) as TrackEventPayload & {
      path?: string;
      title?: string;
      referrer?: string;
    };
    if (!body || !body.type) {
      return new Response(JSON.stringify({ ok: false }), { status: 400 });
    }
    const env = locals.runtime?.env;

    const tasks: Promise<void>[] = [recordAnalyticsEvent(env, body)];

    if (body.type === 'pageview' || body.type === 'region_view') {
      const host = new URL(request.url).host;
      const source = classifyReferrer(body.referrer || '', host);
      tasks.push(
        recordVisitLog(env, {
          path: (body.path || '/').slice(0, 140),
          title: (body.title || body.path || '/').slice(0, 100),
          source,
        })
      );
    }

    const combined = Promise.all(tasks).then(() => undefined);
    if (locals.runtime?.ctx?.waitUntil) {
      locals.runtime.ctx.waitUntil(combined);
    } else {
      await combined;
    }

    return new Response(JSON.stringify({ ok: true }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch {
    return new Response(JSON.stringify({ ok: false }), { status: 400 });
  }
};
