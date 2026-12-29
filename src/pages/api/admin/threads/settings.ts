import type { APIRoute } from 'astro';
import { verifyAdminSession } from '../../../../lib/auth';
import {
  addThreadsLog,
  disconnectAccount,
  ensureThreadsSchema,
  getSafeAccounts,
  getSchedule,
  getThreadsEnvHealth,
  updateSchedule,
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
    return json({ ok: true, health, accounts: [], schedule: null });
  }

  try {
    const [accounts, schedule] = await Promise.all([getSafeAccounts(env), getSchedule(env)]);
    return json({ ok: true, health, accounts, schedule });
  } catch (err: any) {
    return json({ ok: false, health, error: err?.message || '설정 조회 실패' }, 500);
  }
};

export const PUT: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime?.env;
  const session = await verifyAdminSession(request, env);
  if (!session.authenticated) return json({ error: 'Unauthorized' }, 401);

  try {
    const body = (await request.json()) as any;

    if (body.action === 'init_schema') {
      const tables = await ensureThreadsSchema(env);
      await addThreadsLog(env, {
        eventType: 'schema_init',
        level: 'info',
        message: `Neon threads_* 스키마 초기화 완료 (${tables.length}개 테이블)`,
      });
      return json({ ok: true, tables });
    }

    if (body.action === 'disconnect_account' && body.accountId) {
      await disconnectAccount(env, String(body.accountId));
      await addThreadsLog(env, {
        accountId: String(body.accountId),
        eventType: 'account_disconnect',
        level: 'warn',
        message: `관리자(${session.username})가 Threads 계정 연결을 해제하고 자동화를 중지했습니다.`,
      });
      return json({ ok: true });
    }

    const updated = await updateSchedule(env, body.schedule || body);
    await addThreadsLog(env, {
      eventType: 'settings_update',
      level: 'info',
      message: `스레드 자동화 설정 저장 (자동화:${updated.is_enabled ? 'ON' : 'OFF'}, 승인모드:${updated.approval_mode ? 'ON' : 'OFF'}, 일 ${updated.posts_per_day}건)`,
    });
    return json({ ok: true, schedule: updated });
  } catch (err: any) {
    return json({ ok: false, error: err?.message || '설정 저장 실패' }, 500);
  }
};
