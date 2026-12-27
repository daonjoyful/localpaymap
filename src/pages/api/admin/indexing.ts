import type { APIRoute } from 'astro';
import { verifyAdminSession } from '../../../lib/auth';
import { getAllRegions, getSiteSettings, updateIndexRecords } from '../../../lib/store';
import type { IndexRecord } from '../../../lib/types';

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

    // Action 2: Submit URLs to IndexNow (Naver, Bing, Yandex, etc.)
    if (body.action === 'indexnow') {
      const settings = await getSiteSettings(env);
      const baseUrl = settings.siteUrl.replace(/\/$/, '');
      const host = new URL(baseUrl).host;
      const paths: string[] = Array.isArray(body.paths) && body.paths.length > 0 ? body.paths : ['/'];
      const urlList = paths.map((p) => (p.startsWith('http') ? p : `${baseUrl}${p.startsWith('/') ? p : '/' + p}`));

      let indexNowHttpStatus = 0;
      let indexNowMessage = '';
      try {
        const res = await fetch('https://api.indexnow.org/indexnow', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
          body: JSON.stringify({
            host,
            key: settings.indexNowKey,
            keyLocation: `${baseUrl}/${settings.indexNowKey}.txt`,
            urlList: urlList.slice(0, 1000),
          }),
        });
        indexNowHttpStatus = res.status;
        indexNowMessage = res.ok
          ? `IndexNow 제출 성공 (HTTP ${res.status}, ${urlList.length}건)`
          : `IndexNow 응답 HTTP ${res.status} (배포된 실제 도메인에서 키 파일 확인 필요)`;
      } catch (e: any) {
        indexNowMessage = `IndexNow 요청 실패: ${e?.message || '네트워크 오류'}`;
      }

      const now = new Date().toISOString();
      const updates: Record<string, Partial<IndexRecord>> = {};
      for (const p of paths) {
        updates[p] = {
          naverStatus: indexNowHttpStatus >= 200 && indexNowHttpStatus < 300 ? 'submitted' : 'unknown',
          bingStatus: indexNowHttpStatus >= 200 && indexNowHttpStatus < 300 ? 'submitted' : 'unknown',
          lastSubmittedAt: now,
          note: indexNowMessage,
        };
      }
      const records = await updateIndexRecords(env, updates);

      return new Response(
        JSON.stringify({ ok: true, status: indexNowHttpStatus, message: indexNowMessage, records }),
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
