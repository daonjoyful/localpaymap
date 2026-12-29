import { neon } from '@neondatabase/serverless';
import { sanitizeForLog } from './crypto';
import type {
  ThreadsAccount,
  ThreadsEnvHealth,
  ThreadsLog,
  ThreadsMetric,
  ThreadsPost,
  ThreadsPostStatus,
  ThreadsSchedule,
  ThreadsTemplate,
} from './types';

export function getDatabaseUrl(env?: any): string | null {
  const raw = String(env?.DATABASE_URL ?? (typeof process !== 'undefined' ? process.env?.DATABASE_URL : '') ?? '').trim();
  return raw.startsWith('postgres') ? raw : null;
}

export function getNeonSql(env?: any) {
  const url = getDatabaseUrl(env);
  if (!url) throw new Error('DATABASE_URL 환경변수가 설정되지 않았습니다.');
  return neon(url);
}

export async function getThreadsEnvHealth(env?: any): Promise<ThreadsEnvHealth> {
  const dbUrl = getDatabaseUrl(env);
  let databaseConnected = false;
  let schemaReady = false;

  if (dbUrl) {
    try {
      const sql = neon(dbUrl);
      const rows = (await sql`
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name LIKE 'threads_%'
      `) as Array<{ table_name: string }>;
      databaseConnected = true;
      const names = new Set(rows.map((r) => r.table_name));
      schemaReady =
        names.has('threads_accounts') &&
        names.has('threads_posts') &&
        names.has('threads_templates') &&
        names.has('threads_schedules') &&
        names.has('threads_metrics') &&
        names.has('threads_logs');
    } catch {
      databaseConnected = false;
      schemaReady = false;
    }
  }

  return {
    databaseConnected,
    schemaReady,
    geminiConfigured: Boolean(String(env?.GEMINI_API_KEY || '').trim()),
    threadsOAuthConfigured: Boolean(
      String(env?.THREADS_APP_ID || '').trim() && String(env?.THREADS_APP_SECRET || '').trim()
    ),
    encryptionConfigured: String(env?.TOKEN_ENCRYPTION_KEY || '').trim().length >= 16,
    cronSecretConfigured: String(env?.CRON_SECRET || '').trim().length >= 16,
    r2MediaConfigured: Boolean(env?.THREADS_MEDIA),
    envAutomationEnabled: String(env?.THREADS_AUTOMATION_ENABLED || 'false').toLowerCase() === 'true',
    telegramConfigured: Boolean(String(env?.TELEGRAM_BOT_TOKEN || '').trim() && String(env?.TELEGRAM_CHAT_ID || '').trim()),
  };
}

export async function addThreadsLog(
  env: any,
  entry: {
    postId?: string | null;
    accountId?: string | null;
    eventType: string;
    level?: 'info' | 'warn' | 'error';
    message: string;
    metadata?: Record<string, unknown>;
  }
): Promise<void> {
  if (!getDatabaseUrl(env)) return;
  try {
    const sql = getNeonSql(env);
    const safeMsg = String(sanitizeForLog(entry.message)).slice(0, 500);
    const safeMeta = sanitizeForLog(entry.metadata || {});
    await sql`
      INSERT INTO threads_logs (post_id, account_id, event_type, level, message, metadata)
      VALUES (
        ${entry.postId || null},
        ${entry.accountId || null},
        ${entry.eventType},
        ${entry.level || 'info'},
        ${safeMsg},
        ${JSON.stringify(safeMeta)}::jsonb
      )
    `;
  } catch {
    // Never break main flow on logging errors
  }
}

export async function getActiveAccount(env: any): Promise<(ThreadsAccount & { access_token_encrypted: string }) | null> {
  const sql = getNeonSql(env);
  const rows = (await sql`
    SELECT id, threads_user_id, username, display_name, access_token_encrypted,
           token_expires_at, scopes, is_active, created_at, updated_at
    FROM threads_accounts
    WHERE is_active = TRUE
    ORDER BY updated_at DESC
    LIMIT 1
  `) as Array<ThreadsAccount & { access_token_encrypted: string }>;
  return rows[0] || null;
}

export async function getSafeAccounts(env: any): Promise<ThreadsAccount[]> {
  const sql = getNeonSql(env);
  return (await sql`
    SELECT id, threads_user_id, username, display_name, token_expires_at, scopes, is_active, created_at, updated_at
    FROM threads_accounts
    ORDER BY is_active DESC, updated_at DESC
  `) as ThreadsAccount[];
}

export async function upsertThreadsAccount(
  env: any,
  input: {
    threadsUserId: string;
    username: string;
    displayName: string;
    accessTokenEncrypted: string;
    tokenExpiresAt: string | null;
    scopes: string;
  }
): Promise<ThreadsAccount> {
  const sql = getNeonSql(env);
  // Deactivate previous accounts to maintain single active default account
  await sql`UPDATE threads_accounts SET is_active = FALSE, updated_at = NOW() WHERE threads_user_id <> ${input.threadsUserId}`;
  const rows = (await sql`
    INSERT INTO threads_accounts (
      threads_user_id, username, display_name, access_token_encrypted, token_expires_at, scopes, is_active, updated_at
    )
    VALUES (
      ${input.threadsUserId}, ${input.username}, ${input.displayName},
      ${input.accessTokenEncrypted}, ${input.tokenExpiresAt}, ${input.scopes}, TRUE, NOW()
    )
    ON CONFLICT (threads_user_id) DO UPDATE SET
      username = EXCLUDED.username,
      display_name = EXCLUDED.display_name,
      access_token_encrypted = EXCLUDED.access_token_encrypted,
      token_expires_at = EXCLUDED.token_expires_at,
      scopes = EXCLUDED.scopes,
      is_active = TRUE,
      updated_at = NOW()
    RETURNING id, threads_user_id, username, display_name, token_expires_at, scopes, is_active, created_at, updated_at
  `) as ThreadsAccount[];
  return rows[0];
}

export async function disconnectAccount(env: any, accountId: string): Promise<void> {
  const sql = getNeonSql(env);
  await sql`UPDATE threads_accounts SET is_active = FALSE, updated_at = NOW() WHERE id = ${accountId}::uuid`;
  await sql`UPDATE threads_schedules SET is_enabled = FALSE, auto_publish_enabled = FALSE, updated_at = NOW()`;
}

export async function getSchedule(env: any): Promise<ThreadsSchedule> {
  const sql = getNeonSql(env);
  const rows = (await sql`SELECT * FROM threads_schedules ORDER BY created_at ASC LIMIT 1`) as ThreadsSchedule[];
  if (rows[0]) return rows[0];
  const inserted = (await sql`
    INSERT INTO threads_schedules (timezone, generate_time, publish_time, posts_per_day, approval_mode, auto_publish_enabled, is_enabled)
    VALUES ('Asia/Seoul', '11:30', '12:00', 1, TRUE, FALSE, FALSE)
    RETURNING *
  `) as ThreadsSchedule[];
  return inserted[0];
}

export async function updateSchedule(env: any, patch: Partial<ThreadsSchedule>): Promise<ThreadsSchedule> {
  const current = await getSchedule(env);
  const sql = getNeonSql(env);
  const postsPerDay = Math.min(3, Math.max(1, Number(patch.posts_per_day ?? current.posts_per_day) || 1));
  if (postsPerDay > 2) {
    try {
      await sql.query(`ALTER TABLE threads_schedules DROP CONSTRAINT IF EXISTS threads_schedules_posts_per_day_check`);
      await sql.query(`ALTER TABLE threads_schedules ADD CONSTRAINT threads_schedules_posts_per_day_check CHECK (posts_per_day BETWEEN 1 AND 3)`);
    } catch {
      // ignore if constraint already updated
    }
  }
  const rows = (await sql`
    UPDATE threads_schedules
    SET
      account_id = ${patch.account_id !== undefined ? patch.account_id : current.account_id},
      timezone = ${patch.timezone || current.timezone || 'Asia/Seoul'},
      generate_time = ${patch.generate_time || current.generate_time || '11:30'},
      publish_time = ${patch.publish_time || current.publish_time || '12:00'},
      posts_per_day = ${postsPerDay},
      approval_mode = ${patch.approval_mode !== undefined ? Boolean(patch.approval_mode) : current.approval_mode},
      auto_publish_enabled = ${patch.auto_publish_enabled !== undefined ? Boolean(patch.auto_publish_enabled) : current.auto_publish_enabled},
      is_enabled = ${patch.is_enabled !== undefined ? Boolean(patch.is_enabled) : current.is_enabled},
      utm_source = ${patch.utm_source || current.utm_source || 'threads'},
      utm_medium = ${patch.utm_medium || current.utm_medium || 'social'},
      utm_campaign = ${patch.utm_campaign || current.utm_campaign || 'localpay_daily'},
      is_made_with_ai = ${patch.is_made_with_ai !== undefined ? Boolean(patch.is_made_with_ai) : current.is_made_with_ai},
      updated_at = NOW()
    WHERE id = ${current.id}::uuid
    RETURNING *
  `) as ThreadsSchedule[];
  return rows[0];
}

export async function listPosts(
  env: any,
  opts: { status?: string; from?: string; to?: string; limit?: number } = {}
): Promise<ThreadsPost[]> {
  const sql = getNeonSql(env);
  const limit = Math.min(200, Math.max(1, opts.limit || 100));
  const status = opts.status && opts.status !== 'all' ? opts.status : null;
  const from = opts.from || null;
  const to = opts.to || null;

  return (await sql`
    SELECT *
    FROM threads_posts
    WHERE (${status}::text IS NULL OR status = ${status})
      AND (${from}::timestamptz IS NULL OR COALESCE(scheduled_at, created_at) >= ${from}::timestamptz)
      AND (${to}::timestamptz IS NULL OR COALESCE(scheduled_at, created_at) <= ${to}::timestamptz)
    ORDER BY COALESCE(scheduled_at, created_at) DESC
    LIMIT ${limit}
  `) as ThreadsPost[];
}

export async function getPostById(env: any, id: string): Promise<ThreadsPost | null> {
  const sql = getNeonSql(env);
  const rows = (await sql`SELECT * FROM threads_posts WHERE id = ${id}::uuid LIMIT 1`) as ThreadsPost[];
  return rows[0] || null;
}

export async function getRecent90DayHistory(env: any): Promise<
  Array<{ region_code: string; region_name: string; topic_type: string; title: string; hook: string; created_at: string }>
> {
  const sql = getNeonSql(env);
  const rows = (await sql`
    SELECT region_code, region_name, topic_type, title, COALESCE(source_data->>'hook', '') AS hook, created_at
    FROM threads_posts
    WHERE created_at >= NOW() - INTERVAL '90 days'
      AND status NOT IN ('rejected')
    ORDER BY created_at DESC
    LIMIT 300
  `) as Array<{ region_code: string; region_name: string; topic_type: string; title: string; hook: string; created_at: string }>;
  return rows;
}

export async function countPublishedTodayKst(env: any): Promise<number> {
  const sql = getNeonSql(env);
  const rows = (await sql`
    SELECT COUNT(*)::int AS cnt
    FROM threads_posts
    WHERE status IN ('publishing', 'published')
      AND (published_at AT TIME ZONE 'Asia/Seoul')::date = (NOW() AT TIME ZONE 'Asia/Seoul')::date
  `) as Array<{ cnt: number }>;
  return rows[0]?.cnt || 0;
}

export async function listTemplates(env: any): Promise<ThreadsTemplate[]> {
  const sql = getNeonSql(env);
  return (await sql`
    SELECT * FROM threads_templates ORDER BY weekday ASC, version DESC, created_at DESC
  `) as ThreadsTemplate[];
}

export async function listLogs(env: any, limit = 100): Promise<ThreadsLog[]> {
  const sql = getNeonSql(env);
  return (await sql`
    SELECT * FROM threads_logs ORDER BY created_at DESC LIMIT ${Math.min(300, limit)}
  `) as ThreadsLog[];
}

export async function listLatestMetricsWithPosts(env: any): Promise<
  Array<{
    post: ThreadsPost;
    metric: ThreadsMetric | null;
  }>
> {
  const sql = getNeonSql(env);
  const rows = (await sql`
    SELECT
      p.*,
      m.id AS m_id,
      m.measured_at AS m_measured_at,
      m.views AS m_views,
      m.likes AS m_likes,
      m.replies AS m_replies,
      m.reposts AS m_reposts,
      m.quotes AS m_quotes,
      m.profile_visits AS m_profile_visits,
      m.site_sessions AS m_site_sessions,
      m.site_users AS m_site_users,
      m.raw_metrics AS m_raw_metrics
    FROM threads_posts p
    LEFT JOIN LATERAL (
      SELECT * FROM threads_metrics
      WHERE post_id = p.id
      ORDER BY measured_at DESC
      LIMIT 1
    ) m ON TRUE
    WHERE p.status = 'published'
    ORDER BY p.published_at DESC NULLS LAST
    LIMIT 100
  `) as Array<any>;

  return rows.map((r) => ({
    post: {
      id: r.id,
      account_id: r.account_id,
      status: r.status as ThreadsPostStatus,
      topic_type: r.topic_type,
      region_code: r.region_code,
      region_name: r.region_name,
      title: r.title,
      body_text: r.body_text,
      hashtags: r.hashtags || [],
      alt_text: r.alt_text,
      source_url: r.source_url,
      target_url: r.target_url,
      utm_content: r.utm_content,
      media_url: r.media_url,
      media_type: r.media_type,
      source_data: r.source_data || {},
      scheduled_at: r.scheduled_at,
      approved_at: r.approved_at,
      approved_by: r.approved_by,
      published_at: r.published_at,
      threads_container_id: r.threads_container_id,
      threads_post_id: r.threads_post_id,
      permalink: r.permalink,
      idempotency_key: r.idempotency_key,
      retry_count: r.retry_count,
      last_error: r.last_error,
      created_at: r.created_at,
      updated_at: r.updated_at,
    },
    metric: r.m_id
      ? {
          id: r.m_id,
          post_id: r.id,
          measured_at: r.m_measured_at,
          views: r.m_views || 0,
          likes: r.m_likes || 0,
          replies: r.m_replies || 0,
          reposts: r.m_reposts || 0,
          quotes: r.m_quotes || 0,
          profile_visits: r.m_profile_visits || 0,
          site_sessions: r.m_site_sessions || 0,
          site_users: r.m_site_users || 0,
          raw_metrics: r.m_raw_metrics || {},
        }
      : null,
  }));
}

/**
 * Runs idempotent schema setup directly from Admin Settings if user clicks "Neon 테이블 초기화".
 */
export async function ensureThreadsSchema(env: any): Promise<string[]> {
  const sql = getNeonSql(env);
  const stmts = [
    `CREATE EXTENSION IF NOT EXISTS pgcrypto`,
    `CREATE TABLE IF NOT EXISTS threads_accounts (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      threads_user_id TEXT NOT NULL UNIQUE,
      username TEXT NOT NULL,
      display_name TEXT NOT NULL DEFAULT '',
      access_token_encrypted TEXT NOT NULL,
      token_expires_at TIMESTAMPTZ,
      scopes TEXT NOT NULL DEFAULT 'threads_basic,threads_content_publish,threads_manage_insights',
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    `CREATE TABLE IF NOT EXISTS threads_posts (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      account_id UUID REFERENCES threads_accounts(id) ON DELETE SET NULL,
      status TEXT NOT NULL DEFAULT 'pending_approval'
        CHECK (status IN ('draft', 'pending_approval', 'approved', 'scheduled', 'publishing', 'published', 'failed', 'rejected')),
      topic_type TEXT NOT NULL
        CHECK (topic_type IN ('ranking', 'region', 'travel', 'calculator', 'weekend', 'app', 'guide')),
      region_code TEXT NOT NULL DEFAULT '',
      region_name TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL,
      body_text TEXT NOT NULL,
      hashtags JSONB NOT NULL DEFAULT '[]'::jsonb,
      alt_text TEXT NOT NULL DEFAULT '',
      source_url TEXT NOT NULL,
      target_url TEXT NOT NULL,
      utm_content TEXT NOT NULL DEFAULT '',
      media_url TEXT NOT NULL DEFAULT '',
      media_type TEXT NOT NULL DEFAULT 'TEXT' CHECK (media_type IN ('TEXT', 'IMAGE')),
      source_data JSONB NOT NULL DEFAULT '{}'::jsonb,
      scheduled_at TIMESTAMPTZ,
      approved_at TIMESTAMPTZ,
      approved_by TEXT,
      published_at TIMESTAMPTZ,
      threads_container_id TEXT,
      threads_post_id TEXT,
      permalink TEXT,
      idempotency_key TEXT NOT NULL UNIQUE,
      retry_count INTEGER NOT NULL DEFAULT 0,
      last_error TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    `CREATE INDEX IF NOT EXISTS idx_threads_posts_status_sched ON threads_posts (status, scheduled_at)`,
    `CREATE INDEX IF NOT EXISTS idx_threads_posts_created_at ON threads_posts (created_at DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_threads_posts_region_created ON threads_posts (region_code, created_at DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_threads_posts_published_at ON threads_posts (published_at DESC)`,
    `CREATE TABLE IF NOT EXISTS threads_templates (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name TEXT NOT NULL,
      topic_type TEXT NOT NULL
        CHECK (topic_type IN ('ranking', 'region', 'travel', 'calculator', 'weekend', 'app', 'guide')),
      weekday SMALLINT NOT NULL CHECK (weekday BETWEEN 0 AND 6),
      prompt_template TEXT NOT NULL,
      image_style TEXT NOT NULL DEFAULT 'sky-gradient',
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      version INTEGER NOT NULL DEFAULT 1,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_threads_templates_weekday_active ON threads_templates (weekday, version, name)`,
    `CREATE TABLE IF NOT EXISTS threads_schedules (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      account_id UUID REFERENCES threads_accounts(id) ON DELETE SET NULL,
      timezone TEXT NOT NULL DEFAULT 'Asia/Seoul',
      generate_time TEXT NOT NULL DEFAULT '07:30',
      publish_time TEXT NOT NULL DEFAULT '08:30',
      posts_per_day SMALLINT NOT NULL DEFAULT 3 CHECK (posts_per_day BETWEEN 1 AND 3),
      approval_mode BOOLEAN NOT NULL DEFAULT TRUE,
      auto_publish_enabled BOOLEAN NOT NULL DEFAULT FALSE,
      is_enabled BOOLEAN NOT NULL DEFAULT FALSE,
      utm_source TEXT NOT NULL DEFAULT 'threads',
      utm_medium TEXT NOT NULL DEFAULT 'social',
      utm_campaign TEXT NOT NULL DEFAULT 'localpay_daily',
      is_made_with_ai BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    `CREATE TABLE IF NOT EXISTS threads_metrics (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      post_id UUID NOT NULL REFERENCES threads_posts(id) ON DELETE CASCADE,
      measured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      views INTEGER NOT NULL DEFAULT 0,
      likes INTEGER NOT NULL DEFAULT 0,
      replies INTEGER NOT NULL DEFAULT 0,
      reposts INTEGER NOT NULL DEFAULT 0,
      quotes INTEGER NOT NULL DEFAULT 0,
      profile_visits INTEGER NOT NULL DEFAULT 0,
      site_sessions INTEGER NOT NULL DEFAULT 0,
      site_users INTEGER NOT NULL DEFAULT 0,
      raw_metrics JSONB NOT NULL DEFAULT '{}'::jsonb
    )`,
    `CREATE INDEX IF NOT EXISTS idx_threads_metrics_post_measured ON threads_metrics (post_id, measured_at DESC)`,
    `CREATE TABLE IF NOT EXISTS threads_logs (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      post_id UUID REFERENCES threads_posts(id) ON DELETE SET NULL,
      account_id UUID REFERENCES threads_accounts(id) ON DELETE SET NULL,
      event_type TEXT NOT NULL,
      level TEXT NOT NULL DEFAULT 'info' CHECK (level IN ('info', 'warn', 'error')),
      message TEXT NOT NULL,
      metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    `CREATE INDEX IF NOT EXISTS idx_threads_logs_created_at ON threads_logs (created_at DESC)`,
    `INSERT INTO threads_schedules (timezone, generate_time, publish_time, posts_per_day, approval_mode, auto_publish_enabled, is_enabled)
     SELECT 'Asia/Seoul', '11:30', '12:00', 1, TRUE, FALSE, FALSE
     WHERE NOT EXISTS (SELECT 1 FROM threads_schedules)`,
    `INSERT INTO threads_templates (name, topic_type, weekday, prompt_template, image_style, is_active, version)
     SELECT * FROM (VALUES
       ('월요일 · 이번 주 할인율·한도 TOP 랭킹', 'ranking', 1::smallint, '전국 지역사랑상품권 중 이번 주 할인율과 월 구매한도가 높은 대표 지역 3곳을 숫자 근거와 함께 간결하게 정리하고 비교 페이지로 안내하세요.', 'navy-gold', TRUE, 1),
       ('화요일 · 특정 지역 상품권 집중 소개', 'region', 2::smallint, '선정된 지자체 상품권의 할인율, 월 구매한도, 월 최대 절약액, 전용 앱, 타지역민 구매 가능 여부를 핵심 불릿으로 소개하세요.', 'sky-gradient', TRUE, 1),
       ('수요일 · 여행지 상품권 & 타지역민 구매 가이드', 'travel', 3::smallint, '타지역 여행객도 발급·충전 가능한 인기 여행지 지역화폐 혜택과 출발 전 준비 팁을 실용적으로 정리하세요.', 'teal-ocean', TRUE, 1),
       ('목요일 · 절약액·소득공제 30~40% 계산 사례', 'calculator', 4::smallint, '월 구매한도 기준 즉시 할인액과 연말정산 소득공제(30%, 전통시장 40%) 절약 효과를 제공된 계산 수치로만 설명하세요.', 'emerald-card', TRUE, 1),
       ('금요일 · 주말 여행·맛집·전통시장 활용 팁', 'weekend', 5::smallint, '주말 나들이나 전통시장·동네 맛집 방문 시 지역화폐로 아낄 수 있는 실전 활용법과 가맹점 확인 팁을 안내하세요.', 'amber-warm', TRUE, 1),
       ('토요일 · 전용 앱 설치·충전 3단계 안내', 'app', 6::smallint, '선정된 지역화폐 공식 앱의 설치·계좌연결·할인충전 및 소득공제 신청 핵심 순서를 초보자 눈높이로 작성하세요.', 'indigo-app', TRUE, 1),
       ('일요일 · 환불·유효기간·가맹점 예외 필수 가이드', 'guide', 0::smallint, '잔액 60% 환불 기준, 유효기간 5년, 연매출 30억 제한·온누리상품권 대안 등 꼭 알아야 할 규정을 친절하게 요약하세요.', 'slate-editorial', TRUE, 1)
     ) AS v(name, topic_type, weekday, prompt_template, image_style, is_active, version)
     WHERE NOT EXISTS (SELECT 1 FROM threads_templates)`,
  ];

  for (const s of stmts) {
    await sql.query(s);
  }

  const tables = (await sql`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name LIKE 'threads_%'
    ORDER BY table_name
  `) as Array<{ table_name: string }>;
  return tables.map((t) => t.table_name);
}
