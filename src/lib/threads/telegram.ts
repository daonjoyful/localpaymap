import type { ThreadsPost } from './types';

const TELEGRAM_API = 'https://api.telegram.org';

export function getTelegramConfig(env: any): {
  botToken: string;
  chatId: string;
  webhookSecret: string;
  configured: boolean;
} {
  const botToken = String(env?.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = String(env?.TELEGRAM_CHAT_ID || '').trim();
  // Telegram secret_token allows only A-Z, a-z, 0-9, _, - (1..256 chars)
  const rawSecret = String(env?.TELEGRAM_WEBHOOK_SECRET || env?.CRON_SECRET || '').trim();
  const webhookSecret = rawSecret.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
  return {
    botToken,
    chatId,
    webhookSecret,
    configured: Boolean(botToken && chatId),
  };
}

export function timingSafeStrEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function escapeHtml(s: string): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function fmtKst(iso?: string | null): string {
  if (!iso) return '미지정';
  try {
    const d = new Date(new Date(iso).getTime() + 9 * 3600000);
    return d.toISOString().slice(0, 16).replace('T', ' ') + ' KST';
  } catch {
    return String(iso);
  }
}

async function tgCall(botToken: string, method: string, payload: Record<string, unknown>): Promise<any> {
  const res = await fetch(`${TELEGRAM_API}/bot${encodeURIComponent(botToken)}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10000),
  });
  const json = (await res.json().catch(() => ({}))) as any;
  if (!res.ok || !json.ok) {
    throw new Error(`Telegram ${method} 실패: ${json?.description || `HTTP ${res.status}`}`);
  }
  return json.result;
}

export function formatApprovalMessageHtml(post: ThreadsPost, autoApproveMinutes?: number): string {
  const sd = post.source_data || ({} as any);
  const fcStatus = sd?.factCheck?.status;
  let statusBadge = '📘 상시 정보성';
  if (fcStatus === 'mismatch') {
    statusBadge = `🚨 최신 검색 불일치 (${sd.factCheck?.mismatchDetails || '확인 필요'})`;
  } else if (fcStatus === 'verified_match') {
    statusBadge = '✅ 최신 Google 검색 일치';
  } else if (sd?.unverifiedWarning) {
    statusBadge = '⚠️ 당월 미검증 지역 (확인 필요)';
  }

  const topicTag =
    Array.isArray(post.hashtags) && post.hashtags.length > 0
      ? String(post.hashtags[0]).replace(/^#+/, '')
      : '지역사랑상품권';

  const formattedBody = post.body_text
    .split(/\r?\n---\r?\n/)
    .map((p) => escapeHtml(p.trim()))
    .join('\n\n────────\n\n');

  const footerHint =
    autoApproveMinutes && fcStatus !== 'mismatch'
      ? `⏰ <b>${autoApproveMinutes}분 내 [반려/삭제] 반응이 없으면 예약 시각에 자동 발행됩니다.</b>`
      : `아래 버튼으로 바로 승인(예약) 또는 즉시 발행하세요.`;

  return [
    `📝 <b>[로컬페이맵 Threads 승인 요청]</b>`,
    `• 예약 시각: <b>${escapeHtml(fmtKst(post.scheduled_at))}</b>`,
    `• 주제 태그: <b>${escapeHtml(topicTag)}</b> · ${escapeHtml(post.region_name || post.topic_type)}`,
    `• 검증 상태: ${escapeHtml(statusBadge)}`,
    ``,
    `<b>${escapeHtml(post.title)}</b>`,
    `──────────────`,
    formattedBody,
    `──────────────`,
    footerHint,
  ].join('\n');
}

export async function sendTelegramApprovalCard(
  env: any,
  post: ThreadsPost,
  opts: { autoApproveMinutes?: number } = {}
): Promise<{ ok: boolean; messageId?: number; error?: string }> {
  const cfg = getTelegramConfig(env);
  if (!cfg.configured) return { ok: false, error: 'Telegram 미설정' };

  try {
    const text = formatApprovalMessageHtml(post, opts.autoApproveMinutes);
    const result = await tgCall(cfg.botToken, 'sendMessage', {
      chat_id: cfg.chatId,
      text,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
      reply_markup: {
        inline_keyboard: [
          [
            { text: '✅ 승인 (예약 발행)', callback_data: `tg:approve:${post.id}` },
            { text: '🚀 지금 즉시 발행', callback_data: `tg:publish:${post.id}` },
          ],
          [
            { text: opts.autoApproveMinutes ? '🛑 자동발행 취소(반려)' : '❌ 반려', callback_data: `tg:reject:${post.id}` },
            { text: '🗑 삭제', callback_data: `tg:delete:${post.id}` },
          ],
        ],
      },
    });
    return { ok: true, messageId: result?.message_id };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Telegram 전송 실패' };
  }
}

export async function sendTelegramPublishNotification(
  env: any,
  post: ThreadsPost
): Promise<{ ok: boolean; error?: string }> {
  const cfg = getTelegramConfig(env);
  if (!cfg.configured) return { ok: false, error: 'Telegram 미설정' };

  try {
    const lines = [
      `🎉 <b>[Threads 발행 완료]</b>`,
      `• 제목: <b>${escapeHtml(post.title)}</b>`,
      `• 지역/분류: ${escapeHtml(post.region_name || post.topic_type)}`,
      post.permalink ? `• 원문 보기: ${escapeHtml(post.permalink)}` : '',
    ].filter(Boolean);

    await tgCall(cfg.botToken, 'sendMessage', {
      chat_id: cfg.chatId,
      text: lines.join('\n'),
      parse_mode: 'HTML',
      disable_web_page_preview: false,
    });
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Telegram 발행 알림 실패' };
  }
}

export async function sendTelegramText(env: any, chatId: string, htmlText: string): Promise<void> {
  const cfg = getTelegramConfig(env);
  if (!cfg.botToken) return;
  await tgCall(cfg.botToken, 'sendMessage', {
    chat_id: chatId,
    text: htmlText,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
  });
}

export async function answerTelegramCallback(env: any, callbackQueryId: string, text: string, showAlert = false): Promise<void> {
  const cfg = getTelegramConfig(env);
  if (!cfg.botToken) return;
  await tgCall(cfg.botToken, 'answerCallbackQuery', {
    callback_query_id: callbackQueryId,
    text: text.slice(0, 190),
    show_alert: showAlert,
  });
}

export async function editTelegramApprovalResult(
  env: any,
  chatId: string,
  messageId: number,
  post: ThreadsPost | null,
  statusFooter: string
): Promise<void> {
  const cfg = getTelegramConfig(env);
  if (!cfg.botToken) return;
  const baseText = post ? formatApprovalMessageHtml(post).replace(/\n아래 버튼으로 바로 승인\(예약\) 또는 즉시 발행하세요\.$/, '') : '📝 <b>[로컬페이맵 Threads]</b>';
  await tgCall(cfg.botToken, 'editMessageText', {
    chat_id: chatId,
    message_id: messageId,
    text: `${baseText}\n\n<b>${escapeHtml(statusFooter)}</b>`,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    reply_markup: { inline_keyboard: [] },
  });
}

export async function registerTelegramWebhook(
  env: any,
  siteUrl = 'https://localpay.fairy93.com'
): Promise<{ ok: boolean; webhookUrl?: string; error?: string }> {
  const cfg = getTelegramConfig(env);
  if (!cfg.botToken) return { ok: false, error: 'TELEGRAM_BOT_TOKEN 시크릿이 설정되지 않았습니다.' };
  if (!cfg.webhookSecret) return { ok: false, error: 'TELEGRAM_WEBHOOK_SECRET 또는 CRON_SECRET이 필요합니다.' };

  const webhookUrl = `${siteUrl.replace(/\/$/, '')}/api/internal/telegram/webhook`;
  try {
    await tgCall(cfg.botToken, 'setWebhook', {
      url: webhookUrl,
      secret_token: cfg.webhookSecret,
      allowed_updates: ['message', 'callback_query'],
      drop_pending_updates: false,
    });
    return { ok: true, webhookUrl };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'setWebhook 실패' };
  }
}
