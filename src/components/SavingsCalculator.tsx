import React, { useMemo, useState } from 'react';
import type { RegionSummary } from '../lib/types';
import { calculateLocalGiftSavings, formatManwon, formatWon } from '../lib/format';

interface Props {
  regions: RegionSummary[];
  defaultRegionId?: string;
}

const TAX_BRACKETS = [
  { label: '과세표준 1,400만 원 이하 (6%)', rate: 0.06 },
  { label: '1,400만 ~ 5,000만 원 (15% · 직장인 표준)', rate: 0.15 },
  { label: '5,000만 ~ 8,800만 원 (24%)', rate: 0.24 },
  { label: '8,800만 ~ 1.5억 원 (35%)', rate: 0.35 },
];

const QUICK_PICKS = [
  { id: 'seoul-main', label: '서울사랑상품권' },
  { id: 'busan-main', label: '부산 동백전' },
  { id: 'gyeonggi-suwonsi', label: '수원페이' },
  { id: 'incheon-main', label: '인천e음' },
  { id: 'daegu-main', label: '대구로페이' },
  { id: 'jeju-main', label: '제주 탐나는전' },
];

export default function SavingsCalculator({ regions, defaultRegionId }: Props) {
  const initialRegion =
    regions.find((r) => r.id === defaultRegionId) ||
    regions.find((r) => r.id === 'busan-main') ||
    regions.find((r) => r.id === 'seoul-main') ||
    regions[0];

  const [regionSearch, setRegionSearch] = useState('');
  const [selectedId, setSelectedId] = useState(initialRegion?.id || '');
  const [monthlySpend, setMonthlySpend] = useState(500000);
  const [customDiscount, setCustomDiscount] = useState<number | null>(null);
  const [customLimit, setCustomLimit] = useState<number | null>(null);
  const [taxRate, setTaxRate] = useState(0.15);
  const [marketRatio, setMarketRatio] = useState(20);
  const [tracked, setTracked] = useState(false);

  const selectedRegion = useMemo(
    () => regions.find((r) => r.id === selectedId) || initialRegion,
    [regions, selectedId, initialRegion]
  );

  const filteredRegions = useMemo(() => {
    const q = regionSearch.trim().toLowerCase();
    if (!q) return regions;
    return regions.filter((r) =>
      `${r.sidoShort} ${r.sigungu} ${r.name}`.toLowerCase().includes(q)
    );
  }, [regions, regionSearch]);

  const effectiveDiscount = customDiscount ?? selectedRegion?.benefit.discountRate ?? 7;
  const effectiveLimit = customLimit ?? selectedRegion?.benefit.monthlyLimit ?? 500000;

  const result = useMemo(
    () =>
      calculateLocalGiftSavings({
        monthlySpend,
        monthlyLimit: effectiveLimit,
        discountRate: effectiveDiscount,
        taxBracketRate: taxRate,
        traditionalMarketRatio: marketRatio / 100,
      }),
    [monthlySpend, effectiveLimit, effectiveDiscount, taxRate, marketRatio]
  );

  const handleSelectRegion = (id: string) => {
    setSelectedId(id);
    setCustomDiscount(null);
    setCustomLimit(null);
    if (!tracked && typeof window !== 'undefined' && window.__trackEvent) {
      window.__trackEvent({ type: 'calculator', regionId: id });
      setTracked(true);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Inputs */}
      <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm space-y-6">
        <div>
          <label className="block text-sm font-bold text-slate-900 mb-2">
            1. 사용할 지역사랑상품권 선택
          </label>
          {/* Popular Quick Picks */}
          <div className="flex flex-wrap gap-1.5 mb-2.5">
            {QUICK_PICKS.filter((q) => regions.some((r) => r.id === q.id)).map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => handleSelectRegion(q.id)}
                className={`px-2.5 py-1 rounded-full text-xs font-bold transition ${
                  selectedId === q.id
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {q.label}
              </button>
            ))}
          </div>
          <input
            type="text"
            value={regionSearch}
            onChange={(e) => setRegionSearch(e.target.value)}
            placeholder="지역명 또는 상품권명 빠른 필터 (예: 수원, 제주, 강남)"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-sky-500 text-sm outline-none mb-2"
          />
          <select
            value={selectedId}
            onChange={(e) => handleSelectRegion(e.target.value)}
            className="w-full px-3.5 py-3 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-900 focus:border-sky-500 outline-none"
          >
            {filteredRegions.map((r) => (
              <option key={r.id} value={r.id}>
                [{r.sidoShort} {r.sigungu}] {r.name} — {r.benefit.discountRate}% / 월 {formatManwon(r.benefit.monthlyLimit)}
              </option>
            ))}
          </select>
        </div>

        {/* Monthly Spend */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="text-sm font-bold text-slate-900">2. 월 예상 지역화폐 사용 금액</label>
            <span className="text-lg font-extrabold text-sky-700">{formatManwon(monthlySpend)}</span>
          </div>
          <input
            type="range"
            min={100000}
            max={1500000}
            step={50000}
            value={monthlySpend}
            onChange={(e) => setMonthlySpend(Number(e.target.value))}
            className="w-full accent-sky-600 cursor-pointer"
          />
          <div className="flex justify-between text-[11px] text-slate-400 mt-1">
            <span>10만 원</span>
            <span>50만 원</span>
            <span>100만 원</span>
            <span>150만 원</span>
          </div>
          {monthlySpend > effectiveLimit && (
            <p className="mt-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              월 구매한도({formatManwon(effectiveLimit)}) 초과분은 할인 미적용 일반 결제로 계산되며, 소득공제 30%는 전액 반영됩니다.
            </p>
          )}
        </div>

        {/* Custom Overrides */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 rounded-xl p-4">
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1.5">
              할인/캐시백율 (%) <span className="font-normal text-slate-400">직접 조정 가능</span>
            </label>
            <input
              type="number"
              min={0}
              max={25}
              step={0.5}
              value={effectiveDiscount}
              onChange={(e) => setCustomDiscount(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-bold text-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1.5">
              월 할인 구매한도 (원)
            </label>
            <input
              type="number"
              min={100000}
              max={2000000}
              step={50000}
              value={effectiveLimit}
              onChange={(e) => setCustomLimit(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-bold text-slate-900"
            />
          </div>
        </div>

        {/* Tax Bracket & Traditional Market Ratio */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-bold text-slate-900 mb-2">
              3. 연말정산 소득세율 구간
            </label>
            <select
              value={taxRate}
              onChange={(e) => setTaxRate(Number(e.target.value))}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-medium text-slate-800"
            >
              {TAX_BRACKETS.map((b) => (
                <option key={b.rate} value={b.rate}>
                  {b.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <div className="flex justify-between mb-2">
              <label className="text-sm font-bold text-slate-900">4. 전통시장 사용 비중 (40% 공제)</label>
              <span className="text-sm font-bold text-teal-700">{marketRatio}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={10}
              value={marketRatio}
              onChange={(e) => setMarketRatio(Number(e.target.value))}
              className="w-full accent-teal-600 cursor-pointer mt-1.5"
            />
          </div>
        </div>
      </div>

      {/* Right: Results */}
      <div className="lg:col-span-5 flex flex-col gap-4">
        <div className="bg-gradient-to-br from-slate-900 via-sky-950 to-teal-950 text-white rounded-2xl p-6 shadow-lg">
          <div className="flex items-center justify-between text-xs text-sky-200 mb-2">
            <span>{selectedRegion?.sigungu} · {selectedRegion?.name}</span>
            <span className="px-2 py-0.5 rounded-full bg-white/15 font-semibold">
              실질 체감 혜택 {result.effectiveReturnRate.toFixed(1)}%
            </span>
          </div>
          <p className="text-sm text-slate-300">연간 총 예상 절약 금액 (할인 + 연말정산)</p>
          <p className="text-4xl font-black tracking-tight mt-1 text-amber-300">
            {formatWon(result.totalAnnualSavings)}
          </p>

          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="bg-white/10 rounded-xl p-3.5">
              <span className="text-xs text-sky-200 block">직접 할인·캐시백 (연)</span>
              <strong className="text-xl font-extrabold block mt-0.5">
                {formatWon(result.annualDiscountBenefit)}
              </strong>
              <span className="text-[11px] text-slate-300">
                월 {formatWon(result.monthlyDiscountBenefit)}
              </span>
            </div>
            <div className="bg-white/10 rounded-xl p-3.5">
              <span className="text-xs text-teal-200 block">연말정산 예상 환급</span>
              <strong className="text-xl font-extrabold block mt-0.5">
                {formatWon(result.estimatedTaxRefund)}
              </strong>
              <span className="text-[11px] text-slate-300">
                소득공제 {formatManwon(result.annualTaxDeductionBase)}
              </span>
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-white/15 space-y-2 text-xs">
            <div className="flex justify-between text-slate-200">
              <span>일반 신용카드(15% 공제) 대비 추가 절세액</span>
              <strong className="text-emerald-300">+{formatWon(result.extraTaxAdvantageOverCreditCard)}</strong>
            </div>
            <div className="flex justify-between text-slate-300">
              <span>연간 총 사용액</span>
              <span>{formatWon(result.annualSpend)}</span>
            </div>
          </div>
        </div>

        {/* Comparison Bar */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
          <h4 className="font-bold text-sm text-slate-900">신용카드 vs 지역사랑상품권 연말정산 비교</h4>
          <div className="space-y-2.5">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-semibold text-sky-700">{selectedRegion?.name} (30~40% 공제 + 할인)</span>
                <span className="font-bold text-slate-900">{formatWon(result.totalAnnualSavings)}</span>
              </div>
              <div className="h-3 rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full bg-gradient-to-r from-sky-500 to-teal-500 rounded-full" style={{ width: '100%' }} />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-600">일반 신용카드 (15% 소득공제만 반영)</span>
                <span className="font-semibold text-slate-700">{formatWon(result.creditCardComparisonRefund)}</span>
              </div>
              <div className="h-3 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-slate-400 rounded-full"
                  style={{
                    width: `${Math.max(
                      8,
                      Math.min(100, Math.round((result.creditCardComparisonRefund / Math.max(1, result.totalAnnualSavings)) * 100))
                    )}%`,
                  }}
                />
              </div>
            </div>
          </div>
          {selectedRegion && (
            <a
              href={`/gift/${selectedRegion.id}`}
              className="mt-2 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold transition"
            >
              {selectedRegion.name} 앱 설치 & 가맹점 보기 →
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
