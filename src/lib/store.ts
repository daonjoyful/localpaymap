import appsSeed from '../data/apps.seed.json';
import regionsSeed from '../data/regions.seed.json';
import type {
  AdminAuthConfig,
  AppMaster,
  DailyStats,
  IndexRecord,
  MonthlyNotice,
  RegionItem,
  SiteSettings,
  UserReport,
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
    announcementBanner: '2026년 전국 지역사랑상품권 할인율·구매한도 및 연말정산 소득공제 계산기를 한눈에 확인하세요!',
    announcementActive: true,
    ga4Id: '',
    naverVerification: 'ab6ae473f25a5b53eceb93d15d0ffa1d60ea29f7',
    googleVerification: '1wyc8Kxtpk_8p77Kfy38G-s56wwyvZ6aFO3PZ1v41I4',
    adsenseId: 'ca-pub-8620125805201461',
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
  type: 'pageview' | 'region_view' | 'app_click' | 'merchant_click' | 'calculator' | 'compare' | 'search';
  regionId?: string;
  appId?: string;
  query?: string;
  resultCount?: number;
}

export async function recordAnalyticsEvent(env: any, event: TrackEventPayload): Promise<void> {
  const today = getTodayKst();
  const statsKey = `stats:daily:${today}`;
  const stats = await kvGetJson<DailyStats>(env, statsKey, emptyDailyStats(today));

  switch (event.type) {
    case 'pageview':
      stats.pageViews += 1;
      break;
    case 'region_view':
      stats.pageViews += 1;
      if (event.regionId) {
        stats.regionViews[event.regionId] = (stats.regionViews[event.regionId] || 0) + 1;
      }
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
    title: '매월 1일 오전 9시~10시 전국 지자체 정기 충전 오픈',
    summary: '경기도 시·군, 충청·전라·경상·강원 등 전국 160여 개 지자체가 매월 1일 오전 9시(대구로페이 00:15, 세종 여민전 10:00)부터 당월 예산을 선착순 발행합니다.',
    eventDate: '매월 1일 09:00',
    pinned: true,
    createdAt: '2026-12-27',
  },
  {
    id: 'notice-population-bonus',
    month: '2026-12',
    category: '할인상향',
    sidoCode: 'all',
    title: '인구감소지역 83개 지자체 평시 10% · 명절 최대 15% 우대 유지',
    summary: '행정안전부 지정 인구감소지역(강화·가평·단양·태안·담양·남해·안동·경주 등)은 일반 지자체 대비 높은 할인율과 구매한도가 적용됩니다.',
    eventDate: '상시 적용',
    pinned: true,
    createdAt: '2026-12-27',
  },
  {
    id: 'notice-seoul-schedule',
    month: '2026-12',
    category: '발행일정',
    sidoCode: 'seoul',
    regionId: 'seoul-main',
    title: '서울사랑상품권 자치구별 오전 10시 선착순 발행 유의',
    summary: '서울 25개 자치구 상품권은 자치구별 공지일 오전 10시에 서울Pay+ 앱에서 발행되며 인기 자치구(강남·송파·마포 등)는 수 분 내 조기 마감될 수 있습니다.',
    eventDate: '자치구별 공지일 10:00',
    createdAt: '2026-12-27',
  },
  {
    id: 'notice-busan-jeju',
    month: '2026-12',
    category: '제도변경',
    sidoCode: 'busan',
    regionId: 'busan-main',
    title: '부산 동백전 · 제주 탐나는전 연매출 구간별 차등 캐시백 운영',
    summary: '가맹점 연매출 규모에 따라 캐시백 적립률이 차등 적용되며, 예산 소진 전까지 상시 충전·결제 가능합니다.',
    eventDate: '상시 운영',
    createdAt: '2026-12-27',
  },
  {
    id: 'notice-onnuri-alt',
    month: '2026-12',
    category: '명절특판',
    sidoCode: 'all',
    title: '우리 동네 예산 소진 시 대안: 디지털 온누리상품권 10% 상시 할인',
    summary: '지역사랑상품권 당월 예산이 소진됐다면 전국 전통시장·상점가에서 쓸 수 있는 디지털 온누리상품권(카드/모바일 10% 할인 + 40% 소득공제)을 함께 활용해 보세요.',
    linkUrl: '/guide#onnuri',
    createdAt: '2026-12-27',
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
