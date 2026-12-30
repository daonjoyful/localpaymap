import { DurableObject } from 'cloudflare:workers';

interface Env {
  TARGET_ENDPOINT: string;
  CRON_SECRET: string;
  SCHEDULER: DurableObjectNamespace<ThreadsSchedulerDO>;
}

const TICK_INTERVAL_MS = 5 * 60 * 1000; // Every 5 minutes cleanly aligned on the clock

function nextAlignedTickMs(nowMs = Date.now()): number {
  return Math.ceil((nowMs + 5000) / TICK_INTERVAL_MS) * TICK_INTERVAL_MS;
}

function getKstParts(nowMs = Date.now()) {
  const kst = new Date(nowMs + 9 * 3600 * 1000);
  const yyyy = kst.getUTCFullYear();
  const mm = String(kst.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(kst.getUTCDate()).padStart(2, '0');
  const hh = kst.getUTCHours();
  const mi = kst.getUTCMinutes();
  return {
    dateStr: `${yyyy}-${mm}-${dd}`,
    hhmmNum: hh * 100 + mi,
    label: `${yyyy}-${mm}-${dd} ${String(hh).padStart(2, '0')}:${String(mi).padStart(2, '0')} KST`,
  };
}

function formatKstIso(ms: number | null): string | null {
  if (!ms) return null;
  return getKstParts(ms).label;
}

export class ThreadsSchedulerDO extends DurableObject<Env> {
  private async callTarget(payload: Record<string, unknown>): Promise<{ ok: boolean; status: number; body: string }> {
    const endpoint = (this.env.TARGET_ENDPOINT || 'https://localpay.fairy93.com/api/internal/threads/run').trim();
    const secret = (this.env.CRON_SECRET || '').trim();
    if (!secret) {
      return { ok: false, status: 500, body: 'CRON_SECRET not configured' };
    }
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Cron-Secret': secret,
      },
      body: JSON.stringify(payload),
    });
    const text = await res.text().catch(() => '');
    return { ok: res.ok, status: res.status, body: text.slice(0, 300) };
  }

  async alarm(): Promise<void> {
    const nowMs = Date.now();
    // Always re-arm the next 5-minute alarm FIRST so the 24/7 loop never breaks even on network glitches
    const nextMs = nextAlignedTickMs(nowMs);
    await this.ctx.storage.setAlarm(nextMs);

    const kst = getKstParts(nowMs);
    const logs: Array<Record<string, unknown>> = [];

    try {
      // 1) Slot draft generation windows (idempotent in Postgres via daily-YYYYMMDD-slotN)
      let slotToGenerate = 0;
      if (kst.hhmmNum >= 810 && kst.hhmmNum < 825) slotToGenerate = 1;
      else if (kst.hhmmNum >= 1140 && kst.hhmmNum < 1155) slotToGenerate = 2;
      else if (kst.hhmmNum >= 1910 && kst.hhmmNum < 1925) slotToGenerate = 3;

      if (slotToGenerate > 0) {
        const genKey = `gen:${kst.dateStr}:slot${slotToGenerate}`;
        const alreadyGen = await this.ctx.storage.get<boolean>(genKey);
        if (!alreadyGen) {
          const genRes = await this.callTarget({ task: 'generate', slot: slotToGenerate });
          logs.push({ task: 'generate', slot: slotToGenerate, status: genRes.status, ok: genRes.ok });
          if (genRes.ok) {
            await this.ctx.storage.put(genKey, true);
          }
        }
      }

      // 2) Sweep due approved / scheduled / 10-min no-reply posts every 5 minutes
      const pubRes = await this.callTarget({ task: 'publish' });
      logs.push({ task: 'publish', status: pubRes.status, ok: pubRes.ok, summary: pubRes.body });

      // 3) Nightly metrics & 60-day token auto-refresh (23:10~23:25 KST, once per day)
      if (kst.hhmmNum >= 2310 && kst.hhmmNum < 2325) {
        const metKey = `metrics:${kst.dateStr}`;
        const alreadyMet = await this.ctx.storage.get<boolean>(metKey);
        if (!alreadyMet) {
          const metRes = await this.callTarget({ task: 'metrics' });
          logs.push({ task: 'metrics', status: metRes.status, ok: metRes.ok });
          if (metRes.ok) {
            await this.ctx.storage.put(metKey, true);
          }
        }
      }
    } catch (err) {
      logs.push({ error: err instanceof Error ? err.message : String(err) });
    }

    await this.ctx.storage.put('lastRun', {
      atKst: kst.label,
      nextAlarmKst: formatKstIso(nextMs),
      logs,
    });
  }

  async arm(runImmediately = false): Promise<Record<string, unknown>> {
    const existing = await this.ctx.storage.getAlarm();
    const nextMs = existing && existing > Date.now() ? existing : nextAlignedTickMs(Date.now());
    await this.ctx.storage.setAlarm(nextMs);
    if (runImmediately) {
      await this.alarm();
    }
    return this.getStatus();
  }

  async getStatus(): Promise<Record<string, unknown>> {
    const alarmMs = await this.ctx.storage.getAlarm();
    const lastRun = await this.ctx.storage.get<Record<string, unknown>>('lastRun');
    return {
      ok: true,
      worker: 'localpaymap-threads-cron',
      mode: 'cloudflare-durable-object-alarm',
      cronSlotsUsed: 0,
      armed: Boolean(alarmMs && alarmMs > Date.now()),
      nextAlarmKst: formatKstIso(alarmMs),
      scheduleKst: {
        generateSlots: ['08:10 (슬롯1)', '11:40 (슬롯2)', '19:10 (슬롯3)'],
        publishSweep: '매 5분마다 자동 실행 (10분 무응답 자동발행 포함)',
        metricsAndTokenRefresh: '매일 23:10 KST',
      },
      lastRun: lastRun || null,
    };
  }
}

function isAuthorized(req: Request, env: Env): boolean {
  const expected = (env.CRON_SECRET || '').trim();
  if (!expected) return false;
  const provided = (req.headers.get('X-Cron-Secret') || '').trim();
  return provided.length > 0 && provided === expected;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const id = env.SCHEDULER.idFromName('singleton-localpaymap-threads');
    const stub = env.SCHEDULER.get(id);

    if (request.method === 'POST' && (url.pathname === '/arm' || url.pathname === '/run-now')) {
      if (!isAuthorized(request, env)) {
        return new Response(JSON.stringify({ ok: false, error: 'Unauthorized' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      const status = await stub.arm(url.pathname === '/run-now');
      return new Response(JSON.stringify(status, null, 2), {
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Public lightweight health check (no sensitive payload)
    const status = await stub.getStatus();
    return new Response(
      JSON.stringify({
        ok: true,
        worker: status.worker,
        mode: status.mode,
        cronSlotsUsed: 0,
        armed: status.armed,
        nextAlarmKst: status.nextAlarmKst,
        lastRunAtKst: (status.lastRun as any)?.atKst || null,
      }),
      { headers: { 'Content-Type': 'application/json' } }
    );
  },
};
