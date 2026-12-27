import type { APIRoute } from 'astro';
import { getAllArticles, getMonthlyNotices, getSiteSettings } from '../lib/store';

function escXml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function toRfc822(dateStr?: string): string {
  const d = dateStr ? new Date(dateStr) : new Date();
  return Number.isNaN(d.getTime()) ? new Date().toUTCString() : d.toUTCString();
}

export const GET: APIRoute = async ({ locals }) => {
  const env = locals.runtime?.env;
  const [settings, articles, notices] = await Promise.all([
    getSiteSettings(env),
    getAllArticles(env, false),
    getMonthlyNotices(env),
  ]);

  const base = settings.siteUrl.replace(/\/$/, '');
  const nowRfc = new Date().toUTCString();

  const items: string[] = [];

  for (const a of articles) {
    const link = `${base}/articles/${a.slug}`;
    items.push(`    <item>
      <title>${escXml(a.title)}</title>
      <link>${escXml(link)}</link>
      <guid isPermaLink="true">${escXml(link)}</guid>
      <category>${escXml(a.category)}</category>
      <description>${escXml(a.summary)}</description>
      <pubDate>${toRfc822(a.publishedAt || a.updatedAt)}</pubDate>
    </item>`);
  }

  for (const n of notices.slice(0, 15)) {
    const link = n.regionId ? `${base}/gift/${n.regionId}` : `${base}/calendar`;
    items.push(`    <item>
      <title>${escXml(`[${n.month} ${n.category}] ${n.title}`)}</title>
      <link>${escXml(link)}</link>
      <guid isPermaLink="false">${escXml(`notice-${n.id}`)}</guid>
      <category>${escXml(n.category)}</category>
      <description>${escXml(n.summary)}</description>
      <pubDate>${toRfc822(n.createdAt)}</pubDate>
    </item>`);
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escXml(settings.siteName)} — ${escXml(settings.tagline)}</title>
    <link>${escXml(base)}</link>
    <atom:link href="${escXml(`${base}/rss.xml`)}" rel="self" type="application/rss+xml" />
    <description>${escXml(settings.tagline)}</description>
    <language>ko</language>
    <lastBuildDate>${nowRfc}</lastBuildDate>
${items.join('\n')}
  </channel>
</rss>`;

  return new Response(xml, {
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=1800',
    },
  });
};
