import React, { useEffect, useMemo, useState } from 'react';
import type {
  AppMaster,
  ArticleItem,
  DailyStats,
  IndexRecord,
  MonthlyNotice,
  NaverSearchReport,
  NaverSearchRow,
  RegionItem,
  SiteSettings,
  UserReport,
  VisitLogEntry,
  VisitSource,
} from '../lib/types';
import { SIDO_LIST, formatManwon, getBudgetStatusMeta } from '../lib/format';
import SeoAuditPanel from './admin/SeoAuditPanel';
import DataQualityPanel from './admin/DataQualityPanel';

type TabKey =
  | 'dashboard'
  | 'analytics'
  | 'visits'
  | 'seo'
  | 'indexing'
  | 'articles'
  | 'notices'
  | 'regions'
  | 'apps'
  | 'settings';

type StatsRangeKey = 'today' | 'yesterday' | '7d' | '14d' | '30d' | '60d' | '90d';

const STATS_RANGE_OPTIONS: Array<{ key: StatsRangeKey; label: string; shortLabel: string }> = [
  { key: 'today', label: '당일', shortLabel: '당일' },
  { key: 'yesterday', label: '전일', shortLabel: '전일' },
  { key: '7d', label: '최근 7일', shortLabel: '7일' },
  { key: '14d', label: '최근 14일', shortLabel: '14일' },
  { key: '30d', label: '최근 30일', shortLabel: '30일' },
  { key: '60d', label: '최근 60일', shortLabel: '60일' },
  { key: '90d', label: '최근 90일', shortLabel: '90일' },
];

const SECTION_LABELS: Record<string, string> = {
  home: '메인 홈',
  gift: '상품권 상세',
  merchants: '가맹점·사용처',
  regions: '전국·시도 목록',
  apps: '앱 설치·다운로드',
  calendar: '월초 캘린더',
  calculator: '절약 계산기',
  compare: '혜택 랭킹·비교',
  articles: '가이드 글',
  guide: '이용 가이드·여행',
  other: '기타',
};

const EXTERNAL_CONSOLES = [
  { label: 'Google Search Console', href: 'https://search.google.com/search-console', badge: '구글 색인' },
  { label: '네이버 서치어드바이저', href: 'https://searchadvisor.naver.com/console/board', badge: '네이버 색인' },
  { label: '네이버 애널리틱스', href: 'https://analytics.naver.com/', badge: '실시간 통계' },
  { label: 'Bing 웹마스터', href: 'https://www.bing.com/webmasters', badge: 'Bing/AI' },
  { label: 'Google AdSense', href: 'https://www.google.com/adsense/', badge: '수익화' },
  { label: 'Cloudflare Pages', href: 'https://dash.cloudflare.com/', badge: '배포·KV' },
  { label: 'GitHub 저장소', href: 'https://github.com/daonjoyful/localpaymap', badge: '소스코드' },
];

const SOURCE_LABELS: Record<VisitSource, { label: string; color: string }> = {
  'naver-search': { label: '네이버 검색', color: 'bg-emerald-100 text-emerald-800' },
  'naver-other': { label: '네이버 기타', color: 'bg-emerald-50 text-emerald-700' },
  google: { label: '구글', color: 'bg-sky-100 text-sky-800' },
  daum: { label: '다음·카카오', color: 'bg-amber-100 text-amber-800' },
  bing: { label: '빙(Bing)', color: 'bg-cyan-100 text-cyan-800' },
  nate: { label: '네이트', color: 'bg-rose-100 text-rose-800' },
  chatgpt: { label: 'ChatGPT (AI)', color: 'bg-violet-100 text-violet-800' },
  gemini: { label: 'Gemini (AI)', color: 'bg-indigo-100 text-indigo-800' },
  claude: { label: 'Claude (AI)', color: 'bg-orange-100 text-orange-800' },
  perplexity: { label: 'Perplexity (AI)', color: 'bg-teal-100 text-teal-800' },
  internal: { label: '사이트 내부', color: 'bg-slate-100 text-slate-600' },
  direct: { label: '직접·출처미확인', color: 'bg-slate-100 text-slate-500' },
  other: { label: '기타 외부', color: 'bg-slate-100 text-slate-700' },
};

interface OverviewResponse {
  user: string;
  kvStatus: { connected: boolean; mode: 'cloudflare-kv' | 'memory-fallback' };
  settings: SiteSettings;
  regions: RegionItem[];
  apps: AppMaster[];
  indexRecords: Record<string, IndexRecord>;
  stats: DailyStats[];
  reports: UserReport[];
  monthlyNotices: MonthlyNotice[];
  visitLogs: VisitLogEntry[];
  articles: ArticleItem[];
  naverReport: NaverSearchReport | null;
}

export default function AdminConsole() {
  const [tab, setTab] = useState<TabKey>('dashboard');
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  // Region CMS state
  const [regionQuery, setRegionQuery] = useState('');
  const [regionSido, setRegionSido] = useState('all');
  const [regionBudget, setRegionBudget] = useState('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkDiscount, setBulkDiscount] = useState('');
  const [bulkLimit, setBulkLimit] = useState('');
  const [bulkStatus, setBulkStatus] = useState('');
  const [editingRegion, setEditingRegion] = useState<RegionItem | null>(null);

  // App CMS state
  const [editingApp, setEditingApp] = useState<AppMaster | null>(null);

  // Monthly Notice CMS state
  const [noticeDraft, setNoticeDraft] = useState<MonthlyNotice>({
    id: '',
    month: new Date().toISOString().slice(0, 7),
    category: '발행일정',
    sidoCode: 'all',
    regionId: '',
    title: '',
    summary: '',
    eventDate: '',
    linkUrl: '',
    pinned: false,
    createdAt: '',
  });

  // Indexing state
  const [indexFilter, setIndexFilter] = useState<'all' | 'unsubmitted' | 'submitted' | 'indexed' | 'error'>('all');
  const [indexQuery, setIndexQuery] = useState('');
  const [selectedPaths, setSelectedPaths] = useState<string[]>([]);
  const [busyIndexing, setBusyIndexing] = useState(false);

  // Analytics state
  const [statsRange, setStatsRange] = useState<StatsRangeKey>('14d');

  // Settings state
  const [settingsDraft, setSettingsDraft] = useState<SiteSettings | null>(null);
  const [pwForm, setPwForm] = useState({ username: 'admin', newPassword: '' });

  // Individual Visit Logs filter
  const [visitSourceFilter, setVisitSourceFilter] = useState<string>('all');
  const [visitDeviceFilter, setVisitDeviceFilter] = useState<'all' | 'mobile' | 'desktop'>('all');

  // IndexNow dual-engine result display
  const [lastIndexNowEngines, setLastIndexNowEngines] = useState<
    Array<{ label: string; status: number; ok: boolean; error?: string }>
  >([]);

  // Article CMS state
  const [articleEditorMode, setArticleEditorMode] = useState<'write' | 'preview'>('write');
  const [extChannelInput, setExtChannelInput] = useState('네이버 블로그');
  const [extUrlInput, setExtUrlInput] = useState('');
  const emptyArticle = (): ArticleItem => ({
    id: '',
    slug: '',
    title: '',
    summary: '',
    category: '월초발행',
    sidoCode: 'all',
    content: '',
    status: 'draft',
    publishedAt: new Date().toISOString().slice(0, 10),
    updatedAt: new Date().toISOString().slice(0, 10),
    revisions: [],
    externalLinks: [],
  });
  const [articleDraft, setArticleDraft] = useState<ArticleItem>(emptyArticle);

  // Naver Search Advisor paste analyzer state
  const [naverBaseDate, setNaverBaseDate] = useState(new Date().toISOString().slice(0, 10));
  const [naverRangeDays, setNaverRangeDays] = useState(30);
  const [naverQueriesText, setNaverQueriesText] = useState('');
  const [naverPagesText, setNaverPagesText] = useState('');

  const notify = (msg: string, type: 'ok' | 'err' = 'ok') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  const fetchOverview = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/overview');
      if (res.status === 401) {
        window.location.href = '/admin/login';
        return;
      }
      const json = (await res.json()) as OverviewResponse;
      setData(json);
      setSettingsDraft(json.settings);
      setPwForm((p) => ({ ...p, username: json.user || 'admin' }));
    } catch {
      notify('관리자 데이터를 불러오지 못했습니다.', 'err');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOverview();
  }, []);

  const handleLogout = async () => {
    await fetch('/api/admin/logout', { method: 'POST' });
    window.location.href = '/admin/login';
  };

  // Aggregated Analytics
  const analytics = useMemo(() => {
    if (!data) return null;
    const allStats = data.stats || [];
    let slice: DailyStats[] = [];
    let prevSlice: DailyStats[] = [];
    const rangeLabel = STATS_RANGE_OPTIONS.find((o) => o.key === statsRange)?.label || '최근 14일';

    if (statsRange === 'today') {
      slice = allStats.slice(-1);
      prevSlice = allStats.slice(-2, -1);
    } else if (statsRange === 'yesterday') {
      slice = allStats.slice(-2, -1);
      prevSlice = allStats.slice(-3, -2);
    } else {
      const n = Number(statsRange.replace('d', '')) || 14;
      slice = allStats.slice(-n);
      prevSlice = allStats.slice(-(n * 2), -n);
    }

    const prevViews = prevSlice.reduce((sum, d) => sum + (d.pageViews || 0), 0);
    const dateRangeText =
      slice.length === 1
        ? slice[0].date
        : slice.length > 1
          ? `${slice[0].date} ~ ${slice[slice.length - 1].date}`
          : '';
    let totalViews = 0;
    let totalAppClicks = 0;
    let totalMerchantClicks = 0;
    let totalCalc = 0;
    let totalCompare = 0;
    let totalCalendarDownloads = 0;
    let totalOfficialClicks = 0;
    let mobileViews = 0;
    let desktopViews = 0;
    const regionViews: Record<string, number> = {};
    const appClicks: Record<string, number> = {};
    const merchantClicks: Record<string, number> = {};
    const searches: Record<string, number> = {};
    const zeroSearches: Record<string, number> = {};
    const sections: Record<string, number> = {};
    const sources: Record<string, number> = {};

    for (const d of slice) {
      totalViews += d.pageViews || 0;
      totalCalc += d.calculatorUses || 0;
      totalCompare += d.compareUses || 0;
      totalCalendarDownloads += d.calendarDownloads || 0;
      totalOfficialClicks += d.officialClicks || 0;
      mobileViews += d.devices?.mobile || 0;
      desktopViews += d.devices?.desktop || 0;
      for (const [k, v] of Object.entries(d.sections || {})) {
        sections[k] = (sections[k] || 0) + v;
      }
      for (const [k, v] of Object.entries(d.sources || {})) {
        sources[k] = (sources[k] || 0) + v;
      }
      for (const [k, v] of Object.entries(d.regionViews || {})) {
        regionViews[k] = (regionViews[k] || 0) + v;
      }
      for (const [k, v] of Object.entries(d.appClicks || {})) {
        appClicks[k] = (appClicks[k] || 0) + v;
        totalAppClicks += v;
      }
      for (const [k, v] of Object.entries(d.merchantClicks || {})) {
        merchantClicks[k] = (merchantClicks[k] || 0) + v;
        totalMerchantClicks += v;
      }
      for (const [k, v] of Object.entries(d.searches || {})) {
        searches[k] = (searches[k] || 0) + v;
      }
      for (const [k, v] of Object.entries(d.zeroSearches || {})) {
        zeroSearches[k] = (zeroSearches[k] || 0) + v;
      }
    }

    const topSections = Object.entries(sections)
      .sort((a, b) => b[1] - a[1])
      .map(([key, count]) => ({ key, label: SECTION_LABELS[key] || key, count }));

    const topSources = Object.entries(sources)
      .sort((a, b) => b[1] - a[1])
      .map(([key, count]) => ({
        key: key as VisitSource,
        label: SOURCE_LABELS[key as VisitSource]?.label || key,
        color: SOURCE_LABELS[key as VisitSource]?.color || 'bg-slate-100 text-slate-600',
        count,
      }));

    const topRegions = Object.entries(regionViews)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([id, views]) => {
        const reg = data.regions.find((r) => r.id === id);
        return { id, name: reg ? `${reg.sidoShort} ${reg.sigungu} (${reg.name})` : id, views, merchantClicks: merchantClicks[id] || 0 };
      });

    const topApps = Object.entries(appClicks)
      .sort((a, b) => b[1] - a[1])
      .map(([id, clicks]) => {
        const app = data.apps.find((a) => a.id === id);
        return { id, name: app?.name || id, clicks };
      });

    const topSearches = Object.entries(searches)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12);

    const topZeroSearches = Object.entries(zeroSearches)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12);

    const maxDailyPv = Math.max(...slice.map((s) => s.pageViews || 0), 1);

    const viewsDiff = totalViews - prevViews;
    const viewsDiffPct = prevViews > 0 ? Math.round((viewsDiff / prevViews) * 100) : null;

    return {
      slice,
      rangeLabel,
      dateRangeText,
      prevViews,
      viewsDiff,
      viewsDiffPct,
      maxDailyPv,
      totalViews,
      totalAppClicks,
      totalMerchantClicks,
      totalCalc,
      totalCompare,
      totalCalendarDownloads,
      totalOfficialClicks,
      mobileViews,
      desktopViews,
      topSections,
      topSources,
      topRegions,
      topApps,
      topSearches,
      topZeroSearches,
    };
  }, [data, statsRange]);

  // All indexable URLs
  const allUrls = useMemo(() => {
    if (!data) return [];
    const base = [
      { path: '/', label: '메인 홈', type: '핵심', regionId: '', noindex: false },
      { path: '/regions', label: '전국 상품권 목록', type: '핵심', regionId: '', noindex: false },
      { path: '/all', label: '전체 색인 허브 (/all)', type: '핵심', regionId: '', noindex: false },
      { path: '/calendar', label: '월초 발행 캘린더 · 소식', type: '핵심', regionId: '', noindex: false },
      { path: '/compare', label: '전국 혜택 TOP 랭킹 · 비교', type: '핵심', regionId: '', noindex: false },
      { path: '/calculator', label: '절약액 계산기', type: '핵심', regionId: '', noindex: false },
      { path: '/apps', label: '앱 설치 · 다운로드', type: '핵심', regionId: '', noindex: false },
      { path: '/travel', label: '여행객 추천 상품권', type: '핵심', regionId: '', noindex: false },
      { path: '/articles', label: '가이드 · 정책 글 목록', type: '핵심', regionId: '', noindex: false },
      { path: '/guide', label: '완벽 이용 가이드', type: '핵심', regionId: '', noindex: false },
      { path: '/about', label: '서비스 소개', type: '핵심', regionId: '', noindex: false },
      { path: '/privacy', label: '개인정보처리방침', type: '핵심', regionId: '', noindex: false },
      ...data.apps.map((a) => ({
        path: `/apps/${a.id}`,
        label: `[앱] ${a.name}`,
        type: '앱상세',
        regionId: '',
        noindex: false,
      })),
      ...(data.articles || [])
        .filter((a) => a.status === 'published')
        .map((a) => ({
          path: `/articles/${a.slug}`,
          label: `[글] ${a.title}`,
          type: '가이드글',
          regionId: '',
          noindex: false,
        })),
      ...SIDO_LIST.map((s) => ({
        path: `/regions/${s.code}`,
        label: `${s.name} 목록`,
        type: '시·도',
        regionId: '',
        noindex: false,
      })),
      ...data.regions
        .filter((r) => !r.isHidden)
        .flatMap((r) => [
          {
            path: `/gift/${r.id}`,
            label: `${r.sidoShort} ${r.sigungu} · ${r.name}`,
            type: '지역상세',
            regionId: r.id,
            noindex: Boolean(r.seo?.noindex),
          },
          {
            path: `/gift/${r.id}/merchants`,
            label: `${r.sidoShort} ${r.sigungu} · ${r.name} 가맹점`,
            type: '가맹점',
            regionId: r.id,
            noindex: Boolean(r.seo?.noindex),
          },
        ]),
    ];

    return base.map((u) => {
      const rec = data.indexRecords[u.path] || {
        path: u.path,
        googleStatus: 'unknown',
        naverStatus: 'unknown',
        bingStatus: 'unknown',
      };
      return { ...u, rec };
    });
  }, [data]);

  const filteredUrls = useMemo(() => {
    const q = indexQuery.trim().toLowerCase();
    return allUrls.filter((u) => {
      if (q && !`${u.path} ${u.label}`.toLowerCase().includes(q)) return false;
      if (indexFilter === 'unsubmitted') {
        return u.rec.googleStatus === 'unknown' && u.rec.naverStatus === 'unknown';
      }
      if (indexFilter === 'submitted') {
        return u.rec.googleStatus === 'submitted' || u.rec.naverStatus === 'submitted';
      }
      if (indexFilter === 'indexed') {
        return u.rec.googleStatus === 'indexed' || u.rec.naverStatus === 'indexed';
      }
      if (indexFilter === 'error') {
        return (
          u.rec.googleStatus === 'error' ||
          u.rec.naverStatus === 'error' ||
          (u.rec.externalUrlStatus !== undefined && (u.rec.externalUrlStatus === 0 || u.rec.externalUrlStatus >= 400))
        );
      }
      return true;
    });
  }, [allUrls, indexFilter, indexQuery]);

  // Filtered Regions for CMS
  const filteredRegions = useMemo(() => {
    if (!data) return [];
    const q = regionQuery.trim().toLowerCase();
    return data.regions.filter((r) => {
      if (regionSido !== 'all' && r.sidoCode !== regionSido) return false;
      if (regionBudget !== 'all' && r.benefit.budgetStatus !== regionBudget) return false;
      if (q && !`${r.sidoShort} ${r.sigungu} ${r.name} ${r.id}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data, regionQuery, regionSido, regionBudget]);

  // Actions
  const handleSaveRegion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRegion) return;
    const res = await fetch('/api/admin/regions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ region: editingRegion }),
    });
    if (res.ok) {
      notify(`${editingRegion.name} 정보가 저장되었습니다.`);
      setEditingRegion(null);
      await fetchOverview();
    } else {
      notify('저장에 실패했습니다.', 'err');
    }
  };

  const handleBulkPatch = async () => {
    if (selectedIds.length === 0) return;
    const patch: Record<string, unknown> = {};
    if (bulkDiscount !== '') patch.discountRate = Number(bulkDiscount);
    if (bulkLimit !== '') patch.monthlyLimit = Number(bulkLimit);
    if (bulkStatus !== '') patch.budgetStatus = bulkStatus;
    if (Object.keys(patch).length === 0) {
      notify('변경할 항목을 하나 이상 입력하세요.', 'err');
      return;
    }
    const res = await fetch('/api/admin/regions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'bulk', ids: selectedIds, patch }),
    });
    if (res.ok) {
      notify(`${selectedIds.length}개 지역 정보가 일괄 수정되었습니다.`);
      setSelectedIds([]);
      setBulkDiscount('');
      setBulkLimit('');
      setBulkStatus('');
      await fetchOverview();
    } else {
      notify('일괄 수정 실패', 'err');
    }
  };

  const handleDeleteRegion = async (id: string, name: string) => {
    if (!confirm(`정말 [${name}] 항목을 삭제하시겠습니까?`)) return;
    const res = await fetch('/api/admin/regions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete', id }),
    });
    if (res.ok) {
      notify(`${name} 항목이 삭제되었습니다.`);
      await fetchOverview();
    }
  };

  const handleSaveApp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingApp) return;
    const res = await fetch('/api/admin/apps', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ app: editingApp }),
    });
    if (res.ok) {
      notify(`[${editingApp.name}] 앱 정보가 저장되어 연동 지자체에 반영되었습니다.`);
      setEditingApp(null);
      await fetchOverview();
    } else {
      notify('앱 저장 실패', 'err');
    }
  };

  const handleIndexNow = async (paths: string[]) => {
    if (paths.length === 0) return;
    setBusyIndexing(true);
    try {
      const res = await fetch('/api/admin/indexing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'indexnow', paths }),
      });
      const json = (await res.json()) as {
        message?: string;
        engineResults?: Array<{ label: string; status: number; ok: boolean; error?: string }>;
      };
      if (json.engineResults) setLastIndexNowEngines(json.engineResults);
      notify(json.message || 'IndexNow 제출 완료', res.ok ? 'ok' : 'err');
      await fetchOverview();
    } finally {
      setBusyIndexing(false);
    }
  };

  const handleIndexNowSitemap = async () => {
    setBusyIndexing(true);
    try {
      const res = await fetch('/api/admin/indexing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'indexnow_sitemap' }),
      });
      const json = (await res.json()) as {
        message?: string;
        error?: string;
        engineResults?: Array<{ label: string; status: number; ok: boolean; error?: string }>;
      };
      if (json.engineResults) setLastIndexNowEngines(json.engineResults);
      notify(json.message || json.error || '전체 사이트맵 IndexNow 제출 완료', res.ok ? 'ok' : 'err');
      await fetchOverview();
    } finally {
      setBusyIndexing(false);
    }
  };

  const handleMarkStatus = async (paths: string[], engine: 'googleStatus' | 'naverStatus', status: IndexRecord['googleStatus']) => {
    const updates: Record<string, Partial<IndexRecord>> = {};
    for (const p of paths) updates[p] = { [engine]: status };
    const res = await fetch('/api/admin/indexing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'update_status', updates }),
    });
    if (res.ok) {
      notify(`${paths.length}건 색인 상태가 업데이트되었습니다.`);
      await fetchOverview();
    }
  };

  const handleCheckLinks = async () => {
    if (!data) return;
    setBusyIndexing(true);
    try {
      const targetIds =
        selectedPaths.length > 0
          ? selectedPaths.filter((p) => p.startsWith('/gift/')).map((p) => p.replace('/gift/', '')).slice(0, 15)
          : data.regions.slice(0, 15).map((r) => r.id);
      const res = await fetch('/api/admin/indexing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'check_links', regionIds: targetIds }),
      });
      const json = (await res.json()) as { results?: { status: number }[] };
      const broken = (json.results || []).filter((r) => r.status === 0 || r.status >= 400).length;
      notify(`외부 링크 ${json.results?.length || 0}건 점검 완료 (오류/타임아웃 ${broken}건)`);
      await fetchOverview();
    } finally {
      setBusyIndexing(false);
    }
  };

  const handleReportAction = async (id: string, status: 'approved' | 'rejected', applyToRegion = false) => {
    const res = await fetch('/api/admin/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, status, applyToRegion }),
    });
    if (res.ok) {
      notify(status === 'approved' ? (applyToRegion ? '승인 및 지역 정보 자동 반영 완료' : '승인 완료') : '반려 처리됨');
      await fetchOverview();
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsDraft) return;
    const res = await fetch('/api/admin/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ settings: settingsDraft }),
    });
    if (res.ok) {
      notify('사이트 전역 설정이 저장되었습니다.');
      await fetchOverview();
    } else {
      notify('설정 저장 실패', 'err');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'change_password', ...pwForm }),
    });
    const json = (await res.json()) as { error?: string };
    if (res.ok) {
      notify('관리자 로그인 정보가 변경되었습니다.');
      setPwForm((p) => ({ ...p, newPassword: '' }));
    } else {
      notify(json.error || '비밀번호 변경 실패', 'err');
    }
  };

  const downloadCsv = () => {
    if (!analytics) return;
    const rows = [
      ['날짜', '페이지뷰', '계산기 사용', '비교기 사용', '앱 클릭수', '가맹점 클릭수'],
      ...analytics.slice.map((d) => [
        d.date,
        d.pageViews,
        d.calculatorUses,
        d.compareUses,
        Object.values(d.appClicks || {}).reduce((a, b) => a + b, 0),
        Object.values(d.merchantClicks || {}).reduce((a, b) => a + b, 0),
      ]),
    ];
    const csv = '\uFEFF' + rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `localpaymap-stats-${statsRange}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const openCreateRegion = () => {
    setEditingRegion({
      id: `custom-${Date.now().toString(36)}`,
      sidoCode: 'seoul',
      sidoName: '서울특별시',
      sidoShort: '서울',
      sidoOrder: 1,
      sigungu: '',
      name: '',
      types: ['모바일', '카드형'],
      officialUrl: '',
      appId: data?.apps[0]?.id || 'chak',
      benefit: {
        discountRate: 7,
        specialDiscountRate: 10,
        benefitType: '선할인',
        monthlyLimit: 500000,
        holdingLimit: 1500000,
        taxDeductionRate: 30,
        traditionalMarketTaxRate: 40,
        issueSchedule: '매월 1일 오전 9시 발행',
        budgetStatus: 'active',
        allowNonResident: true,
        isTravelHotspot: false,
        populationDeclineBonus: false,
        note: '',
      },
      merchants: {
        summary: '관내 등록 소상공인 가맹점',
        allowedCategories: ['음식점·카페', '전통시장·동네마트', '병원·약국', '학원'],
        restrictedCategories: ['대형마트·백화점', '연매출 30억 초과 사업장'],
        merchantSearchUrl: '',
        merchantSearchTip: '전용 앱 내 [가맹점 찾기]에서 조회 가능',
        publicDataCode: '',
      },
      usageSteps: [
        { title: '전용 앱 설치 및 가입', detail: '앱스토어에서 공식 앱을 설치하고 본인인증을 진행합니다.' },
        { title: '계좌 연결 및 할인 충전', detail: '본인 명의 계좌 연결 후 월 한도 내에서 충전합니다.' },
      ],
      faqs: [{ q: '타지역민도 구매 가능한가요?', a: '네, 만 14세 이상이면 앱에서 충전 가능합니다.' }],
      seo: { metaTitle: '', metaDescription: '', keywords: '', noindex: false },
      updatedAt: new Date().toISOString().slice(0, 10),
      isCustom: true,
    });
  };

  const live30m = useMemo(() => {
    const cutoff = Date.now() - 30 * 60 * 1000;
    const recent = (data?.visitLogs || []).filter((v) => new Date(v.ts).getTime() >= cutoff);
    const byPath: Record<string, { path: string; title: string; count: number }> = {};
    for (const v of recent) {
      if (!byPath[v.path]) byPath[v.path] = { path: v.path, title: v.title, count: 0 };
      byPath[v.path].count += 1;
    }
    return {
      total: recent.length,
      pages: Object.values(byPath).sort((a, b) => b.count - a.count),
    };
  }, [data]);

  const sourceCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const v of data?.visitLogs || []) {
      map[v.source] = (map[v.source] || 0) + 1;
    }
    return map;
  }, [data]);

  if (loading || !data || !analytics || !settingsDraft) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100">
        <div className="text-center space-y-2">
          <div className="w-10 h-10 border-4 border-sky-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-semibold text-slate-600">관리자 콘솔 데이터를 불러오는 중...</p>
        </div>
      </div>
    );
  }

  const pendingReports = data.reports.filter((r) => r.status === 'pending');
  const activeCount = data.regions.filter((r) => !r.isHidden && r.benefit.budgetStatus === 'active').length;
  const lowOrExhaustedCount = data.regions.filter((r) => !r.isHidden && r.benefit.budgetStatus !== 'active').length;
  const indexedCount = allUrls.filter((u) => u.rec.googleStatus === 'indexed' || u.rec.naverStatus === 'indexed').length;
  const submittedCount = allUrls.filter((u) => u.rec.googleStatus === 'submitted' || u.rec.naverStatus === 'submitted').length;

  const handleSaveNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noticeDraft.title.trim()) return;
    const res = await fetch('/api/admin/notices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ notice: noticeDraft }),
    });
    if (res.ok) {
      notify('월초 정책·발행 소식이 등록되었습니다.');
      setNoticeDraft({
        id: '',
        month: new Date().toISOString().slice(0, 7),
        category: '발행일정',
        sidoCode: 'all',
        regionId: '',
        title: '',
        summary: '',
        eventDate: '',
        linkUrl: '',
        pinned: false,
        createdAt: '',
      });
      await fetchOverview();
    } else {
      notify('공지 저장 실패', 'err');
    }
  };

  const handleDeleteNotice = async (id: string) => {
    if (!confirm('이 공지 소식을 삭제하시겠습니까?')) return;
    const res = await fetch('/api/admin/notices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete', id }),
    });
    if (res.ok) {
      notify('공지가 삭제되었습니다.');
      await fetchOverview();
    }
  };

  const handleBulkVerifyMonth = async () => {
    if (selectedIds.length === 0) return;
    const currentMonth = new Date().toISOString().slice(0, 7);
    const res = await fetch('/api/admin/regions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'bulk', ids: selectedIds, patch: { verifiedMonth: currentMonth } }),
    });
    if (res.ok) {
      notify(`${selectedIds.length}개 지역에 [${currentMonth} 확인 완료] 배지가 반영되었습니다.`);
      setSelectedIds([]);
      await fetchOverview();
    }
  };

  const handleSaveArticle = async (statusOverride?: 'draft' | 'published') => {
    if (!articleDraft.title.trim()) {
      notify('글 제목을 입력해 주세요.', 'err');
      return;
    }
    const payload: ArticleItem = {
      ...articleDraft,
      status: statusOverride || articleDraft.status,
    };
    const res = await fetch('/api/admin/articles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ article: payload }),
    });
    if (res.ok) {
      notify(payload.status === 'published' ? '글이 발행되었습니다! 사이트맵에 자동 반영됩니다.' : '임시저장되었습니다.');
      setArticleDraft(emptyArticle());
      await fetchOverview();
    } else {
      notify('글 저장에 실패했습니다.', 'err');
    }
  };

  const handleDeleteArticle = async (id: string, title: string) => {
    if (!confirm(`정말 [${title}] 글을 삭제하시겠습니까?`)) return;
    const res = await fetch('/api/admin/articles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete', id }),
    });
    if (res.ok) {
      notify('글이 삭제되었습니다.');
      await fetchOverview();
    }
  };

  const parseNaverLines = (raw: string, hasUrl = false): NaverSearchRow[] => {
    return raw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 30)
      .map((line) => {
        const cols = line.split(/\t|,/).map((c) => c.trim());
        const label = cols[0] || '';
        const clicks = Number((cols[1] || '0').replace(/[^0-9]/g, '')) || 0;
        const impressions = Number((cols[2] || '0').replace(/[^0-9]/g, '')) || 0;
        return {
          label,
          url: hasUrl && label.startsWith('http') ? label : undefined,
          clicks,
          impressions,
        };
      })
      .filter((r) => r.label);
  };

  const handleSaveNaverReport = async (e: React.FormEvent) => {
    e.preventDefault();
    const queries = parseNaverLines(naverQueriesText, false);
    const pages = parseNaverLines(naverPagesText, true);
    if (queries.length === 0 && pages.length === 0) {
      notify('검색어 또는 페이지 목록을 붙여넣어 주세요.', 'err');
      return;
    }
    const res = await fetch('/api/admin/naver-report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        report: {
          baseDate: naverBaseDate,
          rangeDays: naverRangeDays,
          savedAt: new Date().toISOString(),
          queries,
          pages,
        },
      }),
    });
    if (res.ok) {
      notify('네이버 서치어드바이저 검색 실적이 저장되었습니다.');
      await fetchOverview();
    } else {
      notify('보고서 저장 실패', 'err');
    }
  };

  const navItems: { key: TabKey; label: string; badge?: number }[] = [
    { key: 'dashboard', label: '대시보드' },
    { key: 'analytics', label: '방문 통계 · CTR 분석' },
    { key: 'visits', label: '개별 유입 기록', badge: live30m.total || undefined },
    { key: 'seo', label: 'SEO · 라이브 진단' },
    { key: 'indexing', label: '색인 · IndexNow 관리' },
    { key: 'articles', label: '새 글 작성 · 관리', badge: data.articles?.length || 0 },
    { key: 'notices', label: '월초 공지 · 발행 소식', badge: data.monthlyNotices?.length || 0 },
    { key: 'regions', label: '상품권 상세 관리', badge: data.regions.length },
    { key: 'apps', label: '앱 마스터 관리', badge: data.apps.length },
    { key: 'settings', label: '제보함 · 사이트 설정', badge: pendingReports.length || undefined },
  ];

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-slate-100">
      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-5 py-3 rounded-xl shadow-lg text-sm font-bold text-white ${
            toast.type === 'ok' ? 'bg-slate-900' : 'bg-rose-600'
          }`}
        >
          {toast.msg}
        </div>
      )}

      {/* Sidebar */}
      <aside className="w-full lg:w-64 bg-slate-950 text-slate-200 flex flex-col shrink-0">
        <div className="p-5 border-b border-slate-800 flex items-center justify-between">
          <div>
            <span className="text-base font-black text-white block">{data.settings.siteName}</span>
            <span className="text-[11px] text-slate-400">Admin Console</span>
          </div>
          <a href="/" target="_blank" className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 font-semibold">
            사이트 ↗
          </a>
        </div>

        <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto">
          {navItems.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap transition ${
                tab === item.key
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/80'
              }`}
            >
              <span>{item.label}</span>
              {item.badge !== undefined && (
                <span className={`px-2 py-0.5 rounded-full text-[10px] ${tab === item.key ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-300'}`}>
                  {item.badge}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div className="mt-auto p-4 border-t border-slate-800 hidden lg:block space-y-3">
          <div className={`rounded-xl p-3 text-xs border ${data.kvStatus.connected ? 'bg-emerald-950/60 border-emerald-800 text-emerald-300' : 'bg-amber-950/60 border-amber-800 text-amber-200'}`}>
            <strong className="block">저장소: {data.kvStatus.connected ? 'Cloudflare KV 연결됨' : '메모리 임시 모드'}</strong>
            <span className="text-[11px] opacity-80">
              {data.kvStatus.connected ? 'LOCALPAY_KV 정상 작동중' : 'Pages 설정에서 LOCALPAY_KV 바인딩 필요'}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>계정: <strong className="text-white">{data.user}</strong></span>
            <button type="button" onClick={handleLogout} className="text-rose-400 hover:text-rose-300 font-semibold">
              로그아웃
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto space-y-6">
        {!data.kvStatus.connected && (
          <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-2xl p-4 text-xs sm:text-sm">
            <strong>참고 (KV 바인딩 안내):</strong> 현재 로컬 메모리 모드로 동작 중입니다. 영구 저장을 위해 Cloudflare Pages →
            <strong> Settings → Functions → KV namespace bindings</strong>에서 변수명 <code>LOCALPAY_KV</code>를 연결해 주세요.
          </div>
        )}

        {/* ==================== 1. DASHBOARD ==================== */}
        {tab === 'dashboard' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-black text-slate-900">통합 운영 대시보드</h1>
                <p className="text-sm text-slate-500">전국 지역사랑상품권 데이터, 검색 색인, 트래픽 및 전환 현황 요약</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTab('seo')}
                  className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-xs font-bold text-white shadow-sm"
                >
                  ⚡ 실시간 SEO 점검
                </button>
                <button
                  type="button"
                  onClick={fetchOverview}
                  className="px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700"
                >
                  새로고침 ↻
                </button>
              </div>
            </div>

            {/* External Consoles Quick Bar + Core Integration Health */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-slate-800">외부 운영 콘솔 원클릭 바로가기</span>
                <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
                  <span className={`px-2 py-0.5 rounded-full ${data.kvStatus.connected ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                    KV {data.kvStatus.connected ? '연결' : '메모리'}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full ${data.settings.adsenseId ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'}`}>
                    AdSense {data.settings.adsenseId ? 'ON' : 'OFF'}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full ${data.settings.naverAnalyticsId ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'}`}>
                    네이버WCS {data.settings.naverAnalyticsId ? 'ON' : 'OFF'}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full ${data.settings.googleVerification && data.settings.naverVerification ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                    구글·네이버 인증
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {EXTERNAL_CONSOLES.map((c) => (
                  <a
                    key={c.label}
                    href={c.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-sky-50 border border-slate-200 hover:border-sky-200 text-xs font-bold text-slate-700 hover:text-sky-700 transition"
                  >
                    <span>{c.label}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-white text-slate-500 border border-slate-200">{c.badge}</span>
                    <span className="text-slate-400">↗</span>
                  </a>
                ))}
              </div>
            </div>

            {/* Dashboard Quick Period Selector (당일 / 전일 / 7일 / 14일 / 30일 / 60일 / 90일) */}
            <div className="flex flex-wrap items-center justify-between gap-2 bg-white rounded-2xl border border-slate-200 px-4 py-3 shadow-sm">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-extrabold text-slate-800">조회 기간</span>
                {analytics.dateRangeText && (
                  <span className="text-slate-500 font-mono text-[11px]">({analytics.dateRangeText})</span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {STATS_RANGE_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setStatsRange(opt.key)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                      statsRange === opt.key
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                    }`}
                  >
                    {opt.shortLabel}
                  </button>
                ))}
              </div>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                <span className="text-xs font-semibold text-slate-500">등록 상품권 / 운영앱</span>
                <strong className="text-3xl font-black text-slate-900 block mt-1">{data.regions.length}개</strong>
                <span className="text-xs text-emerald-700 font-semibold">
                  정상 {activeCount} · 마감/소진 {lowOrExhaustedCount} · 앱 {data.apps.length}종
                </span>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-semibold text-slate-500">{analytics.rangeLabel} 페이지뷰</span>
                  {analytics.viewsDiffPct !== null && (
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                        analytics.viewsDiff >= 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-600'
                      }`}
                    >
                      {analytics.viewsDiff >= 0 ? '+' : ''}
                      {analytics.viewsDiffPct}%
                    </span>
                  )}
                </div>
                <strong className="text-3xl font-black text-sky-700 block mt-1">
                  {analytics.totalViews.toLocaleString('ko-KR')}
                </strong>
                <span className="text-xs text-slate-500">
                  이전 기간 {analytics.prevViews.toLocaleString('ko-KR')} · 계산기 {analytics.totalCalc} · 비교기 {analytics.totalCompare}
                </span>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                <span className="text-xs font-semibold text-slate-500">앱 다운로드 / 가맹점 클릭</span>
                <strong className="text-3xl font-black text-teal-700 block mt-1">
                  {(analytics.totalAppClicks + analytics.totalMerchantClicks).toLocaleString('ko-KR')}
                </strong>
                <span className="text-xs text-slate-500">
                  앱 {analytics.totalAppClicks} · 가맹점 {analytics.totalMerchantClicks} · 캘린더 {analytics.totalCalendarDownloads} · 공식 {analytics.totalOfficialClicks}
                </span>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                <span className="text-xs font-semibold text-slate-500">SEO 색인 / 대기 제보</span>
                <strong className="text-3xl font-black text-indigo-700 block mt-1">
                  {indexedCount + submittedCount} / {allUrls.length}
                </strong>
                <span className="text-xs text-amber-700 font-semibold">
                  대기 중 사용자 제보 {pendingReports.length}건
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Mini Traffic Chart */}
              <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-bold text-slate-900">
                    {analytics.rangeLabel} 방문(페이지뷰) 추이
                    {analytics.dateRangeText && (
                      <span className="ml-2 text-xs font-normal text-slate-400">{analytics.dateRangeText}</span>
                    )}
                  </h2>
                  <button type="button" onClick={() => setTab('analytics')} className="text-xs font-bold text-sky-600">
                    상세 통계 →
                  </button>
                </div>
                <div className={`h-44 flex items-end gap-1.5 pt-4 ${analytics.slice.length <= 2 ? 'justify-center' : ''}`}>
                  {analytics.slice.map((d) => {
                    const h = Math.max(4, Math.round((d.pageViews / analytics.maxDailyPv) * 100));
                    return (
                      <div
                        key={d.date}
                        className={`${analytics.slice.length <= 2 ? 'w-24' : 'flex-1'} flex flex-col items-center gap-1 group`}
                      >
                        <span className={`text-[10px] font-bold text-slate-600 ${analytics.slice.length <= 7 ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'} transition`}>
                          {d.pageViews}
                        </span>
                        <div className="w-full bg-sky-100 rounded-t-md overflow-hidden flex items-end h-32">
                          <div className="w-full bg-sky-600 rounded-t-md transition-all" style={{ height: `${h}%` }} />
                        </div>
                        <span className="text-[9px] text-slate-400">{d.date.slice(5)}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Pending User Reports */}
              <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-bold text-slate-900">대기 중 사용자 제보 ({pendingReports.length})</h2>
                  <button type="button" onClick={() => setTab('settings')} className="text-xs font-bold text-sky-600">
                    전체 보기 →
                  </button>
                </div>
                {pendingReports.length === 0 ? (
                  <p className="text-sm text-slate-400 py-8 text-center">처리 대기 중인 제보가 없습니다.</p>
                ) : (
                  <div className="space-y-2.5 max-h-60 overflow-y-auto">
                    {pendingReports.slice(0, 5).map((r) => (
                      <div key={r.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2">
                        <div className="flex justify-between font-bold text-slate-800">
                          <span>{r.regionName}</span>
                          <span className="text-sky-600">{r.reportType}</span>
                        </div>
                        <p className="text-slate-600">{r.message}</p>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleReportAction(r.id, 'approved', true)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold"
                          >
                            승인·자동반영
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReportAction(r.id, 'rejected', false)}
                            className="px-2.5 py-1 rounded-lg bg-slate-200 text-slate-700 font-bold"
                          >
                            반려
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
            {/* Data Quality Audit Panel */}
            <DataQualityPanel
              regions={data.regions}
              apps={data.apps}
              onGoRegions={(opts) => {
                if (opts?.sido) setRegionSido(opts.sido);
                if (opts?.budget) setRegionBudget(opts.budget);
                setTab('regions');
              }}
            />
          </div>
        )}

        {/* ==================== SEO & LIVE ENDPOINT AUDIT ==================== */}
        {tab === 'seo' && <SeoAuditPanel settings={data.settings} onNotify={notify} />}

        {/* ==================== INDIVIDUAL VISIT LOGS ==================== */}
        {tab === 'visits' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-black text-slate-900">개별 유입 기록 (최근 300건)</h1>
                <p className="text-sm text-slate-500">
                  네이버 검색 · 구글 · 다음 · 빙 및 AI 검색(ChatGPT·Gemini·Claude·Perplexity) 출처, 기기(모바일/PC), 실제 외부 레퍼러 URL과 유입 검색어를 실시간 분류합니다.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {(['all', 'mobile', 'desktop'] as const).map((dev) => (
                  <button
                    key={dev}
                    type="button"
                    onClick={() => setVisitDeviceFilter(dev)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                      visitDeviceFilter === dev ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600'
                    }`}
                  >
                    {dev === 'all' ? '전체 기기' : dev === 'mobile' ? '📱 모바일' : '💻 PC'}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={fetchOverview}
                  className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700"
                >
                  새로고침 ↻
                </button>
              </div>
            </div>

            {/* Source Filter Chips */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setVisitSourceFilter('all')}
                className={`px-3 py-1.5 rounded-full text-xs font-bold transition ${
                  visitSourceFilter === 'all' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                전체 ({data.visitLogs?.length || 0})
              </button>
              {(Object.keys(SOURCE_LABELS) as VisitSource[]).map((src) => (
                <button
                  key={src}
                  type="button"
                  onClick={() => setVisitSourceFilter(src)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition ${
                    visitSourceFilter === src ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {SOURCE_LABELS[src].label} ({sourceCounts[src] || 0})
                </button>
              ))}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              {(data.visitLogs || []).filter(
                (v) =>
                  (visitSourceFilter === 'all' || v.source === visitSourceFilter) &&
                  (visitDeviceFilter === 'all' || v.device === visitDeviceFilter)
              ).length === 0 ? (
                <p className="p-10 text-center text-sm text-slate-400">해당 조건의 유입 기록이 아직 없습니다.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {(data.visitLogs || [])
                    .filter(
                      (v) =>
                        (visitSourceFilter === 'all' || v.source === visitSourceFilter) &&
                        (visitDeviceFilter === 'all' || v.device === visitDeviceFilter)
                    )
                    .map((v) => {
                      const meta = SOURCE_LABELS[v.source] || SOURCE_LABELS.other;
                      const kst = new Date(new Date(v.ts).getTime() + 9 * 60 * 60 * 1000)
                        .toISOString()
                        .slice(0, 19)
                        .replace('T', ' ');
                      return (
                        <div key={v.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50 text-xs">
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <strong className="text-slate-900 text-sm truncate">{v.title}</strong>
                              {v.section && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold">
                                  {SECTION_LABELS[v.section] || v.section}
                                </span>
                              )}
                              {v.query && (
                                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold">
                                  검색어: {v.query}
                                </span>
                              )}
                            </div>
                            <a href={v.path} target="_blank" className="text-sky-700 hover:underline block truncate">
                              {v.path}
                            </a>
                            {v.referrerUrl && (
                              <a
                                href={v.referrerUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[11px] text-slate-400 hover:text-slate-700 block truncate"
                              >
                                유입 링크: {v.referrerUrl}
                              </a>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                            {v.device && (
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-bold text-[10px]">
                                {v.device === 'mobile' ? '📱 모바일' : '💻 PC'}
                              </span>
                            )}
                            <span className={`px-2.5 py-1 rounded-full font-bold text-[11px] ${meta.color}`}>
                              {meta.label}
                            </span>
                            <span className="text-slate-400 font-mono">{kst}</span>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== ARTICLES CMS ==================== */}
        {tab === 'articles' && (
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl font-black text-slate-900">새 글 작성 · 가이드 아티클 관리</h1>
              <p className="text-sm text-slate-500">
                월초 발행 속보, 명절 특판, 연말정산, 가맹점 꿀팁 등 롱테일 SEO 글을 작성·임시저장·발행하면 <code>/articles/[slug]</code>와 사이트맵에 즉시 반영됩니다.
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4 text-xs">
              <h2 className="font-bold text-sm text-slate-900">
                {articleDraft.id ? `글 편집: ${articleDraft.title}` : '새 가이드 글 작성'}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-600 mb-1">영문 주소 슬러그 (예: jan-2027-discount)</label>
                  <input
                    type="text"
                    placeholder="영문 소문자·숫자·하이픈"
                    value={articleDraft.slug}
                    onChange={(e) => setArticleDraft({ ...articleDraft, slug: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">카테고리</label>
                  <select
                    value={articleDraft.category}
                    onChange={(e) => setArticleDraft({ ...articleDraft, category: e.target.value as any })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  >
                    <option value="월초발행">월초발행</option>
                    <option value="소득공제">소득공제</option>
                    <option value="가맹점·사용처">가맹점·사용처</option>
                    <option value="환불·규정">환불·규정</option>
                    <option value="여행·꿀팁">여행·꿀팁</option>
                    <option value="온누리·대안">온누리·대안</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">관련 시·도</label>
                  <select
                    value={articleDraft.sidoCode || 'all'}
                    onChange={(e) => setArticleDraft({ ...articleDraft, sidoCode: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  >
                    <option value="all">전국 공통</option>
                    {SIDO_LIST.map((s) => (
                      <option key={s.code} value={s.code}>{s.name}</option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-bold text-slate-600">제목 (SEO 검색 제목)</label>
                    <span
                      className={`text-[11px] font-bold ${
                        articleDraft.title.length >= 20 && articleDraft.title.length <= 55
                          ? 'text-emerald-700'
                          : 'text-amber-600'
                      }`}
                    >
                      {articleDraft.title.length}자 (권장 20~55자)
                    </span>
                  </div>
                  <input
                    type="text"
                    placeholder="예: 2027년 1월 설 명절 지역사랑상품권 15% 특별할인 지역 총정리"
                    value={articleDraft.title}
                    onChange={(e) => setArticleDraft({ ...articleDraft, title: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  />
                </div>
                <div className="sm:col-span-3">
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-bold text-slate-600">요약 (Meta Description)</label>
                    <span
                      className={`text-[11px] font-bold ${
                        articleDraft.summary.length >= 50 && articleDraft.summary.length <= 150
                          ? 'text-emerald-700'
                          : 'text-amber-600'
                      }`}
                    >
                      {articleDraft.summary.length}자 (권장 50~150자)
                    </span>
                  </div>
                  <input
                    type="text"
                    placeholder="검색 결과에 표시될 1~2문장 핵심 요약"
                    value={articleDraft.summary}
                    onChange={(e) => setArticleDraft({ ...articleDraft, summary: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  />
                </div>

                {/* Live Google/Naver SERP Preview */}
                <div className="sm:col-span-3 rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase">검색결과(SERP) 실시간 미리보기</span>
                  <div className="text-[11px] text-emerald-700 font-mono">
                    {data.settings.siteUrl.replace(/\/$/, '')}/articles/{articleDraft.slug || 'slug-preview'}
                  </div>
                  <div className="text-sm font-bold text-blue-700">
                    {articleDraft.title || '여기에 SEO 제목이 표시됩니다'} | {data.settings.siteName}
                  </div>
                  <p className="text-xs text-slate-600 line-clamp-2">
                    {articleDraft.summary || '검색 결과 하단에 노출될 요약 설명(Meta Description)을 입력해 보세요.'}
                  </p>
                </div>

                <div className="sm:col-span-3">
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="font-bold text-slate-600">
                      본문 (문단 사이 빈 줄 1개, 소제목은 줄 앞에 <code>## </code> 입력)
                    </label>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setArticleEditorMode('write')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                          articleEditorMode === 'write' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        작성
                      </button>
                      <button
                        type="button"
                        onClick={() => setArticleEditorMode('preview')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                          articleEditorMode === 'preview' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        실시간 미리보기
                      </button>
                    </div>
                  </div>
                  {articleEditorMode === 'write' ? (
                    <textarea
                      rows={9}
                      placeholder={'## 첫 번째 소제목\n본문 내용을 입력하세요.\n\n## 두 번째 소제목\n추가 내용을 입력하세요.'}
                      value={articleDraft.content}
                      onChange={(e) => setArticleDraft({ ...articleDraft, content: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono text-xs"
                    />
                  ) : (
                    <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 min-h-[200px]">
                      <h3 className="text-lg font-black text-slate-900">{articleDraft.title || '(제목 없음)'}</h3>
                      {articleDraft.content
                        .split(/\n{2,}/)
                        .map((b) => b.trim())
                        .filter(Boolean)
                        .map((block, idx) =>
                          block.startsWith('## ') ? (
                            <h4 key={idx} className="text-base font-extrabold text-slate-900 pt-2">
                              {block.replace(/^##\s+/, '')}
                            </h4>
                          ) : (
                            <p key={idx} className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                              {block}
                            </p>
                          )
                        )}
                    </div>
                  )}
                </div>

                {/* External Channel Publish Log (Blog/SNS tracking) */}
                <div className="sm:col-span-3 rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2">
                  <strong className="text-slate-800 block">외부 채널 발행 기록 (네이버 블로그 · 티스토리 · SNS 홍보 링크)</strong>
                  <div className="flex flex-wrap gap-2">
                    <select
                      value={extChannelInput}
                      onChange={(e) => setExtChannelInput(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                    >
                      <option value="네이버 블로그">네이버 블로그</option>
                      <option value="티스토리">티스토리</option>
                      <option value="다음 콘텐츠뷰">다음 콘텐츠뷰</option>
                      <option value="인스타그램·스레드">인스타그램·스레드</option>
                      <option value="기타 채널">기타 채널</option>
                    </select>
                    <input
                      type="url"
                      value={extUrlInput}
                      onChange={(e) => setExtUrlInput(e.target.value)}
                      placeholder="https://blog.naver.com/..."
                      className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!extUrlInput.trim()) return;
                        setArticleDraft({
                          ...articleDraft,
                          externalLinks: [
                            ...(articleDraft.externalLinks || []),
                            {
                              channel: extChannelInput,
                              url: extUrlInput.trim(),
                              postedAt: new Date().toISOString().slice(0, 10),
                            },
                          ],
                        });
                        setExtUrlInput('');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 text-white font-bold text-xs"
                    >
                      + 링크 추가
                    </button>
                  </div>
                  {(articleDraft.externalLinks || []).length > 0 && (
                    <div className="space-y-1 pt-1">
                      {(articleDraft.externalLinks || []).map((l, idx) => (
                        <div key={idx} className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200">
                          <span className="truncate">
                            <strong className="text-sky-700 mr-1.5">[{l.channel}]</strong>
                            <a href={l.url} target="_blank" rel="noopener noreferrer" className="hover:underline">
                              {l.url}
                            </a>
                            <span className="text-slate-400 ml-1.5">({l.postedAt})</span>
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setArticleDraft({
                                ...articleDraft,
                                externalLinks: (articleDraft.externalLinks || []).filter((_, i) => i !== idx),
                              })
                            }
                            className="text-rose-500 font-bold shrink-0"
                          >
                            삭제
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Saved Revision History (Rollback up to 5 versions) */}
                {(articleDraft.revisions || []).length > 0 && (
                  <div className="sm:col-span-3 rounded-xl bg-amber-50/70 border border-amber-200 p-3.5 space-y-2">
                    <strong className="text-amber-900 block">저장 이력 · 이전 버전 복구 ({articleDraft.revisions!.length}건)</strong>
                    <div className="space-y-1.5">
                      {articleDraft.revisions!.map((rev, idx) => (
                        <div key={idx} className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-lg border border-amber-200/70">
                          <div className="min-w-0">
                            <span className="font-mono text-[10px] text-slate-400 mr-2">
                              {rev.savedAt.slice(0, 16).replace('T', ' ')}
                            </span>
                            <strong className="text-slate-800 truncate">{rev.title}</strong>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setArticleDraft({
                                ...articleDraft,
                                title: rev.title,
                                summary: rev.summary,
                                content: rev.content,
                              });
                              notify('이전 버전 내용을 편집기로 불러왔습니다. 저장 버튼을 눌러 반영하세요.');
                            }}
                            className="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-bold text-[11px] shrink-0"
                          >
                            이 버전 복구
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleSaveArticle('draft')}
                  className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold"
                >
                  임시저장
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveArticle('published')}
                  className="px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold"
                >
                  즉시 발행
                </button>
                {articleDraft.id && (
                  <button
                    type="button"
                    onClick={() => setArticleDraft(emptyArticle())}
                    className="px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-600 font-bold"
                  >
                    새 글로 초기화
                  </button>
                )}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
              <h2 className="font-bold text-slate-900 text-sm">등록된 글 목록 ({data.articles?.length || 0})</h2>
              <div className="space-y-2.5">
                {(data.articles || []).map((art) => (
                  <div key={art.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="flex items-center gap-1.5 mb-1">
                        <span className={`px-2 py-0.5 rounded font-bold ${art.status === 'published' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                          {art.status === 'published' ? '발행됨' : '임시저장'}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-800 font-bold">{art.category}</span>
                        <a href={`/articles/${art.slug}`} target="_blank" className="text-sky-700 hover:underline font-mono">
                          /articles/{art.slug}
                        </a>
                      </div>
                      <strong className="text-sm text-slate-900 block">{art.title}</strong>
                      <p className="text-slate-600 mt-0.5">{art.summary}</p>
                    </div>
                    <div className="flex gap-1.5 shrink-0 flex-wrap">
                      {art.status === 'published' && (
                        <button
                          type="button"
                          onClick={() => handleIndexNow([`/articles/${art.slug}`])}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold"
                        >
                          IndexNow 핑
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setArticleDraft({ ...art })}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold"
                      >
                        편집
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteArticle(art.id, art.title)}
                        className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-600 font-bold"
                      >
                        삭제
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ==================== MONTHLY NOTICES ==================== */}
        {tab === 'notices' && (
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl font-black text-slate-900">월초 발행 · 정책 변동 소식 관리</h1>
              <p className="text-sm text-slate-500">
                매월 초 지자체 발표(할인율 상향, 발행일시, 예산 조기소진, 명절특판)를 등록하면 홈·월초 캘린더·해당 지역 상세에 자동 노출됩니다.
              </p>
            </div>

            <form onSubmit={handleSaveNotice} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4 text-xs">
              <h2 className="font-bold text-sm text-slate-900">
                {noticeDraft.id ? '공지 수정' : '새 월별 정책·발행 소식 등록'}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block font-bold text-slate-600 mb-1">기준월 (예: 2027-01)</label>
                  <input
                    type="text"
                    required
                    value={noticeDraft.month}
                    onChange={(e) => setNoticeDraft({ ...noticeDraft, month: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">분류</label>
                  <select
                    value={noticeDraft.category}
                    onChange={(e) => setNoticeDraft({ ...noticeDraft, category: e.target.value as any })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  >
                    <option value="발행일정">발행일정</option>
                    <option value="할인상향">할인상향</option>
                    <option value="명절특판">명절특판</option>
                    <option value="예산소진">예산소진</option>
                    <option value="제도변경">제도변경</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">대상 시·도</label>
                  <select
                    value={noticeDraft.sidoCode}
                    onChange={(e) => setNoticeDraft({ ...noticeDraft, sidoCode: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  >
                    <option value="all">전국 전체</option>
                    {SIDO_LIST.map((s) => (
                      <option key={s.code} value={s.code}>{s.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">발행/적용 일시 (선택)</label>
                  <input
                    type="text"
                    placeholder="예: 1월 1일 09:00"
                    value={noticeDraft.eventDate || ''}
                    onChange={(e) => setNoticeDraft({ ...noticeDraft, eventDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  />
                </div>
                <div className="sm:col-span-2 lg:col-span-4">
                  <label className="block font-bold text-slate-600 mb-1">제목</label>
                  <input
                    type="text"
                    required
                    placeholder="예: 수원페이 1월 1일 오전 9시 인센티브 7%·한도 50만원 오픈"
                    value={noticeDraft.title}
                    onChange={(e) => setNoticeDraft({ ...noticeDraft, title: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  />
                </div>
                <div className="sm:col-span-2 lg:col-span-4">
                  <label className="block font-bold text-slate-600 mb-1">요약 내용</label>
                  <textarea
                    rows={2}
                    required
                    value={noticeDraft.summary}
                    onChange={(e) => setNoticeDraft({ ...noticeDraft, summary: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200"
                  />
                </div>
                <div className="sm:col-span-2 flex items-center gap-4">
                  <label className="inline-flex items-center gap-1.5 font-bold text-slate-700">
                    <input
                      type="checkbox"
                      checked={Boolean(noticeDraft.pinned)}
                      onChange={(e) => setNoticeDraft({ ...noticeDraft, pinned: e.target.checked })}
                    />
                    홈·캘린더 상단 고정
                  </label>
                </div>
              </div>
              <div className="flex gap-2">
                <button type="submit" className="px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold">
                  {noticeDraft.id ? '수정 저장' : '공지 등록'}
                </button>
                {noticeDraft.id && (
                  <button
                    type="button"
                    onClick={() =>
                      setNoticeDraft({
                        id: '',
                        month: new Date().toISOString().slice(0, 7),
                        category: '발행일정',
                        sidoCode: 'all',
                        regionId: '',
                        title: '',
                        summary: '',
                        eventDate: '',
                        linkUrl: '',
                        pinned: false,
                        createdAt: '',
                      })
                    }
                    className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold"
                  >
                    취소
                  </button>
                )}
              </div>
            </form>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
              <h2 className="font-bold text-slate-900 text-sm">등록된 월별 소식 ({data.monthlyNotices?.length || 0})</h2>
              <div className="space-y-2.5">
                {(data.monthlyNotices || []).map((n) => (
                  <div key={n.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        {n.pinned && <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-bold">고정</span>}
                        <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-800 font-bold">{n.category}</span>
                        <span className="text-slate-500 font-semibold">{n.month} · {n.sidoCode}</span>
                      </div>
                      <strong className="text-slate-900 text-sm block">{n.title}</strong>
                      <p className="text-slate-600 mt-0.5">{n.summary}</p>
                    </div>
                    <div className="flex gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setNoticeDraft({ ...n })}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold"
                      >
                        편집
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteNotice(n.id)}
                        className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-600 font-bold"
                      >
                        삭제
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ==================== 2. INDEXING & SEO ==================== */}
        {tab === 'indexing' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-black text-slate-900">색인 · SEO 관리</h1>
                <p className="text-sm text-slate-500">
                  전국 {allUrls.length}개 페이지의 구글·네이버 색인 상태 관리, IndexNow 제출 및 외부 링크 헬스체크
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <a href="/sitemap.xml" target="_blank" className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50">
                  sitemap.xml ↗
                </a>
                <a href="/rss.xml" target="_blank" className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-emerald-700 hover:bg-emerald-50">
                  rss.xml (네이버) ↗
                </a>
                <a href="/robots.txt" target="_blank" className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50">
                  robots.txt ↗
                </a>
                <a href="/ads.txt" target="_blank" className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50">
                  ads.txt ↗
                </a>
                <a href={`/${data.settings.indexNowKey}.txt`} target="_blank" className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50">
                  IndexNow 키 ↗
                </a>
              </div>
            </div>

            {/* Action Toolbar */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busyIndexing}
                  onClick={handleIndexNowSitemap}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold"
                >
                  {busyIndexing ? '전송 중...' : '⚡ 전체 사이트맵 네이버+Bing IndexNow 원클릭 제출'}
                </button>
                <button
                  type="button"
                  disabled={busyIndexing}
                  onClick={() => handleIndexNow(selectedPaths.length > 0 ? selectedPaths : allUrls.map((u) => u.path))}
                  className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-bold"
                >
                  {busyIndexing ? '처리 중...' : selectedPaths.length > 0 ? `선택 ${selectedPaths.length}건 IndexNow 제출` : `목록 ${allUrls.length}건 IndexNow 제출`}
                </button>
                <button
                  type="button"
                  disabled={busyIndexing}
                  onClick={handleCheckLinks}
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold"
                >
                  지자체 공식 링크 404 점검 (최대 15건)
                </button>
                {selectedPaths.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleMarkStatus(selectedPaths, 'googleStatus', 'indexed')}
                      className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold"
                    >
                      선택 항목 Google 색인완료 표기
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMarkStatus(selectedPaths, 'naverStatus', 'indexed')}
                      className="px-3 py-2 rounded-xl bg-teal-50 border border-teal-200 text-teal-700 text-xs font-bold"
                    >
                      선택 항목 Naver 색인완료 표기
                    </button>
                  </>
                )}
              </div>

              {lastIndexNowEngines.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs">
                  <span className="font-bold text-slate-600">최근 전송 결과:</span>
                  {lastIndexNowEngines.map((eng) => (
                    <span
                      key={eng.label}
                      className={`px-2.5 py-1 rounded-full font-bold ${
                        eng.ok ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {eng.label}: HTTP {eng.status || 'ERR'} {eng.ok ? '✓' : '✕'}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                <input
                  type="text"
                  value={indexQuery}
                  onChange={(e) => setIndexQuery(e.target.value)}
                  placeholder="URL 경로 또는 지역명 검색..."
                  className="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-slate-200 text-xs"
                />
                {(['all', 'unsubmitted', 'submitted', 'indexed', 'error'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setIndexFilter(f)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                      indexFilter === f ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {f === 'all' ? '전체' : f === 'unsubmitted' ? '미제출' : f === 'submitted' ? '제출됨' : f === 'indexed' ? '색인완료' : '오류'}
                  </button>
                ))}
              </div>
            </div>

            {/* URL Table */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <th className="p-3 w-10">
                      <input
                        type="checkbox"
                        checked={selectedPaths.length > 0 && selectedPaths.length === filteredUrls.slice(0, 80).length}
                        onChange={(e) =>
                          setSelectedPaths(e.target.checked ? filteredUrls.slice(0, 80).map((u) => u.path) : [])
                        }
                      />
                    </th>
                    <th className="p-3">URL 경로 / 페이지</th>
                    <th className="p-3">구분</th>
                    <th className="p-3">Google</th>
                    <th className="p-3">Naver (IndexNow)</th>
                    <th className="p-3">외부링크 상태</th>
                    <th className="p-3">최근 제출일</th>
                    <th className="p-3 text-right">작업</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUrls.slice(0, 80).map((u) => (
                    <tr key={u.path} className="hover:bg-slate-50">
                      <td className="p-3">
                        <input
                          type="checkbox"
                          checked={selectedPaths.includes(u.path)}
                          onChange={(e) =>
                            setSelectedPaths((prev) =>
                              e.target.checked ? [...prev, u.path] : prev.filter((x) => x !== u.path)
                            )
                          }
                        />
                      </td>
                      <td className="p-3">
                        <a href={u.path} target="_blank" className="font-bold text-sky-700 hover:underline block">
                          {u.path}
                        </a>
                        <span className="text-slate-500">{u.label}</span>
                        {u.noindex && <span className="ml-1.5 px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-bold">NOINDEX</span>}
                      </td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold">{u.type}</span>
                      </td>
                      <td className="p-3">
                        <select
                          value={u.rec.googleStatus}
                          onChange={(e) => handleMarkStatus([u.path], 'googleStatus', e.target.value as any)}
                          className="px-2 py-1 rounded border border-slate-200 bg-white text-[11px] font-semibold"
                        >
                          <option value="unknown">미확인</option>
                          <option value="submitted">제출됨</option>
                          <option value="indexed">색인완료</option>
                          <option value="error">오류</option>
                        </select>
                      </td>
                      <td className="p-3">
                        <select
                          value={u.rec.naverStatus}
                          onChange={(e) => handleMarkStatus([u.path], 'naverStatus', e.target.value as any)}
                          className="px-2 py-1 rounded border border-slate-200 bg-white text-[11px] font-semibold"
                        >
                          <option value="unknown">미확인</option>
                          <option value="submitted">제출됨</option>
                          <option value="indexed">색인완료</option>
                          <option value="error">오류</option>
                        </select>
                      </td>
                      <td className="p-3">
                        {u.rec.externalUrlStatus === undefined ? (
                          <span className="text-slate-400">미점검</span>
                        ) : u.rec.externalUrlStatus >= 200 && u.rec.externalUrlStatus < 400 ? (
                          <span className="text-emerald-700 font-bold">HTTP {u.rec.externalUrlStatus}</span>
                        ) : (
                          <span className="text-rose-600 font-bold">오류 ({u.rec.externalUrlStatus || 'Timeout'})</span>
                        )}
                      </td>
                      <td className="p-3 text-slate-500">
                        {u.rec.lastSubmittedAt ? u.rec.lastSubmittedAt.slice(0, 16).replace('T', ' ') : '-'}
                      </td>
                      <td className="p-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleIndexNow([u.path])}
                          className="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-700 font-bold"
                        >
                          제출
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filteredUrls.length > 80 && (
                <p className="p-3 text-center text-xs text-slate-400 border-t border-slate-100">
                  상위 80건 표시 중 (검색 필터로 원하는 URL을 바로 찾을 수 있습니다. 전체 {filteredUrls.length}건)
                </p>
              )}
            </div>
          </div>
        )}

        {/* ==================== 3. ANALYTICS ==================== */}
        {tab === 'analytics' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-black text-slate-900">통계 · 전환 분석</h1>
                <p className="text-sm text-slate-500">방문자 추이, 인기 지역, 앱 다운로드 클릭, 검색어 및 0건 검색어 리포트</p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {STATS_RANGE_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setStatsRange(opt.key)}
                    className={`px-3 py-2 rounded-xl text-xs font-bold transition ${
                      statsRange === opt.key ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {opt.shortLabel}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={downloadCsv}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                >
                  CSV 다운로드 ↓
                </button>
              </div>
            </div>

            {/* LIVE OVERVIEW: Last 30 Minutes */}
            <div className="bg-gradient-to-r from-slate-900 to-sky-950 text-white rounded-2xl p-5 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold text-emerald-300 uppercase tracking-wider">LIVE OVERVIEW · 최근 30분 자체 집계</span>
                  <h2 className="text-lg font-extrabold mt-0.5">
                    최근 30분 방문 {live30m.total}건 감지
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('visits')}
                  className="px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold"
                >
                  개별 유입 출처·AI 로그 보기 →
                </button>
              </div>
              {live30m.pages.length === 0 ? (
                <p className="text-xs text-slate-300">최근 30분 내 신규 페이지 조회가 아직 없습니다.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {live30m.pages.slice(0, 9).map((p, idx) => (
                    <a
                      key={p.path}
                      href={p.path}
                      target="_blank"
                      className="rounded-xl bg-white/10 hover:bg-white/15 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="truncate">
                        <strong className="text-amber-300 mr-1.5">{idx + 1}.</strong>
                        {p.title}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-200 font-bold shrink-0">
                        {p.count}회
                      </span>
                    </a>
                  ))}
                </div>
              )}
            </div>

            {/* Daily Bar Chart */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h2 className="font-bold text-slate-900">
                  {analytics.rangeLabel} 페이지뷰 추이 (총 {analytics.totalViews.toLocaleString('ko-KR')} PV)
                  {analytics.dateRangeText && (
                    <span className="ml-2 text-xs font-normal text-slate-400">{analytics.dateRangeText}</span>
                  )}
                </h2>
                <span className="text-xs text-slate-500">
                  직전 동기간: <strong>{analytics.prevViews.toLocaleString('ko-KR')} PV</strong>
                  {analytics.viewsDiffPct !== null && (
                    <span className={`ml-1.5 font-bold ${analytics.viewsDiff >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                      ({analytics.viewsDiff >= 0 ? '+' : ''}{analytics.viewsDiffPct}%)
                    </span>
                  )}
                </span>
              </div>
              <div className={`h-52 flex items-end gap-1.5 ${analytics.slice.length <= 2 ? 'justify-center' : ''}`}>
                {analytics.slice.map((d) => {
                  const h = Math.max(4, Math.round((d.pageViews / analytics.maxDailyPv) * 100));
                  return (
                    <div
                      key={d.date}
                      className={`${analytics.slice.length <= 2 ? 'w-28' : 'flex-1'} flex flex-col items-center gap-1 group`}
                    >
                      <span className="text-[10px] font-bold text-sky-700">{d.pageViews || ''}</span>
                      <div className="w-full bg-slate-100 rounded-t-lg overflow-hidden flex items-end h-40">
                        <div className="w-full bg-gradient-to-t from-sky-600 to-teal-500 rounded-t-lg" style={{ height: `${h}%` }} />
                      </div>
                      <span className="text-[9px] text-slate-400">{d.date.slice(5)}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* CTA Conversions + Device Split + Section Share + Platform Sources */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Device Ratio (Mobile vs PC) */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
                <h3 className="font-bold text-slate-900 text-sm">기기별 방문 비중 (모바일 vs PC)</h3>
                {analytics.mobileViews + analytics.desktopViews === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center">신규 방문부터 기기 비율이 자동 집계됩니다.</p>
                ) : (
                  (() => {
                    const tot = analytics.mobileViews + analytics.desktopViews;
                    const mPct = Math.round((analytics.mobileViews / tot) * 100);
                    const dPct = 100 - mPct;
                    return (
                      <div className="space-y-2.5 text-xs">
                        <div className="h-3 rounded-full bg-slate-200 overflow-hidden flex">
                          <div className="bg-sky-500 h-full" style={{ width: `${mPct}%` }} />
                          <div className="bg-slate-700 h-full" style={{ width: `${dPct}%` }} />
                        </div>
                        <div className="flex justify-between">
                          <span className="font-bold text-sky-700">📱 모바일 {mPct}% ({analytics.mobileViews}회)</span>
                          <span className="font-bold text-slate-700">💻 PC {dPct}% ({analytics.desktopViews}회)</span>
                        </div>
                      </div>
                    );
                  })()
                )}

                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <h4 className="font-bold text-slate-800 text-xs">핵심 전환(CTA) 이벤트 ({analytics.rangeLabel})</h4>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2 rounded-lg bg-slate-50">
                      <span className="text-[10px] text-slate-500 block">앱 설치 클릭</span>
                      <strong className="text-teal-700">{analytics.totalAppClicks}회</strong>
                    </div>
                    <div className="p-2 rounded-lg bg-slate-50">
                      <span className="text-[10px] text-slate-500 block">가맹점 조회 클릭</span>
                      <strong className="text-sky-700">{analytics.totalMerchantClicks}회</strong>
                    </div>
                    <div className="p-2 rounded-lg bg-slate-50">
                      <span className="text-[10px] text-slate-500 block">캘린더 알람(.ics)</span>
                      <strong className="text-indigo-700">{analytics.totalCalendarDownloads}회</strong>
                    </div>
                    <div className="p-2 rounded-lg bg-slate-50">
                      <span className="text-[10px] text-slate-500 block">공식·지도 외부이동</span>
                      <strong className="text-amber-700">{analytics.totalOfficialClicks}회</strong>
                    </div>
                  </div>
                </div>
              </div>

              {/* Content Section Share */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
                <h3 className="font-bold text-slate-900 text-sm">콘텐츠 섹션별 조회 비중</h3>
                {analytics.topSections.length === 0 ? (
                  <p className="text-xs text-slate-400 py-8 text-center">신규 방문부터 섹션별 비중이 집계됩니다.</p>
                ) : (
                  <div className="space-y-2 text-xs">
                    {analytics.topSections.slice(0, 7).map((sec) => {
                      const maxSec = Math.max(...analytics.topSections.map((s) => s.count), 1);
                      const pct = Math.max(5, Math.round((sec.count / maxSec) * 100));
                      return (
                        <div key={sec.key} className="space-y-1">
                          <div className="flex justify-between">
                            <span className="font-semibold text-slate-700">{sec.label}</span>
                            <strong className="text-slate-900">{sec.count}회</strong>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                            <div className="h-full bg-sky-500 rounded-full" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Platform / Search / AI Sources */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
                <h3 className="font-bold text-slate-900 text-sm">유입 플랫폼 · AI 검색 비중</h3>
                {analytics.topSources.length === 0 ? (
                  <p className="text-xs text-slate-400 py-8 text-center">신규 방문부터 플랫폼별 유입이 집계됩니다.</p>
                ) : (
                  <div className="space-y-2 text-xs">
                    {analytics.topSources.slice(0, 7).map((src) => (
                      <div key={src.key} className="flex items-center justify-between p-2 rounded-lg bg-slate-50">
                        <span className={`px-2 py-0.5 rounded-full font-bold text-[11px] ${src.color}`}>{src.label}</span>
                        <strong className="text-slate-800">{src.count}회</strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Top Regions */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                <h3 className="font-bold text-slate-900 mb-3">인기 지역 상세 페이지 TOP 10</h3>
                {analytics.topRegions.length === 0 ? (
                  <p className="text-xs text-slate-400 py-6 text-center">아직 수집된 조회 데이터가 없습니다.</p>
                ) : (
                  <div className="space-y-2">
                    {analytics.topRegions.map((item, i) => (
                      <div key={item.id} className="flex items-center justify-between text-xs p-2.5 rounded-lg bg-slate-50">
                        <span className="font-semibold text-slate-800">
                          <strong className="text-sky-700 mr-2">{i + 1}.</strong>
                          {item.name}
                        </span>
                        <span className="text-slate-600">
                          조회 <strong>{item.views}</strong> · 가맹점 클릭 <strong>{item.merchantClicks}</strong>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* App Clicks */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                <h3 className="font-bold text-slate-900 mb-3">앱 다운로드 버튼 클릭 전환 TOP</h3>
                {analytics.topApps.length === 0 ? (
                  <p className="text-xs text-slate-400 py-6 text-center">아직 수집된 앱 클릭 데이터가 없습니다.</p>
                ) : (
                  <div className="space-y-2">
                    {analytics.topApps.map((item, i) => (
                      <div key={item.id} className="flex items-center justify-between text-xs p-2.5 rounded-lg bg-slate-50">
                        <span className="font-semibold text-slate-800">
                          <strong className="text-teal-700 mr-2">{i + 1}.</strong>
                          {item.name}
                        </span>
                        <strong className="text-teal-700">{item.clicks} 클릭</strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Search Keywords */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                <h3 className="font-bold text-slate-900 mb-3">사이트 내 인기 검색어</h3>
                {analytics.topSearches.length === 0 ? (
                  <p className="text-xs text-slate-400 py-6 text-center">수집된 검색어가 없습니다.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {analytics.topSearches.map(([kw, cnt]) => (
                      <span key={kw} className="px-3 py-1.5 rounded-full bg-sky-50 text-sky-800 text-xs font-bold">
                        {kw} ({cnt})
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Zero Result Searches */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                <h3 className="font-bold text-slate-900 mb-3">검색 결과 0건 키워드 (콘텐츠 보강 후보)</h3>
                {analytics.topZeroSearches.length === 0 ? (
                  <p className="text-xs text-slate-400 py-6 text-center">결과 없음 검색어가 없습니다.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {analytics.topZeroSearches.map(([kw, cnt]) => (
                      <span key={kw} className="px-3 py-1.5 rounded-full bg-rose-50 text-rose-700 text-xs font-bold">
                        {kw} ({cnt})
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Naver Search Advisor TOP 30 CTR Paste Analyzer */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-extrabold text-base text-slate-900">네이버 서치어드바이저 · 검색 실적 CTR 분석기</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    서치어드바이저에서 복사한 검색어/페이지 목록(<code>항목[탭]클릭[탭]노출</code>)을 붙여넣어 클릭률(CTR)과 TOP 30을 추적합니다.
                  </p>
                </div>
                <a
                  href="https://searchadvisor.naver.com/console/board"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold"
                >
                  서치어드바이저 열기 ↗
                </a>
              </div>

              {data.naverReport && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  <div className="space-y-2">
                    <h3 className="text-xs font-extrabold text-slate-700">
                      저장된 검색어 TOP {data.naverReport.queries.length} (기준일 {data.naverReport.baseDate} · {data.naverReport.rangeDays}일)
                    </h3>
                    {data.naverReport.queries.map((q, i) => {
                      const ctr = q.impressions > 0 ? ((q.clicks / q.impressions) * 100).toFixed(1) : '0.0';
                      const maxClicks = Math.max(...data.naverReport!.queries.map((x) => x.clicks), 1);
                      const pct = Math.max(4, Math.round((q.clicks / maxClicks) * 100));
                      return (
                        <div key={`${q.label}-${i}`} className="text-xs bg-slate-50 rounded-lg p-2.5 space-y-1">
                          <div className="flex justify-between gap-2">
                            <span className="font-bold text-slate-800 truncate">{i + 1}. {q.label}</span>
                            <span className="text-slate-600 shrink-0">
                              클릭 <strong>{q.clicks}</strong> · 노출 {q.impressions} · <strong className="text-emerald-700">CTR {ctr}%</strong>
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                            <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="space-y-2">
                    <h3 className="text-xs font-extrabold text-slate-700">
                      저장된 검색 페이지 TOP {data.naverReport.pages.length}
                    </h3>
                    {data.naverReport.pages.map((p, i) => {
                      const ctr = p.impressions > 0 ? ((p.clicks / p.impressions) * 100).toFixed(1) : '0.0';
                      const maxClicks = Math.max(...data.naverReport!.pages.map((x) => x.clicks), 1);
                      const pct = Math.max(4, Math.round((p.clicks / maxClicks) * 100));
                      return (
                        <div key={`${p.label}-${i}`} className="text-xs bg-slate-50 rounded-lg p-2.5 space-y-1">
                          <div className="flex justify-between gap-2">
                            <span className="font-bold text-slate-800 truncate">{i + 1}. {p.label}</span>
                            <span className="text-slate-600 shrink-0">
                              클릭 <strong>{p.clicks}</strong> · 노출 {p.impressions} · <strong className="text-sky-700">CTR {ctr}%</strong>
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                            <div className="h-full bg-sky-500 rounded-full" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <form onSubmit={handleSaveNaverReport} className="pt-4 border-t border-slate-100 space-y-3 text-xs">
                <div className="flex flex-wrap gap-3">
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">기준일</label>
                    <input
                      type="date"
                      value={naverBaseDate}
                      onChange={(e) => setNaverBaseDate(e.target.value)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">기간(일)</label>
                    <select
                      value={naverRangeDays}
                      onChange={(e) => setNaverRangeDays(Number(e.target.value))}
                      className="px-3 py-1.5 rounded-lg border border-slate-200"
                    >
                      <option value={7}>7일</option>
                      <option value={30}>30일</option>
                      <option value={90}>90일</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">검색어 목록 (검색어, 클릭, 노출 — 탭/쉼표 구분)</label>
                    <textarea
                      rows={4}
                      value={naverQueriesText}
                      onChange={(e) => setNaverQueriesText(e.target.value)}
                      placeholder={'수원페이 가맹점\t25\t120\n동백전 앱 설치\t18\t90'}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">페이지 목록 (페이지 주소, 클릭, 노출 — 탭/쉼표 구분)</label>
                    <textarea
                      rows={4}
                      value={naverPagesText}
                      onChange={(e) => setNaverPagesText(e.target.value)}
                      placeholder={'https://localpay.fairy93.com/gift/busan-main\t45\t620'}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
                    />
                  </div>
                </div>
                <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold">
                  네이버 검색 실적 보고서 저장
                </button>
              </form>
            </div>
          </div>
        )}

        {/* ==================== 4. REGIONS CMS ==================== */}
        {tab === 'regions' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-black text-slate-900">지역사랑상품권 상세 정보 관리</h1>
                <p className="text-sm text-slate-500">할인율, 구매한도, 예산상태, 가맹점 링크, SEO 메타를 개별 또는 일괄 편집합니다.</p>
              </div>
              <button
                type="button"
                onClick={openCreateRegion}
                className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-sm"
              >
                + 새 상품권 추가
              </button>
            </div>

            {/* Filter & Bulk Action Bar */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={regionQuery}
                  onChange={(e) => setRegionQuery(e.target.value)}
                  placeholder="지자체명, 상품권명 검색..."
                  className="flex-1 min-w-[200px] px-3.5 py-2 rounded-xl border border-slate-200 text-xs"
                />
                <select
                  value={regionSido}
                  onChange={(e) => setRegionSido(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
                >
                  <option value="all">시·도 전체</option>
                  {SIDO_LIST.map((s) => (
                    <option key={s.code} value={s.code}>{s.name}</option>
                  ))}
                </select>
                <select
                  value={regionBudget}
                  onChange={(e) => setRegionBudget(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
                >
                  <option value="all">예산상태 전체</option>
                  <option value="active">정상 발행중</option>
                  <option value="low">예산 마감임박</option>
                  <option value="exhausted">당월 예산소진</option>
                </select>
              </div>

              {selectedIds.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 bg-sky-50/70 p-3 rounded-xl">
                  <span className="text-xs font-extrabold text-sky-900">{selectedIds.length}개 선택됨 → 일괄 수정:</span>
                  <input
                    type="number"
                    step="0.5"
                    placeholder="할인율(%)"
                    value={bulkDiscount}
                    onChange={(e) => setBulkDiscount(e.target.value)}
                    className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                  />
                  <input
                    type="number"
                    step="50000"
                    placeholder="월한도(원)"
                    value={bulkLimit}
                    onChange={(e) => setBulkLimit(e.target.value)}
                    className="w-28 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                  />
                  <select
                    value={bulkStatus}
                    onChange={(e) => setBulkStatus(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                  >
                    <option value="">예산상태 변경...</option>
                    <option value="active">정상 발행중</option>
                    <option value="low">예산 마감임박</option>
                    <option value="exhausted">당월 예산소진</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleBulkPatch}
                    className="px-3.5 py-1.5 rounded-lg bg-sky-600 text-white text-xs font-bold"
                  >
                    일괄 적용
                  </button>
                  <button
                    type="button"
                    onClick={handleBulkVerifyMonth}
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                  >
                    이번 달 확인완료 표기
                  </button>
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <th className="p-3 w-10">
                      <input
                        type="checkbox"
                        checked={selectedIds.length > 0 && selectedIds.length === filteredRegions.length}
                        onChange={(e) =>
                          setSelectedIds(e.target.checked ? filteredRegions.map((r) => r.id) : [])
                        }
                      />
                    </th>
                    <th className="p-3">지자체 / 상품권</th>
                    <th className="p-3">혜택 / 한도</th>
                    <th className="p-3">운영 앱</th>
                    <th className="p-3">예산 상태</th>
                    <th className="p-3">수정일</th>
                    <th className="p-3 text-right">관리</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRegions.map((r) => {
                    const app = data.apps.find((a) => a.id === r.appId);
                    const statusMeta = getBudgetStatusMeta(r.benefit.budgetStatus);
                    return (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="p-3">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(r.id)}
                            onChange={(e) =>
                              setSelectedIds((prev) =>
                                e.target.checked ? [...prev, r.id] : prev.filter((x) => x !== r.id)
                              )
                            }
                          />
                        </td>
                        <td className="p-3">
                          <strong className="text-slate-900 block">{r.name}</strong>
                          <span className="text-slate-500">
                            {r.sidoShort} {r.sigungu}
                            {r.isHidden && <span className="ml-1 text-rose-600 font-bold">(숨김)</span>}
                          </span>
                        </td>
                        <td className="p-3">
                          <strong className="text-sky-700">{r.benefit.discountRate}%</strong> ({r.benefit.benefitType}) · 월{' '}
                          {formatManwon(r.benefit.monthlyLimit)}
                        </td>
                        <td className="p-3 text-slate-600">{app?.shortName || r.appId}</td>
                        <td className="p-3">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border ${statusMeta.className}`}>
                            {statusMeta.label}
                          </span>
                        </td>
                        <td className="p-3 text-slate-400">{r.updatedAt}</td>
                        <td className="p-3 text-right space-x-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setEditingRegion(JSON.parse(JSON.stringify(r)))}
                            className="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-bold"
                          >
                            편집
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteRegion(r.id, r.name)}
                            className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-600 font-bold"
                          >
                            삭제
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ==================== 5. APP MASTER CMS ==================== */}
        {tab === 'apps' && (
          <div className="space-y-5">
            <div>
              <h1 className="text-2xl font-black text-slate-900">앱 마스터 관리 ({data.apps.length}종)</h1>
              <p className="text-sm text-slate-500">
                앱의 다운로드 링크나 설치 가이드를 1회 수정하면 해당 앱을 사용하는 모든 지자체 상세 페이지에 자동 반영됩니다.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {data.apps.map((app) => {
                const count = data.regions.filter((r) => r.appId === app.id).length;
                return (
                  <div key={app.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-700 text-xs font-bold">
                          연동 지자체 {count}곳
                        </span>
                        <span className="text-[11px] text-slate-400">{app.id}</span>
                      </div>
                      <h3 className="font-extrabold text-base text-slate-900">{app.name}</h3>
                      <p className="text-xs text-slate-500 mt-1">{app.provider}</p>
                      <p className="text-xs text-slate-600 mt-2 line-clamp-2">{app.description}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditingApp(JSON.parse(JSON.stringify(app)))}
                      className="w-full py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
                    >
                      링크 · 설치 가이드 편집
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ==================== 6. REPORTS & SETTINGS ==================== */}
        {tab === 'settings' && (
          <div className="space-y-6">
            <h1 className="text-2xl font-black text-slate-900">제보함 및 사이트 전역 설정</h1>

            {/* Reports List */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
              <h2 className="font-bold text-slate-900">사용자 정보 수정 제보함 ({data.reports.length})</h2>
              {data.reports.length === 0 ? (
                <p className="text-xs text-slate-400 py-4">접수된 제보가 없습니다.</p>
              ) : (
                <div className="space-y-2">
                  {data.reports.map((r) => (
                    <div key={r.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                      <div>
                        <span className="font-bold text-slate-900">{r.regionName}</span>
                        <span className="ml-2 px-2 py-0.5 rounded bg-slate-200 text-slate-700 font-semibold">{r.reportType}</span>
                        <span className={`ml-2 px-2 py-0.5 rounded font-bold ${r.status === 'pending' ? 'bg-amber-100 text-amber-800' : r.status === 'approved' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-500'}`}>
                          {r.status}
                        </span>
                        <p className="text-slate-600 mt-1">{r.message}</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">{r.createdAt.slice(0, 16).replace('T', ' ')}</p>
                      </div>
                      {r.status === 'pending' && (
                        <div className="flex gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleReportAction(r.id, 'approved', true)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold"
                          >
                            승인·자동반영
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReportAction(r.id, 'rejected', false)}
                            className="px-3 py-1.5 rounded-lg bg-slate-200 text-slate-700 font-bold"
                          >
                            반려
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Site Settings Form */}
            <form onSubmit={handleSaveSettings} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
              <h2 className="font-bold text-slate-900">사이트 브랜드 · SEO · 연동 API 설정</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">사이트명 (브랜드명)</label>
                  <input
                    type="text"
                    value={settingsDraft.siteName}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, siteName: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">대표 도메인 URL (Sitemap·IndexNow 기준)</label>
                  <input
                    type="url"
                    value={settingsDraft.siteUrl}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, siteUrl: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">사이트 한줄 설명 (Meta Description)</label>
                  <input
                    type="text"
                    value={settingsDraft.tagline}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, tagline: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>
                <div className="md:col-span-2 flex items-center gap-3">
                  <input
                    id="annActive"
                    type="checkbox"
                    checked={settingsDraft.announcementActive}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, announcementActive: e.target.checked })}
                  />
                  <label htmlFor="annActive" className="font-bold text-slate-700">상단 공지 배너 표시</label>
                  <input
                    type="text"
                    value={settingsDraft.announcementBanner}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, announcementBanner: e.target.value })}
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Google Search Console 인증 코드</label>
                  <input
                    type="text"
                    value={settingsDraft.googleVerification}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, googleVerification: e.target.value })}
                    placeholder="google-site-verification content 값"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">네이버 서치어드바이저 인증 코드</label>
                  <input
                    type="text"
                    value={settingsDraft.naverVerification}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, naverVerification: e.target.value })}
                    placeholder="naver-site-verification content 값"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">GA4 측정 ID</label>
                  <input
                    type="text"
                    value={settingsDraft.ga4Id}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, ga4Id: e.target.value })}
                    placeholder="G-XXXXXXXXXX"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">네이버 애널리틱스 발급 ID (wcslog)</label>
                  <input
                    type="text"
                    value={settingsDraft.naverAnalyticsId || ''}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, naverAnalyticsId: e.target.value })}
                    placeholder="s_xxxxxxxxxxxx 또는 15자리 발급 ID"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Google AdSense 클라이언트 ID</label>
                  <input
                    type="text"
                    value={settingsDraft.adsenseId}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, adsenseId: e.target.value })}
                    placeholder="ca-pub-XXXXXXXXXXXXXXXX"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">IndexNow 키 (자동 검증 파일: /{settingsDraft.indexNowKey}.txt)</label>
                  <input
                    type="text"
                    value={settingsDraft.indexNowKey}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, indexNowKey: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">공공데이터포털(한국조폐공사 가맹점) API 키 (선택)</label>
                  <input
                    type="text"
                    value={settingsDraft.publicDataApiKey}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, publicDataApiKey: e.target.value })}
                    placeholder="추후 가맹점 API 연동용"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>
              </div>
              <button type="submit" className="px-6 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-bold">
                사이트 설정 저장
              </button>
            </form>

            {/* Password Change */}
            <form onSubmit={handleChangePassword} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
              <h2 className="font-bold text-slate-900">관리자 계정 비밀번호 변경 (KV 저장)</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">관리자 아이디</label>
                  <input
                    type="text"
                    value={pwForm.username}
                    onChange={(e) => setPwForm({ ...pwForm, username: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">새 비밀번호 (6자 이상)</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={pwForm.newPassword}
                    onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>
              </div>
              <button type="submit" className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold">
                비밀번호 변경
              </button>
            </form>
          </div>
        )}
      </main>

      {/* ==================== REGION EDIT MODAL ==================== */}
      {editingRegion && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveRegion}
            className="bg-white rounded-3xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-black text-slate-900">
                {editingRegion.name || '새 상품권'} 상세 편집
              </h2>
              <button type="button" onClick={() => setEditingRegion(null)} className="text-slate-400 hover:text-slate-700 font-bold">
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-600 mb-1">슬러그 ID (URL: /gift/{editingRegion.id})</label>
                <input
                  type="text"
                  required
                  value={editingRegion.id}
                  onChange={(e) => setEditingRegion({ ...editingRegion, id: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">시·도</label>
                <select
                  value={editingRegion.sidoCode}
                  onChange={(e) => {
                    const s = SIDO_LIST.find((x) => x.code === e.target.value);
                    if (s) {
                      setEditingRegion({
                        ...editingRegion,
                        sidoCode: s.code,
                        sidoName: s.name,
                        sidoShort: s.short,
                      });
                    }
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                >
                  {SIDO_LIST.map((s) => (
                    <option key={s.code} value={s.code}>{s.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">기초자치단체명</label>
                <input
                  type="text"
                  required
                  value={editingRegion.sigungu}
                  onChange={(e) => setEditingRegion({ ...editingRegion, sigungu: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">상품권 공식 명칭</label>
                <input
                  type="text"
                  required
                  value={editingRegion.name}
                  onChange={(e) => setEditingRegion({ ...editingRegion, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">전용 운영 앱</label>
                <select
                  value={editingRegion.appId}
                  onChange={(e) => setEditingRegion({ ...editingRegion, appId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                >
                  {data.apps.map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">공식 안내 URL</label>
                <input
                  type="url"
                  value={editingRegion.officialUrl}
                  onChange={(e) => setEditingRegion({ ...editingRegion, officialUrl: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">평시 할인율 (%)</label>
                <input
                  type="number"
                  step="0.5"
                  value={editingRegion.benefit.discountRate}
                  onChange={(e) =>
                    setEditingRegion({
                      ...editingRegion,
                      benefit: { ...editingRegion.benefit, discountRate: Number(e.target.value) },
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">특별/명절 최대 할인율 (%)</label>
                <input
                  type="number"
                  step="0.5"
                  value={editingRegion.benefit.specialDiscountRate}
                  onChange={(e) =>
                    setEditingRegion({
                      ...editingRegion,
                      benefit: { ...editingRegion.benefit, specialDiscountRate: Number(e.target.value) },
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">월 구매한도 (원)</label>
                <input
                  type="number"
                  step="50000"
                  value={editingRegion.benefit.monthlyLimit}
                  onChange={(e) =>
                    setEditingRegion({
                      ...editingRegion,
                      benefit: { ...editingRegion.benefit, monthlyLimit: Number(e.target.value) },
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">예산 상태</label>
                <select
                  value={editingRegion.benefit.budgetStatus}
                  onChange={(e) =>
                    setEditingRegion({
                      ...editingRegion,
                      benefit: { ...editingRegion.benefit, budgetStatus: e.target.value as any },
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                >
                  <option value="active">정상 발행중</option>
                  <option value="low">예산 마감임박</option>
                  <option value="exhausted">당월 예산소진</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-600 mb-1">발행 일정</label>
                <input
                  type="text"
                  value={editingRegion.benefit.issueSchedule}
                  onChange={(e) =>
                    setEditingRegion({
                      ...editingRegion,
                      benefit: { ...editingRegion.benefit, issueSchedule: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-600 mb-1">공식 가맹점 조회 URL</label>
                <input
                  type="url"
                  value={editingRegion.merchants.merchantSearchUrl}
                  onChange={(e) =>
                    setEditingRegion({
                      ...editingRegion,
                      merchants: { ...editingRegion.merchants, merchantSearchUrl: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-600 mb-1">SEO Meta Title</label>
                <input
                  type="text"
                  value={editingRegion.seo.metaTitle}
                  onChange={(e) =>
                    setEditingRegion({
                      ...editingRegion,
                      seo: { ...editingRegion.seo, metaTitle: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-600 mb-1">SEO Meta Description</label>
                <textarea
                  rows={2}
                  value={editingRegion.seo.metaDescription}
                  onChange={(e) =>
                    setEditingRegion({
                      ...editingRegion,
                      seo: { ...editingRegion.seo, metaDescription: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
              <div className="sm:col-span-2 flex flex-wrap gap-4 pt-2">
                <label className="inline-flex items-center gap-1.5 font-semibold">
                  <input
                    type="checkbox"
                    checked={editingRegion.benefit.isTravelHotspot}
                    onChange={(e) =>
                      setEditingRegion({
                        ...editingRegion,
                        benefit: { ...editingRegion.benefit, isTravelHotspot: e.target.checked },
                      })
                    }
                  />
                  여행지 추천
                </label>
                <label className="inline-flex items-center gap-1.5 font-semibold">
                  <input
                    type="checkbox"
                    checked={editingRegion.benefit.populationDeclineBonus}
                    onChange={(e) =>
                      setEditingRegion({
                        ...editingRegion,
                        benefit: { ...editingRegion.benefit, populationDeclineBonus: e.target.checked },
                      })
                    }
                  />
                  인구감소 우대
                </label>
                <label className="inline-flex items-center gap-1.5 font-semibold text-rose-700">
                  <input
                    type="checkbox"
                    checked={Boolean(editingRegion.seo.noindex)}
                    onChange={(e) =>
                      setEditingRegion({
                        ...editingRegion,
                        seo: { ...editingRegion.seo, noindex: e.target.checked },
                      })
                    }
                  />
                  검색 색인 제외 (noindex)
                </label>
                <label className="inline-flex items-center gap-1.5 font-semibold text-rose-700">
                  <input
                    type="checkbox"
                    checked={Boolean(editingRegion.isHidden)}
                    onChange={(e) => setEditingRegion({ ...editingRegion, isHidden: e.target.checked })}
                  />
                  사이트 비공개 숨김
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditingRegion(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
              >
                취소
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold"
              >
                변경사항 저장
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ==================== APP EDIT MODAL ==================== */}
      {editingApp && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveApp}
            className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-black text-slate-900">{editingApp.name} 앱 마스터 편집</h2>
              <button type="button" onClick={() => setEditingApp(null)} className="text-slate-400 font-bold">✕</button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-600 mb-1">앱 공식명</label>
                <input
                  type="text"
                  value={editingApp.name}
                  onChange={(e) => setEditingApp({ ...editingApp, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">운영기관</label>
                <input
                  type="text"
                  value={editingApp.provider}
                  onChange={(e) => setEditingApp({ ...editingApp, provider: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-600 mb-1">Google Play 다운로드 URL</label>
                <input
                  type="url"
                  value={editingApp.androidUrl}
                  onChange={(e) => setEditingApp({ ...editingApp, androidUrl: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-600 mb-1">Apple App Store 다운로드 URL</label>
                <input
                  type="url"
                  value={editingApp.iosUrl}
                  onChange={(e) => setEditingApp({ ...editingApp, iosUrl: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-600 mb-1">앱 설명</label>
                <textarea
                  rows={2}
                  value={editingApp.description}
                  onChange={(e) => setEditingApp({ ...editingApp, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-600 mb-1">가맹점 찾기 가이드 문구</label>
                <input
                  type="text"
                  value={editingApp.merchantSearchGuide}
                  onChange={(e) => setEditingApp({ ...editingApp, merchantSearchGuide: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button type="button" onClick={() => setEditingApp(null)} className="px-4 py-2 rounded-xl bg-slate-100 font-bold">
                취소
              </button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-sky-600 text-white font-bold">
                앱 정보 저장
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
