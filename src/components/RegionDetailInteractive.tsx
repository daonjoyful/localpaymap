import React, { useState } from 'react';
import type { AppMaster, RegionItem } from '../lib/types';
import { calculateLocalGiftSavings, formatManwon, formatWon } from '../lib/format';

interface Props {
  region: RegionItem;
  app: AppMaster;
}

const MERCHANT_OX_LIST = [
  { keyword: '음식점 식당 카페 빵집 치킨 피자', title: '동네 음식점 · 카페 · 베이커리', allowed: true, note: '연매출 30억 원 이하 가맹점 사용 가능 (프랜차이즈 가맹점 포함)' },
  { keyword: '병원 치과 한의원 약국 피부과 소아과', title: '동네 병원 · 치과 · 한의원 · 약국', allowed: true, note: '대형 종합병원 제외, 일반 병·의원 및 약국 대부분 가능' },
  { keyword: '학원 교습소 태권도 영어 수학 피아노', title: '학원 · 교습소 · 독서실', allowed: true, note: '연매출 기준 이하 동네 학원비 결제 가능' },
  { keyword: '전통시장 재래시장 수산시장', title: '전통시장 · 동네 마트 · 정육점', allowed: true, note: '전통시장 이용 시 연말정산 40% 소득공제 혜택!' },
  { keyword: '편의점 gs25 cu 세븐일레븐 이마트24', title: '편의점 (가맹점)', allowed: true, note: '개인 사업자 가맹 편의점은 가능 (일부 직영점 제외)' },
  { keyword: '미용실 네일샵 세탁소 안경원 주유소', title: '미용실 · 세탁소 · 안경원 · 동네 주유소', allowed: true, note: '가맹 등록된 소상공인 매장 및 연매출 기준 이하 주유소 가능' },
  { keyword: '이마트 홈플러스 롯데마트 코스트코 대형마트', title: '대형마트 (이마트·홈플러스·롯데마트 등)', allowed: false, note: '소상공인 보호 취지로 전국 공통 사용 불가' },
  { keyword: '백화점 아울렛 면세점 쇼핑몰', title: '백화점 · 대형 아울렛 · 복합쇼핑몰', allowed: false, note: '대규모 점포는 사용 불가' },
  { keyword: '스타벅스 직영 프랜차이즈', title: '대기업 직영 프랜차이즈 (예: 스타벅스)', allowed: false, note: '본사 직영점은 매출 기준 초과로 불가 (단, 개인 가맹점 프랜차이즈는 가능)' },
  { keyword: '쿠팡 배달의민족 온라인 쇼핑', title: '대형 온라인 쇼핑몰 · 일부 민간 배달앱', allowed: false, note: '온라인 대형몰 불가 (단, 지자체 공공배달앱·현장 만나서 결제는 가능)' },
  { keyword: '유흥 사행성 복권', title: '유흥업소 · 사행성 업종', allowed: false, note: '지역사랑상품권 법령상 사용 제한 업종' },
];

export default function RegionDetailInteractive({ region, app }: Props) {
  const [monthlySpend, setMonthlySpend] = useState(Math.min(500000, region.benefit.monthlyLimit));
  const [oxQuery, setOxQuery] = useState('');
  const [reportOpen, setReportOpen] = useState(false);
  const [reportType, setReportType] = useState<'discount' | 'budget' | 'link' | 'app' | 'other'>('discount');
  const [reportMsg, setReportMsg] = useState('');
  const [suggestedDiscount, setSuggestedDiscount] = useState(String(region.benefit.discountRate));
  const [suggestedBudget, setSuggestedBudget] = useState<'active' | 'low' | 'exhausted'>(region.benefit.budgetStatus);
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportDone, setReportDone] = useState(false);

  const calc = calculateLocalGiftSavings({
    monthlySpend,
    monthlyLimit: region.benefit.monthlyLimit,
    discountRate: region.benefit.discountRate,
    taxBracketRate: 0.15,
    traditionalMarketRatio: 0.2,
  });

  const oxFiltered = oxQuery.trim()
    ? MERCHANT_OX_LIST.filter((m) =>
        `${m.keyword} ${m.title} ${m.note}`.toLowerCase().includes(oxQuery.trim().toLowerCase())
      )
    : MERCHANT_OX_LIST;

  const trackAppClick = () => {
    if (typeof window !== 'undefined' && window.__trackEvent) {
      window.__trackEvent({ type: 'app_click', appId: app.id, regionId: region.id });
    }
  };

  const trackMerchantClick = () => {
    if (typeof window !== 'undefined' && window.__trackEvent) {
      window.__trackEvent({ type: 'merchant_click', regionId: region.id });
    }
  };

  const submitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportMsg.trim()) return;
    setReportSubmitting(true);
    try {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          regionId: region.id,
          regionName: `${region.sigungu} ${region.name}`,
          reportType,
          message: reportMsg.trim(),
          suggestedDiscountRate: reportType === 'discount' ? Number(suggestedDiscount) : undefined,
          suggestedBudgetStatus: reportType === 'budget' ? suggestedBudget : undefined,
        }),
      });
      if (res.ok) {
        setReportDone(true);
        setReportMsg('');
      }
    } finally {
      setReportSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Tracked App Download CTA Card */}
      <section id="app-download" className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <span className="inline-block px-2.5 py-1 rounded-md bg-sky-50 text-sky-700 text-xs font-bold mb-2">
              전용 앱 설치 및 다운로드
            </span>
            <h2 className="text-xl font-extrabold text-slate-900">{app.name}</h2>
            <p className="text-sm text-slate-600 mt-1">{app.description}</p>
            <p className="text-xs text-slate-400 mt-1">운영기관: {app.provider}</p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5 shrink-0">
            <a
              href={app.androidUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={trackAppClick}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold shadow-sm transition"
            >
              <span>▶</span> Google Play 다운로드
            </a>
            <a
              href={app.iosUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={trackAppClick}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-bold shadow-sm transition"
            >
              <span></span> App Store 다운로드
            </a>
          </div>
        </div>

        {/* 4-Step Beginner Friendly Install Guide */}
        <div className="mt-5">
          <h3 className="text-sm font-bold text-slate-900 mb-3">
            초보자도 3분 만에 끝내는 {app.shortName} 설치 · 충전 · 결제 방법
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {app.installSteps.map((s) => (
              <div key={s.step} className="bg-slate-50 rounded-xl p-4 border border-slate-100">
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="w-6 h-6 rounded-full bg-sky-600 text-white text-xs font-extrabold flex items-center justify-center">
                    {s.step}
                  </span>
                  <h4 className="font-bold text-sm text-slate-900">{s.title}</h4>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{s.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Merchant & Usage OX Quick Checker */}
      <section id="merchants" className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="inline-block px-2.5 py-1 rounded-md bg-teal-50 text-teal-700 text-xs font-bold mb-1.5">
              사용처 (가맹점) 조회 및 업종 안내
            </span>
            <h2 className="text-xl font-extrabold text-slate-900">{region.name} 가맹점 확인</h2>
            <p className="text-sm text-slate-600 mt-1">{region.merchants.summary}</p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <a
              href={`https://map.naver.com/p/search/${encodeURIComponent(`${region.sigungu} ${region.name} 가맹점`)}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={trackMerchantClick}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-sm transition"
            >
              네이버지도 검색 ↗
            </a>
            <a
              href={`https://map.kakao.com/?q=${encodeURIComponent(`${region.sigungu} ${region.name} 가맹점`)}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={trackMerchantClick}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs sm:text-sm font-bold shadow-sm transition"
            >
              카카오맵 검색 ↗
            </a>
            <a
              href={region.merchants.merchantSearchUrl || region.officialUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={trackMerchantClick}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-bold shadow-sm transition"
            >
              지자체 공식 조회 ↗
            </a>
          </div>
        </div>

        <div className="bg-teal-50/70 border border-teal-100 rounded-xl p-3.5 text-xs sm:text-sm text-teal-900">
          <strong>앱 내 가맹점 찾는 법:</strong> {region.merchants.merchantSearchTip}
        </div>

        {/* Fast OX search */}
        <div>
          <label className="block text-xs font-bold text-slate-600 mb-2">
            이곳에서도 쓸 수 있나요? 업종별 사용 가능 여부(OX) 빠른 검색
          </label>
          <input
            type="text"
            value={oxQuery}
            onChange={(e) => setOxQuery(e.target.value)}
            placeholder="궁금한 업종 입력 (예: 스타벅스, 병원, 학원, 이마트, 주유소, 편의점)"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-teal-500 outline-none text-sm"
          />
          <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {oxFiltered.map((item) => (
              <div
                key={item.title}
                className={`rounded-xl p-3 border text-xs sm:text-sm ${
                  item.allowed
                    ? 'bg-emerald-50/50 border-emerald-200/80'
                    : 'bg-rose-50/50 border-rose-200/80'
                }`}
              >
                <div className="flex items-center gap-2 font-bold">
                  <span
                    className={`px-1.5 py-0.5 rounded text-[11px] font-black ${
                      item.allowed ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
                    }`}
                  >
                    {item.allowed ? 'O 가능' : 'X 제한'}
                  </span>
                  <span className="text-slate-900">{item.title}</span>
                </div>
                <p className="text-xs text-slate-600 mt-1">{item.note}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Mini Savings Simulator */}
      <section className="bg-gradient-to-br from-slate-900 to-sky-950 text-white rounded-2xl p-6 shadow-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <span className="text-xs font-bold text-amber-300">{region.name} 맞춤 시뮬레이터</span>
            <h2 className="text-lg font-extrabold">내가 매달 쓰면 1년에 얼마를 아낄까?</h2>
          </div>
          <a href={`/calculator?region=${region.id}`} className="text-xs text-sky-300 hover:text-white underline">
            정밀 소득공제 계산기 열기 →
          </a>
        </div>

        <div className="mb-4">
          <div className="flex justify-between text-xs mb-1.5">
            <span className="text-slate-300">월 예상 사용 금액</span>
            <strong className="text-base text-amber-300">{formatManwon(monthlySpend)}</strong>
          </div>
          <input
            type="range"
            min={100000}
            max={Math.max(1000000, region.benefit.monthlyLimit)}
            step={50000}
            value={monthlySpend}
            onChange={(e) => setMonthlySpend(Number(e.target.value))}
            className="w-full accent-amber-400 cursor-pointer"
          />
        </div>

        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="bg-white/10 rounded-xl p-3">
            <span className="text-[11px] text-slate-300 block">연간 할인·캐시백</span>
            <strong className="text-base sm:text-lg font-extrabold text-white">
              {formatWon(calc.annualDiscountBenefit)}
            </strong>
          </div>
          <div className="bg-white/10 rounded-xl p-3">
            <span className="text-[11px] text-slate-300 block">예상 소득공제 환급</span>
            <strong className="text-base sm:text-lg font-extrabold text-teal-300">
              {formatWon(calc.estimatedTaxRefund)}
            </strong>
          </div>
          <div className="bg-amber-400/20 border border-amber-400/40 rounded-xl p-3">
            <span className="text-[11px] text-amber-200 block">연간 총 절약액</span>
            <strong className="text-base sm:text-lg font-black text-amber-300">
              {formatWon(calc.totalAnnualSavings)}
            </strong>
          </div>
        </div>
      </section>

      {/* Info Change Report Box */}
      <section className="bg-slate-100 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="font-bold text-sm text-slate-900">
            이번 달 할인율이나 예산 소진 상태가 바뀌었나요?
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            변동 사항을 제보해 주시면 관리자 확인 후 즉시 사이트에 반영합니다.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setReportOpen((v) => !v);
            setReportDone(false);
          }}
          className="px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-xs font-bold text-slate-800 shrink-0"
        >
          {reportOpen ? '닫기' : '정보 수정 제보하기'}
        </button>
      </section>

      {reportOpen && (
        <form onSubmit={submitReport} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
          {reportDone ? (
            <div className="p-4 rounded-xl bg-emerald-50 text-emerald-800 text-sm font-semibold">
              제보가 정상 접수되었습니다! 관리자 검토 후 빠르게 반영하겠습니다. 감사합니다.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">제보 유형</label>
                  <select
                    value={reportType}
                    onChange={(e) => setReportType(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                  >
                    <option value="discount">할인율 / 한도 변동</option>
                    <option value="budget">예산 소진 / 마감임박</option>
                    <option value="link">공식 링크 오류</option>
                    <option value="app">전용 앱 변경</option>
                    <option value="other">기타 내용</option>
                  </select>
                </div>
                {reportType === 'discount' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">변경된 할인율 (%)</label>
                    <input
                      type="number"
                      step="0.5"
                      value={suggestedDiscount}
                      onChange={(e) => setSuggestedDiscount(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                    />
                  </div>
                )}
                {reportType === 'budget' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">현재 예산 상태</label>
                    <select
                      value={suggestedBudget}
                      onChange={(e) => setSuggestedBudget(e.target.value as any)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                    >
                      <option value="active">정상 발행중</option>
                      <option value="low">예산 마감임박</option>
                      <option value="exhausted">당월 예산소진</option>
                    </select>
                  </div>
                )}
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">상세 내용</label>
                <textarea
                  required
                  rows={3}
                  value={reportMsg}
                  onChange={(e) => setReportMsg(e.target.value)}
                  placeholder="예: 12월부터 명절 특판으로 할인율이 10%로 상향되었습니다."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={reportSubmitting}
                className="px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-sm font-bold"
              >
                {reportSubmitting ? '전송 중...' : '제보 보내기'}
              </button>
            </>
          )}
        </form>
      )}
    </div>
  );
}
