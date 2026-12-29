import type { APIRoute } from 'astro';
import { verifyAdminSession } from '../../../lib/auth';
import {
  getAllApps,
  getAllArticles,
  getAllRegions,
  getIndexRecords,
  getKvBackend,
  getMonthlyNotices,
  getNaverSearchReport,
  getRecentStats,
  getReports,
  getSiteSettings,
  getVisitLogs,
} from '../../../lib/store';

export const GET: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime?.env;
  const session = await verifyAdminSession(request, env);
  if (!session.authenticated) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  const [settings, regions, apps, indexRecords, stats, reports, monthlyNotices, visitLogs, articles, naverReport] =
    await Promise.all([
      getSiteSettings(env),
      getAllRegions(env, true),
      getAllApps(env),
      getIndexRecords(env),
      getRecentStats(env, 90),
      getReports(env),
      getMonthlyNotices(env),
      getVisitLogs(env),
      getAllArticles(env, true),
      getNaverSearchReport(env),
    ]);

  const { status: kvStatus } = getKvBackend(env);

  const safeSettings = {
    ...settings,
    ga4ServiceAccountConfigured: Boolean(settings.ga4ServiceAccountJson || env?.GA4_SERVICE_ACCOUNT_JSON),
    ga4ServiceAccountJson: undefined,
  };

  return new Response(
    JSON.stringify({
      user: session.username,
      kvStatus,
      settings: safeSettings,
      regions,
      apps,
      indexRecords,
      stats,
      reports,
      monthlyNotices,
      visitLogs,
      articles,
      naverReport,
    }),
    { headers: { 'Content-Type': 'application/json' } }
  );
};
