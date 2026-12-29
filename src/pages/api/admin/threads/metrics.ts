import type { APIRoute } from 'astro';
import { verifyAdminSession } from '../../../../lib/auth';
import { getThreadsEnvHealth, listLatestMetricsWithPosts } from '../../../../lib/threads/db';
import { collectMetricsAndRefreshTokens } from '../../../../lib/threads/orchestrator';

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

export const GET: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime?.env;
  const session = await verifyAdminSession(request, env);
  if (!session.authenticated) return json({ error: 'Unauthorized' }, 401);

  const health = await getThreadsEnvHealth(env);
  if (!health.databaseConnected || !health.schemaReady) {
    return json({ ok: true, items: [], byTopic: [], byWeekday: [], health });
  }

  try {
    const items = await listLatestMetricsWithPosts(env);
    const byTopicMap: Record<string, { topic: string; count: number; views: number; likes: number; replies: number; sessions: number }> = {};
    const byWeekdayMap: Record<number, { weekday: number; count: number; views: number; replies: number; sessions: number }> = {};

    for (const row of items) {
      const t = row.post.topic_type;
      if (!byTopicMap[t]) byTopicMap[t] = { topic: t, count: 0, views: 0, likes: 0, replies: 0, sessions: 0 };
      byTopicMap[t].count++;
      byTopicMap[t].views += row.metric?.views || 0;
      byTopicMap[t].likes += row.metric?.likes || 0;
      byTopicMap[t].replies += row.metric?.replies || 0;
      byTopicMap[t].sessions += row.metric?.site_sessions || 0;

      const pub = row.post.published_at ? new Date(new Date(row.post.published_at).getTime() + 9 * 3600000) : null;
      const wd = pub ? pub.getUTCDay() : 0;
      if (!byWeekdayMap[wd]) byWeekdayMap[wd] = { weekday: wd, count: 0, views: 0, replies: 0, sessions: 0 };
      byWeekdayMap[wd].count++;
      byWeekdayMap[wd].views += row.metric?.views || 0;
      byWeekdayMap[wd].replies += row.metric?.replies || 0;
      byWeekdayMap[wd].sessions += row.metric?.site_sessions || 0;
    }

    return json({
      ok: true,
      items,
      byTopic: Object.values(byTopicMap).sort((a, b) => b.views - a.views),
      byWeekday: Object.values(byWeekdayMap).sort((a, b) => a.weekday - b.weekday),
    });
  } catch (err: any) {
    return json({ ok: false, error: err?.message || '성과 조회 실패' }, 500);
  }
};

export const POST: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime?.env;
  const session = await verifyAdminSession(request, env);
  if (!session.authenticated) return json({ error: 'Unauthorized' }, 401);

  try {
    const result = await collectMetricsAndRefreshTokens(env);
    return json({ ok: true, ...result });
  } catch (err: any) {
    return json({ ok: false, error: err?.message || '지표 수집 실패' }, 500);
  }
};
