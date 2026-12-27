import type { APIRoute } from 'astro';
import { verifyAdminSession } from '../../../lib/auth';
import { getAllRegions, getSiteSettings, updateIndexRecords } from '../../../lib/store';
import type { IndexRecord } from '../../../lib/types';

async function submitDualIndexNow(baseUrl: string, key: string, urlList: string[]) {
  const host = new URL(baseUrl).host;
  const payload = JSON.stringify({
    host,
    key,
    keyLocation: `${baseUrl}/${key}.txt`,
    urlList: urlList.slice(0, 10000),
  });
  const endpoints: Array<[string, string]> = [
    ['네이버 IndexNow', 'https://searchadvisor.naver.com/indexnow'],
    ['Bing / IndexNow', 'https://api.indexnow.org/indexnow'],
  ];

  const engineResults = await Promise.all(
    endpoints.map(async ([label, url]) => {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8000);
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
          body: payload,
          signal: controller.signal,
        });
        clearTimeout(timer);
        return { label, status: res.status, ok: res.status === 200 || res.status === 202 };
      } catch (e: any) {
        return { label, status: 0, ok: false, error: e?.message || '네트워크 오류' };
      }
    })
  );

  return engineResults;
}

export const POST: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime?.env;
  const session = await verifyAdminSession(request, env);
  if (!session.authenticated) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  try {
    const body = (await request.json()) as any;

    // Action 1: Update status records manually
    if (body.action === 'update_status' && body.updates) {
      const records = await updateIndexRecords(env, body.updates);
      return new Response(JSON.stringify({ ok: true, records }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Action 2: Submit selected URLs OR full sitemap.xml URLs to Naver + Bing IndexNow simultaneously
    if (body.action === 'indexnow' || body.action === 'indexnow_sitemap') {
      const settings = await getSiteSettings(env);
      const baseUrl = settings.siteUrl.replace(/\/$/, '');

      let paths: string[] = [];
      let urlList: string[] = [];

      if (body.action === 'indexnow_sitemap') {
        const reqUrl = new URL(request.url);
        const fetchOrigin =
          reqUrl.hostname === 'localhost' || reqUrl.hostname === '127.0.0.1' ? reqUrl.origin : baseUrl;
        const smRes = await fetch(`${fetchOrigin}/sitemap.xml`);
        if (!smRes.ok) {
          return new Response(JSON.stringify({ ok: false, error: `사이트맵 조회 실패 (HTTP ${smRes.status})` }), {
            status: 502,
          });
        }
        const smXml = await smRes.text();
        urlList = [...smXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).filter((u) => u.startsWith(baseUrl));
        paths = urlList.map((u) => {
          try {
            return new URL(u).pathname;
          } catch {
            return '/';
          }
        });
      } else {
        paths = Array.isArray(body.paths) && body.paths.length > 0 ? body.paths : ['/'];
        urlList = paths.map((p) => (p.startsWith('http') ? p : `${baseUrl}${p.startsWith('/') ? p : '/' + p}`));
      }

      const engineResults = await submitDualIndexNow(baseUrl, settings.indexNowKey, urlList);
      const naverRes = engineResults[0];
      const bingRes = engineResults[1];
      const summaryParts = engineResults.map((r) => `${r.label}: HTTP ${r.status || 'ERR'}`);
      const indexNowMessage = `${urlList.length}건 전송 완료 (${summaryParts.join(' · ')})`;

      const now = new Date().toISOString();
      const updates: Record<string, Partial<IndexRecord>> = {};
      for (const p of paths) {
        updates[p] = {
          naverStatus: naverRes?.ok ? 'submitted' : 'unknown',
          bingStatus: bingRes?.ok ? 'submitted' : 'unknown',
          lastSubmittedAt: now,
          note: indexNowMessage,
        };
      }
      const records = await updateIndexRecords(env, updates);

      return new Response(
        JSON.stringify({
          ok: engineResults.some((r) => r.ok),
          submittedCount: urlList.length,
          engineResults,
          message: indexNowMessage,
          records,
        }),
        { headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Action 3: Health check external official municipality URLs (batch up to 15 at a time)
    if (body.action === 'check_links') {
      const regionIds: string[] = Array.isArray(body.regionIds) ? body.regionIds.slice(0, 15) : [];
      const regions = await getAllRegions(env, true);
      const targets = regions.filter((r) => regionIds.includes(r.id) && r.officialUrl);
      const now = new Date().toISOString();
      const updates: Record<string, Partial<IndexRecord>> = {};
      const results: { id: string; url: string; status: number }[] = [];

      await Promise.all(
        targets.map(async (r) => {
          let code = 0;
          try {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 5000);
            const res = await fetch(r.officialUrl, {
              method: 'HEAD',
              redirect: 'follow',
              signal: controller.signal,
              headers: { 'User-Agent': 'LocalPayMapHealthChecker/1.0' },
            });
            clearTimeout(timer);
            code = res.status;
          } catch {
            code = 0;
          }
          results.push({ id: r.id, url: r.officialUrl, status: code });
          updates[`/gift/${r.id}`] = {
            externalUrlStatus: code,
            lastCheckedAt: now,
          };
        })
      );

      const records = await updateIndexRecords(env, updates);
      return new Response(JSON.stringify({ ok: true, results, records }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Unknown action' }), { status: 400 });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err?.message || 'Error' }), { status: 500 });
  }
};
