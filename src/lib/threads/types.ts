export type ThreadsPostStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'scheduled'
  | 'publishing'
  | 'published'
  | 'failed'
  | 'rejected';

export type ThreadsTopicType =
  | 'ranking'
  | 'region'
  | 'travel'
  | 'calculator'
  | 'weekend'
  | 'app'
  | 'guide';

export interface ThreadsAccount {
  id: string;
  threads_user_id: string;
  username: string;
  display_name: string;
  token_expires_at: string | null;
  scopes: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ThreadsFactCheckSource {
  title: string;
  url: string;
}

export interface ThreadsFactCheckResult {
  status: 'verified_match' | 'mismatch' | 'unverified' | 'not_applicable';
  checkedAt: string;
  targetMonth: string;
  liveDiscountRate?: number | null;
  liveMonthlyLimit?: number | null;
  liveGiftName?: string | null;
  summary: string;
  mismatchDetails?: string;
  sources: ThreadsFactCheckSource[];
}

export interface ThreadsPostSourceData {
  topicType: ThreadsTopicType;
  verifiedDate: string;
  regionId?: string;
  regionName?: string;
  giftName?: string;
  discountRate?: number;
  specialDiscountRate?: number;
  monthlyLimit?: number;
  maxMonthlySavings?: number;
  taxDeductionRate?: number;
  traditionalMarketTaxRate?: number;
  appName?: string;
  appId?: string;
  budgetStatus?: string;
  allowNonResident?: boolean;
  issueSchedule?: string;
  sourcePath: string;
  sourceUrl: string;
  rankingTop?: Array<{
    regionName: string;
    giftName: string;
    discountRate: number;
    monthlyLimit: number;
    maxMonthlySavings: number;
  }>;
  articleTitle?: string;
  articleSummary?: string;
  imageHeadline?: string;
  imageSubtext?: string;
  hook?: string;
  seasonalPriority?: 'monthly_open' | 'month_end_prep' | 'year_end_tax' | 'normal';
  duplicateWarning?: string;
  verifiedMonth?: string;
  isVerifiedCurrentMonth?: boolean;
  unverifiedWarning?: string;
  factCheck?: ThreadsFactCheckResult;
  manuallyReviewed?: boolean;
  attachLinkReply?: boolean;
  threadParts?: string[];
  writingPattern?: 'observation' | 'checklist' | 'versus' | 'analogy' | 'daily_life' | 'thread3';
}

export interface ThreadsPost {
  id: string;
  account_id: string | null;
  status: ThreadsPostStatus;
  topic_type: ThreadsTopicType;
  region_code: string;
  region_name: string;
  title: string;
  body_text: string;
  hashtags: string[];
  alt_text: string;
  source_url: string;
  target_url: string;
  utm_content: string;
  media_url: string;
  media_type: 'TEXT' | 'IMAGE';
  source_data: ThreadsPostSourceData;
  scheduled_at: string | null;
  approved_at: string | null;
  approved_by: string | null;
  published_at: string | null;
  threads_container_id: string | null;
  threads_post_id: string | null;
  permalink: string | null;
  idempotency_key: string;
  retry_count: number;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface ThreadsTemplate {
  id: string;
  name: string;
  topic_type: ThreadsTopicType;
  weekday: number;
  prompt_template: string;
  image_style: string;
  is_active: boolean;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface ThreadsSchedule {
  id: string;
  account_id: string | null;
  timezone: string;
  generate_time: string;
  publish_time: string;
  posts_per_day: number;
  approval_mode: boolean;
  auto_publish_enabled: boolean;
  is_enabled: boolean;
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  is_made_with_ai: boolean;
  created_at: string;
  updated_at: string;
}

export interface ThreadsMetric {
  id: string;
  post_id: string;
  measured_at: string;
  views: number;
  likes: number;
  replies: number;
  reposts: number;
  quotes: number;
  profile_visits: number;
  site_sessions: number;
  site_users: number;
  raw_metrics: Record<string, unknown>;
}

export interface ThreadsLog {
  id: string;
  post_id: string | null;
  account_id: string | null;
  event_type: string;
  level: 'info' | 'warn' | 'error';
  message: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface ThreadsEnvHealth {
  databaseConnected: boolean;
  schemaReady: boolean;
  geminiConfigured: boolean;
  threadsOAuthConfigured: boolean;
  encryptionConfigured: boolean;
  cronSecretConfigured: boolean;
  r2MediaConfigured: boolean;
  envAutomationEnabled: boolean;
  telegramConfigured?: boolean;
}
