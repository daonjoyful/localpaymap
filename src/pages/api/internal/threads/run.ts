import type { APIRoute } from 'astro';
import { timingSafeEqual } from '../../../../lib/auth';
import { addThreadsLog, getThreadsEnvHealth } from '../../../../lib/threads/db';
import { runScheduledJob } from '../../../../lib/threads/orchestrator';

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

export const POST: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime?.env;
  const expectedSecret = String(env?.CRON_SECRET || '').trim();
  if (expectedSecret.length < 16) {
    return json({ ok: false, error: 'CRON_SECRET is not configured' }, 503);
  }

  const headerSecret =
    request.headers.get('x-cron-secret') ||
    (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();

  if (!headerSecret || !timingSafeEqual(headerSecret, expectedSecret)) {
    return json({ ok: false, error: 'Unauthorized' }, 401);
  }

  const health = await getThreadsEnvHealth(env);
  if (!health.databaseConnected || !health.schemaReady) {
    return json({ ok: false, skipped: true, reason: 'Neon DB가 아직 연결/초기화되지 않았습니다.' }, 200);
  }

  try {
    const body = (await request.json().catch(() => ({}))) as {
      task?: 'generate' | 'publish' | 'metrics' | 'all';
      slot?: number;
    };
    const task = body.task || 'all';
    const slot = body.slot ? Number(body.slot) : undefined;
    const result = await runScheduledJob(env, task, slot);
    await addThreadsLog(env, {
      eventType: `cron_${task}`,
      level: 'info',
      message: `스케줄러 실행(${task}): ${result.skipped ? String(result.reason) : '정상 처리'}`,
      metadata: result,
    });
    return json({ ok: true, ...result });
  } catch (err: any) {
    await addThreadsLog(env, {
      eventType: 'cron_error',
      level: 'error',
      message: err?.message || '스케줄러 실행 오류',
    });
    return json({ ok: false, error: err?.message || 'Internal scheduler error' }, 500);
  }
};
