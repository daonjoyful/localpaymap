import type { APIRoute } from 'astro';
import { verifyAdminSession } from '../../../../lib/auth';
import {
  countPublishedTodayKst,
  getSafeAccounts,
  getSchedule,
  getThreadsEnvHealth,
  listLatestMetricsWithPosts,
  listLogs,
  listPosts,
} from '../../../../lib/threads/db';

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
    return json({
      ok: true,
      health,
      account: null,
      schedule: null,
      summary: {
        pendingApproval: 0,
        publishedToday: 0,
        failedCount: 0,
        scheduledCount: 0,
        views7d: 0,
        replies7d: 0,
        sessions7d: 0,
        views30d: 0,
        replies30d: 0,
        sessions30d: 0,
      },
      failedPosts: [],
      todayPosts: [],
      recentLogs: [],
    });
  }

  try {
    const [accounts, schedule, posts, metricsRows, publishedToday, recentLogs] = await Promise.all([
      getSafeAccounts(env),
      getSchedule(env),
      listPosts(env, { limit: 100 }),
      listLatestMetricsWithPosts(env),
      countPublishedTodayKst(env),
      listLogs(env, 12),
    ]);

    const activeAccount = accounts.find((a) => a.is_active) || null;
    const now = Date.now();
    const d7 = now - 7 * 86400000;
    const d30 = now - 30 * 86400000;

    let views7d = 0;
    let replies7d = 0;
    let sessions7d = 0;
    let views30d = 0;
    let replies30d = 0;
    let sessions30d = 0;

    for (const row of metricsRows) {
      const pubTime = row.post.published_at ? new Date(row.post.published_at).getTime() : 0;
      const m = row.metric;
      if (!m) continue;
      if (pubTime >= d30) {
        views30d += m.views;
        replies30d += m.replies;
        sessions30d += m.site_sessions;
      }
      if (pubTime >= d7) {
        views7d += m.views;
        replies7d += m.replies;
        sessions7d += m.site_sessions;
      }
    }

    const kstToday = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
    const todayPosts = posts.filter((p) => {
      const refDate = p.scheduled_at || p.created_at;
      const kstDate = new Date(new Date(refDate).getTime() + 9 * 3600000).toISOString().slice(0, 10);
      return kstDate === kstToday;
    });

    const failedPosts = posts.filter((p) => p.status === 'failed');

    return json({
      ok: true,
      health,
      account: activeAccount,
      schedule,
      summary: {
        pendingApproval: posts.filter((p) => p.status === 'pending_approval').length,
        publishedToday,
        failedCount: failedPosts.length,
        scheduledCount: posts.filter((p) => p.status === 'approved' || p.status === 'scheduled').length,
        views7d,
        replies7d,
        sessions7d,
        views30d,
        replies30d,
        sessions30d,
      },
      failedPosts: failedPosts.slice(0, 10),
      todayPosts,
      recentLogs,
    });
  } catch (err: any) {
    return json({ ok: false, health, error: err?.message || '대시보드 조회 실패' }, 500);
  }
};
