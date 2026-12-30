import React, { useMemo, useState } from 'react';
import type { AppSummary, RegionSummary } from '../lib/types';
import { SIDO_LIST, formatManwon, getBudgetStatusMeta } from '../lib/format';
import { REGION_GROUP_SECTIONS, REGION_THEME_CARDS } from '../lib/visuals';

interface Props {
  regions: RegionSummary[];
  apps: AppSummary[];
  initialSido?: string;
  initialQuery?: string;
  initialTheme?: string;
  compact?: boolean;
  showThemes?: boolean;
}

declare global {
  interface Window {
    __trackEvent?: (evt: Record<string, unknown>) => void;
  }
}

const DEFAULT_GROUP_LIMIT = 6;

export default function RegionExplorer({
  regions,
  apps,
  initialSido = 'all',
  initialQuery = '',
  initialTheme = '',
  compact = false,
  showThemes = false,
}: Props) {
  const [query, setQuery] = useState(initialQuery);
  const [sido, setSido] = useState(initialSido);
  const [typeFilter, setTypeFilter] = useState<string>(() => {
    if (initialTheme === 'card-pay') return '카드형';
    if (initialTheme === 'mobile-qr') return '모바일';
    return 'all';
  });
  const [onlyTravel, setOnlyTravel] = useState(initialTheme === 'travel');
  const [onlyBonus, setOnlyBonus] = useState(initialTheme === 'high-discount');
  const [sortBy, setSortBy] = useState<'default' | 'discount' | 'limit' | 'maxBenefit'>('default');
  const [viewMode, setViewMode] = useState<'grouped' | 'table'>('grouped');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});

  const appMap = useMemo(() => {
    const m = new Map<string, AppSummary>();
    apps.forEach((a) => m.set(a.id, a));
    return m;
  }, [apps]);

  const themeCounts = useMemo(() => {
    return {
      'high-discount': regions.filter((r) => r.benefit.populationDeclineBonus || r.benefit.discountRate >= 10).length,
      travel: regions.filter((r) => r.benefit.isTravelHotspot).length,
      'card-pay': regions.filter((r) => r.types.includes('카드형')).length,
      'mobile-qr': regions.filter((r) => r.types.includes('모바일')).length,
    };
  }, [regions]);

  const activeThemeId = useMemo(() => {
    if (onlyBonus && !onlyTravel && typeFilter === 'all') return 'high-discount';
    if (onlyTravel && !onlyBonus && typeFilter === 'all') return 'travel';
    if (typeFilter === '카드형' && !onlyBonus && !onlyTravel) return 'card-pay';
    if (typeFilter === '모바일' && !onlyBonus && !onlyTravel) return 'mobile-qr';
    return '';
  }, [onlyBonus, onlyTravel, typeFilter]);

  const handleThemeSelect = (id: 'high-discount' | 'travel' | 'card-pay' | 'mobile-qr') => {
    if (activeThemeId === id) {
      setOnlyBonus(false);
      setOnlyTravel(false);
      setTypeFilter('all');
      return;
    }
    setSido('all');
    setOnlyBonus(id === 'high-discount');
    setOnlyTravel(id === 'travel');
    setTypeFilter(id === 'card-pay' ? '카드형' : id === 'mobile-qr' ? '모바일' : 'all');
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = regions.filter((r) => {
      if (sido !== 'all' && r.sidoCode !== sido) return false;
      if (typeFilter !== 'all' && !r.types.includes(typeFilter)) return false;
      if (onlyTravel && !r.benefit.isTravelHotspot) return false;
      if (onlyBonus && !r.benefit.populationDeclineBonus && r.benefit.discountRate < 10) return false;
      if (q) {
        const app = appMap.get(r.appId);
        const hay = `${r.sidoName} ${r.sidoShort} ${r.sigungu} ${r.name} ${app?.name || ''} ${app?.shortName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'discount') {
      return [...list].sort(
        (a, b) => b.benefit.discountRate - a.benefit.discountRate || b.benefit.monthlyLimit - a.benefit.monthlyLimit
      );
    }
    if (sortBy === 'limit') {
      return [...list].sort(
        (a, b) => b.benefit.monthlyLimit - a.benefit.monthlyLimit || b.benefit.discountRate - a.benefit.discountRate
      );
    }
    if (sortBy === 'maxBenefit') {
      return [...list].sort(
        (a, b) => b.benefit.monthlyLimit * b.benefit.discountRate - a.benefit.monthlyLimit * a.benefit.discountRate
      );
    }
    return list;
  }, [regions, appMap, query, sido, typeFilter, onlyTravel, onlyBonus, sortBy]);

  const handleSearchBlur = () => {
    const q = query.trim();
    if (q.length >= 2 && typeof window !== 'undefined' && window.__trackEvent) {
      window.__trackEvent({ type: 'search', query: q, resultCount: filtered.length });
    }
  };

  const sidoCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const r of regions) counts[r.sidoCode] = (counts[r.sidoCode] || 0) + 1;
    return counts;
  }, [regions]);

  const groupedSections = useMemo(() => {
    const usedIds = new Set<string>();
    const sections = REGION_GROUP_SECTIONS.map((spec) => {
      const items = filtered.filter((r) => spec.sidoCodes.includes(r.sidoCode));
      items.forEach((r) => usedIds.add(r.id));
      const maxDiscount = items.reduce((m, r) => Math.max(m, r.benefit.discountRate), 0);
      const maxLimit = items.reduce((m, r) => Math.max(m, r.benefit.monthlyLimit), 0);
      return {
        ...spec,
        items,
        maxDiscount,
        maxLimit,
      };
    }).filter((s) => s.items.length > 0);

    const remaining = filtered.filter((r) => !usedIds.has(r.id));
    if (remaining.length > 0) {
      sections.push({
        id: 'sec-etc',
        title: '기타 지역',
        subtitle: '추가 등록 지역사랑상품권',
        sidoCodes: [],
        badgeColor: 'bg-slate-100 text-slate-700 border-slate-200',
        dotColor: 'bg-slate-600',
        items: remaining,
        maxDiscount: remaining.reduce((m, r) => Math.max(m, r.benefit.discountRate), 0),
        maxLimit: remaining.reduce((m, r) => Math.max(m, r.benefit.monthlyLimit), 0),
      });
    }
    return sections;
  }, [filtered]);

  // Show regional section grouping whenever viewing nationwide (sido==='all') in card mode without narrow search or custom global ranking sort
  const useRegionalGroups = !compact && viewMode === 'grouped' && sido === 'all' && !query.trim() && sortBy === 'default';
  const visibleItems = compact ? filtered.slice(0, 12) : filtered;

  const resetAllFilters = () => {
    setQuery('');
    setSido('all');
    setTypeFilter('all');
    setOnlyTravel(false);
    setOnlyBonus(false);
    setSortBy('default');
  };

  const toggleGroupExpand = (groupId: string) => {
    setExpandedGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const renderRegionCard = (r: RegionSummary) => {
    const app = appMap.get(r.appId);
    const statusMeta = getBudgetStatusMeta(r.benefit.budgetStatus);
    const maxMonthlySave = Math.round((r.benefit.monthlyLimit * r.benefit.discountRate) / 100);
    const accentColor = app?.color || '#0284C7';

    return (
      <a
        key={r.id}
        href={`/gift/${r.id}`}
        className="group bg-white rounded-2xl border border-slate-200/90 hover:border-sky-300 hover:shadow-md overflow-hidden flex flex-col justify-between transition"
      >
        <div className="h-1.5 w-full" style={{ backgroundColor: accentColor }} />
        <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-2 mb-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-bold">
                  {r.sidoShort} · {r.sigungu}
                </span>
                {r.benefit.isTravelHotspot && (
                  <span className="px-2 py-0.5 rounded-md bg-teal-50 text-teal-700 text-[11px] font-semibold">
                    여행추천
                  </span>
                )}
                {r.benefit.populationDeclineBonus && (
                  <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 text-[11px] font-semibold">
                    우대
                  </span>
                )}
              </div>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 ${statusMeta.className}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dot}`}></span>
                {statusMeta.label}
              </span>
            </div>

            <h3 className="font-extrabold text-base sm:text-lg text-slate-900 group-hover:text-sky-700 transition leading-snug">
              {r.name}
            </h3>

            <div className="mt-3 grid grid-cols-2 gap-2 bg-slate-50/90 rounded-xl p-3 border border-slate-100">
              <div>
                <span className="text-[11px] text-slate-500 block">{r.benefit.benefitType} 혜택</span>
                <span className="text-xl font-black text-sky-700">{r.benefit.discountRate}%</span>
                {r.benefit.specialDiscountRate > r.benefit.discountRate && (
                  <span className="text-[11px] text-amber-600 font-semibold ml-1">
                    (최대 {r.benefit.specialDiscountRate}%)
                  </span>
                )}
              </div>
              <div>
                <span className="text-[11px] text-slate-500 block">월 구매한도</span>
                <span className="text-base font-extrabold text-slate-900">{formatManwon(r.benefit.monthlyLimit)}</span>
                <span className="text-[11px] text-emerald-700 font-medium block">
                  월 최대 {maxMonthlySave.toLocaleString('ko-KR')}원
                </span>
              </div>
            </div>
          </div>

          <div className="mt-3.5 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1">
              {r.types.map((t) => (
                <span
                  key={t}
                  className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[11px] font-medium"
                >
                  {t}
                </span>
              ))}
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 group-hover:text-sky-700 truncate">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: accentColor }} />
              {app?.shortName || '전용앱'} →
            </span>
          </div>
        </div>
      </a>
    );
  };

  return (
    <div className="space-y-6">
      {/* Visual Theme Curation Thumbnails (on /regions) */}
      {showThemes && (
        <section aria-label="주제별 추천 상품권">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
              주제별 상품권 바로 보기
              {activeThemeId && (
                <span className="ml-2 text-xs font-semibold text-sky-600">(선택된 테마 필터 적용 중)</span>
              )}
            </h2>
            {activeThemeId && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="text-xs font-bold text-slate-500 hover:text-slate-900 underline"
              >
                테마 해제
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {REGION_THEME_CARDS.map((card) => {
              const isSelected = activeThemeId === card.id;
              const count = themeCounts[card.id];
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => handleThemeSelect(card.id)}
                  className={`group text-left rounded-2xl overflow-hidden border transition shadow-sm hover:shadow-md flex flex-col bg-white ${
                    isSelected
                      ? 'border-sky-600 ring-2 ring-sky-200'
                      : 'border-slate-200 hover:border-sky-300'
                  }`}
                >
                  <div className="relative aspect-[16/9] w-full overflow-hidden bg-slate-100">
                    <img
                      src={card.image}
                      alt={card.title}
                      loading="eager"
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                    />
                    <div className={`absolute inset-0 bg-gradient-to-t ${card.accent} opacity-75`} />
                    <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-1.5">
                      <span className="px-2 py-0.5 rounded-full bg-white/95 text-slate-900 text-[11px] font-extrabold shadow-xs">
                        {card.badge}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-slate-900/75 text-white text-[11px] font-bold backdrop-blur-xs">
                        {count}곳
                      </span>
                    </div>
                    <div className="absolute bottom-2.5 left-3 right-3 text-white">
                      <h3 className="font-extrabold text-sm sm:text-[15px] leading-snug drop-shadow-xs">
                        {card.title}
                      </h3>
                    </div>
                  </div>
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-white">
                    <p className="text-[11.5px] text-slate-600 truncate">{card.subtitle}</p>
                    <span className={`text-xs font-bold shrink-0 ${isSelected ? 'text-sky-700' : 'text-slate-400 group-hover:text-sky-600'}`}>
                      {isSelected ? '선택됨 ✓' : '보기 →'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Search & Filter Control Box */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <svg
              className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" strokeLinecap="round" />
            </svg>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onBlur={handleSearchBlur}
              placeholder="지역명(예: 강남구, 수원, 제주), 상품권명(동백전, 탐나는전), 앱 이름(chak) 검색..."
              className="w-full pl-11 pr-14 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-sky-500 focus:ring-2 focus:ring-sky-100 outline-none text-sm transition"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600 px-1.5 py-0.5"
              >
                지우기
              </button>
            )}
          </div>

          <div className="flex flex-wrap sm:flex-nowrap gap-2">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 outline-none focus:border-sky-500"
            >
              <option value="all">발행형태 전체</option>
              <option value="카드형">카드형</option>
              <option value="모바일">모바일</option>
              <option value="지류형">지류형</option>
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 outline-none focus:border-sky-500"
            >
              <option value="default">지역별 묶어보기 (기본)</option>
              <option value="discount">할인율 높은순</option>
              <option value="maxBenefit">월 최대 혜택순</option>
              <option value="limit">월 구매한도순</option>
            </select>
          </div>
        </div>

        {/* Sido pills */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSido('all')}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${
              sido === 'all' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            전국 ({regions.length})
          </button>
          {SIDO_LIST.map((s) => (
            <button
              key={s.code}
              type="button"
              onClick={() => setSido(s.code)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${
                sido === s.code ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {s.short} <span className="opacity-75">({sidoCounts[s.code] || 0})</span>
            </button>
          ))}
        </div>

        {/* Bottom Filter Bar & View Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setOnlyBonus((v) => !v)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                onlyBonus
                  ? 'bg-amber-50 border-amber-300 text-amber-800'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              ★ 10%+ 우대 지역
            </button>
            <button
              type="button"
              onClick={() => setOnlyTravel((v) => !v)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                onlyTravel
                  ? 'bg-teal-50 border-teal-300 text-teal-800'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              ✈ 여행지 추천
            </button>
            {(query || sido !== 'all' || typeFilter !== 'all' || onlyBonus || onlyTravel || sortBy !== 'default') && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition"
              >
                초기화
              </button>
            )}
          </div>

          <div className="flex items-center gap-3">
            <p className="text-xs text-slate-500">
              검색 결과 <strong className="text-slate-900">{filtered.length}</strong>곳
            </p>
            {!compact && (
              <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setViewMode('grouped')}
                  className={`px-2.5 py-1 rounded-md transition ${
                    viewMode === 'grouped' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  카드형
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={`px-2.5 py-1 rounded-md transition ${
                    viewMode === 'table' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  비교표
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Results Output */}
      {visibleItems.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
          <p className="text-slate-700 font-semibold">조건에 맞는 지역사랑상품권이 없습니다.</p>
          <p className="text-sm text-slate-500 mt-1">검색어를 줄이거나 필터를 초기화해 보세요.</p>
          <button
            type="button"
            onClick={resetAllFilters}
            className="mt-4 px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition"
          >
            필터 초기화
          </button>
        </div>
      ) : viewMode === 'table' && !compact ? (
        /* Compact Scannable Table View */
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-3 px-4 font-bold">지역</th>
                  <th className="py-3 px-4 font-bold">상품권명</th>
                  <th className="py-3 px-4 font-bold text-right">평시 혜택</th>
                  <th className="py-3 px-4 font-bold text-right">월 한도</th>
                  <th className="py-3 px-4 font-bold text-right">월 최대 절약</th>
                  <th className="py-3 px-4 font-bold">발행형태</th>
                  <th className="py-3 px-4 font-bold">공식 앱</th>
                  <th className="py-3 px-4 font-bold text-right">상세</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleItems.map((r) => {
                  const app = appMap.get(r.appId);
                  const maxMonthly = Math.round((r.benefit.monthlyLimit * r.benefit.discountRate) / 100);
                  return (
                    <tr key={r.id} className="hover:bg-sky-50/40 transition">
                      <td className="py-3 px-4 whitespace-nowrap font-semibold text-slate-600">
                        {r.sidoShort} · {r.sigungu}
                      </td>
                      <td className="py-3 px-4 font-extrabold text-slate-900">
                        <a href={`/gift/${r.id}`} className="hover:text-sky-700 hover:underline">
                          {r.name}
                        </a>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <strong className="text-sky-700 font-black">{r.benefit.discountRate}%</strong>
                        <span className="text-[11px] text-slate-400 ml-1">{r.benefit.benefitType}</span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap font-semibold text-slate-800">
                        {formatManwon(r.benefit.monthlyLimit)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap font-bold text-emerald-700">
                        {maxMonthly.toLocaleString('ko-KR')}원
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex gap-1">
                          {r.types.map((t) => (
                            <span key={t} className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[11px]">
                              {t}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-slate-600 font-medium">
                        {app?.shortName || '-'}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <a
                          href={`/gift/${r.id}`}
                          className="inline-flex px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-sky-600 text-white text-xs font-bold transition"
                        >
                          보기 →
                        </a>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : useRegionalGroups ? (
        /* Regional Grouped Sections View (Fixes flat 196-card wall!) */
        <div className="space-y-8">
          {/* Quick Regional Jump Bar */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <span className="text-xs font-bold text-slate-400 shrink-0">권역 바로이동:</span>
            {groupedSections.map((sec) => (
              <a
                key={sec.id}
                href={`#${sec.id}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-slate-200 hover:border-sky-400 text-xs font-bold text-slate-700 hover:text-sky-700 whitespace-nowrap transition shrink-0"
              >
                <span className={`w-2 h-2 rounded-full ${sec.dotColor}`} />
                {sec.title.replace('특별자치도', '').replace('특별시', '').replace('전국 ', '')}
                <span className="text-slate-400 font-semibold">({sec.items.length})</span>
              </a>
            ))}
          </div>

          {groupedSections.map((sec) => {
            const isMetroGroup = sec.id === 'sec-metro';
            const isExpanded = Boolean(expandedGroups[sec.id]) || isMetroGroup || sec.items.length <= DEFAULT_GROUP_LIMIT;
            const shownItems = isExpanded ? sec.items : sec.items.slice(0, DEFAULT_GROUP_LIMIT);
            const hiddenCount = sec.items.length - shownItems.length;

            return (
              <section key={sec.id} id={sec.id} className="scroll-mt-24 space-y-4">
                {/* Clear Visual Region Header */}
                <div className="bg-white rounded-2xl border border-slate-200/90 px-4 sm:px-5 py-3.5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start sm:items-center gap-3">
                    <span className={`w-2.5 h-8 rounded-full shrink-0 mt-0.5 sm:mt-0 ${sec.dotColor}`} />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg sm:text-xl font-black text-slate-900">{sec.title}</h2>
                        <span className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold border ${sec.badgeColor}`}>
                          {sec.items.length}곳
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-bold">
                          최대 {sec.maxDiscount}% · 월 {formatManwon(sec.maxLimit)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">{sec.subtitle}</p>
                    </div>
                  </div>
                  {sec.linkHref && (
                    <a
                      href={sec.linkHref}
                      className="text-xs font-bold text-sky-700 hover:text-sky-900 bg-sky-50 hover:bg-sky-100 px-3 py-1.5 rounded-lg transition self-start sm:self-center shrink-0"
                    >
                      {isMetroGroup ? '광역시 혜택 비교 →' : `${sec.title.replace('특별자치도', '').replace('특별시', '')} 전체 페이지 →`}
                    </a>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {shownItems.map(renderRegionCard)}
                </div>

                {!isMetroGroup && sec.items.length > DEFAULT_GROUP_LIMIT && (
                  <div className="text-center pt-1">
                    <button
                      type="button"
                      onClick={() => toggleGroupExpand(sec.id)}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs sm:text-sm font-bold shadow-2xs transition"
                    >
                      {isExpanded
                        ? `${sec.title} 접기 (대표 ${DEFAULT_GROUP_LIMIT}곳만 보기) ▲`
                        : `${sec.title} 전체 ${sec.items.length}곳 모두 펼치기 (+${hiddenCount}곳) ▼`}
                    </button>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        /* Filtered / Sorted / Compact Grid */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleItems.map(renderRegionCard)}
        </div>
      )}

      {compact && filtered.length > 12 && (
        <div className="text-center pt-2">
          <a
            href={sido !== 'all' ? `/regions/${sido}` : '/regions'}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm shadow-sm transition"
          >
            전체 {filtered.length}개 지역사랑상품권 지역별로 보기 →
          </a>
        </div>
      )}
    </div>
  );
}
