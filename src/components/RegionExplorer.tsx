import React, { useMemo, useState } from 'react';
import type { AppSummary, RegionSummary } from '../lib/types';
import { SIDO_LIST, formatManwon, getBudgetStatusMeta } from '../lib/format';

interface Props {
  regions: RegionSummary[];
  apps: AppSummary[];
  initialSido?: string;
  initialQuery?: string;
  compact?: boolean;
}

declare global {
  interface Window {
    __trackEvent?: (evt: Record<string, unknown>) => void;
  }
}

export default function RegionExplorer({
  regions,
  apps,
  initialSido = 'all',
  initialQuery = '',
  compact = false,
}: Props) {
  const [query, setQuery] = useState(initialQuery);
  const [sido, setSido] = useState(initialSido);
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [onlyTravel, setOnlyTravel] = useState(false);
  const [onlyBonus, setOnlyBonus] = useState(false);
  const [sortBy, setSortBy] = useState<'default' | 'discount' | 'limit' | 'maxBenefit'>('default');

  const appMap = useMemo(() => {
    const m = new Map<string, AppSummary>();
    apps.forEach((a) => m.set(a.id, a));
    return m;
  }, [apps]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = regions.filter((r) => {
      if (sido !== 'all' && r.sidoCode !== sido) return false;
      if (typeFilter !== 'all' && !r.types.includes(typeFilter)) return false;
      if (onlyTravel && !r.benefit.isTravelHotspot) return false;
      if (onlyBonus && !r.benefit.populationDeclineBonus) return false;
      if (q) {
        const app = appMap.get(r.appId);
        const hay = `${r.sidoName} ${r.sidoShort} ${r.sigungu} ${r.name} ${app?.name || ''} ${app?.shortName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'discount') {
      return [...list].sort((a, b) => b.benefit.discountRate - a.benefit.discountRate || b.benefit.monthlyLimit - a.benefit.monthlyLimit);
    }
    if (sortBy === 'limit') {
      return [...list].sort((a, b) => b.benefit.monthlyLimit - a.benefit.monthlyLimit || b.benefit.discountRate - a.benefit.discountRate);
    }
    if (sortBy === 'maxBenefit') {
      return [...list].sort(
        (a, b) =>
          b.benefit.monthlyLimit * b.benefit.discountRate - a.benefit.monthlyLimit * a.benefit.discountRate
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

  const visibleItems = compact ? filtered.slice(0, 12) : filtered;

  return (
    <div className="space-y-5">
      {/* Search & Filters */}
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
              className="w-full pl-11 pr-4 py-3 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-sky-500 focus:ring-2 focus:ring-sky-100 outline-none text-sm transition"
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
              <option value="default">기본 지역순</option>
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
              sido === 'all'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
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
                sido === s.code
                  ? 'bg-sky-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {s.short} <span className="opacity-75">({sidoCounts[s.code] || 0})</span>
            </button>
          ))}
        </div>

        {/* Quick toggle chips */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setOnlyBonus((v) => !v)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                onlyBonus
                  ? 'bg-amber-50 border-amber-300 text-amber-800'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              ★ 인구감소 우대 10%+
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
              ✈ 여행지 추천 상품권
            </button>
          </div>
          <p className="text-xs text-slate-500">
            검색 결과 <strong className="text-slate-900">{filtered.length}</strong>개 지자체
          </p>
        </div>
      </div>

      {/* Results Grid */}
      {visibleItems.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
          <p className="text-slate-700 font-semibold">조건에 맞는 지역사랑상품권이 없습니다.</p>
          <p className="text-sm text-slate-500 mt-1">검색어를 줄이거나 필터를 초기화해 보세요.</p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setSido('all');
              setTypeFilter('all');
              setOnlyTravel(false);
              setOnlyBonus(false);
            }}
            className="mt-4 px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition"
          >
            필터 초기화
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleItems.map((r) => {
            const app = appMap.get(r.appId);
            const statusMeta = getBudgetStatusMeta(r.benefit.budgetStatus);
            const maxMonthlySave = Math.round((r.benefit.monthlyLimit * r.benefit.discountRate) / 100);
            return (
              <a
                key={r.id}
                href={`/gift/${r.id}`}
                className="group bg-white rounded-2xl border border-slate-200/90 hover:border-sky-300 hover:shadow-md p-5 flex flex-col justify-between transition"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-bold">
                        {r.sidoShort} · {r.sigungu}
                      </span>
                      {r.benefit.isTravelHotspot && (
                        <span className="px-2 py-0.5 rounded-md bg-teal-50 text-teal-700 text-[11px] font-semibold">
                          여행추천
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

                  <h3 className="font-bold text-lg text-slate-900 group-hover:text-sky-700 transition leading-snug">
                    {r.name}
                  </h3>

                  <div className="mt-3 grid grid-cols-2 gap-2.5 bg-slate-50 rounded-xl p-3">
                    <div>
                      <span className="text-[11px] text-slate-500 block">{r.benefit.benefitType} 혜택</span>
                      <span className="text-xl font-extrabold text-sky-700">
                        {r.benefit.discountRate}%
                      </span>
                      {r.benefit.specialDiscountRate > r.benefit.discountRate && (
                        <span className="text-[11px] text-amber-600 font-semibold ml-1">
                          (최대 {r.benefit.specialDiscountRate}%)
                        </span>
                      )}
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 block">월 구매한도</span>
                      <span className="text-base font-bold text-slate-900">
                        {formatManwon(r.benefit.monthlyLimit)}
                      </span>
                      <span className="text-[11px] text-emerald-700 block">
                        월 최대 {maxMonthlySave.toLocaleString('ko-KR')}원 절약
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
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
                  <span className="text-xs font-semibold text-slate-500 group-hover:text-sky-600 truncate">
                    {app?.shortName || '전용앱'} →
                  </span>
                </div>
              </a>
            );
          })}
        </div>
      )}

      {compact && filtered.length > 12 && (
        <div className="text-center pt-2">
          <a
            href={sido !== 'all' ? `/regions/${sido}` : '/regions'}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm shadow-sm transition"
          >
            전체 {filtered.length}개 지역사랑상품권 모두 보기 →
          </a>
        </div>
      )}
    </div>
  );
}
