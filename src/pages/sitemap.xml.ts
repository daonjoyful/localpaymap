import type { APIRoute } from 'astro';
import { getAllApps, getAllArticles, getAllRegions, getSiteSettings } from '../lib/store';
import { SIDO_LIST } from '../lib/format';

export const GET: APIRoute = async ({ locals }) => {
  const env = locals.runtime?.env;
  const [settings, regions, apps, articles] = await Promise.all([
    getSiteSettings(env),
    getAllRegions(env, false),
    getAllApps(env),
    getAllArticles(env, false),
  ]);
  const baseUrl = settings.siteUrl.replace(/\/$/, '');
  const today = new Date().toISOString().slice(0, 10);

  const staticPaths = [
    { loc: '/', priority: '1.0', changefreq: 'daily' },
    { loc: '/regions', priority: '0.9', changefreq: 'daily' },
    { loc: '/all', priority: '0.85', changefreq: 'weekly' },
    { loc: '/calendar', priority: '0.9', changefreq: 'daily' },
    { loc: '/compare', priority: '0.9', changefreq: 'daily' },
    { loc: '/calculator', priority: '0.9', changefreq: 'weekly' },
    { loc: '/apps', priority: '0.85', changefreq: 'weekly' },
    { loc: '/travel', priority: '0.85', changefreq: 'weekly' },
    { loc: '/articles', priority: '0.85', changefreq: 'daily' },
    { loc: '/guide', priority: '0.85', changefreq: 'monthly' },
    { loc: '/about', priority: '0.5', changefreq: 'monthly' },
    { loc: '/privacy', priority: '0.4', changefreq: 'monthly' },
    ...SIDO_LIST.map((s) => ({ loc: `/regions/${s.code}`, priority: '0.8', changefreq: 'daily' })),
  ];

  const visibleRegions = regions.filter((r) => !r.seo?.noindex);

  const urls = [
    ...staticPaths.map(
      (p) =>
        `  <url><loc>${baseUrl}${p.loc}</loc><lastmod>${today}</lastmod><changefreq>${p.changefreq}</changefreq><priority>${p.priority}</priority></url>`
    ),
    ...apps.map(
      (a) =>
        `  <url><loc>${baseUrl}/apps/${a.id}</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>0.8</priority></url>`
    ),
    ...articles.map(
      (art) =>
        `  <url><loc>${baseUrl}/articles/${art.slug}</loc><lastmod>${art.updatedAt || today}</lastmod><changefreq>weekly</changefreq><priority>0.8</priority></url>`
    ),
    ...visibleRegions.map(
      (r) =>
        `  <url><loc>${baseUrl}/gift/${r.id}</loc><lastmod>${r.updatedAt || today}</lastmod><changefreq>weekly</changefreq><priority>0.8</priority></url>`
    ),
    ...visibleRegions.map(
      (r) =>
        `  <url><loc>${baseUrl}/gift/${r.id}/merchants</loc><lastmod>${r.updatedAt || today}</lastmod><changefreq>weekly</changefreq><priority>0.75</priority></url>`
    ),
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`;

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
