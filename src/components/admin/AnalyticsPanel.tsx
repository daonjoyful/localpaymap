import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  DailyStats,
  Ga4AnalyticsResponse,
  NaverSearchReport,
  NaverSearchRow,
  SiteSettings,
  StatsPeriod,
  VisitSource,
} from '../../lib/types';

export interface LocalAnalyticsAgg {
  slice: DailyStats[];
  rangeLabel: string;
  dateRangeText: string;
  prevViews: number;
  viewsDiff: number;
  viewsDiffPct: number | null;
  maxDailyPv: number;
  totalViews: number;
  totalAppClicks: number;
  totalMerchantClicks: number;
  totalCalc: number;
  totalCompare: number;
  totalCalendarDownloads: number;
  totalOfficialClicks: number;
  mobileViews: number;
  desktopViews: number;
  topSections: Array<{ key: string; label: string; count: number }>;
  topSources: Array<{ key: VisitSource; label: string; color: string; count: number }>;
  topRegions: Array<{ id: string; name: string; views: number; merchantClicks: number }>;
  topApps: Array<{ id: string; name: string; clicks: number }>;
  topSearches: Array<[string, number]>;
  topZeroSearches: Array<[string, number]>;
}

interface Props {
  period: StatsPeriod;
  onChangePeriod: (next: StatsPeriod) => void;
  analytics: LocalAnalyticsAgg;
  live30m: { total: number; pages: Array<{ path: string; title: string; count: number }> };
  settings: SiteSettings;
  naverReport: NaverSearchReport | null;
  onOpenVisitsTab: (sourceFilter?: string) => void;
  onRefreshOverview: () => Promise<void>;
  onNotify: (msg: string, type?: 'ok' | 'err') => void;
}

const PERIOD_OPTIONS: Array<{ value: StatsPeriod; label: string }> = [
  { value: 'today', label: '당일' },
  { value: 'yesterday', label: '전일' },
  { value: '7d', label: '최근 7일' },
  { value: '14d', label: '최근 14일' },
  { value: '30d', label: '최근 30일' },
  { value: '60d', label: '최근 60일' },
  { value: '90d', label: '최근 90일' },
];

const GA4_EVENT_LABELS: Array<{ key: string; label: string }> = [
  { key: 'region_view', label: '지역 상세 조회' },
  { key: 'app_click', label: '앱 설치 클릭' },
  { key: 'merchant_click', label: '가맹점 조회 클릭' },
  { key: 'calculator', label: '절약 계산기' },
  { key: 'compare', label: '혜택 비교기' },
  { key: 'calendar_download', label: '캘린더 알람(.ics)' },
  { key: 'official_click', label: '공식·지도 이동' },
  { key: 'search', label: '지역·상품권 검색' },
];

const PLATFORM_STYLE: Record<string, string> = {
  naver: 'border-emerald-200 bg-emerald-50/70 text-emerald-900',
  google: 'border-sky-200 bg-sky-50/70 text-sky-900',
  daum: 'border-amber-200 bg-amber-50/70 text-amber-900',
  bing: 'border-cyan-200 bg-cyan-50/70 text-cyan-900',
  other: 'border-violet-200 bg-violet-50/70 text-violet-900',
  direct: 'border-slate-200 bg-slate-50 text-slate-900',
};

function fmtDuration(sec = 0): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  return m > 0 ? `${m}분 ${s % 60}초` : `${s}초`;
}

function fmtKstTime(iso?: string): string {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat('ko-KR', {
      timeZone: 'Asia/Seoul',
      dateStyle: 'short',
      timeStyle: 'medium',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function parseNaverTable(raw: string, hasUrl = false): NaverSearchRow[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 30)
    .map((line) => {
      const cols = line.includes('\t') ? line.split('\t') : line.split(',');
      const label = (cols[0] || '').trim();
      const clicks = Number((cols[1] || '0').replace(/[^0-9]/g, '')) || 0;
      const impressions = Number((cols[2] || '0').replace(/[^0-9]/g, '')) || 0;
      return {
        label,
        url: hasUrl && label.startsWith('http') ? label : undefined,
        clicks,
        impressions,
      };
    })
    .filter((r) => r.label && !(r.clicks === 0 && r.impressions === 0 && /검색어|페이지|클릭/.test(r.label)))
    .sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions);
}

export default function AnalyticsPanel({
  period,
  onChangePeriod,
  analytics,
  live30m,
  settings,
  naverReport,
  onOpenVisitsTab,
  onRefreshOverview,
  onNotify,
}: Props) {
  const [gaData, setGaData] = useState<Ga4AnalyticsResponse | null>(null);
  const [gaLoading, setGaLoading] = useState(false);
  const [liveLoading, setLiveLoading] = useState(false);
  const [autoRefreshLive, setAutoRefreshLive] = useState(true);
  const [liveSearch, setLiveSearch] = useState('');
  const [pageSearch, setPageSearch] = useState('');

  // GA4 API quick setup panel
  const [showGaConfig, setShowGaConfig] = useState(false);
  const [gaMeasurementDraft, setGaMeasurementDraft] = useState(settings.ga4Id || '');
  const [gaPropertyDraft, setGaPropertyDraft] = useState(settings.ga4PropertyId || '');
  const [gaSaDraft, setGaSaDraft] = useState('');
  const [savingGaConfig, setSavingGaConfig] = useState(false);

  // Naver Search Advisor paste analyzer
  const [naverBaseDate, setNaverBaseDate] = useState(naverReport?.baseDate || new Date().toISOString().slice(0, 10));
  const [naverRangeDays, setNaverRangeDays] = useState(naverReport?.rangeDays || 30);
  const [naverQueriesText, setNaverQueriesText] = useState('');
  const [naverPagesText, setNaverPagesText] = useState('');
  const [savingNaver, setSavingNaver] = useState(false);

  useEffect(() => {
    setGaMeasurementDraft(settings.ga4Id || '');
    setGaPropertyDraft(settings.ga4PropertyId || '');
  }, [settings.ga4Id, settings.ga4PropertyId]);

  const loadGaFull = useCallback(async (targetPeriod: StatsPeriod) => {
    setGaLoading(true);
    try {
      const res = await fetch(`/api/admin/analytics?period=${encodeURIComponent(targetPeriod)}`);
      const json = (await res.json()) as Ga4AnalyticsResponse;
      setGaData(json);
    } catch (err) {
      setGaData({
        configured: false,
        error: err instanceof Error ? err.message : 'GA4 조회 실패',
      });
    } finally {
      setGaLoading(false);
    }
  }, []);

  const loadGaLive = useCallback(async () => {
    setLiveLoading(true);
    try {
      if (gaData?.configured) {
        const res = await fetch('/api/admin/analytics?mode=live');
        const json = (await res.json()) as Ga4AnalyticsResponse;
        setGaData((prev) =>
          prev && prev.configured
            ? {
                ...prev,
                activeUsers30m: json.activeUsers30m ?? prev.activeUsers30m,
                topScreens: json.topScreens ?? prev.topScreens,
                checkedAt: json.checkedAt ?? prev.checkedAt,
                error: json.error,
              }
            : json
        );
      } else {
        await onRefreshOverview();
      }
    } catch {
      // ignore live polling error
    } finally {
      setLiveLoading(false);
    }
  }, [gaData?.configured, onRefreshOverview]);

  useEffect(() => {
    loadGaFull(period);
  }, [period, loadGaFull]);

  useEffect(() => {
    if (!autoRefreshLive || !gaData?.configured) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) {
        loadGaLive();
      }
    }, 30000);
    return () => window.clearInterval(timer);
  }, [autoRefreshLive, gaData?.configured, loadGaLive]);

  const handleSaveGaConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingGaConfig(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          settings: {
            ...settings,
            ga4Id: gaMeasurementDraft.trim(),
            ga4PropertyId: gaPropertyDraft.trim(),
            ...(gaSaDraft.trim() ? { ga4ServiceAccountJson: gaSaDraft.trim() } : {}),
          },
        }),
      });
      if (!res.ok) {
        onNotify('GA4 설정 저장에 실패했습니다.', 'err');
        return;
      }
      setGaSaDraft('');
      setShowGaConfig(false);
      onNotify('GA4 API 연결 설정이 저장되었습니다.');
      await onRefreshOverview();
      await loadGaFull(period);
    } finally {
      setSavingGaConfig(false);
    }
  };

  const handleSaveNaver = async (e: React.FormEvent) => {
    e.preventDefault();
    const queries = naverQueriesText.trim() ? parseNaverTable(naverQueriesText, false) : naverReport?.queries || [];
    const pages = naverPagesText.trim() ? parseNaverTable(naverPagesText, true) : naverReport?.pages || [];
    if (queries.length === 0 && pages.length === 0) {
      onNotify('검색어 또는 페이지 목록을 붙여넣어 주세요.', 'err');
      return;
    }
    setSavingNaver(true);
    try {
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
        onNotify('네이버 서치어드바이저 검색 실적이 저장되었습니다.');
        setNaverQueriesText('');
        setNaverPagesText('');
        await onRefreshOverview();
      } else {
        onNotify('보고서 저장 실패', 'err');
      }
    } finally {
      setSavingNaver(false);
    }
  };

  const filteredLiveScreens = useMemo(() => {
    const q = liveSearch.trim().toLowerCase();
    if (gaData?.configured && !gaData.error) {
      const list = gaData.topScreens || [];
      return q ? list.filter((s) => s.title.toLowerCase().includes(q)) : list;
    }
    const localList = live30m.pages.map((p) => ({ title: `${p.title} (${p.path})`, users: p.count, views: p.count, path: p.path }));
    return q ? localList.filter((s) => s.title.toLowerCase().includes(q)) : localList;
  }, [gaData, live30m.pages, liveSearch]);

  const filteredTopPages = useMemo(() => {
    const list = gaData?.topPages || [];
    const q = pageSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter((p) => p.title.toLowerCase().includes(q) || p.path.toLowerCase().includes(q));
  }, [gaData?.topPages, pageSearch]);

  const deltaBadge = useMemo(() => {
    if (gaData?.configured && !gaData.error) {
      const cur = gaData.totalViews || 0;
      const prev = gaData.previousViews || 0;
      if (!prev) {
        return {
          text: cur > 0 ? '직전 동일 기간 대비 신규 유입 시작' : '직전 동일 기간 대비 0회',
          negative: false,
        };
      }
      const pct = ((cur - prev) / prev) * 100;
      return {
        text: `직전 동일 기간 대비 ${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`,
        negative: pct < 0,
      };
    }
    if (analytics.viewsDiffPct !== null) {
      return {
        text: `직전 동일 기간 대비 ${analytics.viewsDiff >= 0 ? '+' : ''}${analytics.viewsDiffPct}%`,
        negative: analytics.viewsDiff < 0,
      };
    }
    return null;
  }, [gaData, analytics.viewsDiff, analytics.viewsDiffPct]);

  const platformCards = useMemo(() => {
    const useGa = Boolean(gaData?.configured && !gaData.error && gaData.platforms && gaData.platforms.length > 0);
    if (useGa) {
      const list = gaData!.platforms!;
      const total = list.reduce((acc, p) => acc + p.sessions, 0);
      return {
        mode: 'GA4 세션' as const,
        total,
        items: list.map((p) => ({
          key: p.key,
          label: p.label,
          count: p.sessions,
          pct: total > 0 ? ((p.sessions / total) * 100).toFixed(1) : '0.0',
          filterKey: p.key === 'naver' ? 'naver-search' : p.key,
          sub: '',
        })),
      };
    }

    const srcMap = new Map<string, number>();
    for (const s of analytics.topSources) {
      srcMap.set(s.key, s.count);
    }
    const naverSearch = srcMap.get('naver-search') || 0;
    const naverOther = srcMap.get('naver-other') || 0;
    const naver = naverSearch + naverOther;
    const google = srcMap.get('google') || 0;
    const daum = srcMap.get('daum') || 0;
    const bing = srcMap.get('bing') || 0;
    const ai =
      (srcMap.get('chatgpt') || 0) +
      (srcMap.get('gemini') || 0) +
      (srcMap.get('claude') || 0) +
      (srcMap.get('perplexity') || 0);
    const other = (srcMap.get('other') || 0) + (srcMap.get('nate') || 0) + ai;
    const direct = srcMap.get('direct') || 0;

    const raw = [
      { key: 'naver', label: '네이버', count: naver, filterKey: 'naver-search', sub: naverSearch > 0 ? `검색 ${naverSearch}` : '' },
      { key: 'google', label: '구글', count: google, filterKey: 'google', sub: '' },
      { key: 'daum', label: '다음·카카오', count: daum, filterKey: 'daum', sub: '' },
      { key: 'bing', label: '빙 (Bing)', count: bing, filterKey: 'bing', sub: '' },
      { key: 'other', label: '기타·SNS·AI', count: other, filterKey: ai > 0 ? 'chatgpt' : 'other', sub: ai > 0 ? `AI ${ai}` : '' },
      { key: 'direct', label: '직접 방문', count: direct, filterKey: 'direct', sub: '' },
    ];
    const total = raw.reduce((acc, r) => acc + r.count, 0);
    return {
      mode: '자체 집계' as const,
      total,
      items: raw.map((r) => ({
        ...r,
        pct: total > 0 ? ((r.count / total) * 100).toFixed(1) : '0.0',
      })),
    };
  }, [gaData, analytics.topSources]);

  const maxGaPv = Math.max(1, ...(gaData?.daily || []).map((d) => d.views));

  const exportCsv = () => {
    const useGa = Boolean(gaData?.configured && gaData.daily && gaData.daily.length > 0);
    const header = useGa
      ? '날짜,GA4조회수,GA4활성사용자,GA4세션'
      : '날짜,페이지뷰(PV),앱클릭,가맹점클릭,계산기사용,비교기사용,캘린더알람,공식이동';
    const rows = useGa
      ? (gaData?.daily || []).map((d) => `${d.date},${d.views},${d.users},${d.sessions}`)
      : analytics.slice.map((d) => {
          const apps = Object.values(d.appClicks || {}).reduce((a, b) => a + b, 0);
          const merchants = Object.values(d.merchantClicks || {}).reduce((a, b) => a + b, 0);
          return `${d.date},${d.pageViews},${apps},${merchants},${d.calculatorUses},${d.compareUses},${d.calendarDownloads || 0},${d.officialClicks || 0}`;
        });
    const blob = new Blob(['\uFEFF' + [header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `로컬페이맵_통계_${analytics.rangeLabel}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Top Info Banner + GA4 API Setup Toggle */}
      <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-4 text-xs text-slate-700 leading-relaxed flex flex-wrap items-center justify-between gap-3">
        <div>
          <strong className="text-sky-900">통합 통계 모드 (GA4 Data API + 네이버 서치어드바이저 + 자체 KV):</strong>{' '}
          GA4 API를 연결하면 <strong>최근 30분 실시간 활성 사용자 · 참여율 · 체류시간 · 방문 도시 · 검색 유입</strong>을 한 화면에서 조회하고,
          미연결 시에도 자체 KV 기반 <strong>당일 · 전일 · 기간별</strong> 통계가 즉시 표시됩니다.
        </div>
        <button
          type="button"
          onClick={() => setShowGaConfig((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-sky-300 bg-white px-3.5 py-2 text-xs font-bold text-sky-900 hover:bg-sky-100 shrink-0"
        >
          ⚙ GA4 API 연결 설정 {gaData?.configured ? '(연결됨 ✓)' : '(미연결)'}
        </button>
      </div>

      {/* Collapsible GA4 API Quick Setup Panel */}
      {showGaConfig && (
        <form onSubmit={handleSaveGaConfig} className="rounded-2xl border border-indigo-200 bg-white p-5 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">GA4 실시간(최근 30분) &amp; 기간별 통계 API 연결</h3>
              <p className="text-xs text-slate-500">
                Cloudflare Pages 환경변수(<code>GA4_PROPERTY_ID</code>, <code>GA4_SERVICE_ACCOUNT_JSON</code>) 또는 아래 입력란(KV 안전 저장) 중 편한 방식으로 연결하세요.
              </p>
            </div>
            {settings.ga4ServiceAccountConfigured && (
              <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                서비스 계정 JSON 저장됨 ✓
              </span>
            )}
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                GA4 측정 ID (방문자 추적 태그 · G-XXXXXXXXXX)
              </label>
              <input
                type="text"
                value={gaMeasurementDraft}
                onChange={(e) => setGaMeasurementDraft(e.target.value)}
                placeholder="G-XXXXXXXXXX"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                GA4 속성 ID (숫자 · GA4 관리 → 속성 세부정보)
              </label>
              <input
                type="text"
                value={gaPropertyDraft}
                onChange={(e) => setGaPropertyDraft(e.target.value)}
                placeholder="예: 481234567"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              Google 서비스 계정 JSON (뷰어 권한 부여된 키 · 비워두면 기존 값 유지, 삭제 시 <code>__CLEAR__</code> 입력)
            </label>
            <textarea
              rows={4}
              value={gaSaDraft}
              onChange={(e) => setGaSaDraft(e.target.value)}
              placeholder='{"type":"service_account","client_email":"...","private_key":"-----BEGIN PRIVATE KEY-----\n..."}'
              className="w-full rounded-xl border border-slate-300 bg-slate-50 p-2.5 text-xs font-mono"
            />
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowGaConfig(false)}
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
            >
              닫기
            </button>
            <button
              type="submit"
              disabled={savingGaConfig}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {savingGaConfig ? '저장 및 연동 확인 중...' : 'GA4 연결 저장'}
            </button>
          </div>
        </form>
      )}

      {/* 1. Realtime Panel (Last 30 Minutes + 30s Auto Refresh + Search Filter) */}
      <section className="rounded-2xl border border-emerald-200 bg-white p-5 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-3 w-3 rounded-full bg-emerald-500 animate-pulse" />
            <div>
              <h2 className="text-base font-extrabold text-slate-900">실시간 접속 현황 (최근 30분)</h2>
              <p className="text-xs text-slate-500">
                {gaData?.configured
                  ? gaData.error
                    ? gaData.error
                    : `${fmtKstTime(gaData.checkedAt)} 기준 (한국 시간) · GA4 속성 ${gaData.propertyId}`
                  : '현재 자체 실시간 집계 표시 중 · 상단 [GA4 API 연결 설정]으로 GA4 Realtime 연동 가능'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={autoRefreshLive}
                onChange={(e) => setAutoRefreshLive(e.target.checked)}
                className="h-3.5 w-3.5 accent-emerald-600"
              />
              30초 자동 갱신
            </label>
            <button
              type="button"
              disabled={liveLoading}
              onClick={loadGaLive}
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
            >
              {liveLoading ? '갱신 중...' : '최근 30분 지금 갱신 ↻'}
            </button>
            <button
              type="button"
              onClick={() => onOpenVisitsTab()}
              className="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
            >
              유입 출처·AI 로그 →
            </button>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-[220px_1fr]">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 flex flex-col justify-center">
            <span className="text-xs font-bold text-emerald-800">
              {gaData?.configured && !gaData.error ? '최근 30분 활성 사용자' : '최근 30분 자체 감지 조회'}
            </span>
            <p className="mt-2 text-3xl font-black text-emerald-900 tabular-nums">
              {gaData?.configured && !gaData.error
                ? `${(gaData.activeUsers30m || 0).toLocaleString()}명`
                : `${live30m.total.toLocaleString()}건`}
            </p>
            <span className="mt-1 text-[11px] text-emerald-700">
              {gaData?.configured && !gaData.error ? 'GA4 Realtime API' : '자체 KV 최근 30분 집계'}
            </span>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-slate-800">
                실시간 조회 중인 페이지 TOP 15 (최근 30분)
              </span>
              <input
                type="search"
                value={liveSearch}
                onChange={(e) => setLiveSearch(e.target.value)}
                placeholder="최근 30분 페이지·지역 검색..."
                className="w-full sm:w-64 rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs focus:border-emerald-500 focus:outline-none"
              />
            </div>

            {filteredLiveScreens.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">
                {liveSearch.trim()
                  ? `'${liveSearch}'와 일치하는 최근 30분 활성 페이지가 없습니다.`
                  : '최근 30분 내 신규 페이지 조회가 아직 없습니다.'}
              </p>
            ) : (
              <ul className="space-y-1.5 max-h-44 overflow-y-auto">
                {filteredLiveScreens.map((s, idx) => (
                  <li
                    key={`${s.title}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-lg bg-white border border-slate-200/80 px-3 py-1.5 text-xs"
                  >
                    <span className="font-bold text-slate-800 truncate">{s.title}</span>
                    <span className="shrink-0 font-bold text-emerald-700 tabular-nums">
                      {gaData?.configured && !gaData.error
                        ? `${s.users.toLocaleString()}명 · ${s.views.toLocaleString()}회`
                        : `${s.views.toLocaleString()}회`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* 2. Period Toolbar (당일 · 전일 · 최근 7일 · 14일 · 30일 · 60일 · 90일) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-extrabold text-slate-900">
              기간별 방문 통계 ({analytics.rangeLabel})
            </h2>
            {analytics.dateRangeText && (
              <span className="text-xs font-mono text-slate-400">({analytics.dateRangeText})</span>
            )}
            {deltaBadge && (
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  deltaBadge.negative ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                {deltaBadge.text}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={gaLoading}
              onClick={async () => {
                await Promise.all([loadGaFull(period), onRefreshOverview()]);
              }}
              className="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {gaLoading ? '조회 중...' : '조회 ↻'}
            </button>
            <button
              type="button"
              onClick={exportCsv}
              className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
            >
              CSV 내보내기 ↓
            </button>
            <a
              href="https://analytics.google.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              GA4 ↗
            </a>
            <a
              href="https://search.google.com/search-console"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              GSC ↗
            </a>
            <a
              href="https://analytics.naver.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-xl border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
            >
              네이버 애널리틱스 ↗
            </a>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1.5">
          {PERIOD_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => onChangePeriod(opt.value)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                period === opt.value
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-white hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* 2.5 Always-visible Search Engine / Platform 6-Card Grid (GA4 or Local KV auto-switch) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-slate-900">
            검색엔진 · 플랫폼별 유입 현황 ({platformCards.mode} · {analytics.rangeLabel})
          </h3>
          <span className="text-[11px] text-slate-400">
            카드를 클릭하면 해당 플랫폼의 개별 유입 로그로 바로 이동합니다
          </span>
        </div>
        <div className="grid gap-3 grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
          {platformCards.items.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => onOpenVisitsTab(p.filterKey)}
              className={`text-left rounded-xl border p-3.5 transition hover:shadow-sm cursor-pointer ${PLATFORM_STYLE[p.key] || PLATFORM_STYLE.direct}`}
            >
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span>{p.label}</span>
                <span className="opacity-75 tabular-nums">{p.pct}%</span>
              </div>
              <p className="mt-1.5 text-xl font-black tabular-nums">{p.count.toLocaleString()}회</p>
              {p.sub && <span className="text-[10px] opacity-75 font-semibold block mt-0.5">{p.sub}</span>}
            </button>
          ))}
        </div>
      </section>

      {/* 3. GA4 Full Report Section (shown when GA4 Data API is connected) */}
      {gaData?.configured && !gaData.error && (
        <div className="space-y-5">
          {/* GA4 5 KPIs */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <span className="text-xs text-slate-500 font-bold">GA4 페이지 조회수 ({analytics.rangeLabel})</span>
              <p className="mt-1 text-2xl font-black text-slate-900 tabular-nums">
                {(gaData.totalViews || 0).toLocaleString()}회
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <span className="text-xs text-slate-500 font-bold">활성 사용자</span>
              <p className="mt-1 text-2xl font-black text-indigo-700 tabular-nums">
                {(gaData.totalUsers || 0).toLocaleString()}명
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <span className="text-xs text-slate-500 font-bold">세션</span>
              <p className="mt-1 text-2xl font-black text-slate-900 tabular-nums">
                {(gaData.totalSessions || 0).toLocaleString()}회
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <span className="text-xs text-slate-500 font-bold">참여율</span>
              <p className="mt-1 text-2xl font-black text-emerald-700 tabular-nums">
                {gaData.engagementRate ?? 0}%
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <span className="text-xs text-slate-500 font-bold">평균 체류시간</span>
              <p className="mt-1 text-2xl font-black text-rose-600 tabular-nums">
                {fmtDuration(gaData.avgSessionDuration)}
              </p>
            </div>
          </div>

          {/* GA4 Daily Chart */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-sm font-extrabold text-slate-900 mb-3">
              GA4 {analytics.rangeLabel} 일별 조회수 추이
            </h3>
            {!gaData.daily || gaData.daily.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">
                선택한 기간({analytics.rangeLabel})의 GA4 방문 데이터가 아직 집계되지 않았습니다.
              </p>
            ) : (
              <div className={`flex items-end gap-1 h-40 overflow-x-auto pb-2 ${gaData.daily.length <= 2 ? 'justify-center' : ''}`}>
                {gaData.daily.map((d) => {
                  const pct = Math.max(5, Math.round((d.views / maxGaPv) * 100));
                  return (
                    <div
                      key={d.date}
                      className={`${gaData.daily!.length <= 2 ? 'w-24' : 'min-w-[18px] flex-1'} flex flex-col items-center gap-1`}
                      title={`${d.date}: 조회 ${d.views.toLocaleString()}회 · 사용자 ${d.users.toLocaleString()}명 · 세션 ${d.sessions.toLocaleString()}`}
                    >
                      <span className="text-[10px] font-bold text-rose-600">{d.views || ''}</span>
                      <div className="w-full h-32 bg-slate-50 rounded-t flex items-end justify-center">
                        <div className="w-full max-w-[28px] bg-rose-500 hover:bg-rose-600 rounded-t" style={{ height: `${pct}%` }} />
                      </div>
                      <span className="text-[9px] text-slate-400 tabular-nums">{d.date.slice(5)}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Sources TOP 10 + Popular Pages TOP 20 */}
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 shadow-sm">
              <h3 className="text-sm font-extrabold text-slate-900">세부 유입 경로 (Source / Medium) TOP 10</h3>
              {(gaData.topSources || []).length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">유입 경로 데이터 없음</p>
              ) : (
                <ul className="space-y-1.5 text-xs">
                  {(gaData.topSources || []).map((s, idx) => (
                    <li key={`${s.label}-${idx}`} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
                      <span className="font-semibold text-slate-800 truncate">{s.label}</span>
                      <span className="shrink-0 font-black text-slate-900 tabular-nums">{s.sessions.toLocaleString()}회</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-slate-900">GA4 인기 페이지 TOP 20</h3>
                <input
                  type="search"
                  value={pageSearch}
                  onChange={(e) => setPageSearch(e.target.value)}
                  placeholder="페이지 경로·제목 검색..."
                  className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
                />
              </div>
              <div className="max-h-72 overflow-y-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-1.5 text-left">페이지</th>
                      <th className="py-1.5 text-right">조회수</th>
                      <th className="py-1.5 text-right">사용자</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredTopPages.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="py-6 text-center text-slate-400">
                          집계된 페이지가 없습니다.
                        </td>
                      </tr>
                    ) : (
                      filteredTopPages.map((p, idx) => (
                        <tr key={`${p.path}-${idx}`} className="hover:bg-slate-50">
                          <td className="py-2 pr-2">
                            <a
                              href={p.path}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-bold text-slate-900 hover:text-sky-700 block truncate max-w-[260px]"
                            >
                              {p.title || p.path}
                            </a>
                            <span className="font-mono text-[10px] text-slate-400">{p.path}</span>
                          </td>
                          <td className="py-2 text-right font-bold tabular-nums">{p.views.toLocaleString()}</td>
                          <td className="py-2 text-right text-slate-600 tabular-nums">{p.users.toLocaleString()}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* GA4 Devices + Cities TOP 8 + Core Events */}
          <div className="grid gap-5 lg:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 shadow-sm">
              <h3 className="text-sm font-extrabold text-slate-900">GA4 기기별 방문 비중</h3>
              {(() => {
                const devs = gaData.devices || [];
                const tot = Math.max(1, devs.reduce((a, d) => a + d.sessions, 0));
                return devs.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center">기기 데이터 없음</p>
                ) : (
                  <div className="space-y-2.5">
                    {devs.map((d) => {
                      const pct = Math.round((d.sessions / tot) * 100);
                      return (
                        <div key={d.key}>
                          <div className="flex justify-between text-xs font-bold mb-1">
                            <span className="text-slate-700">{d.label}</span>
                            <span className="tabular-nums text-slate-900">
                              {d.sessions.toLocaleString()} ({pct}%)
                            </span>
                          </div>
                          <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                            <div className="h-full rounded-full bg-indigo-500" style={{ width: `${Math.max(4, pct)}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 shadow-sm">
              <h3 className="text-sm font-extrabold text-slate-900">방문 도시 TOP 8</h3>
              {(gaData.cities || []).length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">도시 데이터 없음</p>
              ) : (
                <ul className="space-y-1.5 text-xs">
                  {(gaData.cities || []).map((c, idx) => (
                    <li key={`${c.city}-${idx}`} className="flex justify-between rounded-lg bg-slate-50 px-3 py-1.5">
                      <span className="font-bold text-slate-800">{c.city}</span>
                      <span className="font-black text-slate-900 tabular-nums">{c.users.toLocaleString()}명</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 shadow-sm">
              <h3 className="text-sm font-extrabold text-slate-900">핵심 기능 이벤트 (GA4)</h3>
              <dl className="grid grid-cols-2 gap-2 text-xs">
                {GA4_EVENT_LABELS.map((ev) => (
                  <div key={ev.key} className="rounded-lg bg-slate-50 px-2.5 py-2 flex flex-col justify-between">
                    <dt className="text-[11px] text-slate-500 font-semibold">{ev.label}</dt>
                    <dd className="mt-0.5 text-sm font-black text-slate-900 tabular-nums">
                      {(gaData.events?.[ev.key] || 0).toLocaleString()}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </div>
      )}

      {/* 4. Local KV Daily Bar Chart + 5 KPIs */}
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <span className="text-xs text-slate-500 font-bold">자체 PV ({analytics.rangeLabel})</span>
            <p className="mt-1 text-2xl font-black text-sky-700 tabular-nums">{analytics.totalViews.toLocaleString()}</p>
            <span className="text-[11px] text-slate-400">직전 동기간 {analytics.prevViews.toLocaleString()}</span>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <span className="text-xs text-slate-500 font-bold">앱 다운로드 클릭</span>
            <p className="mt-1 text-2xl font-black text-teal-700 tabular-nums">{analytics.totalAppClicks.toLocaleString()}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <span className="text-xs text-slate-500 font-bold">가맹점 조회 클릭</span>
            <p className="mt-1 text-2xl font-black text-indigo-700 tabular-nums">{analytics.totalMerchantClicks.toLocaleString()}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <span className="text-xs text-slate-500 font-bold">계산기 · 비교기</span>
            <p className="mt-1 text-2xl font-black text-slate-900 tabular-nums">
              {(analytics.totalCalc + analytics.totalCompare).toLocaleString()}
            </p>
            <span className="text-[11px] text-slate-400">
              계산 {analytics.totalCalc} · 비교 {analytics.totalCompare}
            </span>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <span className="text-xs text-slate-500 font-bold">캘린더 알람 · 공식 이동</span>
            <p className="mt-1 text-2xl font-black text-amber-700 tabular-nums">
              {(analytics.totalCalendarDownloads + analytics.totalOfficialClicks).toLocaleString()}
            </p>
            <span className="text-[11px] text-slate-400">
              .ics {analytics.totalCalendarDownloads} · 공식 {analytics.totalOfficialClicks}
            </span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="font-bold text-slate-900 text-sm">
              자체 KV {analytics.rangeLabel} 페이지뷰 추이 (총 {analytics.totalViews.toLocaleString('ko-KR')} PV)
            </h3>
            <span className="text-xs text-slate-500 font-mono">{analytics.dateRangeText}</span>
          </div>
          <div className={`h-48 flex items-end gap-1.5 ${analytics.slice.length <= 2 ? 'justify-center' : ''}`}>
            {analytics.slice.map((d) => {
              const h = Math.max(4, Math.round((d.pageViews / analytics.maxDailyPv) * 100));
              return (
                <div
                  key={d.date}
                  className={`${analytics.slice.length <= 2 ? 'w-28' : 'flex-1'} flex flex-col items-center gap-1`}
                  title={`${d.date}: ${d.pageViews} PV`}
                >
                  <span className="text-[10px] font-bold text-sky-700">{d.pageViews || ''}</span>
                  <div className="w-full bg-slate-100 rounded-t-lg overflow-hidden flex items-end h-36">
                    <div className="w-full bg-gradient-to-t from-sky-600 to-teal-500 rounded-t-lg" style={{ height: `${h}%` }} />
                  </div>
                  {analytics.slice.length <= 31 && (
                    <span className="text-[9px] text-slate-400">{d.date.slice(5)}</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 5. Device Split + Section Share + Platform/AI Sources */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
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
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
          <h3 className="font-bold text-slate-900 text-sm">콘텐츠 섹션별 조회 비중</h3>
          {analytics.topSections.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">집계된 섹션 데이터가 없습니다.</p>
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

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
          <h3 className="font-bold text-slate-900 text-sm">유입 플랫폼 · AI 검색 비중</h3>
          {analytics.topSources.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">집계된 유입 플랫폼 데이터가 없습니다.</p>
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

      {/* 6. Top Regions + App Clicks + Searches + Zero Result Searches */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h3 className="font-bold text-slate-900 mb-3 text-sm">인기 지역 상세 페이지 TOP 10 ({analytics.rangeLabel})</h3>
          {analytics.topRegions.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">수집된 조회 데이터가 없습니다.</p>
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

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h3 className="font-bold text-slate-900 mb-3 text-sm">앱 다운로드 버튼 클릭 전환 TOP ({analytics.rangeLabel})</h3>
          {analytics.topApps.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">수집된 앱 클릭 데이터가 없습니다.</p>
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

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h3 className="font-bold text-slate-900 mb-3 text-sm">사이트 내 인기 검색어</h3>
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

        <div className="bg-amber-50/60 rounded-2xl border border-amber-200 p-5 shadow-sm">
          <h3 className="font-bold text-amber-950 mb-1 text-sm">검색 결과 0건 키워드 (콘텐츠 보강 후보)</h3>
          <p className="text-[11px] text-amber-800 mb-3">방문자가 찾았지만 결과가 없던 검색어입니다.</p>
          {analytics.topZeroSearches.length === 0 ? (
            <p className="text-xs text-amber-700/70 py-4 text-center">0건 검색어가 없습니다.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {analytics.topZeroSearches.map(([kw, cnt]) => (
                <span key={kw} className="px-3 py-1.5 rounded-full bg-white text-rose-700 border border-rose-200 text-xs font-bold">
                  {kw} ({cnt})
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 7. Naver Search Advisor Paste Analyzer */}
      <section className="bg-white rounded-2xl border border-emerald-200 p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
              네이버 서치어드바이저 연동 분석기
            </span>
            <h2 className="font-extrabold text-base text-slate-900 mt-1">네이버 검색어 · 인기 페이지 CTR 리포트</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              서치어드바이저에서 복사한 표(<code>항목[탭]클릭[탭]노출</code>)를 붙여넣어 클릭률(CTR)과 TOP 30을 저장·추적합니다.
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

        {naverReport && (naverReport.queries.length > 0 || naverReport.pages.length > 0) && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="space-y-2">
              <h3 className="text-xs font-extrabold text-slate-700">
                저장된 검색어 TOP {naverReport.queries.length} ({naverReport.baseDate} · {naverReport.rangeDays}일)
              </h3>
              {naverReport.queries.map((q, i) => {
                const ctr = q.impressions > 0 ? ((q.clicks / q.impressions) * 100).toFixed(1) : '0.0';
                const maxClicks = Math.max(...naverReport.queries.map((x) => x.clicks), 1);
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
                저장된 검색 페이지 TOP {naverReport.pages.length}
              </h3>
              {naverReport.pages.map((p, i) => {
                const ctr = p.impressions > 0 ? ((p.clicks / p.impressions) * 100).toFixed(1) : '0.0';
                const maxClicks = Math.max(...naverReport.pages.map((x) => x.clicks), 1);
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

        <form onSubmit={handleSaveNaver} className="pt-4 border-t border-slate-100 space-y-3 text-xs">
          <div className="flex flex-wrap gap-3 items-end">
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
              <label className="block font-bold text-slate-600 mb-1">기간</label>
              <select
                value={naverRangeDays}
                onChange={(e) => setNaverRangeDays(Number(e.target.value))}
                className="px-3 py-1.5 rounded-lg border border-slate-200"
              >
                <option value={1}>당일 / 1일</option>
                <option value={7}>최근 7일</option>
                <option value={14}>최근 14일</option>
                <option value={30}>최근 30일</option>
                <option value={60}>최근 60일</option>
                <option value={90}>최근 90일</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={savingNaver}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold"
            >
              {savingNaver ? '저장 중...' : '네이버 검색 실적 보고서 저장'}
            </button>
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
        </form>
      </section>
    </div>
  );
}
