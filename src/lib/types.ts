export interface InstallStep {
  step: number;
  title: string;
  detail: string;
}

export interface AppMaster {
  id: string;
  name: string;
  shortName: string;
  provider: string;
  color: string;
  description: string;
  supportedTypes: string[];
  androidUrl: string;
  iosUrl: string;
  officialUrl: string;
  merchantSearchGuide: string;
  installSteps: InstallStep[];
}

export interface AppSummary {
  id: string;
  name: string;
  shortName: string;
  provider: string;
  color: string;
}

export interface RegionBenefit {
  discountRate: number;
  specialDiscountRate: number;
  benefitType: string;
  monthlyLimit: number;
  holdingLimit: number;
  taxDeductionRate: number;
  traditionalMarketTaxRate: number;
  issueSchedule: string;
  budgetStatus: 'active' | 'low' | 'exhausted';
  allowNonResident: boolean;
  isTravelHotspot: boolean;
  populationDeclineBonus: boolean;
  note: string;
}

export interface RegionMerchants {
  summary: string;
  allowedCategories: string[];
  restrictedCategories: string[];
  merchantSearchUrl: string;
  merchantSearchTip: string;
  publicDataCode: string;
}

export interface UsageStep {
  title: string;
  detail: string;
}

export interface RegionFaq {
  q: string;
  a: string;
}

export interface RegionSeo {
  metaTitle: string;
  metaDescription: string;
  keywords: string;
  noindex?: boolean;
}

export interface RegionItem {
  id: string;
  sidoCode: string;
  sidoName: string;
  sidoShort: string;
  sidoOrder: number;
  sigungu: string;
  name: string;
  types: string[];
  officialUrl: string;
  appId: string;
  benefit: RegionBenefit;
  merchants: RegionMerchants;
  usageSteps: UsageStep[];
  faqs: RegionFaq[];
  seo: RegionSeo;
  updatedAt: string;
  verifiedMonth?: string; // e.g. '2026-12'
  isCustom?: boolean;
  isHidden?: boolean;
}

/** Lightweight projection for client islands (reduces HTML payload by ~88%) */
export interface RegionSummary {
  id: string;
  sidoCode: string;
  sidoName: string;
  sidoShort: string;
  sidoOrder: number;
  sigungu: string;
  name: string;
  types: string[];
  appId: string;
  benefit: {
    discountRate: number;
    specialDiscountRate: number;
    benefitType: string;
    monthlyLimit: number;
    holdingLimit: number;
    issueSchedule: string;
    budgetStatus: 'active' | 'low' | 'exhausted';
    allowNonResident: boolean;
    isTravelHotspot: boolean;
    populationDeclineBonus: boolean;
  };
}

export interface MonthlyNotice {
  id: string;
  month: string; // e.g. '2027-01' or '2026-12'
  category: '발행일정' | '할인상향' | '예산소진' | '명절특판' | '제도변경';
  sidoCode: string; // 'all' or sidoCode
  regionId?: string;
  title: string;
  summary: string;
  eventDate?: string; // e.g. '2027-01-01 09:00'
  linkUrl?: string;
  pinned?: boolean;
  createdAt: string;
}

export interface SiteSettings {
  siteName: string;
  tagline: string;
  siteUrl: string;
  announcementBanner: string;
  announcementActive: boolean;
  ga4Id: string;
  ga4PropertyId?: string;
  ga4ServiceAccountJson?: string;
  ga4ServiceAccountConfigured?: boolean;
  naverAnalyticsId: string;
  naverVerification: string;
  googleVerification: string;
  adsenseId: string;
  adsenseEnabled?: boolean;
  adsenseSlotTop?: string;
  adsenseSlotMid?: string;
  adsenseSlotBottom?: string;
  adsenseSlotMultiplex?: string;
  indexNowKey: string;
  publicDataApiKey: string;
  contactEmail: string;
  updatedAt: string;
}

export type StatsPeriod = 'today' | 'yesterday' | '7d' | '14d' | '30d' | '60d' | '90d';

export interface Ga4AnalyticsResponse {
  configured: boolean;
  source?: 'env' | 'kv';
  propertyId?: string;
  period?: StatsPeriod;
  message?: string;
  error?: string;
  activeUsers30m?: number;
  topScreens?: Array<{ title: string; users: number; views: number }>;
  totalViews?: number;
  totalUsers?: number;
  totalSessions?: number;
  engagementRate?: number;
  avgSessionDuration?: number;
  previousViews?: number;
  previousUsers?: number;
  daily?: Array<{ date: string; views: number; users: number; sessions: number }>;
  platforms?: Array<{ key: string; label: string; sessions: number }>;
  topSources?: Array<{ label: string; platform: string; sessions: number }>;
  topPages?: Array<{ path: string; title: string; views: number; users: number }>;
  events?: Record<string, number>;
  devices?: Array<{ key: string; label: string; sessions: number }>;
  cities?: Array<{ city: string; users: number }>;
  checkedAt?: string;
}

export type VisitSource =
  | 'naver-search'
  | 'naver-other'
  | 'google'
  | 'daum'
  | 'bing'
  | 'nate'
  | 'chatgpt'
  | 'gemini'
  | 'claude'
  | 'perplexity'
  | 'internal'
  | 'direct'
  | 'other';

export interface VisitLogEntry {
  id: string;
  ts: string; // ISO timestamp
  path: string;
  title: string;
  source: VisitSource;
  device?: 'mobile' | 'desktop';
  section?: string;
  referrerUrl?: string;
  query?: string;
}

export interface ArticleRevision {
  savedAt: string;
  title: string;
  summary: string;
  content: string;
}

export interface ExternalPublishLink {
  channel: string;
  url: string;
  postedAt: string;
}

export interface ArticleItem {
  id: string;
  slug: string;
  title: string;
  summary: string;
  category: '월초발행' | '소득공제' | '가맹점·사용처' | '환불·규정' | '여행·꿀팁' | '온누리·대안';
  sidoCode?: string;
  content: string; // double-newline separated paragraphs / ## headings
  status: 'published' | 'draft';
  publishedAt: string;
  updatedAt: string;
  isSeed?: boolean;
  revisions?: ArticleRevision[];
  externalLinks?: ExternalPublishLink[];
}

export interface NaverSearchRow {
  label: string;
  url?: string;
  clicks: number;
  impressions: number;
}

export interface NaverSearchReport {
  baseDate: string;
  rangeDays: number;
  savedAt: string;
  queries: NaverSearchRow[];
  pages: NaverSearchRow[];
}

export interface IndexRecord {
  path: string;
  googleStatus: 'unknown' | 'submitted' | 'indexed' | 'error';
  naverStatus: 'unknown' | 'submitted' | 'indexed' | 'error';
  bingStatus: 'unknown' | 'submitted' | 'indexed' | 'error';
  lastSubmittedAt?: string;
  httpStatus?: number;
  externalUrlStatus?: number;
  lastCheckedAt?: string;
  note?: string;
}

export interface DailyStats {
  date: string;
  pageViews: number;
  regionViews: Record<string, number>;
  appClicks: Record<string, number>;
  merchantClicks: Record<string, number>;
  calculatorUses: number;
  compareUses: number;
  calendarDownloads?: number;
  officialClicks?: number;
  devices?: { mobile: number; desktop: number };
  sections?: Record<string, number>;
  sources?: Record<string, number>;
  searches: Record<string, number>;
  zeroSearches: Record<string, number>;
}

export interface UserReport {
  id: string;
  regionId: string;
  regionName: string;
  reportType: 'discount' | 'budget' | 'link' | 'app' | 'other';
  message: string;
  suggestedDiscountRate?: number;
  suggestedBudgetStatus?: 'active' | 'low' | 'exhausted';
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  resolvedAt?: string;
}

export interface AdminAuthConfig {
  username: string;
  passwordHash?: string;
  updatedAt?: string;
}
