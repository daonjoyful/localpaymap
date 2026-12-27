import type { APIRoute } from 'astro';
import {
  classifyReferrer,
  classifySection,
  extractReferrerQuery,
  recordAnalyticsEvent,
  recordVisitLog,
  type TrackEventPayload,
} from '../../lib/store';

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

    const ua = request.headers.get('user-agent') || '';
    const isMobile = /Android|iPhone|iPad|iPod|Mobile|Windows Phone|BlackBerry/i.test(ua);
    const device: 'mobile' | 'desktop' = body.device || (isMobile ? 'mobile' : 'desktop');
    const cleanPath = (body.path || '/').slice(0, 140);
    const section = body.section || classifySection(cleanPath);
    const isPageHit = body.type === 'pageview' || body.type === 'region_view';

    const host = new URL(request.url).host;
    const rawRef = (body.referrer || '').trim();
    const source = isPageHit ? classifyReferrer(rawRef, host) : undefined;
    const externalRef = source && source !== 'internal' && source !== 'direct' ? rawRef.slice(0, 220) : '';
    const refQuery = externalRef ? extractReferrerQuery(externalRef) : '';

    const tasks: Promise<void>[] = [
      recordAnalyticsEvent(env, {
        ...body,
        ...(isPageHit ? { device, section, source } : {}),
      }),
    ];

    if (isPageHit && source) {
      tasks.push(
        recordVisitLog(env, {
          path: cleanPath,
          title: (body.title || cleanPath || '/').slice(0, 100),
          source,
          device,
          section,
          ...(externalRef ? { referrerUrl: externalRef } : {}),
          ...(refQuery ? { query: refQuery } : {}),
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
