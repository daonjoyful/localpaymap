import { getAllApps, getAllArticles, getAllRegions, getSiteSettings } from '../store';
import type { AppMaster, RegionItem } from '../types';
import type { ThreadsPostSourceData, ThreadsTopicType } from './types';

export const WEEKDAY_DEFAULT_TOPIC: Record<number, ThreadsTopicType> = {
  0: 'guide',      // 일
  1: 'ranking',    // 월
  2: 'region',     // 화
  3: 'travel',     // 수
  4: 'calculator', // 목
  5: 'weekend',    // 금
  6: 'app',        // 토
};

export function getKstNow(dateOverride?: string): {
  dateStr: string;
  compactDate: string;
  weekday: number;
  dayOfMonth: number;
  month: number;
} {
  const base = dateOverride ? new Date(`${dateOverride}T12:00:00+09:00`) : new Date();
  const kst = new Date(base.getTime() + 9 * 60 * 60 * 1000);
  const dateStr = kst.toISOString().slice(0, 10);
  return {
    dateStr,
    compactDate: dateStr.replace(/-/g, ''),
    weekday: kst.getUTCDay(),
    dayOfMonth: kst.getUTCDate(),
    month: kst.getUTCMonth() + 1,
  };
}

export function buildUtmUrl(
  baseUrl: string,
  path: string,
  utm: { source?: string; medium?: string; campaign?: string; content: string }
): string {
  const cleanBase = baseUrl.replace(/\/$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const u = new URL(`${cleanBase}${cleanPath}`);
  u.searchParams.set('utm_source', utm.source || 'threads');
  u.searchParams.set('utm_medium', utm.medium || 'social');
  u.searchParams.set('utm_campaign', utm.campaign || 'localpay_daily');
  u.searchParams.set('utm_content', utm.content);
  return u.toString();
}

export function buildUtmContent(compactDate: string, topicSlug: string): string {
  const clean = topicSlug
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  return `${compactDate}-${clean || 'daily'}`;
}

export interface TopicSelectionResult {
  topicType: ThreadsTopicType;
  regionCode: string;
  regionName: string;
  sourcePath: string;
  sourceUrl: string;
  targetUrl: string;
  utmContent: string;
  sourceData: ThreadsPostSourceData;
  duplicateWarning: string;
}

export async function selectTopicAndStructuredData(
  env: any,
  opts: {
    dateStr?: string;
    slot?: number;
    forcedTopic?: ThreadsTopicType;
    forcedRegionId?: string;
    recent90Days: Array<{ region_code: string; topic_type: string; title: string; hook: string }>;
    utm?: { source?: string; medium?: string; campaign?: string };
  }
): Promise<TopicSelectionResult> {
  const [settings, regions, apps, articles] = await Promise.all([
    getSiteSettings(env),
    getAllRegions(env, false),
    getAllApps(env),
    getAllArticles(env, false),
  ]);

  const kst = getKstNow(opts.dateStr);
  const baseUrl = settings.siteUrl.replace(/\/$/, '');
  const appMap = new Map<string, AppMaster>(apps.map((a) => [a.id, a]));
  const usedRegionCodes = new Set(opts.recent90Days.map((r) => r.region_code).filter(Boolean));

  // Determine seasonal priority:
  // - 1~5일: 월초 오픈런 집중 (monthly_open)
  // - 25~말일: 월말 시점 보호 — 다음 달 혜택 변경 직전이므로 지역별 변동 할인율 대신 상시 정보성/월초 대비 가이드 우선 (month_end_prep)
  // - 11~12월 (6~24일): 연말정산 소득공제 강조 (year_end_tax)
  const currentYearMonth = kst.dateStr.slice(0, 7);
  let seasonalPriority: 'monthly_open' | 'month_end_prep' | 'year_end_tax' | 'normal' = 'normal';
  if (kst.dayOfMonth <= 5) {
    seasonalPriority = 'monthly_open';
  } else if (kst.dayOfMonth >= 25) {
    seasonalPriority = 'month_end_prep';
  } else if (kst.month === 11 || kst.month === 12) {
    seasonalPriority = 'year_end_tax';
  }

  // Pick topic type (weekday rotation + slot diversity for 2~3/day + month-end protection)
  const slotNum = Math.min(3, Math.max(1, opts.slot || 1));
  let topicType: ThreadsTopicType = opts.forcedTopic || WEEKDAY_DEFAULT_TOPIC[kst.weekday] || 'region';
  if (!opts.forcedTopic && !opts.forcedRegionId) {
    if (seasonalPriority === 'month_end_prep') {
      // At month-end (25일~말일), rotate evergreen informational topics across slots 1/2/3 without volatile rates
      const monthEndSlotTopics: ThreadsTopicType[] = ['guide', 'app', 'guide'];
      topicType = monthEndSlotTopics[(slotNum - 1 + kst.dayOfMonth) % monthEndSlotTopics.length] || 'guide';
    } else if (slotNum === 2) {
      // Slot 2 (12:00): distinct midday topic (app / travel / calculator)
      const slot2Map: Record<number, ThreadsTopicType> = {
        0: 'app',
        1: 'travel',
        2: 'app',
        3: 'calculator',
        4: 'travel',
        5: 'app',
        6: 'guide',
      };
      topicType = slot2Map[kst.weekday] || 'app';
    } else if (slotNum === 3) {
      // Slot 3 (19:30): distinct evening informational/savings topic
      const slot3Map: Record<number, ThreadsTopicType> = {
        0: 'calculator',
        1: 'guide',
        2: 'calculator',
        3: 'guide',
        4: 'app',
        5: 'guide',
        6: 'travel',
      };
      topicType = slot3Map[kst.weekday] || 'guide';
    } else if (seasonalPriority === 'year_end_tax' && kst.weekday === 0) {
      topicType = 'calculator';
    }
  }

  const activeRegions = regions.filter((r) => !r.isHidden);
  const calcMaxSavings = (r: RegionItem) => Math.round((r.benefit.monthlyLimit * r.benefit.discountRate) / 100);

  let pickedRegion: RegionItem | undefined = opts.forcedRegionId
    ? activeRegions.find((r) => r.id === opts.forcedRegionId)
    : undefined;

  let duplicateWarning = '';
  if (pickedRegion && usedRegionCodes.has(pickedRegion.id)) {
    duplicateWarning = `최근 90일 이내 이미 발행된 지역(${pickedRegion.sidoShort} ${pickedRegion.sigungu})입니다.`;
  }

  const pickFreshRegion = (candidates: RegionItem[]): RegionItem => {
    // Always prioritize regions explicitly verified for the current month (YYYY-MM)
    const verifiedCurrent = candidates.filter((r) => r.verifiedMonth === currentYearMonth);
    const verifiedPool = verifiedCurrent.length > 0 ? verifiedCurrent : candidates;
    const fresh = verifiedPool.filter((r) => !usedRegionCodes.has(r.id));
    const pool = fresh.length > 0 ? fresh : verifiedPool;
    if (fresh.length === 0 && verifiedPool.length > 0) {
      duplicateWarning = '해당 조건의 미사용 지역이 소진되어 90일 내 사용 이력이 있는 지역이 선택되었습니다.';
    }
    const seed = (Number(kst.compactDate) + slotNum * 7) % Math.max(1, pool.length);
    return pool[seed] || activeRegions[0];
  };

  const buildVerifyMeta = (r?: RegionItem) => {
    if (!r) return {};
    const isVerifiedCurrentMonth = r.verifiedMonth === currentYearMonth;
    return {
      verifiedMonth: r.verifiedMonth,
      isVerifiedCurrentMonth,
      unverifiedWarning: isVerifiedCurrentMonth
        ? undefined
        : `${r.sidoShort} ${r.sigungu}은 당월(${currentYearMonth}) 공식 공지 미검증 상태입니다. 발행 전 최신 할인율·한도를 반드시 확인하세요.`,
    };
  };

  let sourcePath = '/compare';
  let regionCode = '';
  let regionName = '전국';
  let utmSlug: string = topicType;
  let sourceData: ThreadsPostSourceData;

  if (topicType === 'ranking') {
    const activeBudget = activeRegions.filter((r) => r.benefit.budgetStatus === 'active');
    const verifiedActive = activeBudget.filter((r) => r.verifiedMonth === currentYearMonth);
    const rankingPool = verifiedActive.length >= 3 ? verifiedActive : activeBudget;
    const sorted = [...rankingPool]
      .sort((a, b) => b.benefit.discountRate - a.benefit.discountRate || b.benefit.monthlyLimit - a.benefit.monthlyLimit);
    const top3 = sorted.slice(0, 3);
    const allVerified = top3.length > 0 && top3.every((r) => r.verifiedMonth === currentYearMonth);
    sourcePath = '/compare';
    regionCode = 'nationwide-ranking';
    regionName = '전국 TOP 랭킹';
    utmSlug = 'ranking';
    sourceData = {
      topicType,
      verifiedDate: kst.dateStr,
      regionName: '전국',
      sourcePath,
      sourceUrl: `${baseUrl}${sourcePath}`,
      seasonalPriority,
      isVerifiedCurrentMonth: allVerified,
      unverifiedWarning: allVerified
        ? undefined
        : `당월(${currentYearMonth}) 공식 공지 검증이 완료된 지역이 3곳 미만입니다. 랭킹 발행 전 상위 지역의 최신 할인율·한도를 확인하세요.`,
      rankingTop: top3.map((r) => ({
        regionName: `${r.sidoShort} ${r.sigungu}`,
        giftName: r.name,
        discountRate: r.benefit.discountRate,
        monthlyLimit: r.benefit.monthlyLimit,
        maxMonthlySavings: calcMaxSavings(r),
      })),
    };
  } else if (topicType === 'travel' || topicType === 'weekend') {
    const travelPool = activeRegions.filter((r) => r.benefit.isTravelHotspot && r.benefit.allowNonResident);
    const r = pickedRegion || pickFreshRegion(travelPool.length > 0 ? travelPool : activeRegions);
    const app = appMap.get(r.appId);
    sourcePath = topicType === 'travel' ? '/travel' : `/gift/${r.id}`;
    regionCode = r.id;
    regionName = `${r.sidoShort} ${r.sigungu}`;
    utmSlug = `${topicType}-${r.id}`;
    sourceData = {
      topicType,
      verifiedDate: kst.dateStr,
      regionId: r.id,
      regionName,
      giftName: r.name,
      discountRate: r.benefit.discountRate,
      specialDiscountRate: r.benefit.specialDiscountRate,
      monthlyLimit: r.benefit.monthlyLimit,
      maxMonthlySavings: calcMaxSavings(r),
      taxDeductionRate: r.benefit.taxDeductionRate,
      traditionalMarketTaxRate: r.benefit.traditionalMarketTaxRate,
      appName: app?.name || r.appId,
      appId: r.appId,
      budgetStatus: r.benefit.budgetStatus,
      allowNonResident: r.benefit.allowNonResident,
      issueSchedule: r.benefit.issueSchedule,
      sourcePath,
      sourceUrl: `${baseUrl}${sourcePath}`,
      seasonalPriority,
      duplicateWarning,
      ...buildVerifyMeta(r),
    };
  } else if (topicType === 'calculator') {
    const popularPool = activeRegions.filter((r) => r.benefit.monthlyLimit >= 300000 && r.benefit.discountRate >= 7);
    const r = pickedRegion || pickFreshRegion(popularPool.length > 0 ? popularPool : activeRegions);
    const app = appMap.get(r.appId);
    sourcePath = '/calculator';
    regionCode = `calc-${r.id}`;
    regionName = `${r.sidoShort} ${r.sigungu}`;
    utmSlug = `calculator-${r.id}`;
    sourceData = {
      topicType,
      verifiedDate: kst.dateStr,
      regionId: r.id,
      regionName,
      giftName: r.name,
      discountRate: r.benefit.discountRate,
      specialDiscountRate: r.benefit.specialDiscountRate,
      monthlyLimit: r.benefit.monthlyLimit,
      maxMonthlySavings: calcMaxSavings(r),
      taxDeductionRate: r.benefit.taxDeductionRate,
      traditionalMarketTaxRate: r.benefit.traditionalMarketTaxRate,
      appName: app?.name || r.appId,
      appId: r.appId,
      budgetStatus: r.benefit.budgetStatus,
      allowNonResident: r.benefit.allowNonResident,
      sourcePath,
      sourceUrl: `${baseUrl}${sourcePath}`,
      seasonalPriority,
      duplicateWarning,
      ...buildVerifyMeta(r),
    };
  } else if (topicType === 'app') {
    const usedApps = new Set(opts.recent90Days.filter((x) => x.topic_type === 'app').map((x) => x.region_code));
    const freshApps = apps.filter((a) => !usedApps.has(`app-${a.id}`));
    const pool = freshApps.length > 0 ? freshApps : apps;
    const app = pool[(Number(kst.compactDate) + slotNum * 3) % Math.max(1, pool.length)] || apps[0];
    const linkedCount = activeRegions.filter((r) => r.appId === app.id).length;
    sourcePath = `/apps/${app.id}`;
    regionCode = `app-${app.id}`;
    regionName = app.name;
    utmSlug = `app-${app.id}`;
    sourceData = {
      topicType,
      verifiedDate: kst.dateStr,
      regionName: `${app.name} (${linkedCount}개 지자체)`,
      giftName: app.name,
      appName: app.name,
      appId: app.id,
      sourcePath,
      sourceUrl: `${baseUrl}${sourcePath}`,
      seasonalPriority,
      articleSummary: app.description,
    };
  } else if (topicType === 'guide') {
    const usedArticles = new Set(opts.recent90Days.filter((x) => x.topic_type === 'guide').map((x) => x.region_code));
    const freshArts = articles.filter((a) => !usedArticles.has(`guide-${a.slug}`));
    const artPool = freshArts.length > 0 ? freshArts : articles;
    const art = artPool[(Number(kst.compactDate) + slotNum * 3) % Math.max(1, artPool.length)];
    sourcePath = art ? `/articles/${art.slug}` : '/guide';
    regionCode = art ? `guide-${art.slug}` : 'guide-main';
    regionName = art ? art.category : '이용 가이드';
    utmSlug = art ? `guide-${art.slug}` : 'guide';
    sourceData = {
      topicType,
      verifiedDate: kst.dateStr,
      regionName,
      sourcePath,
      sourceUrl: `${baseUrl}${sourcePath}`,
      seasonalPriority,
      articleTitle: art?.title || '지역사랑상품권 환불 60%·유효기간 5년·연매출 30억 기준 총정리',
      articleSummary: art?.summary || '잔액 환불, 유효기간, 프랜차이즈 가맹점 사용 가능 기준과 온누리상품권 비교를 정리했습니다.',
    };
  } else {
    // 'region': prioritize monthly open-run / high discount regions
    const regionPool =
      seasonalPriority === 'monthly_open'
        ? activeRegions.filter((r) => r.benefit.budgetStatus !== 'exhausted' && r.benefit.discountRate >= 7)
        : activeRegions;
    const r = pickedRegion || pickFreshRegion(regionPool.length > 0 ? regionPool : activeRegions);
    const app = appMap.get(r.appId);
    sourcePath = `/gift/${r.id}`;
    regionCode = r.id;
    regionName = `${r.sidoShort} ${r.sigungu}`;
    utmSlug = `region-${r.id}`;
    sourceData = {
      topicType: 'region',
      verifiedDate: kst.dateStr,
      regionId: r.id,
      regionName,
      giftName: r.name,
      discountRate: r.benefit.discountRate,
      specialDiscountRate: r.benefit.specialDiscountRate,
      monthlyLimit: r.benefit.monthlyLimit,
      maxMonthlySavings: calcMaxSavings(r),
      taxDeductionRate: r.benefit.taxDeductionRate,
      traditionalMarketTaxRate: r.benefit.traditionalMarketTaxRate,
      appName: app?.name || r.appId,
      appId: r.appId,
      budgetStatus: r.benefit.budgetStatus,
      allowNonResident: r.benefit.allowNonResident,
      issueSchedule: r.benefit.issueSchedule,
      sourcePath,
      sourceUrl: `${baseUrl}${sourcePath}`,
      seasonalPriority,
      duplicateWarning,
      ...buildVerifyMeta(r),
    };
  }

  // Rotate writing patterns inspired by high-engagement organic Threads accounts (@postincome__):
  // Slot 1 (08:30): crisp observation / versus (quick morning hook, zero promo CTA)
  // Slot 2 (12:00): structured checklist or 1/3-2/3-3/3 deep-dive thread (profile CTA only on 3/3)
  // Slot 3 (19:30): analogy / versus / observation (relaxed evening engagement)
  // Slot 2 (12:00): structured checklist (100% reliable single post — no threads_manage_replies 403 risk)
  const slot1Patterns: Array<'observation' | 'versus'> = ['observation', 'versus'];
  const slot2Patterns: Array<'checklist' | 'observation'> = ['checklist', 'observation'];
  const slot3Patterns: Array<'analogy' | 'versus' | 'observation'> = ['analogy', 'versus', 'observation'];
  const writingPattern =
    slotNum === 1
      ? slot1Patterns[kst.dayOfMonth % slot1Patterns.length]
      : slotNum === 2
        ? slot2Patterns[kst.dayOfMonth % slot2Patterns.length]
        : slot3Patterns[kst.dayOfMonth % slot3Patterns.length];

  sourceData.writingPattern = writingPattern;

  const utmContent = buildUtmContent(kst.compactDate, utmSlug);
  const targetUrl = buildUtmUrl(baseUrl, sourcePath, {
    source: opts.utm?.source || 'threads',
    medium: opts.utm?.medium || 'social',
    campaign: opts.utm?.campaign || 'localpay_daily',
    content: utmContent,
  });

  return {
    topicType,
    regionCode,
    regionName,
    sourcePath,
    sourceUrl: `${baseUrl}${sourcePath}`,
    targetUrl,
    utmContent,
    sourceData,
    duplicateWarning,
  };
}

/**
 * Re-verifies live site data right before publishing so discount/limit/app/status are fresh on publish day.
 */
export async function reverifySourceDataBeforePublish(
  env: any,
  sourceData: ThreadsPostSourceData
): Promise<{ ok: boolean; mismatchReason?: string; latestData?: Partial<ThreadsPostSourceData> }> {
  if (!sourceData?.regionId) {
    return { ok: true };
  }
  const regions = await getAllRegions(env, false);
  const current = regions.find((r) => r.id === sourceData.regionId);
  if (!current || current.isHidden) {
    return { ok: false, mismatchReason: `지역(${sourceData.regionId})이 사이트에서 비활성/삭제되었습니다.` };
  }
  const mismatches: string[] = [];
  if (sourceData.discountRate !== undefined && current.benefit.discountRate !== sourceData.discountRate) {
    mismatches.push(`할인율 변동 (${sourceData.discountRate}% → ${current.benefit.discountRate}%)`);
  }
  if (sourceData.monthlyLimit !== undefined && current.benefit.monthlyLimit !== sourceData.monthlyLimit) {
    mismatches.push(`구매한도 변동 (${sourceData.monthlyLimit.toLocaleString()}원 → ${current.benefit.monthlyLimit.toLocaleString()}원)`);
  }
  if (sourceData.budgetStatus && current.benefit.budgetStatus !== sourceData.budgetStatus) {
    mismatches.push(`예산상태 변동 (${sourceData.budgetStatus} → ${current.benefit.budgetStatus})`);
  }
  if (mismatches.length > 0) {
    return {
      ok: false,
      mismatchReason: `발행 당일 데이터 재검증 불일치: ${mismatches.join(', ')}`,
      latestData: {
        discountRate: current.benefit.discountRate,
        monthlyLimit: current.benefit.monthlyLimit,
        budgetStatus: current.benefit.budgetStatus,
      },
    };
  }
  return { ok: true };
}
