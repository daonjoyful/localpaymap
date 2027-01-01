import appsSeed from '../data/apps.seed.json';
import regionsSeed from '../data/regions.seed.json';
import type {
  AdminAuthConfig,
  AppMaster,
  ArticleItem,
  DailyStats,
  IndexRecord,
  MonthlyNotice,
  NaverSearchReport,
  RegionItem,
  SiteSettings,
  UserReport,
  VisitLogEntry,
  VisitSource,
} from './types';

// In-memory fallback for local dev or before Cloudflare KV binding is attached
const memoryStore = new Map<string, string>();

const KEYS = {
  SITE_SETTINGS: 'settings:site',
  ADMIN_AUTH: 'settings:auth',
  REGION_OVERRIDES: 'overrides:regions',
  APP_OVERRIDES: 'overrides:apps',
  INDEX_RECORDS: 'seo:index_records',
  STATS_DATES: 'stats:dates',
  REPORTS: 'reports:list',
  MONTHLY_NOTICES: 'notices:monthly',
  VISIT_LOGS: 'logs:visits',
  ARTICLES: 'cms:articles',
  NAVER_REPORT: 'seo:naver_report',
};

export interface KvBackendStatus {
  connected: boolean;
  mode: 'cloudflare-kv' | 'memory-fallback';
}

export function getKvBackend(env?: any): { kv: KVNamespace | null; status: KvBackendStatus } {
  const kv = env?.LOCALPAY_KV as KVNamespace | undefined;
  if (kv && typeof kv.get === 'function' && typeof kv.put === 'function') {
    return { kv, status: { connected: true, mode: 'cloudflare-kv' } };
  }
  return { kv: null, status: { connected: false, mode: 'memory-fallback' } };
}

async function kvGetJson<T>(env: any, key: string, fallback: T): Promise<T> {
  const { kv } = getKvBackend(env);
  try {
    const raw = kv ? await kv.get(key) : memoryStore.get(key) ?? null;
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function kvPutJson(env: any, key: string, value: unknown): Promise<void> {
  const serialized = JSON.stringify(value);
  const { kv } = getKvBackend(env);
  if (kv) {
    await kv.put(key, serialized);
  } else {
    memoryStore.set(key, serialized);
  }
}

export function getDefaultSiteSettings(env?: any): SiteSettings {
  return {
    siteName: '로컬페이맵',
    tagline: '전국 17개 시·도 지역사랑상품권 혜택·가맹점·앱 설치 총정리',
    siteUrl: env?.SITE_URL || 'https://localpay.fairy93.com',
    announcementBanner: '2027년 1월 개편 전국 지역사랑상품권 할인율·구매한도 및 디지털 온누리 환급 기준을 한눈에 확인하세요!',
    announcementActive: true,
    ga4Id: 'G-J6P2PJ7M2K',
    ga4PropertyId: env?.GA4_PROPERTY_ID || '571921208',
    naverAnalyticsId: '91cc9e6654ee08',
    naverVerification: 'ab6ae473f25a5b53eceb93d15d0ffa1d60ea29f7',
    googleVerification: '1wyc8Kxtpk_8p77Kfy38G-s56wwyvZ6aFO3PZ1v41I4',
    adsenseId: 'ca-pub-8620125805201461',
    adsenseEnabled: false,
    adsenseSlotTop: '',
    adsenseSlotMid: '',
    adsenseSlotBottom: '',
    adsenseSlotMultiplex: '',
    indexNowKey: env?.INDEXNOW_KEY || 'localpaymapindexnowkey2026',
    publicDataApiKey: '',
    contactEmail: 'admin@localpaymap.kr',
    updatedAt: new Date().toISOString().slice(0, 10),
  };
}

export async function getSiteSettings(env?: any): Promise<SiteSettings> {
  const defaults = getDefaultSiteSettings(env);
  const stored = await kvGetJson<Partial<SiteSettings>>(env, KEYS.SITE_SETTINGS, {});
  return { ...defaults, ...stored };
}

export async function saveSiteSettings(env: any, patch: Partial<SiteSettings>): Promise<SiteSettings> {
  const current = await getSiteSettings(env);
  const updated: SiteSettings = {
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  await kvPutJson(env, KEYS.SITE_SETTINGS, updated);
  return updated;
}

export async function getAdminAuthConfig(env?: any): Promise<AdminAuthConfig | null> {
  return kvGetJson<AdminAuthConfig | null>(env, KEYS.ADMIN_AUTH, null);
}

export async function saveAdminAuthConfig(env: any, config: AdminAuthConfig): Promise<void> {
  await kvPutJson(env, KEYS.ADMIN_AUTH, { ...config, updatedAt: new Date().toISOString() });
}

// Apps Master CRUD
interface AppOverridesPayload {
  updates: Record<string, Partial<AppMaster>>;
  custom: AppMaster[];
  deleted: string[];
}

export async function getAllApps(env?: any): Promise<AppMaster[]> {
  const overrides = await kvGetJson<AppOverridesPayload>(env, KEYS.APP_OVERRIDES, {
    updates: {},
    custom: [],
    deleted: [],
  });
  const deletedSet = new Set(overrides.deleted || []);
  const merged = (appsSeed as AppMaster[])
    .filter((a) => !deletedSet.has(a.id))
    .map((a) => (overrides.updates?.[a.id] ? { ...a, ...overrides.updates[a.id] } : a));

  for (const c of overrides.custom || []) {
    if (!deletedSet.has(c.id)) {
      const idx = merged.findIndex((m) => m.id === c.id);
      if (idx >= 0) merged[idx] = c;
      else merged.push(c);
    }
  }
  return merged;
}

export async function upsertApp(env: any, app: AppMaster): Promise<AppMaster> {
  const overrides = await kvGetJson<AppOverridesPayload>(env, KEYS.APP_OVERRIDES, {
    updates: {},
    custom: [],
    deleted: [],
  });
  const isSeed = (appsSeed as AppMaster[]).some((a) => a.id === app.id);
  overrides.deleted = (overrides.deleted || []).filter((id) => id !== app.id);
  if (isSeed) {
    overrides.updates[app.id] = app;
  } else {
    const idx = overrides.custom.findIndex((a) => a.id === app.id);
    if (idx >= 0) overrides.custom[idx] = app;
    else overrides.custom.push(app);
  }
  await kvPutJson(env, KEYS.APP_OVERRIDES, overrides);
  return app;
}

// Regions CRUD
interface RegionOverridesPayload {
  updates: Record<string, Partial<RegionItem>>;
  custom: RegionItem[];
  deleted: string[];
}

function deepMergeRegion(base: RegionItem, patch?: Partial<RegionItem>): RegionItem {
  if (!patch) return base;
  return {
    ...base,
    ...patch,
    benefit: patch.benefit ? { ...base.benefit, ...patch.benefit } : base.benefit,
    merchants: patch.merchants ? { ...base.merchants, ...patch.merchants } : base.merchants,
    seo: patch.seo ? { ...base.seo, ...patch.seo } : base.seo,
    types: patch.types ?? base.types,
    usageSteps: patch.usageSteps ?? base.usageSteps,
    faqs: patch.faqs ?? base.faqs,
  };
}

export async function getAllRegions(env?: any, includeHidden = false): Promise<RegionItem[]> {
  const overrides = await kvGetJson<RegionOverridesPayload>(env, KEYS.REGION_OVERRIDES, {
    updates: {},
    custom: [],
    deleted: [],
  });
  const deletedSet = new Set(overrides.deleted || []);
  const merged: RegionItem[] = (regionsSeed as RegionItem[])
    .filter((r) => !deletedSet.has(r.id))
    .map((r) => deepMergeRegion(r, overrides.updates?.[r.id]));

  for (const c of overrides.custom || []) {
    if (!deletedSet.has(c.id)) {
      const idx = merged.findIndex((m) => m.id === c.id);
      if (idx >= 0) merged[idx] = c;
      else merged.push(c);
    }
  }

  return merged
    .filter((r) => includeHidden || !r.isHidden)
    .sort((a, b) => a.sidoOrder - b.sidoOrder || a.sigungu.localeCompare(b.sigungu, 'ko'));
}

export async function getRegionById(env: any, id: string): Promise<RegionItem | undefined> {
  const all = await getAllRegions(env, true);
  return all.find((r) => r.id === id);
}

export async function upsertRegion(env: any, region: RegionItem): Promise<RegionItem> {
  const overrides = await kvGetJson<RegionOverridesPayload>(env, KEYS.REGION_OVERRIDES, {
    updates: {},
    custom: [],
    deleted: [],
  });
  const stamped: RegionItem = { ...region, updatedAt: new Date().toISOString().slice(0, 10) };
  const isSeed = (regionsSeed as RegionItem[]).some((r) => r.id === region.id);
  overrides.deleted = (overrides.deleted || []).filter((id) => id !== region.id);
  if (isSeed) {
    overrides.updates[region.id] = stamped;
  } else {
    stamped.isCustom = true;
    const idx = overrides.custom.findIndex((r) => r.id === region.id);
    if (idx >= 0) overrides.custom[idx] = stamped;
    else overrides.custom.push(stamped);
  }
  await kvPutJson(env, KEYS.REGION_OVERRIDES, overrides);
  return stamped;
}

export async function bulkPatchRegions(
  env: any,
  ids: string[],
  patch: { discountRate?: number; monthlyLimit?: number; budgetStatus?: 'active' | 'low' | 'exhausted'; verifiedMonth?: string }
): Promise<number> {
  const all = await getAllRegions(env, true);
  const overrides = await kvGetJson<RegionOverridesPayload>(env, KEYS.REGION_OVERRIDES, {
    updates: {},
    custom: [],
    deleted: [],
  });
  const idSet = new Set(ids);
  let count = 0;
  const today = new Date().toISOString().slice(0, 10);

  for (const r of all) {
    if (!idSet.has(r.id)) continue;
    const nextBenefit = {
      ...r.benefit,
      ...(patch.discountRate !== undefined ? { discountRate: patch.discountRate } : {}),
      ...(patch.monthlyLimit !== undefined ? { monthlyLimit: patch.monthlyLimit } : {}),
      ...(patch.budgetStatus !== undefined ? { budgetStatus: patch.budgetStatus } : {}),
    };
    const nextRegion = {
      ...r,
      benefit: nextBenefit,
      ...(patch.verifiedMonth !== undefined ? { verifiedMonth: patch.verifiedMonth } : {}),
      updatedAt: today,
    };
    const isSeed = (regionsSeed as RegionItem[]).some((s) => s.id === r.id);
    if (isSeed) {
      overrides.updates[r.id] = nextRegion;
    } else {
      const idx = overrides.custom.findIndex((c) => c.id === r.id);
      if (idx >= 0) overrides.custom[idx] = nextRegion;
    }
    count++;
  }
  await kvPutJson(env, KEYS.REGION_OVERRIDES, overrides);
  return count;
}

export async function deleteRegion(env: any, id: string): Promise<void> {
  const overrides = await kvGetJson<RegionOverridesPayload>(env, KEYS.REGION_OVERRIDES, {
    updates: {},
    custom: [],
    deleted: [],
  });
  if (!overrides.deleted.includes(id)) {
    overrides.deleted.push(id);
  }
  delete overrides.updates[id];
  overrides.custom = overrides.custom.filter((c) => c.id !== id);
  await kvPutJson(env, KEYS.REGION_OVERRIDES, overrides);
}

// SEO & Indexing Records
export async function getIndexRecords(env?: any): Promise<Record<string, IndexRecord>> {
  return kvGetJson<Record<string, IndexRecord>>(env, KEYS.INDEX_RECORDS, {});
}

export async function updateIndexRecords(
  env: any,
  updates: Record<string, Partial<IndexRecord>>
): Promise<Record<string, IndexRecord>> {
  const current = await getIndexRecords(env);
  for (const [p, patch] of Object.entries(updates)) {
    const base: IndexRecord = current[p] ?? {
      path: p,
      googleStatus: 'unknown',
      naverStatus: 'unknown',
      bingStatus: 'unknown',
    };
    current[p] = {
      ...base,
      ...patch,
      path: p,
    };
  }
  await kvPutJson(env, KEYS.INDEX_RECORDS, current);
  return current;
}

// Analytics & Tracking (Daily bucketed to stay ultra-friendly with KV limits)
export function getTodayKst(): string {
  const now = new Date();
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  return kst.toISOString().slice(0, 10);
}

function emptyDailyStats(date: string): DailyStats {
  return {
    date,
    pageViews: 0,
    regionViews: {},
    appClicks: {},
    merchantClicks: {},
    calculatorUses: 0,
    compareUses: 0,
    searches: {},
    zeroSearches: {},
  };
}

export interface TrackEventPayload {
  type:
    | 'pageview'
    | 'region_view'
    | 'app_click'
    | 'merchant_click'
    | 'calculator'
    | 'compare'
    | 'calendar_download'
    | 'official_click'
    | 'search';
  regionId?: string;
  appId?: string;
  query?: string;
  resultCount?: number;
  device?: 'mobile' | 'desktop';
  section?: string;
  source?: VisitSource;
}

export function classifySection(path: string): string {
  const p = (path || '/').toLowerCase();
  if (p === '/' || p === '') return 'home';
  if (/^\/gift\/[^/]+\/merchants/.test(p)) return 'merchants';
  if (p.startsWith('/gift/')) return 'gift';
  if (p.startsWith('/regions')) return 'regions';
  if (p.startsWith('/apps')) return 'apps';
  if (p.startsWith('/calendar')) return 'calendar';
  if (p.startsWith('/calculator')) return 'calculator';
  if (p.startsWith('/compare')) return 'compare';
  if (p.startsWith('/articles')) return 'articles';
  if (p.startsWith('/guide') || p.startsWith('/travel')) return 'guide';
  return 'other';
}

export function extractReferrerQuery(referrer: string): string {
  if (!referrer) return '';
  try {
    const u = new URL(referrer);
    const q = u.searchParams.get('query') || u.searchParams.get('q') || u.searchParams.get('p') || '';
    return q.trim().slice(0, 80);
  } catch {
    return '';
  }
}

export async function recordAnalyticsEvent(env: any, event: TrackEventPayload): Promise<void> {
  const today = getTodayKst();
  const statsKey = `stats:daily:${today}`;
  const stats = await kvGetJson<DailyStats>(env, statsKey, emptyDailyStats(today));

  const recordVisitDimensions = () => {
    if (event.device) {
      stats.devices = stats.devices || { mobile: 0, desktop: 0 };
      stats.devices[event.device] = (stats.devices[event.device] || 0) + 1;
    }
    if (event.section) {
      stats.sections = stats.sections || {};
      stats.sections[event.section] = (stats.sections[event.section] || 0) + 1;
    }
    if (event.source) {
      stats.sources = stats.sources || {};
      stats.sources[event.source] = (stats.sources[event.source] || 0) + 1;
    }
  };

  switch (event.type) {
    case 'pageview':
      stats.pageViews += 1;
      recordVisitDimensions();
      break;
    case 'region_view':
      stats.pageViews += 1;
      if (event.regionId) {
        stats.regionViews[event.regionId] = (stats.regionViews[event.regionId] || 0) + 1;
      }
      recordVisitDimensions();
      break;
    case 'app_click':
      if (event.appId) {
        stats.appClicks[event.appId] = (stats.appClicks[event.appId] || 0) + 1;
      }
      break;
    case 'merchant_click':
      if (event.regionId) {
        stats.merchantClicks[event.regionId] = (stats.merchantClicks[event.regionId] || 0) + 1;
      }
      break;
    case 'calculator':
      stats.calculatorUses += 1;
      break;
    case 'compare':
      stats.compareUses += 1;
      break;
    case 'calendar_download':
      stats.calendarDownloads = (stats.calendarDownloads || 0) + 1;
      break;
    case 'official_click':
      stats.officialClicks = (stats.officialClicks || 0) + 1;
      break;
    case 'search': {
      const q = (event.query || '').trim().slice(0, 40);
      if (q) {
        stats.searches[q] = (stats.searches[q] || 0) + 1;
        if (event.resultCount === 0) {
          stats.zeroSearches[q] = (stats.zeroSearches[q] || 0) + 1;
        }
      }
      break;
    }
  }

  await kvPutJson(env, statsKey, stats);

  const dates = await kvGetJson<string[]>(env, KEYS.STATS_DATES, []);
  if (!dates.includes(today)) {
    dates.push(today);
    const trimmed = dates.sort().slice(-90);
    await kvPutJson(env, KEYS.STATS_DATES, trimmed);
  }
}

export async function getRecentStats(env?: any, days = 30): Promise<DailyStats[]> {
  const dates = await kvGetJson<string[]>(env, KEYS.STATS_DATES, []);
  const today = getTodayKst();
  const targetDates: string[] = [];
  const base = new Date(`${today}T00:00:00Z`);
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(base.getTime() - i * 86400000).toISOString().slice(0, 10);
    targetDates.push(d);
  }
  const existingSet = new Set(dates);
  const results = await Promise.all(
    targetDates.map(async (d) => {
      if (!existingSet.has(d)) return emptyDailyStats(d);
      return kvGetJson<DailyStats>(env, `stats:daily:${d}`, emptyDailyStats(d));
    })
  );
  return results;
}

// User Reports (Crowdsourced policy/budget change reports)
export async function getReports(env?: any): Promise<UserReport[]> {
  return kvGetJson<UserReport[]>(env, KEYS.REPORTS, []);
}

export async function addReport(
  env: any,
  input: Omit<UserReport, 'id' | 'status' | 'createdAt'>
): Promise<UserReport> {
  const list = await getReports(env);
  const report: UserReport = {
    ...input,
    id: `rpt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
  list.unshift(report);
  await kvPutJson(env, KEYS.REPORTS, list.slice(0, 200));
  return report;
}

export async function updateReportStatus(
  env: any,
  id: string,
  status: 'approved' | 'rejected',
  applyToRegion = false
): Promise<UserReport | null> {
  const list = await getReports(env);
  const target = list.find((r) => r.id === id);
  if (!target) return null;
  target.status = status;
  target.resolvedAt = new Date().toISOString();
  await kvPutJson(env, KEYS.REPORTS, list);

  if (status === 'approved' && applyToRegion) {
    const region = await getRegionById(env, target.regionId);
    if (region) {
      await upsertRegion(env, {
        ...region,
        benefit: {
          ...region.benefit,
          ...(target.suggestedDiscountRate !== undefined
            ? { discountRate: target.suggestedDiscountRate }
            : {}),
          ...(target.suggestedBudgetStatus !== undefined
            ? { budgetStatus: target.suggestedBudgetStatus }
            : {}),
        },
      });
    }
  }
  return target;
}

// Monthly Policy & Open-Run Notices
const DEFAULT_MONTHLY_NOTICES: MonthlyNotice[] = [
  {
    id: 'notice-monthly-openrun',
    month: '매월 정기',
    category: '발행일정',
    sidoCode: 'all',
    title: '2027년 1월 전국 지자체 지역사랑상품권 새해 개편 시행',
    summary: '국비 지원 개편에 따라 부산 동백전 11%, 제주 탐나는전 13%, 강릉·속초·가평·여수·경주 13% 상향 및 세종 여민전 연중 상시 충전 전환이 1월 1일부터 시행됩니다.',
    eventDate: '2027-01-01 시행',
    pinned: true,
    createdAt: '2027-01-01',
  },
  {
    id: 'notice-population-bonus',
    month: '2027-01',
    category: '할인상향',
    sidoCode: 'all',
    title: '탐나는전·강릉·속초·가평·여수·경주 13% 상향 · 부산·대전·청주·천안 11%',
    summary: '2027년 1월부터 제주 탐나는전(13%/100만), 강릉페이(13%/50만), 가평GP페이(13%/60만), 동백전·대전사랑카드(11%/50만) 등 주요 지역 혜택이 개편됐습니다.',
    eventDate: '2027-01 기준',
    pinned: true,
    createdAt: '2027-01-01',
  },
  {
    id: 'notice-seoul-schedule',
    month: '2027-01',
    category: '제도변경',
    sidoCode: 'sejong',
    regionId: 'sejong-main',
    title: '세종 여민전 선착순 폐지·상시 전환 & 수원·파주·시흥·성남 한도 개편',
    summary: '2027년 1월부터 여민전은 연중 상시 충전(11%·결제 20만 한도)으로 전환됐으며, 수원(30만+연4회 10% 추가)·성남(8%·30만)·김포(50만 상향) 등 경기 주요 시·군 기준도 변경됐습니다.',
    eventDate: '2027-01-01 적용',
    createdAt: '2027-01-01',
  },
  {
    id: 'notice-busan-jeju',
    month: '2027-01',
    category: '발행일정',
    sidoCode: 'seoul',
    regionId: 'seoul-main',
    title: '서울사랑상품권 자치구별 공지일 오전 10시 발행 · 설 특판 확인',
    summary: '서울 25개 자치구 상품권은 자치구별 공지일 오전 10시에 서울Pay+ 앱에서 발행됩니다. 설 명절(2월 초)을 앞둔 1월 하순 특별 발행 공지를 꼭 확인하세요.',
    eventDate: '자치구별 10:00',
    createdAt: '2027-01-01',
  },
  {
    id: 'notice-onnuri-alt',
    month: '2027-01',
    category: '제도변경',
    sidoCode: 'all',
    title: '2027년 디지털 온누리상품권 개편: 구매 5% + 사용처별 2~5% 환급',
    summary: '1월 1일부터 구매 할인 5% + 전통시장 5% 환급(총 10%, 명절 최대 15%) · 비수도권 골목 3%(총 8%) · 수도권 골목 2%(총 7%)로 개편됐습니다. (2027년 신규 충전분부터 환급 적용)',
    linkUrl: '/guide#onnuri',
    createdAt: '2027-01-01',
  },
];

export async function getMonthlyNotices(env?: any): Promise<MonthlyNotice[]> {
  const stored = await kvGetJson<MonthlyNotice[] | null>(env, KEYS.MONTHLY_NOTICES, null);
  const list = stored ?? DEFAULT_MONTHLY_NOTICES;
  return [...list].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.createdAt.localeCompare(a.createdAt));
}

export async function upsertMonthlyNotice(env: any, notice: MonthlyNotice): Promise<MonthlyNotice> {
  const list = await getMonthlyNotices(env);
  const item: MonthlyNotice = {
    ...notice,
    id: notice.id || `notice_${Date.now().toString(36)}`,
    createdAt: notice.createdAt || new Date().toISOString().slice(0, 10),
  };
  const idx = list.findIndex((n) => n.id === item.id);
  if (idx >= 0) list[idx] = item;
  else list.unshift(item);
  await kvPutJson(env, KEYS.MONTHLY_NOTICES, list.slice(0, 100));
  return item;
}

export async function deleteMonthlyNotice(env: any, id: string): Promise<void> {
  const list = await getMonthlyNotices(env);
  await kvPutJson(
    env,
    KEYS.MONTHLY_NOTICES,
    list.filter((n) => n.id !== id)
  );
}

// Referrer classification & Individual Visit Logs (LIVE 30m + AI/Search Referrer tracking)
export function classifyReferrer(referrer: string, ownHost: string): VisitSource {
  if (!referrer) return 'direct';
  try {
    const u = new URL(referrer);
    const h = u.hostname.toLowerCase();
    if (h === ownHost.toLowerCase() || h.endsWith('.' + ownHost.toLowerCase())) return 'internal';
    if (h.includes('search.naver.com') || h.includes('m.search.naver.com')) return 'naver-search';
    if (h.includes('naver.com')) return 'naver-other';
    if (h.includes('google.')) return 'google';
    if (h.includes('daum.net') || h.includes('kakao.com')) return 'daum';
    if (h.includes('bing.com')) return 'bing';
    if (h.includes('nate.com')) return 'nate';
    if (h.includes('chatgpt.com') || h.includes('openai.com')) return 'chatgpt';
    if (h.includes('gemini.google.com') || h.includes('bard.google.com')) return 'gemini';
    if (h.includes('claude.ai')) return 'claude';
    if (h.includes('perplexity.ai')) return 'perplexity';
    return 'other';
  } catch {
    return 'direct';
  }
}

export async function recordVisitLog(
  env: any,
  entry: {
    path: string;
    title: string;
    source: VisitSource;
    device?: 'mobile' | 'desktop';
    section?: string;
    referrerUrl?: string;
    query?: string;
  }
): Promise<void> {
  const list = await kvGetJson<VisitLogEntry[]>(env, KEYS.VISIT_LOGS, []);
  const item: VisitLogEntry = {
    id: `v_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    ts: new Date().toISOString(),
    path: entry.path,
    title: entry.title,
    source: entry.source,
    ...(entry.device ? { device: entry.device } : {}),
    ...(entry.section ? { section: entry.section } : {}),
    ...(entry.referrerUrl ? { referrerUrl: entry.referrerUrl.slice(0, 220) } : {}),
    ...(entry.query ? { query: entry.query.slice(0, 80) } : {}),
  };
  list.unshift(item);
  await kvPutJson(env, KEYS.VISIT_LOGS, list.slice(0, 300));
}

export async function getVisitLogs(env?: any): Promise<VisitLogEntry[]> {
  return kvGetJson<VisitLogEntry[]>(env, KEYS.VISIT_LOGS, []);
}

// Naver Search Advisor TOP 30 Report storage
export async function getNaverSearchReport(env?: any): Promise<NaverSearchReport | null> {
  return kvGetJson<NaverSearchReport | null>(env, KEYS.NAVER_REPORT, null);
}

export async function saveNaverSearchReport(env: any, report: NaverSearchReport): Promise<NaverSearchReport> {
  const stamped: NaverSearchReport = {
    ...report,
    savedAt: new Date().toISOString(),
  };
  await kvPutJson(env, KEYS.NAVER_REPORT, stamped);
  return stamped;
}

// Long-tail Guide / Seasonal Articles CMS
const DEFAULT_ARTICLES: ArticleItem[] = [
  {
    id: 'art-monthly-openrun',
    slug: 'monthly-openrun-tips',
    title: '매월 1일 지역사랑상품권 충전 오픈런 시간표와 성공 꿀팁 총정리',
    summary: '경기도·서울·대구·세종 등 전국 주요 지자체의 매월 1일 발행 시각과 선착순 조기 마감 시 충전 성공 노하우를 정리했습니다.',
    category: '월초발행',
    sidoCode: 'all',
    status: 'published',
    publishedAt: '2026-12-27',
    updatedAt: '2027-01-01',
    isSeed: true,
    content: `## 지자체별 매월 1일 충전 오픈 시각이 다릅니다
전국 대부분 기초자치단체(경기도 시·군, 충청·전라·경상·강원 등)는 매월 1일 오전 9시에 당월 할인 예산을 일괄 오픈합니다. 다만 서울 25개 자치구 사랑상품권은 자치구별 공지일 오전 10시에 선착순 발행되며, 세종 여민전은 2027년 1월 1일부터 매월 초 선착순 방식이 폐지되고 연중 상시 충전으로 개편되었습니다.

## 오픈런 성공을 위한 3가지 사전 준비
첫째, 발행 10분 전에는 전용 앱(서울Pay+, 경기지역화폐, 지역상품권 chak 등)의 최신 업데이트와 자동 로그인을 미리 점검하세요.
둘째, 출금 계좌 잔액을 월 구매한도만큼 미리 채워두고 간편 결제 비밀번호나 생체인증(지문·Face ID)을 활성화해 두면 결제 시간이 30초 이상 단축됩니다.
셋째, 가족 구성원(만 14세 이상)이 각자 본인 명의 계좌로 충전하면 가구당 월 할인 한도를 2배 이상 활용할 수 있습니다.

## 당월 예산이 조기 소진되었다면?
인기 지자체는 발행일 당일 또는 며칠 내 예산이 소진될 수 있습니다. 이 경우 로컬페이맵 월초 캘린더에서 반복 알림(.ics)을 설정해 다음 달을 대비하고, 당장 할인이 필요하다면 전통시장 결제 시 총 10%(구매 5%+환급 5%) 혜택을 받는 디지털 온누리상품권을 병행해 보세요.`,
  },
  {
    id: 'art-tax-deduction',
    slug: 'tax-deduction-30-40-guide',
    title: '지역사랑상품권 연말정산 소득공제 30%·전통시장 40% 신청 방법 완벽 정리',
    summary: '신용카드(15%)보다 2배 높은 30% 소득공제와 전통시장 40% 공제를 놓치지 않기 위해 앱에서 반드시 켜야 할 설정을 안내합니다.',
    category: '소득공제',
    sidoCode: 'all',
    status: 'published',
    publishedAt: '2026-12-27',
    updatedAt: '2026-12-27',
    isSeed: true,
    content: `## 왜 지역사랑상품권이 연말정산에 압도적으로 유리할까?
근로소득자의 신용카드 등 사용금액 소득공제는 총급여액의 25%를 초과한 금액부터 적용됩니다. 이때 일반 신용카드는 15%만 공제되지만, 체크카드·현금영수증과 동일한 지역사랑상품권은 30%가 공제되며 전통시장 가맹점 결제분은 무려 40%까지 공제됩니다.

## 결제 전 반드시 앱에서 [소득공제 신청]을 켜세요
경기지역화폐, 인천e음, 동백전, 지역상품권 chak, 그리고(코나아이) 등 카드·모바일 지역화폐는 최초 1회 앱 설정 메뉴에서 [소득공제 신청]을 완료해야 국세청 연말정산 간소화 서비스에 자동 집계됩니다. 신청 이전 결제분은 소급 적용되지 않으므로 카드 등록 직후 바로 신청하세요.

## 지류형(종이) 상품권 소득공제 주의사항
지류형 상품권은 결제 시 가맹점 사장님께 반드시 휴대폰 번호로 현금영수증 발급을 요청해야 30%(전통시장 40%) 공제가 적용됩니다. 또한 본인이 할인받아 실제 지불한 충전 원금에 대해서만 공제가 인정되며 지자체 지원 인센티브 금액은 제외됩니다.`,
  },
  {
    id: 'art-merchant-30b',
    slug: 'merchant-30b-franchise-ox',
    title: '연매출 30억 제한 기준: 스타벅스·이마트·병원·편의점 지역화폐 사용 가능 여부 OX',
    summary: '지역사랑상품권 결제 거절을 피하기 위한 연매출 30억 원 기준과 프랜차이즈 직영점·가맹점, 대형 병원·하나로마트 예외 규정을 정리했습니다.',
    category: '가맹점·사용처',
    sidoCode: 'all',
    status: 'published',
    publishedAt: '2026-12-27',
    updatedAt: '2026-12-27',
    isSeed: true,
    content: `## 연매출 30억 원 이하 소상공인 가맹점 원칙
행정안전부 지역사랑상품권 지침에 따라 전국 대부분의 지자체는 연매출 30억 원을 초과하는 대형 사업장의 가맹점 등록을 제한하고 있습니다. 이 때문에 대형마트(이마트·홈플러스·롯데마트), 백화점, 아울렛, 기업형 슈퍼마켓(SSM), 대형 종합병원에서는 결제가 불가합니다.

## 프랜차이즈 매장: 직영점 vs 개인 가맹점 차이
스타벅스처럼 전 매장을 본사가 직영으로 운영하는 브랜드는 본사 매출 기준이 적용되어 전국에서 지역화폐 사용이 불가합니다. 반면 파리바게뜨, 투썸플레이스, 메가커피, 올리브영, GS25·CU·세븐일레븐 편의점, 치킨·피자 프랜차이즈는 개인 사업자가 운영하는 가맹점(연매출 30억 이하)이라면 대부분 정상 결제됩니다.

## 결제 전 실패 없이 확인하는 방법
매장 방문 전 로컬페이맵 각 지역 가맹점 페이지에서 [네이버 지도 검색] 또는 [카카오맵 검색]을 누르거나 전용 앱의 [가맹점 찾기]로 상호명을 조회하면 10초 만에 사용 가능 여부를 확인할 수 있습니다.`,
  },
  {
    id: 'art-refund-validity',
    slug: 'refund-60-percent-validity-5-years',
    title: '지역사랑상품권 잔액 환불 60% 기준·유효기간 5년·미사용 취소 방법',
    summary: '이사나 여행 후 남은 지역사랑상품권 잔액을 현금으로 돌려받는 60% 환불 규정과 7일 이내 전액 취소 절차를 알기 쉽게 정리했습니다.',
    category: '환불·규정',
    sidoCode: 'all',
    status: 'published',
    publishedAt: '2026-12-27',
    updatedAt: '2026-12-27',
    isSeed: true,
    content: `## 미사용 충전금은 구매 후 7일 이내 100% 취소 가능
모바일·카드형 지역사랑상품권을 충전한 뒤 한 번도 사용하지 않았다면, 보통 구매일로부터 7일 이내에 전용 앱의 [충전 내역 > 결제 취소]에서 수수료 없이 전액 환불받을 수 있습니다.

## 일부 사용 후 잔액 환불: 60% 이상 사용 기준
충전 금액의 60% 이상(권면 1만 원 이하 소액은 80% 이상)을 사용했다면 남은 본인 충전 잔액을 연결된 은행 계좌로 환불 신청할 수 있습니다. 단, 지자체가 지원한 할인액이나 캐시백·인센티브 금액은 환불 대상에서 제외되며 환불 시 회수됩니다.

## 유효기간 5년과 정책수당 기한 주의
일반 충전 상품권의 법정 유효기간은 발행일로부터 5년입니다. 다만 청년기본소득, 농민수당, 출산장려금 등 지자체가 무상으로 지급하는 정책발행금은 별도 소멸 기한(예: 지급일로부터 3개월~1년)이 적용되는 경우가 많으니 앱 내 소멸 예정일을 꼭 확인하세요.`,
  },
  {
    id: 'art-onnuri-compare',
    slug: 'onnuri-vs-localpay-comparison',
    title: '지역사랑상품권 예산 소진 시 대안: 2027 디지털 온누리상품권(5%+환급) 비교 총정리',
    summary: '2027년 1월 개편된 디지털 온누리상품권(구매 할인 5% + 전통시장 5%·골목 2~3% 환급, 전통시장 소득공제 40%)과 지역사랑상품권 활용법을 비교합니다.',
    category: '온누리·대안',
    sidoCode: 'all',
    status: 'published',
    publishedAt: '2026-12-27',
    updatedAt: '2027-01-01',
    isSeed: true,
    content: `## 2027년 1월 1일 디지털 온누리상품권 개편 핵심
2027년부터 디지털 온누리상품권은 구매 시 선할인율이 5%로 조정되는 대신 사용처별 추가 환급이 결합되는 구조로 바뀌었습니다. 전통시장에서 결제하면 구매 5% + 환급 5%로 총 10%(명절 기간 환급 10%로 최대 15%), 비수도권 골목상권은 총 8%(5%+3%), 수도권 골목상권은 총 7%(5%+2%) 혜택을 받습니다. 단, 추가 환급은 2027년 새해 신규 충전분 결제에만 적용됩니다.

## 카드형 온누리상품권은 기존 신용·체크카드 그대로 연결
디지털 온누리 앱에 평소 쓰는 본인 명의 신용카드나 체크카드를 등록해 두면, 별도 실물 카드를 들고 다닐 필요 없이 전통시장·상점가·골목형상점가에서 결제 시 온누리 충전금에서 자동 차감되며 카드 실적까지 인정되는 경우가 많습니다.

## 최적의 조합 전략
병원·학원·동네 카페·일반 식당은 매월 1일 충전한 지역사랑상품권(8~13%)으로 결제하고, 장보기·정육·과일·전통시장은 디지털 온누리상품권(전통시장 총 10% + 소득공제 40%)으로 분산 결제하면 가계 생활비를 연간 100만 원 이상 절약할 수 있습니다.`,
  },
  {
    id: 'art-travel-non-resident',
    slug: 'travel-non-resident-localpay-top',
    title: '타지역민·여행객도 구매 가능한 2027 전국 인기 여행지 지역화폐 추천 가이드',
    summary: '2027년 1월 기준 제주 탐나는전(13%), 경주·강릉·속초·여수(13%), 부산 동백전(11%), 전주(11%) 등 여행 출발 전 충전하면 크게 아끼는 방법을 정리했습니다.',
    category: '여행·꿀팁',
    sidoCode: 'all',
    status: 'published',
    publishedAt: '2026-12-27',
    updatedAt: '2027-01-01',
    isSeed: true,
    content: `## 주민등록상 거주지가 달라도 누구나 발급 가능!
많은 분들이 지역사랑상품권은 해당 지역 주민만 살 수 있다고 오해하지만, 제주 탐나는전(13%), 부산 동백전(11%), 경주페이(13%), 강릉페이(13%), 속초·여수사랑상품권(13%), 전주사랑상품권(11%) 등 전국 대다수 지자체 상품권은 만 14세 이상 타지역 여행객도 앱에서 본인 계좌만 연결하면 동일하게 혜택을 받을 수 있습니다.

## 모바일 QR형 vs 실물 카드형, 여행 전 체크포인트
모바일 QR 결제(서울Pay+, 비플페이, 지역상품권 chak, 탐나는전 모바일 등)는 여행 당일 현장에서 앱 설치 후 5분 만에 바로 쓸 수 있습니다. 반면 실물 카드형(경기지역화폐, 경주페이, 동백전 체크카드 등)은 우편 배송에 3~7일 소요되므로 출발 최소 1주일 전에 무료 배송을 신청하거나 모바일 삼성페이 연동 지원 여부를 확인하세요.

## 2박 3일 가족 여행 시 실제 절약 효과
가족 4인 제주·부산·경주·강릉 여행에서 식비·카페·전통시장·체험비로 60만 원을 지출한다면, 11~13% 혜택만으로도 6만 6천~7만 8천 원을 즉시 절약하고 연말정산 30~40% 소득공제까지 챙길 수 있습니다.`,
  },
];

interface ArticleOverridesPayload {
  updates: Record<string, ArticleItem>;
  custom: ArticleItem[];
  deleted: string[];
}

export async function getAllArticles(env?: any, includeDraft = false): Promise<ArticleItem[]> {
  const payload = await kvGetJson<ArticleOverridesPayload>(env, KEYS.ARTICLES, {
    updates: {},
    custom: [],
    deleted: [],
  });
  const deletedSet = new Set(payload.deleted || []);
  const merged: ArticleItem[] = DEFAULT_ARTICLES.filter((a) => !deletedSet.has(a.id)).map((a) =>
    payload.updates?.[a.id] ? { ...a, ...payload.updates[a.id] } : a
  );
  for (const c of payload.custom || []) {
    if (!deletedSet.has(c.id)) {
      const idx = merged.findIndex((m) => m.id === c.id);
      if (idx >= 0) merged[idx] = c;
      else merged.push(c);
    }
  }
  return merged
    .filter((a) => includeDraft || a.status === 'published')
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getArticleBySlug(env: any, slug: string): Promise<ArticleItem | undefined> {
  const all = await getAllArticles(env, false);
  return all.find((a) => a.slug === slug);
}

export async function upsertArticle(env: any, article: ArticleItem): Promise<ArticleItem> {
  const payload = await kvGetJson<ArticleOverridesPayload>(env, KEYS.ARTICLES, {
    updates: {},
    custom: [],
    deleted: [],
  });
  const today = new Date().toISOString().slice(0, 10);
  const cleanSlug = (article.slug || `post-${Date.now().toString(36)}`)
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  const stamped: ArticleItem = {
    ...article,
    id: article.id || `art_${Date.now().toString(36)}`,
    slug: cleanSlug,
    publishedAt: article.publishedAt || today,
    updatedAt: today,
  };
  payload.deleted = (payload.deleted || []).filter((id) => id !== stamped.id);
  const isSeed = DEFAULT_ARTICLES.some((s) => s.id === stamped.id);
  const existing = isSeed
    ? payload.updates[stamped.id] || DEFAULT_ARTICLES.find((s) => s.id === stamped.id)
    : (payload.custom || []).find((c) => c.id === stamped.id);

  const prevRevisions = Array.isArray(existing?.revisions) ? existing.revisions : [];
  let nextRevisions = Array.isArray(article.revisions) ? article.revisions : prevRevisions;
  if (
    existing &&
    (existing.title !== stamped.title || existing.content !== stamped.content || existing.summary !== stamped.summary)
  ) {
    nextRevisions = [
      {
        savedAt: new Date().toISOString(),
        title: existing.title,
        summary: existing.summary,
        content: existing.content,
      },
      ...prevRevisions,
    ].slice(0, 5);
  }
  stamped.revisions = nextRevisions;
  stamped.externalLinks = Array.isArray(article.externalLinks)
    ? article.externalLinks
    : existing?.externalLinks || [];

  if (isSeed) {
    payload.updates[stamped.id] = stamped;
  } else {
    const idx = payload.custom.findIndex((c) => c.id === stamped.id);
    if (idx >= 0) payload.custom[idx] = stamped;
    else payload.custom.unshift(stamped);
  }
  await kvPutJson(env, KEYS.ARTICLES, payload);
  return stamped;
}

export async function deleteArticle(env: any, id: string): Promise<void> {
  const payload = await kvGetJson<ArticleOverridesPayload>(env, KEYS.ARTICLES, {
    updates: {},
    custom: [],
    deleted: [],
  });
  if (!payload.deleted.includes(id)) payload.deleted.push(id);
  delete payload.updates[id];
  payload.custom = payload.custom.filter((c) => c.id !== id);
  await kvPutJson(env, KEYS.ARTICLES, payload);
}
