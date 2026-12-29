import type { APIRoute } from 'astro';
import { addThreadsLog, getActiveAccount, getNeonSql, getPostById, getSchedule } from '../../../../lib/threads/db';
import { publishPostSafely } from '../../../../lib/threads/orchestrator';
import {
  answerTelegramCallback,
  editTelegramApprovalResult,
  getTelegramConfig,
  sendTelegramApprovalCard,
  sendTelegramText,
  timingSafeStrEqual,
} from '../../../../lib/threads/telegram';
import type { ThreadsPost } from '../../../../lib/threads/types';

function okJson(data: unknown = { ok: true }) {
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

export const POST: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime?.env;
  const cfg = getTelegramConfig(env);

  // Strict Fail-Closed webhook secret verification
  const headerSecret = String(request.headers.get('x-telegram-bot-api-secret-token') || '').trim();
  if (!cfg.botToken || !cfg.webhookSecret || !timingSafeStrEqual(headerSecret, cfg.webhookSecret)) {
    return new Response(JSON.stringify({ ok: false, error: 'Unauthorized' }), { status: 401 });
  }

  let update: any;
  try {
    update = await request.json();
  } catch {
    return okJson({ ok: false });
  }

  // 1. Handle Inline Approval Keyboard Callbacks
  const cb = update?.callback_query;
  if (cb) {
    const chatId = String(cb?.message?.chat?.id || '');
    const messageId = Number(cb?.message?.message_id || 0);
    const data = String(cb?.data || '');

    // Only allow authorized owner chat_id
    if (!cfg.chatId || chatId !== cfg.chatId) {
      await answerTelegramCallback(env, cb.id, '권한이 없는 채팅방입니다.', true).catch(() => {});
      return okJson({ ok: true, ignored: true });
    }

    const match = data.match(/^tg:(approve|publish|reject|delete):([0-9a-f-]{36})$/i);
    if (!match) {
      await answerTelegramCallback(env, cb.id, '알 수 없는 버튼 동작입니다.').catch(() => {});
      return okJson({ ok: true });
    }

    const [, action, postId] = match;
    const sql = getNeonSql(env);

    try {
      const post = await getPostById(env, postId);
      if (!post) {
        await answerTelegramCallback(env, cb.id, '이미 삭제되었거나 없는 게시물입니다.', true);
        if (messageId) await editTelegramApprovalResult(env, chatId, messageId, null, '🗑 이미 삭제된 게시물입니다.').catch(() => {});
        return okJson({ ok: true });
      }

      if (action === 'approve') {
        if (post.status === 'published') {
          await answerTelegramCallback(env, cb.id, '이미 발행 완료된 게시물입니다.');
          return okJson({ ok: true });
        }
        const rows = (await sql`
          UPDATE threads_posts
          SET status = 'approved', approved_at = NOW(), approved_by = 'telegram', updated_at = NOW()
          WHERE id = ${postId}::uuid
          RETURNING *
        `) as ThreadsPost[];
        await addThreadsLog(env, {
          postId,
          eventType: 'telegram_approve',
          level: 'info',
          message: `텔레그램 버튼으로 게시물 승인 완료 (${post.title})`,
        });
        await answerTelegramCallback(env, cb.id, '✅ 승인 완료! 예약 시각에 자동 발행됩니다.');
        if (messageId) {
          await editTelegramApprovalResult(env, chatId, messageId, rows[0] || post, '✅ 텔레그램 승인 완료 — 예약 시각에 자동 발행됩니다.');
        }
      } else if (action === 'publish') {
        await answerTelegramCallback(env, cb.id, '🚀 Threads 발행을 시작합니다...');
        const pubRes = await publishPostSafely(env, postId, { actor: 'telegram' });
        if (pubRes.ok && pubRes.post) {
          if (messageId) {
            await editTelegramApprovalResult(
              env,
              chatId,
              messageId,
              pubRes.post,
              `🚀 발행 완료! ${pubRes.post.permalink || ''}`.trim()
            );
          }
        } else {
          await sendTelegramText(env, chatId, `⚠️ <b>발행 중단</b>: ${pubRes.error || '오류 발생'}`);
        }
      } else if (action === 'reject') {
        const rows = (await sql`
          UPDATE threads_posts
          SET status = 'rejected', updated_at = NOW()
          WHERE id = ${postId}::uuid
          RETURNING *
        `) as ThreadsPost[];
        await addThreadsLog(env, {
          postId,
          eventType: 'telegram_reject',
          level: 'info',
          message: `텔레그램 버튼으로 게시물 반려 (${post.title})`,
        });
        await answerTelegramCallback(env, cb.id, '❌ 반려 처리되었습니다.');
        if (messageId) {
          await editTelegramApprovalResult(env, chatId, messageId, rows[0] || post, '❌ 텔레그램에서 반려됨');
        }
      } else if (action === 'delete') {
        if (post.status === 'publishing') {
          await answerTelegramCallback(env, cb.id, '현재 발행 중인 게시물은 삭제할 수 없습니다.', true);
          return okJson({ ok: true });
        }
        if (post.media_url && env?.THREADS_MEDIA) {
          const m = post.media_url.match(/\/media\/threads\/([^/?#]+)$/);
          if (m?.[1]) {
            await env.THREADS_MEDIA.delete(`threads/${m[1]}`).catch(() => {});
          }
        }
        await sql`DELETE FROM threads_posts WHERE id = ${postId}::uuid`;
        await addThreadsLog(env, {
          postId: null,
          eventType: 'telegram_delete',
          level: 'info',
          message: `텔레그램 버튼으로 게시물 초안 삭제 (${post.title})`,
        });
        await answerTelegramCallback(env, cb.id, '🗑 삭제되었습니다.');
        if (messageId) {
          await editTelegramApprovalResult(env, chatId, messageId, null, `🗑 초안 삭제 완료: ${post.title}`);
        }
      }
    } catch (err: any) {
      await answerTelegramCallback(env, cb.id, `오류: ${err?.message || '처리 실패'}`, true).catch(() => {});
    }

    return okJson({ ok: true });
  }

  // 2. Handle Bot Text Commands (/start, /id, /queue, /status)
  const msg = update?.message;
  if (msg && msg.text) {
    const chatId = String(msg?.chat?.id || '');
    const text = String(msg.text || '').trim();

    // Allow /start or /id so the owner can easily find their chat_id during initial setup
    if (text.startsWith('/start') || text.startsWith('/id')) {
      const authorized = Boolean(cfg.chatId && chatId === cfg.chatId);
      await sendTelegramText(
        env,
        chatId,
        authorized
          ? `✅ <b>로컬페이맵 스레드 승인 봇</b>이 정상 연결되어 있습니다!\n\n사용 가능한 명령어:\n• /queue — 승인 대기 초안 다시 받기\n• /status — 오늘 발행 현황 보기`
          : `👋 로컬페이맵 스레드 승인 봇입니다.\n현재 채팅 ID: <code>${chatId}</code>\n(관리자 환경변수 TELEGRAM_CHAT_ID에 이 ID를 등록하면 승인 알림을 받을 수 있습니다.)`
      ).catch(() => {});
      return okJson({ ok: true });
    }

    if (!cfg.chatId || chatId !== cfg.chatId) {
      return okJson({ ok: true, ignored: true });
    }

    try {
      const sql = getNeonSql(env);
      if (text.startsWith('/queue')) {
        const schedule = await getSchedule(env);
        const pending = (await sql`
          SELECT * FROM threads_posts
          WHERE status IN ('pending_approval', 'draft')
          ORDER BY scheduled_at ASC NULLS LAST
          LIMIT 5
        `) as ThreadsPost[];
        if (pending.length === 0) {
          await sendTelegramText(env, chatId, '📭 현재 승인 대기 중인 스레드 초안이 없습니다.');
        } else {
          for (const p of pending) {
            await sendTelegramApprovalCard(env, p, {
              autoApproveMinutes: schedule.auto_publish_enabled ? 10 : undefined,
            });
          }
        }
      } else if (text.startsWith('/status')) {
        const [account, schedule, counts] = await Promise.all([
          getActiveAccount(env),
          getSchedule(env),
          sql`
            SELECT status, COUNT(*)::int AS cnt
            FROM threads_posts
            WHERE created_at >= NOW() - INTERVAL '7 days'
            GROUP BY status
          `,
        ]);
        const cMap: Record<string, number> = {};
        for (const r of counts as any[]) cMap[r.status] = Number(r.cnt || 0);
        await sendTelegramText(
          env,
          chatId,
          [
            `📊 <b>로컬페이맵 스레드 자동화 현황</b>`,
            `• 연결 계정: <b>${account ? `@${account.username}` : '미연결'}</b>`,
            `• 스케줄: <b>${schedule.is_enabled ? 'ON' : 'OFF'}</b> · 일 ${schedule.posts_per_day}건 (${schedule.approval_mode ? '승인제' : '완전자동'})`,
            `• 최근 7일: 승인대기 ${cMap.pending_approval || 0} · 예약승인 ${(cMap.approved || 0) + (cMap.scheduled || 0)} · 발행완료 ${cMap.published || 0}`,
          ].join('\n')
        );
      }
    } catch (err: any) {
      await sendTelegramText(env, chatId, `⚠️ 명령 처리 오류: ${err?.message || 'unknown'}`).catch(() => {});
    }
  }

  return okJson({ ok: true });
};
