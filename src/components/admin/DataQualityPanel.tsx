import React, { useMemo } from 'react';
import type { AppMaster, RegionItem } from '../../lib/types';

interface Props {
  regions: RegionItem[];
  apps: AppMaster[];
  onGoRegions: (opts?: { sido?: string; budget?: string }) => void;
}

export default function DataQualityPanel({ regions, apps, onGoRegions }: Props) {
  const currentMonth = new Date().toISOString().slice(0, 7);

  const metrics = useMemo(() => {
    const appSet = new Set(apps.map((a) => a.id));
    let verifiedThisMonth = 0;
    let missingOfficialUrl = 0;
    let missingMerchantUrl = 0;
    let missingAppLink = 0;
    let abnormalRate = 0;
    const bySido: Record<string, { name: string; total: number; verified: number; exhausted: number }> = {};

    for (const r of regions) {
      const isVerified = r.verifiedMonth === currentMonth;
      if (isVerified) verifiedThisMonth++;
      if (!r.officialUrl || !/^https?:\/\//.test(r.officialUrl)) missingOfficialUrl++;
      if (!r.merchants?.merchantSearchUrl) missingMerchantUrl++;
      if (!r.appId || !appSet.has(r.appId)) missingAppLink++;
      if (r.benefit.discountRate <= 0 || r.benefit.discountRate > 25) abnormalRate++;

      if (!bySido[r.sidoCode]) {
        bySido[r.sidoCode] = { name: r.sidoShort, total: 0, verified: 0, exhausted: 0 };
      }
      bySido[r.sidoCode].total++;
      if (isVerified) bySido[r.sidoCode].verified++;
      if (r.benefit.budgetStatus !== 'active') bySido[r.sidoCode].exhausted++;
    }

    const sidoRows = Object.entries(bySido)
      .map(([code, v]) => ({ code, ...v }))
      .sort((a, b) => b.total - a.total);

    const verifiedPct = regions.length > 0 ? Math.round((verifiedThisMonth / regions.length) * 100) : 0;

    return {
      verifiedThisMonth,
      unverifiedCount: regions.length - verifiedThisMonth,
      verifiedPct,
      missingOfficialUrl,
      missingMerchantUrl,
      missingAppLink,
      abnormalRate,
      sidoRows,
    };
  }, [regions, apps, currentMonth]);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-bold text-slate-900">공공데이터 품질 점검 ({regions.length}개 상품권)</h2>
          <p className="text-xs text-slate-500">
            당월({currentMonth}) 기준 검증률과 링크·앱·할인율 누락 여부를 자동 진단합니다.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onGoRegions()}
          className="text-xs font-bold text-sky-600 hover:underline"
        >
          상품권 검수·일괄수정 →
        </button>
      </div>

      {/* Verification progress bar */}
      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-slate-800">{currentMonth} 당월 검증 완료율</span>
          <span className="font-extrabold text-sky-700">
            {metrics.verifiedThisMonth} / {regions.length} ({metrics.verifiedPct}%)
          </span>
        </div>
        <div className="h-2.5 rounded-full bg-slate-200 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-sky-500 to-emerald-500 rounded-full transition-all"
            style={{ width: `${metrics.verifiedPct}%` }}
          />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-xs">
          <div className="rounded-lg bg-white border border-slate-200 px-3 py-2">
            <span className="text-[11px] text-slate-500 block">당월 미검증</span>
            <strong className={metrics.unverifiedCount > 0 ? 'text-amber-700' : 'text-emerald-700'}>
              {metrics.unverifiedCount}개
            </strong>
          </div>
          <div className="rounded-lg bg-white border border-slate-200 px-3 py-2">
            <span className="text-[11px] text-slate-500 block">공식 URL 누락</span>
            <strong className={metrics.missingOfficialUrl > 0 ? 'text-rose-600' : 'text-emerald-700'}>
              {metrics.missingOfficialUrl}개
            </strong>
          </div>
          <div className="rounded-lg bg-white border border-slate-200 px-3 py-2">
            <span className="text-[11px] text-slate-500 block">가맹점 URL 누락</span>
            <strong className={metrics.missingMerchantUrl > 0 ? 'text-amber-700' : 'text-emerald-700'}>
              {metrics.missingMerchantUrl}개
            </strong>
          </div>
          <div className="rounded-lg bg-white border border-slate-200 px-3 py-2">
            <span className="text-[11px] text-slate-500 block">앱 연결 / 할인율 이상</span>
            <strong className={metrics.missingAppLink + metrics.abnormalRate > 0 ? 'text-rose-600' : 'text-emerald-700'}>
              {metrics.missingAppLink + metrics.abnormalRate}건
            </strong>
          </div>
        </div>
      </div>

      {/* Top 8 Sido breakdown */}
      <div>
        <h3 className="text-xs font-bold text-slate-700 mb-2">시·도별 상품권 등록 현황 (상위 8개 광역)</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          {metrics.sidoRows.slice(0, 8).map((s) => (
            <button
              key={s.code}
              type="button"
              onClick={() => onGoRegions({ sido: s.code })}
              className="text-left p-2.5 rounded-xl bg-slate-50 hover:bg-sky-50 border border-slate-200 hover:border-sky-200 transition"
            >
              <div className="flex items-center justify-between font-bold text-slate-800">
                <span>{s.name}</span>
                <span className="text-sky-700">{s.total}개</span>
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                검증 {s.verified} · 마감/소진 {s.exhausted}
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
