import type { APIRoute } from 'astro';
import { verifyAdminSession } from '../../../../lib/auth';
import { addThreadsLog, getNeonSql } from '../../../../lib/threads/db';
import {
  getTelegramConfig,
  registerTelegramWebhook,
  sendTelegramApprovalCard,
  sendTelegramText,
} from '../../../../lib/threads/telegram';
import type { ThreadsPost } from '../../../../lib/threads/types';

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

export const POST: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime?.env;
  const session = await verifyAdminSession(request, env);
  if (!session.authenticated) return json({ error: 'Unauthorized' }, 401);

  try {
    const body = (await request.json().catch(() => ({}))) as {
      action?: 'register_webhook' | 'test_message' | 'send_pending_queue';
    };
    const cfg = getTelegramConfig(env);
    if (!cfg.configured) {
      return json(
        { ok: false, error: 'Cloudflare Pages 시크릿에 TELEGRAM_BOT_TOKEN과 TELEGRAM_CHAT_ID를 먼저 등록하세요.' },
        400
      );
    }

    if (body.action === 'register_webhook') {
      const res = await registerTelegramWebhook(env, env?.SITE_URL || 'https://localpay.fairy93.com');
      if (res.ok) {
        await addThreadsLog(env, {
          eventType: 'telegram_webhook',
          level: 'info',
          message: `텔레그램 승인 웹훅 등록 완료 (${res.webhookUrl})`,
        });
      }
      return json(res, res.ok ? 200 : 400);
    }

    if (body.action === 'send_pending_queue') {
      const [sql, schedule] = [getNeonSql(env), await import('../../../../lib/threads/db').then((m) => m.getSchedule(env))];
      const pending = (await sql`
        SELECT * FROM threads_posts
        WHERE status IN ('pending_approval', 'draft')
        ORDER BY scheduled_at ASC NULLS LAST
        LIMIT 5
      `) as ThreadsPost[];
      if (pending.length === 0) {
        return json({ ok: true, sent: 0, message: '전송할 승인 대기 초안이 없습니다.' });
      }
      let sent = 0;
      for (const p of pending) {
        const r = await sendTelegramApprovalCard(env, p, {
          autoApproveMinutes: schedule.auto_publish_enabled ? 10 : undefined,
        });
        if (r.ok) sent++;
      }
      return json({ ok: true, sent, message: `승인 대기 초안 ${sent}건을 텔레그램으로 전송했습니다.` });
    }

    // default: test_message (also ensures webhook is registered)
    const wh = await registerTelegramWebhook(env, env?.SITE_URL || 'https://localpay.fairy93.com');
    await sendTelegramText(
      env,
      cfg.chatId,
      `✅ <b>로컬페이맵 스레드 텔레그램 승인 봇 테스트 성공!</b>\n앞으로 매일 07:30 생성되는 초안이 승인 버튼과 함께 이 채팅방으로 도착합니다.`
    );
    return json({ ok: true, webhook: wh, message: '텔레그램 테스트 알림 전송 및 웹훅 등록 완료!' });
  } catch (err: any) {
    return json({ ok: false, error: err?.message || '텔레그램 연동 처리 실패' }, 500);
  }
};
