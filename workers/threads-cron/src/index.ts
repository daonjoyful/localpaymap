interface Env {
  TARGET_ENDPOINT: string;
  CRON_SECRET: string;
}

function resolveTaskFromCron(cron: string): 'generate' | 'publish' | 'metrics' {
  if (cron === '30 2 * * *') return 'generate';   // 11:30 KST daily draft generation
  if (cron === '30 15 * * *') return 'metrics';   // 00:30 KST daily metrics + token refresh
  return 'publish';                               // Hourly scheduled publish check
}

export default {
  async scheduled(controller: ScheduledController, env: Env, _ctx: ExecutionContext): Promise<void> {
    const task = resolveTaskFromCron(controller.cron);
    const endpoint = (env.TARGET_ENDPOINT || 'https://localpay.fairy93.com/api/internal/threads/run').trim();
    const secret = (env.CRON_SECRET || '').trim();

    if (!secret) {
      console.error('[threads-cron] CRON_SECRET is not configured');
      return;
    }

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Cron-Secret': secret,
        },
        body: JSON.stringify({ task }),
      });
      console.log(`[threads-cron] task=${task} cron="${controller.cron}" status=${res.status}`);
    } catch (err) {
      console.error(`[threads-cron] task=${task} network error:`, err instanceof Error ? err.message : String(err));
    }
  },

  async fetch(_request: Request): Promise<Response> {
    return new Response(
      JSON.stringify({ ok: true, worker: 'localpaymap-threads-cron', schedule: ['11:30 KST generate', 'hourly publish', '00:30 KST metrics'] }),
      { headers: { 'Content-Type': 'application/json' } }
    );
  },
};
