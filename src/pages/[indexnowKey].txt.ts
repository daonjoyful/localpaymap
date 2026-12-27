import type { APIRoute } from 'astro';
import { getSiteSettings } from '../lib/store';

export const GET: APIRoute = async ({ params, locals }) => {
  const settings = await getSiteSettings(locals.runtime?.env);
  if (!settings.indexNowKey || params.indexnowKey !== settings.indexNowKey) {
    return new Response('Not Found', { status: 404 });
  }
  return new Response(settings.indexNowKey, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
