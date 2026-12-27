import type { APIRoute } from 'astro';
import { getSiteSettings } from '../lib/store';

export const GET: APIRoute = async ({ locals }) => {
  const settings = await getSiteSettings(locals.runtime?.env);
  const baseUrl = settings.siteUrl.replace(/\/$/, '');
  const txt = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /api/',
    '',
    `Sitemap: ${baseUrl}/sitemap.xml`,
  ].join('\n');

  return new Response(txt, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
