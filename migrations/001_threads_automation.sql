-- LocalPayMap Threads Automation Schema (Neon Postgres)
-- Safe idempotent migration using `threads_` prefix only.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Connected Threads accounts (tokens stored AES-256-GCM encrypted)
CREATE TABLE IF NOT EXISTS threads_accounts (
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
);

-- 2. Scheduled / drafted / published Threads posts
CREATE TABLE IF NOT EXISTS threads_posts (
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
);

CREATE INDEX IF NOT EXISTS idx_threads_posts_status_sched ON threads_posts (status, scheduled_at);
CREATE INDEX IF NOT EXISTS idx_threads_posts_created_at ON threads_posts (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_threads_posts_region_created ON threads_posts (region_code, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_threads_posts_published_at ON threads_posts (published_at DESC);

-- 3. Weekday / topic prompt & card image templates
CREATE TABLE IF NOT EXISTS threads_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  topic_type TEXT NOT NULL
    CHECK (topic_type IN ('ranking', 'region', 'travel', 'calculator', 'weekend', 'app', 'guide')),
  weekday SMALLINT NOT NULL CHECK (weekday BETWEEN 0 AND 6), -- 0=Sun, 1=Mon ... 6=Sat
  prompt_template TEXT NOT NULL,
  image_style TEXT NOT NULL DEFAULT 'sky-gradient',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_threads_templates_weekday_active
  ON threads_templates (weekday, version, name);

-- 4. Automation schedule & safety controls (defaults: automation OFF, approval ON, 1 post/day)
CREATE TABLE IF NOT EXISTS threads_schedules (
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
);

-- 5. Post insights & GA4 UTM traffic metrics
CREATE TABLE IF NOT EXISTS threads_metrics (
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
);

CREATE INDEX IF NOT EXISTS idx_threads_metrics_post_measured ON threads_metrics (post_id, measured_at DESC);

-- 6. Audit logs (never store raw tokens, API keys, or DB URLs)
CREATE TABLE IF NOT EXISTS threads_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID REFERENCES threads_posts(id) ON DELETE SET NULL,
  account_id UUID REFERENCES threads_accounts(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL,
  level TEXT NOT NULL DEFAULT 'info' CHECK (level IN ('info', 'warn', 'error')),
  message TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_threads_logs_created_at ON threads_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_threads_logs_event_level ON threads_logs (event_type, level);

-- Seed default schedule row (only if empty)
INSERT INTO threads_schedules (timezone, generate_time, publish_time, posts_per_day, approval_mode, auto_publish_enabled, is_enabled)
SELECT 'Asia/Seoul', '11:30', '12:00', 1, TRUE, FALSE, FALSE
WHERE NOT EXISTS (SELECT 1 FROM threads_schedules);

-- Seed default 7-weekday templates (only if empty)
INSERT INTO threads_templates (name, topic_type, weekday, prompt_template, image_style, is_active, version)
SELECT * FROM (VALUES
  ('월요일 · 이번 주 할인율·한도 TOP 랭킹', 'ranking', 1::smallint,
   '전국 지역사랑상품권 중 이번 주 할인율과 월 구매한도가 높은 대표 지역 3곳을 숫자 근거와 함께 간결하게 정리하고 비교 페이지로 안내하세요.',
   'navy-gold', TRUE, 1),
  ('화요일 · 특정 지역 상품권 집중 소개', 'region', 2::smallint,
   '선정된 지자체 상품권의 할인율, 월 구매한도, 월 최대 절약액, 전용 앱, 타지역민 구매 가능 여부를 핵심 불릿으로 소개하세요.',
   'sky-gradient', TRUE, 1),
  ('수요일 · 여행지 상품권 & 타지역민 구매 가이드', 'travel', 3::smallint,
   '타지역 여행객도 발급·충전 가능한 인기 여행지 지역화폐 혜택과 출발 전 준비 팁을 실용적으로 정리하세요.',
   'teal-ocean', TRUE, 1),
  ('목요일 · 절약액·소득공제 30~40% 계산 사례', 'calculator', 4::smallint,
   '월 구매한도 기준 즉시 할인액과 연말정산 소득공제(30%, 전통시장 40%) 절약 효과를 제공된 계산 수치로만 설명하세요.',
   'emerald-card', TRUE, 1),
  ('금요일 · 주말 여행·맛집·전통시장 활용 팁', 'weekend', 5::smallint,
   '주말 나들이나 전통시장·동네 맛집 방문 시 지역화폐로 아낄 수 있는 실전 활용법과 가맹점 확인 팁을 안내하세요.',
   'amber-warm', TRUE, 1),
  ('토요일 · 전용 앱 설치·충전 3단계 안내', 'app', 6::smallint,
   '선정된 지역화폐 공식 앱의 설치·계좌연결·할인충전 및 소득공제 신청 핵심 순서를 초보자 눈높이로 작성하세요.',
   'indigo-app', TRUE, 1),
  ('일요일 · 환불·유효기간·가맹점 예외 필수 가이드', 'guide', 0::smallint,
   '잔액 60% 환불 기준, 유효기간 5년, 연매출 30억 제한·온누리상품권 대안 등 꼭 알아야 할 규정을 친절하게 요약하세요.',
   'slate-editorial', TRUE, 1)
) AS v(name, topic_type, weekday, prompt_template, image_style, is_active, version)
WHERE NOT EXISTS (SELECT 1 FROM threads_templates);
