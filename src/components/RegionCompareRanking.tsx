import React, { useMemo, useState } from 'react';
import type { AppSummary, RegionSummary } from '../lib/types';
import { formatManwon, formatWon, getBudgetStatusMeta } from '../lib/format';

interface Props {
  regions: RegionSummary[];
  apps: AppSummary[];
}

export default function RegionCompareRanking({ regions, apps }: Props) {
  const [tab, setTab] = useState<'ranking' | 'compare'>('ranking');
  const [filterMode, setFilterMode] = useState<'all' | 'bonus' | 'travel' | 'metro'>('all');
  const [rankBy, setRankBy] = useState<'maxBenefit' | 'discount' | 'limit' | 'special'>('maxBenefit');
  const [compareIds, setCompareIds] = useState<string[]>(() => {
    const defaults = [
      regions.find((r) => r.id === 'seoul-main')?.id || regions.find((r) => r.sidoCode === 'seoul')?.id,
      regions.find((r) => r.id === 'busan-main')?.id || regions.find((r) => r.sidoCode === 'busan')?.id,
      regions.find((r) => r.id === 'jeju-main')?.id || regions.find((r) => r.sidoCode === 'jeju')?.id,
    ].filter(Boolean) as string[];
    return defaults.length > 0 ? defaults : regions.slice(0, 3).map((r) => r.id);
  });

  const appMap = useMemo(() => {
    const m = new Map<string, AppSummary>();
    apps.forEach((a) => m.set(a.id, a));
    return m;
  }, [apps]);

  const ranked = useMemo(() => {
    const metroCodes = new Set(['seoul', 'busan', 'daegu', 'incheon', 'gwangju', 'daejeon', 'ulsan', 'sejong', 'jeju']);
    const list = regions.filter((r) => {
      if (filterMode === 'bonus') return r.benefit.populationDeclineBonus;
      if (filterMode === 'travel') return r.benefit.isTravelHotspot;
      if (filterMode === 'metro') return metroCodes.has(r.sidoCode);
      return true;
    });

    return [...list].sort((a, b) => {
      if (rankBy === 'discount') {
        return b.benefit.discountRate - a.benefit.discountRate || b.benefit.monthlyLimit - a.benefit.monthlyLimit;
      }
      if (rankBy === 'limit') {
        return b.benefit.monthlyLimit - a.benefit.monthlyLimit || b.benefit.discountRate - a.benefit.discountRate;
      }
      if (rankBy === 'special') {
        return b.benefit.specialDiscountRate - a.benefit.specialDiscountRate || b.benefit.discountRate - a.benefit.discountRate;
      }
      const aMax = a.benefit.monthlyLimit * (a.benefit.discountRate / 100);
      const bMax = b.benefit.monthlyLimit * (b.benefit.discountRate / 100);
      return bMax - aMax || b.benefit.discountRate - a.benefit.discountRate;
    });
  }, [regions, filterMode, rankBy]);

  const compareItems = useMemo(
    () => compareIds.map((id) => regions.find((r) => r.id === id)).filter(Boolean) as RegionSummary[],
    [compareIds, regions]
  );

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) return [...prev.slice(1), id];
      return [...prev, id];
    });
    if (typeof window !== 'undefined' && window.__trackEvent) {
      window.__trackEvent({ type: 'compare', regionId: id });
    }
  };

  const maxDiscountInCompare = Math.max(...compareItems.map((r) => r.benefit.discountRate), 0);
  const maxMonthlySaveInCompare = Math.max(
    ...compareItems.map((r) => Math.round((r.benefit.monthlyLimit * r.benefit.discountRate) / 100)),
    0
  );

  return (
    <div className="space-y-6">
      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-2 rounded-2xl border border-slate-200 shadow-sm">
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setTab('ranking')}
            className={`px-4 py-2.5 rounded-xl text-sm font-bold transition ${
              tab === 'ranking' ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            전국 혜택 TOP 랭킹 ({ranked.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('compare')}
            className={`px-4 py-2.5 rounded-xl text-sm font-bold transition ${
              tab === 'compare' ? 'bg-sky-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            선택 지역 나란히 비교 ({compareItems.length}/3)
          </button>
        </div>

        {tab === 'ranking' && (
          <div className="flex flex-wrap gap-2 px-2">
            {[
              { id: 'all', label: '전국 전체' },
              { id: 'bonus', label: '인구감소 우대 10%+' },
              { id: 'travel', label: '여행지 추천' },
              { id: 'metro', label: '광역·특별시' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterMode(f.id as any)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  filterMode === f.id
                    ? 'bg-sky-50 text-sky-700 border border-sky-200'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {tab === 'ranking' ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-semibold text-slate-700">
              원하는 지역을 최대 3개까지 <strong>[비교담기]</strong>하여 나란히 비교할 수 있습니다.
            </p>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500">정렬 기준:</span>
              <select
                value={rankBy}
                onChange={(e) => setRankBy(e.target.value as any)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-800"
              >
                <option value="maxBenefit">월 최대 할인액순</option>
                <option value="discount">평시 할인율순</option>
                <option value="special">특별기간 최대 할인율순</option>
                <option value="limit">월 구매한도순</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 text-slate-500 text-xs uppercase border-b border-slate-200">
                  <th className="py-3 px-4 font-semibold w-14 text-center">순위</th>
                  <th className="py-3 px-4 font-semibold">지자체 / 상품권명</th>
                  <th className="py-3 px-4 font-semibold">평시 혜택</th>
                  <th className="py-3 px-4 font-semibold">월 구매한도</th>
                  <th className="py-3 px-4 font-semibold">월 최대 절약</th>
                  <th className="py-3 px-4 font-semibold">운영 앱</th>
                  <th className="py-3 px-4 font-semibold">상태</th>
                  <th className="py-3 px-4 font-semibold text-right">비교</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {ranked.slice(0, 50).map((r, i) => {
                  const app = appMap.get(r.appId);
                  const statusMeta = getBudgetStatusMeta(r.benefit.budgetStatus);
                  const maxSave = Math.round((r.benefit.monthlyLimit * r.benefit.discountRate) / 100);
                  const inCompare = compareIds.includes(r.id);
                  return (
                    <tr key={r.id} className="hover:bg-sky-50/40 transition">
                      <td className="py-3.5 px-4 text-center font-extrabold">
                        {i < 3 ? (
                          <span className="inline-flex w-7 h-7 items-center justify-center rounded-full bg-amber-100 text-amber-800 text-xs">
                            {i + 1}
                          </span>
                        ) : (
                          <span className="text-slate-400">{i + 1}</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <a href={`/gift/${r.id}`} className="font-bold text-slate-900 hover:text-sky-700 block">
                          {r.name}
                        </a>
                        <span className="text-xs text-slate-500">
                          {r.sidoShort} {r.sigungu}
                          {r.benefit.populationDeclineBonus && (
                            <span className="ml-1.5 text-amber-600 font-semibold">· 인구감소 우대</span>
                          )}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-extrabold text-sky-700 text-base">{r.benefit.discountRate}%</span>
                        <span className="text-xs text-slate-500 ml-1">{r.benefit.benefitType}</span>
                        <span className="block text-[11px] text-amber-600">
                          특별 최대 {r.benefit.specialDiscountRate}%
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-slate-800">
                        {formatManwon(r.benefit.monthlyLimit)}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-emerald-700">
                        {formatWon(maxSave)}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-medium text-slate-600">
                        {app?.shortName || '-'}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${statusMeta.className}`}>
                          {statusMeta.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => toggleCompare(r.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                            inCompare
                              ? 'bg-sky-600 text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {inCompare ? '담김 ✓' : '+ 비교'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Selector bar for 3 slots */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
            {[0, 1, 2].map((slot) => (
              <div key={slot}>
                <label className="block text-xs font-bold text-slate-500 mb-1">
                  비교 지역 {slot + 1}
                </label>
                <select
                  value={compareIds[slot] || ''}
                  onChange={(e) => {
                    const next = [...compareIds];
                    next[slot] = e.target.value;
                    setCompareIds(next.filter(Boolean));
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-900 bg-slate-50 focus:bg-white"
                >
                  <option value="">지역 선택...</option>
                  {regions.map((r) => (
                    <option key={r.id} value={r.id}>
                      [{r.sidoShort} {r.sigungu}] {r.name} ({r.benefit.discountRate}%)
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          {/* Side-by-side comparison table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[640px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="p-4 text-xs font-bold text-slate-500 w-40">비교 항목</th>
                  {compareItems.map((r) => (
                    <th key={r.id} className="p-4">
                      <span className="text-xs font-semibold text-sky-600 block">
                        {r.sidoShort} · {r.sigungu}
                      </span>
                      <a href={`/gift/${r.id}`} className="text-lg font-extrabold text-slate-900 hover:text-sky-700">
                        {r.name}
                      </a>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                <tr>
                  <td className="p-4 font-semibold text-slate-600 bg-slate-50/50">평시 할인/캐시백</td>
                  {compareItems.map((r) => {
                    const isBest = r.benefit.discountRate === maxDiscountInCompare && compareItems.length > 1;
                    return (
                      <td key={r.id} className="p-4">
                        <span className={`text-xl font-black ${isBest ? 'text-sky-600' : 'text-slate-900'}`}>
                          {r.benefit.discountRate}%
                        </span>
                        <span className="text-xs text-slate-500 ml-1">({r.benefit.benefitType})</span>
                        {isBest && (
                          <span className="ml-2 px-2 py-0.5 rounded bg-sky-100 text-sky-700 text-[11px] font-bold">
                            최고 할인
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <td className="p-4 font-semibold text-slate-600 bg-slate-50/50">특별/명절 최대 혜택</td>
                  {compareItems.map((r) => (
                    <td key={r.id} className="p-4 font-bold text-amber-600">
                      최대 {r.benefit.specialDiscountRate}%
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-4 font-semibold text-slate-600 bg-slate-50/50">월 구매한도 / 보유한도</td>
                  {compareItems.map((r) => (
                    <td key={r.id} className="p-4 font-semibold text-slate-900">
                      월 {formatManwon(r.benefit.monthlyLimit)}
                      <span className="block text-xs text-slate-500 font-normal">
                        보유한도 {formatManwon(r.benefit.holdingLimit)}
                      </span>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-4 font-semibold text-slate-600 bg-slate-50/50">월 / 연 최대 할인액</td>
                  {compareItems.map((r) => {
                    const monthly = Math.round((r.benefit.monthlyLimit * r.benefit.discountRate) / 100);
                    const isBest = monthly === maxMonthlySaveInCompare && compareItems.length > 1;
                    return (
                      <td key={r.id} className="p-4">
                        <strong className={`text-base ${isBest ? 'text-emerald-700' : 'text-slate-900'}`}>
                          월 {formatWon(monthly)}
                        </strong>
                        <span className="block text-xs text-slate-500">
                          연 최대 {formatWon(monthly * 12)}
                        </span>
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <td className="p-4 font-semibold text-slate-600 bg-slate-50/50">발행 형태</td>
                  {compareItems.map((r) => (
                    <td key={r.id} className="p-4">
                      <div className="flex flex-wrap gap-1">
                        {r.types.map((t) => (
                          <span key={t} className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-xs font-medium">
                            {t}
                          </span>
                        ))}
                      </div>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-4 font-semibold text-slate-600 bg-slate-50/50">전용 앱</td>
                  {compareItems.map((r) => {
                    const app = appMap.get(r.appId);
                    return (
                      <td key={r.id} className="p-4">
                        <span className="font-bold text-slate-900 block">{app?.name || '-'}</span>
                        <span className="text-xs text-slate-500">{app?.provider}</span>
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <td className="p-4 font-semibold text-slate-600 bg-slate-50/50">발행 일정</td>
                  {compareItems.map((r) => (
                    <td key={r.id} className="p-4 text-xs text-slate-700">
                      {r.benefit.issueSchedule}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-4 font-semibold text-slate-600 bg-slate-50/50">타지역 거주자 구매</td>
                  {compareItems.map((r) => (
                    <td key={r.id} className="p-4 font-semibold text-teal-700">
                      {r.benefit.allowNonResident ? '가능 (여행·방문객 추천)' : '지역민 우선'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-4 font-semibold text-slate-600 bg-slate-50/50">상세 / 다운로드</td>
                  {compareItems.map((r) => (
                    <td key={r.id} className="p-4">
                      <a
                        href={`/gift/${r.id}`}
                        className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition"
                      >
                        상세·앱설치 보기 →
                      </a>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
