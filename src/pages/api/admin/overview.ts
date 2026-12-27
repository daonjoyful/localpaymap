import type { APIRoute } from 'astro';
import { verifyAdminSession } from '../../../lib/auth';
import {
  getAllApps,
  getAllRegions,
  getIndexRecords,
  getKvBackend,
  getRecentStats,
  getReports,
  getSiteSettings,
} from '../../../lib/store';

export const GET: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime?.env;
  const session = await verifyAdminSession(request, env);
  if (!session.authenticated) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  const [settings, regions, apps, indexRecords, stats, reports] = await Promise.all([
    getSiteSettings(env),
    getAllRegions(env, true),
    getAllApps(env),
    getIndexRecords(env),
    getRecentStats(env, 30),
    getReports(env),
  ]);

  const { status: kvStatus } = getKvBackend(env);

  return new Response(
    JSON.stringify({
      user: session.username,
      kvStatus,
      settings,
      regions,
      apps,
      indexRecords,
      stats,
      reports,
    }),
    { headers: { 'Content-Type': 'application/json' } }
  );
};
