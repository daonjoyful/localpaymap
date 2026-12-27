import type { APIRoute } from 'astro';
import { getSiteSettings } from '../lib/store';

export const GET: APIRoute = async ({ locals }) => {
  const settings = await getSiteSettings(locals.runtime?.env);
  const rawId = (settings.adsenseId || 'ca-pub-8620125805201461').trim();
  const pubId = rawId.startsWith('ca-') ? rawId.slice(3) : rawId;
  const line = `google.com, ${pubId}, DIRECT, f08c47fec0942fa0\n`;

  return new Response(line, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
