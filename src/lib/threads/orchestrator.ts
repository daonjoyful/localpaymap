import { getRegionById, upsertRegion } from '../store';
import { decryptSecret, encryptSecret } from './crypto';
import {
  addThreadsLog,
  countPublishedTodayKst,
  getActiveAccount,
  getNeonSql,
  getPostById,
  getRecent90DayHistory,
  getSchedule,
  listTemplates,
} from './db';
import { runLiveRegionFactCheck } from './factCheck';
import { generateThreadsCopyWithGemini } from './gemini';
import { sendTelegramApprovalCard, sendTelegramPublishNotification } from './telegram';
import {
  checkPublishingLimit,
  createThreadsContainer,
  fetchPostInsights,
  getContainerStatus,
  publishThreadsContainer,
  refreshLongLivedToken,
} from './threadsApi';
import { getKstNow, reverifySourceDataBeforePublish, selectTopicAndStructuredData } from './topicSelector';
import type { ThreadsPost, ThreadsTopicType } from './types';

const MAX_RETRIES = 3;

function getSlotPublishTimeKst(
  postsPerDay: number,
  slot: number,
  fallbackTime: string,
  compactDate = '20261230'
): string {
  // Deterministic natural human-like minute offset (never robotic :00 / :30, always before cron sweep)
  const seed = Number(compactDate.slice(-4)) + slot * 13;
  const jitter = (seed % 8) + 1; // 1..8
  if (postsPerDay >= 3) {
    const slots = [
      `08:${String(21 + jitter).padStart(2, '0')}`, // 08:22..08:29 (swept at 08:30)
      `11:${String(51 + jitter).padStart(2, '0')}`, // 11:52..11:59 (swept at 12:00)
      `19:${String(21 + jitter).padStart(2, '0')}`, // 19:22..19:29 (swept at 19:30)
    ];
    return slots[slot - 1] || slots[2];
  }
  if (postsPerDay === 2) {
    const slots = [
      `11:${String(51 + jitter).padStart(2, '0')}`,
      `19:${String(21 + jitter).padStart(2, '0')}`,
    ];
    return slots[slot - 1] || slots[1];
  }
  return /^\d{2}:\d{2}$/.test(fallbackTime) ? fallbackTime : `11:${String(51 + jitter).padStart(2, '0')}`;
}

function buildScheduledIsoKst(dateStr: string, hhmm: string): string {
  const cleanTime = /^\d{2}:\d{2}$/.test(hhmm) ? hhmm : '12:00';
  return new Date(`${dateStr}T${cleanTime}:00+09:00`).toISOString();
}

export async function generateDraftPost(
  env: any,
  opts: {
    dateStr?: string;
    slot?: number;
    forcedTopic?: ThreadsTopicType;
    forcedRegionId?: string;
    manual?: boolean;
    skipTelegram?: boolean;
    initialStatusOverride?: 'draft' | 'pending_approval' | 'scheduled';
  } = {}
): Promise<{ post: ThreadsPost; created: boolean; duplicateWarning?: string }> {
  const sql = getNeonSql(env);
  const [schedule, account, recent90, templates] = await Promise.all([
    getSchedule(env),
    getActiveAccount(env),
    getRecent90DayHistory(env),
    listTemplates(env),
  ]);

  const kst = getKstNow(opts.dateStr);
  const slot = Math.min(3, Math.max(1, opts.slot || 1));
  const idempotencyKey = opts.manual
    ? `manual-${kst.compactDate}-${slot}-${Date.now().toString(36)}`
    : `daily-${kst.compactDate}-slot${slot}`;

  // Idempotency guard for scheduled runs
  if (!opts.manual) {
    const existing = (await sql`
      SELECT * FROM threads_posts WHERE idempotency_key = ${idempotencyKey} LIMIT 1
    `) as ThreadsPost[];
    if (existing[0]) {
      return { post: existing[0], created: false };
    }
  }

  const selection = await selectTopicAndStructuredData(env, {
    dateStr: kst.dateStr,
    slot,
    forcedTopic: opts.forcedTopic,
    forcedRegionId: opts.forcedRegionId,
    recent90Days: recent90,
    utm: {
      source: schedule.utm_source,
      medium: schedule.utm_medium,
      campaign: schedule.utm_campaign,
    },
  });

  const matchingTemplate =
    templates.find((t) => t.is_active && t.topic_type === selection.topicType) ||
    templates.find((t) => t.is_active && t.weekday === kst.weekday) ||
    templates[0];

  // Live Google Search Grounding fact-check for regional rate/limit posts
  const factCheck = await runLiveRegionFactCheck(env, selection.sourceData);
  const hasRegionalRates = Boolean(selection.sourceData.regionId && selection.sourceData.discountRate !== undefined);
  const blockedForAutoSchedule =
    factCheck.status === 'mismatch' ||
    (hasRegionalRates && selection.sourceData.isVerifiedCurrentMonth === false);

  const recentHooks = recent90.map((r) => r.hook).filter(Boolean);
  const generated = await generateThreadsCopyWithGemini(env, {
    sourceData: selection.sourceData,
    targetUrl: selection.targetUrl,
    promptTemplate: matchingTemplate?.prompt_template || '제공된 구조화 데이터만 사용해 500자 이내 한국어 Threads 글을 작성하세요.',
    recentHooks,
  });

  const initialStatus = opts.initialStatusOverride
    ? blockedForAutoSchedule && opts.initialStatusOverride === 'scheduled'
      ? 'pending_approval'
      : opts.initialStatusOverride
    : !opts.manual && !schedule.approval_mode && schedule.auto_publish_enabled && !blockedForAutoSchedule
      ? 'scheduled'
      : 'pending_approval';
  const slotTime = getSlotPublishTimeKst(schedule.posts_per_day || 1, slot, schedule.publish_time, kst.compactDate);
  const rawScheduledMs = new Date(buildScheduledIsoKst(kst.dateStr, slotTime)).getTime();
  // Never stamp a past scheduled_at when a cron runner arrives late — always preserve at least a 12-min reaction window
  const minFutureMs = Date.now() + 12 * 60 * 1000;
  const isTodayKst = kst.dateStr === getKstNow().dateStr;
  const scheduledAt =
    isTodayKst && rawScheduledMs < minFutureMs
      ? new Date(minFutureMs).toISOString()
      : new Date(rawScheduledMs).toISOString();

  const rawTitle = generated.image_headline || selection.regionName;
  const monthTag = selection.sourceData.writingPattern === 'daily_life'
    ? '[일상]'
    : generated.body.length <= 120
      ? '[초단발]'
      : `[${kst.month}월]`;
  const formattedTitle = rawTitle.startsWith('[') ? rawTitle : `${monthTag} ${rawTitle}`;

  const enrichedSource = {
    ...selection.sourceData,
    hook: generated.hook,
    imageHeadline: generated.image_headline,
    imageSubtext: generated.image_subtext,
    duplicateWarning: selection.duplicateWarning || undefined,
    factCheck,
    threadParts: generated.parts,
  };

  const inserted = (await sql`
    INSERT INTO threads_posts (
      account_id, status, topic_type, region_code, region_name,
      title, body_text, hashtags, alt_text,
      source_url, target_url, utm_content,
      media_url, media_type, source_data,
      scheduled_at, idempotency_key
    )
    VALUES (
      ${account?.id || null},
      ${initialStatus},
      ${selection.topicType},
      ${selection.regionCode},
      ${selection.regionName},
      ${formattedTitle},
      ${generated.body},
      ${JSON.stringify(generated.hashtags)}::jsonb,
      ${generated.alt_text},
      ${selection.sourceUrl},
      ${selection.targetUrl},
      ${selection.utmContent},
      '',
      'TEXT',
      ${JSON.stringify(enrichedSource)}::jsonb,
      ${scheduledAt}::timestamptz,
      ${idempotencyKey}
    )
    RETURNING *
  `) as ThreadsPost[];

  const post = inserted[0];
  if (initialStatus === 'pending_approval' && !opts.skipTelegram) {
    await sendTelegramApprovalCard(env, post, {
      autoApproveMinutes: schedule.auto_publish_enabled ? 10 : undefined,
    }).catch(() => {});
  }
  await addThreadsLog(env, {
    postId: post.id,
    accountId: account?.id || null,
    eventType: 'generate',
    level: 'info',
    message: `초안 생성 완료 (${generated.generator}, ${selection.topicType}, ${selection.regionName})`,
    metadata: {
      generator: generated.generator,
      topic_type: selection.topicType,
      region_code: selection.regionCode,
      status: initialStatus,
    },
  });

  return { post, created: true, duplicateWarning: selection.duplicateWarning || undefined };
}

export async function publishPostSafely(
  env: any,
  postId: string,
  opts: { actor?: string; isScheduledRun?: boolean } = {}
): Promise<{ ok: boolean; post?: ThreadsPost; error?: string; rateLimited?: boolean }> {
  const sql = getNeonSql(env);
  const post = await getPostById(env, postId);
  if (!post) return { ok: false, error: '게시물을 찾을 수 없습니다.' };
  if (post.status === 'published') return { ok: true, post };
  if (post.status === 'publishing') {
    return { ok: false, error: '현재 발행 진행 중인 게시물입니다. 중복 방지를 위해 중단했습니다.' };
  }

  const [schedule, account] = await Promise.all([getSchedule(env), getActiveAccount(env)]);
  if (!account) {
    return { ok: false, error: '연결된 Threads 계정이 없습니다. [계정·설정] 탭에서 먼저 연결하세요.' };
  }

  const encKey = String(env?.TOKEN_ENCRYPTION_KEY || '').trim();
  if (encKey.length < 16) {
    return { ok: false, error: 'TOKEN_ENCRYPTION_KEY 시크릿이 설정되지 않았습니다.' };
  }

  // Enforce daily publish limit in code + DB (max 3/day)
  const publishedToday = await countPublishedTodayKst(env);
  const maxDaily = Math.min(3, Math.max(1, schedule.posts_per_day || 1));
  if (publishedToday >= maxDaily) {
    const msg = `일일 발행 상한(${maxDaily}건)에 도달해 발행을 중단했습니다.`;
    await addThreadsLog(env, { postId, accountId: account.id, eventType: 'publish_blocked', level: 'warn', message: msg });
    return { ok: false, error: msg };
  }

  // Fact-check & verification safety guard before publishing
  const sd = post.source_data;
  if (sd?.factCheck?.status === 'mismatch' && !sd?.manuallyReviewed) {
    const msg = `실시간 검색 최신 공지와 불일치(${sd.factCheck.mismatchDetails || '할인율/한도 차이'})하여 발행이 차단되었습니다. [최신 검색값 동기화] 또는 본문 수정 후 발행하세요.`;
    await addThreadsLog(env, { postId, accountId: account.id, eventType: 'publish_factcheck_blocked', level: 'warn', message: msg });
    return { ok: false, error: msg };
  }
  if (opts.isScheduledRun && sd?.regionId && sd?.isVerifiedCurrentMonth === false && !sd?.manuallyReviewed) {
    const msg = `당월 미검증 지역(${post.region_name})은 자동 발행할 수 없습니다. 관리자 검토 후 승인 발행하세요.`;
    await addThreadsLog(env, { postId, accountId: account.id, eventType: 'publish_unverified_blocked', level: 'warn', message: msg });
    return { ok: false, error: msg };
  }

  // Re-verify live site data on publish day
  const verify = await reverifySourceDataBeforePublish(env, post.source_data);
  if (!verify.ok) {
    await sql`
      UPDATE threads_posts
      SET status = 'failed', last_error = ${verify.mismatchReason || '데이터 재검증 실패'}, updated_at = NOW()
      WHERE id = ${postId}::uuid
    `;
    await addThreadsLog(env, {
      postId,
      accountId: account.id,
      eventType: 'publish_reverify_failed',
      level: 'warn',
      message: verify.mismatchReason || '발행 당일 데이터 불일치',
      metadata: verify.latestData || {},
    });
    return { ok: false, error: verify.mismatchReason };
  }

  const accessToken = await decryptSecret(account.access_token_encrypted, encKey);

  // Check Threads API publishing limit
  const quota = await checkPublishingLimit(account.threads_user_id, accessToken);
  if (quota.rateLimited || quota.quotaUsage >= quota.quotaTotal) {
    const msg = 'Threads API 일일 속도/발행 제한에 도달해 오늘 발행을 중단했습니다.';
    await addThreadsLog(env, { postId, accountId: account.id, eventType: 'rate_limit', level: 'warn', message: msg });
    return { ok: false, error: msg, rateLimited: true };
  }

  // Atomic lock transition to `publishing`
  const locked = (await sql`
    UPDATE threads_posts
    SET status = 'publishing', account_id = ${account.id}::uuid, updated_at = NOW()
    WHERE id = ${postId}::uuid AND status IN ('approved', 'scheduled', 'pending_approval', 'failed')
    RETURNING *
  `) as ThreadsPost[];
  if (!locked[0]) {
    return { ok: false, error: '게시물 상태가 발행 가능한 상태가 아닙니다.' };
  }

  try {
    let containerId = post.threads_container_id || '';

    // If a container already existed from an uncertain prior attempt, inspect it first instead of blindly duplicating!
    if (containerId) {
      const st = await getContainerStatus(containerId, accessToken);
      if (st.status === 'PUBLISHED') {
        const done = (await sql`
          UPDATE threads_posts
          SET status = 'published', published_at = COALESCE(published_at, NOW()), last_error = NULL, updated_at = NOW()
          WHERE id = ${postId}::uuid
          RETURNING *
        `) as ThreadsPost[];
        return { ok: true, post: done[0] };
      }
      if (st.status === 'ERROR' || st.status === 'EXPIRED') {
        containerId = '';
      }
    }

    // Split into 1/3 -> 2/3 -> 3/3 thread chain (no bottom #hashtag clutter; use official native topic_tag instead)
    const splitFromBody = post.body_text
      .split(/\r?\n---\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    const threadParts =
      splitFromBody.length >= 2
        ? splitFromBody
        : Array.isArray(post.source_data?.threadParts) && post.source_data.threadParts.length >= 2
          ? post.source_data.threadParts.map((s) => String(s).trim()).filter(Boolean)
          : [post.body_text.trim()];
    const firstPartText = threadParts[0].slice(0, 500);
    const nativeTopicTag =
      Array.isArray(post.hashtags) && post.hashtags.length > 0
        ? String(post.hashtags[0]).replace(/^#+/, '').trim()
        : '지역사랑상품권';

    // Step 1: Create root container (Part 1/3) with native topic_tag and clean is_made_with_ai setting
    if (!containerId) {
      const created = await createThreadsContainer({
        userId: account.threads_user_id,
        accessToken,
        text: firstPartText,
        mediaUrl: post.media_url || undefined,
        altText: post.alt_text || undefined,
        isMadeWithAi: Boolean(schedule.is_made_with_ai),
        topicTag: nativeTopicTag,
      });
      if (created.rateLimited) {
        await sql`
          UPDATE threads_posts SET status = 'failed', last_error = 'Threads API 429 속도 제한', updated_at = NOW()
          WHERE id = ${postId}::uuid
        `;
        return { ok: false, error: 'Threads API 속도 제한(429)으로 발행이 중단되었습니다.', rateLimited: true };
      }
      containerId = created.containerId;
      await sql`
        UPDATE threads_posts SET threads_container_id = ${containerId}, updated_at = NOW()
        WHERE id = ${postId}::uuid
      `;
    }

    // Wait briefly & verify container status is FINISHED
    let containerReady = false;
    for (let attempt = 0; attempt < 4; attempt++) {
      const st = await getContainerStatus(containerId, accessToken);
      if (st.status === 'FINISHED' || st.status === 'PUBLISHED') {
        containerReady = true;
        break;
      }
      if (st.status === 'ERROR') {
        throw new Error(`컨테이너 처리 오류: ${st.errorMessage || 'Threads media error'}`);
      }
      await new Promise((r) => setTimeout(r, 1200));
    }
    if (!containerReady) {
      throw new Error('Threads 컨테이너 상태가 FINISHED에 도달하지 않았습니다. 잠시 후 안전 재시도를 실행하세요.');
    }

    // Step 2: Publish container
    const pub = await publishThreadsContainer(account.threads_user_id, containerId, accessToken);
    if (pub.rateLimited) {
      await sql`
        UPDATE threads_posts SET status = 'failed', last_error = 'Threads API 429 속도 제한', updated_at = NOW()
        WHERE id = ${postId}::uuid
      `;
      return { ok: false, error: 'Threads API 속도 제한(429)', rateLimited: true };
    }

    // Step 3: Publish remaining thread chain parts (2/3, 3/3) sequentially via reply_to_id
    const replyIds: string[] = [];
    let parentPostId = pub.postId;
    for (let idx = 1; idx < threadParts.length; idx++) {
      try {
        const partText = threadParts[idx].slice(0, 500);
        const partContainer = await createThreadsContainer({
          userId: account.threads_user_id,
          accessToken,
          text: partText,
          replyToId: parentPostId,
          isMadeWithAi: Boolean(schedule.is_made_with_ai),
        });
        if (partContainer.containerId) {
          await new Promise((r) => setTimeout(r, 1500));
          const partPub = await publishThreadsContainer(account.threads_user_id, partContainer.containerId, accessToken);
          if (partPub.postId) {
            replyIds.push(partPub.postId);
            parentPostId = partPub.postId;
          }
        }
      } catch (partErr: any) {
        await addThreadsLog(env, {
          postId,
          accountId: account.id,
          eventType: 'thread_chain_warn',
          level: 'warn',
          message: `본문(1/${threadParts.length}) 발행 성공, ${idx + 1}/${threadParts.length} 타래 연결 실패: ${partErr?.message || 'unknown'}`,
        });
        break;
      }
    }

    // Optional extra link reply ONLY when explicitly enabled by admin (default OFF)
    let replyPostId = replyIds[replyIds.length - 1] || '';
    if (
      post.source_data?.attachLinkReply === true &&
      post.target_url &&
      !post.body_text.includes('http://') &&
      !post.body_text.includes('https://')
    ) {
      try {
        const replyText = `내 동네 최신 혜택·가맹점·앱 설치 안내\n${post.target_url}`.slice(0, 500);
        const replyContainer = await createThreadsContainer({
          userId: account.threads_user_id,
          accessToken,
          text: replyText,
          replyToId: parentPostId,
          isMadeWithAi: false,
        });
        if (replyContainer.containerId) {
          await new Promise((r) => setTimeout(r, 1200));
          const replyPub = await publishThreadsContainer(account.threads_user_id, replyContainer.containerId, accessToken);
          replyPostId = replyPub.postId || replyPostId;
        }
      } catch (replyErr: any) {
        await addThreadsLog(env, {
          postId,
          accountId: account.id,
          eventType: 'reply_link_warn',
          level: 'warn',
          message: `추가 링크 댓글 부착 실패: ${replyErr?.message || 'unknown'}`,
        });
      }
    }

    const updated = (await sql`
      UPDATE threads_posts
      SET
        status = 'published',
        threads_post_id = ${pub.postId},
        permalink = ${pub.permalink || null},
        published_at = NOW(),
        last_error = NULL,
        updated_at = NOW()
      WHERE id = ${postId}::uuid
      RETURNING *
    `) as ThreadsPost[];

    await addThreadsLog(env, {
      postId,
      accountId: account.id,
      eventType: 'publish_success',
      level: 'info',
      message: replyPostId
        ? `Threads 1/2 본문 + 2/2 링크 답글 발행 완료 (${pub.postId} / reply: ${replyPostId})`
        : `Threads 발행 완료 (${pub.postId})`,
      metadata: { actor: opts.actor || 'scheduler', permalink: pub.permalink || '', replyPostId },
    });

    if (opts.actor !== 'telegram') {
      await sendTelegramPublishNotification(env, updated[0]).catch(() => {});
    }

    return { ok: true, post: updated[0] };
  } catch (err: any) {
    const errMsg = err instanceof Error ? err.message : String(err);
    await sql`
      UPDATE threads_posts
      SET status = 'failed', retry_count = retry_count + 1, last_error = ${errMsg.slice(0, 400)}, updated_at = NOW()
      WHERE id = ${postId}::uuid
    `;
    await addThreadsLog(env, {
      postId,
      accountId: account.id,
      eventType: 'publish_failed',
      level: 'error',
      message: errMsg,
      metadata: { retry_count: post.retry_count + 1 },
    });
    return { ok: false, error: errMsg };
  }
}

export async function retryPostSafely(env: any, postId: string, actor = 'admin') {
  const post = await getPostById(env, postId);
  if (!post) return { ok: false, error: '게시물을 찾을 수 없습니다.' };
  if (post.retry_count >= MAX_RETRIES) {
    return { ok: false, error: `최대 재시도 횟수(${MAX_RETRIES}회)를 초과했습니다. 내용을 점검한 뒤 새로 생성하세요.` };
  }
  return publishPostSafely(env, postId, { actor });
}

export async function collectMetricsAndRefreshTokens(env: any): Promise<{
  metricsUpdated: number;
  tokenRefreshed: boolean;
}> {
  const sql = getNeonSql(env);
  const account = await getActiveAccount(env);
  if (!account) return { metricsUpdated: 0, tokenRefreshed: false };

  const encKey = String(env?.TOKEN_ENCRYPTION_KEY || '').trim();
  if (encKey.length < 16) return { metricsUpdated: 0, tokenRefreshed: false };

  let accessToken = await decryptSecret(account.access_token_encrypted, encKey);
  let tokenRefreshed = false;

  // Refresh token automatically if expiring within 10 days
  if (account.token_expires_at) {
    const daysLeft = (new Date(account.token_expires_at).getTime() - Date.now()) / (1000 * 60 * 60 * 24);
    if (daysLeft <= 10) {
      try {
        const refreshed = await refreshLongLivedToken(accessToken);
        accessToken = refreshed.accessToken;
        const encrypted = await encryptSecret(accessToken, encKey);
        const nextExp = new Date(Date.now() + refreshed.expiresIn * 1000).toISOString();
        await sql`
          UPDATE threads_accounts
          SET access_token_encrypted = ${encrypted}, token_expires_at = ${nextExp}::timestamptz, updated_at = NOW()
          WHERE id = ${account.id}::uuid
        `;
        tokenRefreshed = true;
        await addThreadsLog(env, {
          accountId: account.id,
          eventType: 'token_refresh',
          level: 'info',
          message: `Threads 장기 토큰 자동 갱신 완료 (만료일: ${nextExp.slice(0, 10)})`,
        });
      } catch (err: any) {
        await addThreadsLog(env, {
          accountId: account.id,
          eventType: 'token_refresh_failed',
          level: 'error',
          message: err instanceof Error ? err.message : '토큰 갱신 실패',
        });
      }
    }
  }

  // Collect metrics for posts published in the last 14 days
  const recentPosts = (await sql`
    SELECT id, threads_post_id, utm_content
    FROM threads_posts
    WHERE status = 'published'
      AND threads_post_id IS NOT NULL
      AND published_at >= NOW() - INTERVAL '14 days'
    ORDER BY published_at DESC
    LIMIT 30
  `) as Array<{ id: string; threads_post_id: string; utm_content: string }>;

  let metricsUpdated = 0;
  for (const p of recentPosts) {
    try {
      const ins = await fetchPostInsights(p.threads_post_id, accessToken);
      await sql`
        INSERT INTO threads_metrics (post_id, views, likes, replies, reposts, quotes, raw_metrics)
        VALUES (
          ${p.id}::uuid,
          ${ins.views}, ${ins.likes}, ${ins.replies}, ${ins.reposts}, ${ins.quotes},
          ${JSON.stringify(ins.raw)}::jsonb
        )
      `;
      metricsUpdated++;
    } catch {
      // continue collecting remaining posts
    }
  }

  await addThreadsLog(env, {
    accountId: account.id,
    eventType: 'metrics_sync',
    level: 'info',
    message: `최근 14일 게시물 지표 수집 완료 (${metricsUpdated}/${recentPosts.length}건)`,
  });

  return { metricsUpdated, tokenRefreshed };
}

export async function runScheduledJob(
  env: any,
  task: 'generate' | 'publish' | 'metrics' | 'all',
  slotOverride?: number
): Promise<Record<string, unknown>> {
  const envEnabled = String(env?.THREADS_AUTOMATION_ENABLED || 'false').toLowerCase() === 'true';
  const schedule = await getSchedule(env);

  if (!envEnabled || !schedule.is_enabled) {
    return {
      skipped: true,
      reason: !envEnabled
        ? '환경변수 THREADS_AUTOMATION_ENABLED가 false(기본값)입니다.'
        : '관리자 설정에서 스레드 자동화가 꺼져 있습니다.',
    };
  }

  const result: Record<string, unknown> = { skipped: false, task };

  if (task === 'generate' || task === 'all') {
    const maxSlots = Math.min(3, Math.max(1, schedule.posts_per_day || 1));
    // Auto-detect current KST slot if cron arrived late (prevents 08:10 slot firing at 12:30!)
    const kstNow = new Date(Date.now() + 9 * 3600000);
    const kstMinutes = kstNow.getUTCHours() * 60 + kstNow.getUTCMinutes();
    let effectiveSlot = slotOverride;
    if (effectiveSlot && effectiveSlot >= 1 && effectiveSlot <= 3) {
      // Slot windows: 1 (<10:30), 2 (10:30~16:00), 3 (>=16:00)
      const currentWindowSlot = kstMinutes < 10 * 60 + 30 ? 1 : kstMinutes < 16 * 60 ? 2 : 3;
      if (currentWindowSlot > effectiveSlot) {
        effectiveSlot = currentWindowSlot;
      }
    }
    const slotsToRun =
      effectiveSlot && effectiveSlot >= 1 && effectiveSlot <= 3
        ? effectiveSlot <= maxSlots
          ? [effectiveSlot]
          : []
        : Array.from({ length: maxSlots }, (_, i) => i + 1);
    const generatedIds: string[] = [];
    for (const slot of slotsToRun) {
      const r = await generateDraftPost(env, { slot, manual: false });
      if (r.created) generatedIds.push(r.post.id);
    }
    result.generated = generatedIds;
  }

  if (task === 'publish' || task === 'all') {
    const sql = getNeonSql(env);
    const maxDaily = Math.min(3, Math.max(1, schedule.posts_per_day || 1));
    // If auto_publish_enabled=true, pending_approval posts with no rejection/deletion for >= 10 min are auto-approved and published
    const duePosts = (schedule.auto_publish_enabled
      ? await sql`
          SELECT id, status FROM threads_posts
          WHERE (
            status IN ('approved', 'scheduled')
            OR (status = 'pending_approval' AND created_at <= NOW() - INTERVAL '10 minutes')
          )
            AND scheduled_at IS NOT NULL
            AND scheduled_at <= NOW()
          ORDER BY scheduled_at ASC
          LIMIT ${maxDaily}
        `
      : await sql`
          SELECT id, status FROM threads_posts
          WHERE status IN ('approved', 'scheduled')
            AND scheduled_at IS NOT NULL
            AND scheduled_at <= NOW()
          ORDER BY scheduled_at ASC
          LIMIT ${maxDaily}
        `) as Array<{ id: string; status: string }>;

    const published: string[] = [];
    const failed: string[] = [];
    for (const p of duePosts) {
      if (p.status === 'pending_approval') {
        await addThreadsLog(env, {
          postId: p.id,
          eventType: 'auto_approved_10m_timeout',
          level: 'info',
          message: '텔레그램 10분 무응답으로 자동 승인 처리 후 발행을 진행합니다.',
        });
      }
      const res = await publishPostSafely(env, p.id, { actor: 'cron-worker', isScheduledRun: true });
      if (res.ok) published.push(p.id);
      else failed.push(`${p.id}: ${res.error}`);
      if (res.rateLimited) break; // stop immediately on rate limit
    }
    result.published = published;
    result.failed = failed;
  }

  if (task === 'metrics' || task === 'all') {
    result.metrics = await collectMetricsAndRefreshTokens(env);
  }

  return result;
}

export async function recheckOrSyncPostFact(
  env: any,
  postId: string,
  opts: { action: 'recheck' | 'sync_and_regenerate'; actor?: string }
): Promise<{ ok: boolean; post?: ThreadsPost; error?: string }> {
  const sql = getNeonSql(env);
  const post = await getPostById(env, postId);
  if (!post) return { ok: false, error: '게시물을 찾을 수 없습니다.' };
  if (post.status === 'published' || post.status === 'publishing') {
    return { ok: false, error: '이미 발행되었거나 발행 중인 게시물은 변경할 수 없습니다.' };
  }

  const sd = { ...(post.source_data || {}) };
  if (opts.action === 'recheck') {
    const fc = await runLiveRegionFactCheck(env, sd);
    sd.factCheck = fc;
    const rows = (await sql`
      UPDATE threads_posts
      SET source_data = ${JSON.stringify(sd)}::jsonb, updated_at = NOW()
      WHERE id = ${postId}::uuid
      RETURNING *
    `) as ThreadsPost[];
    return { ok: true, post: rows[0] };
  }

  // sync_and_regenerate: apply live verified values into site KV DB + regenerate Threads copy
  const fc = sd.factCheck;
  if (!sd.regionId || !fc) {
    return { ok: false, error: '동기화할 지역 정보 또는 실시간 검색 결과가 없습니다.' };
  }
  const region = await getRegionById(env, sd.regionId);
  if (!region) {
    return { ok: false, error: `사이트 DB에서 지역(${sd.regionId})을 찾을 수 없습니다.` };
  }

  const nextRate = fc.liveDiscountRate ?? region.benefit.discountRate;
  const nextLimit = fc.liveMonthlyLimit ?? region.benefit.monthlyLimit;
  const targetMonth = fc.targetMonth || getKstNow().dateStr.slice(0, 7);

  const updatedRegion = {
    ...region,
    verifiedMonth: targetMonth,
    benefit: {
      ...region.benefit,
      discountRate: nextRate,
      monthlyLimit: nextLimit,
      note: fc.summary ? `${fc.summary} (${targetMonth} 실시간 확인)` : region.benefit.note,
    },
  };
  await upsertRegion(env, updatedRegion);

  const nextSourceData = {
    ...sd,
    discountRate: nextRate,
    monthlyLimit: nextLimit,
    maxMonthlySavings: Math.round((nextLimit * nextRate) / 100),
    verifiedMonth: targetMonth,
    isVerifiedCurrentMonth: true,
    unverifiedWarning: undefined,
    manuallyReviewed: true,
    factCheck: {
      ...fc,
      status: 'verified_match' as const,
      mismatchDetails: undefined,
    },
  };

  const [templates, recent90] = await Promise.all([listTemplates(env), getRecent90DayHistory(env)]);
  const tpl = templates.find((t) => t.is_active && t.topic_type === post.topic_type) || templates[0];
  const recentHooks = recent90.map((r) => r.hook).filter(Boolean);

  const regenerated = await generateThreadsCopyWithGemini(env, {
    sourceData: nextSourceData,
    targetUrl: post.target_url,
    promptTemplate: tpl?.prompt_template || '제공된 구조화 데이터만 사용해 500자 이내 한국어 Threads 글을 작성하세요.',
    recentHooks,
  });

  nextSourceData.hook = regenerated.hook;
  nextSourceData.imageHeadline = regenerated.image_headline;
  nextSourceData.imageSubtext = regenerated.image_subtext;
  nextSourceData.threadParts = regenerated.parts;

  const rows = (await sql`
    UPDATE threads_posts
    SET
      title = ${regenerated.image_headline || post.title},
      body_text = ${regenerated.body},
      hashtags = ${JSON.stringify(regenerated.hashtags)}::jsonb,
      alt_text = ${regenerated.alt_text},
      media_url = '',
      media_type = 'TEXT',
      source_data = ${JSON.stringify(nextSourceData)}::jsonb,
      last_error = NULL,
      updated_at = NOW()
    WHERE id = ${postId}::uuid
    RETURNING *
  `) as ThreadsPost[];

  await addThreadsLog(env, {
    postId,
    eventType: 'fact_sync',
    level: 'info',
    message: `관리자(${opts.actor || 'admin'})가 최신 검색값(${nextRate}% / ${Math.round(nextLimit / 10000)}만 원)을 사이트 DB에 반영하고 초안을 재생성했습니다.`,
  });

  return { ok: true, post: rows[0] };
}
