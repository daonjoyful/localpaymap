import type { AppMaster, AppSummary, RegionItem, RegionSummary } from './types';

export const SIDO_LIST = [
  { code: 'seoul', name: '서울특별시', short: '서울' },
  { code: 'busan', name: '부산광역시', short: '부산' },
  { code: 'daegu', name: '대구광역시', short: '대구' },
  { code: 'incheon', name: '인천광역시', short: '인천' },
  { code: 'gwangju', name: '광주광역시', short: '광주' },
  { code: 'daejeon', name: '대전광역시', short: '대전' },
  { code: 'ulsan', name: '울산광역시', short: '울산' },
  { code: 'sejong', name: '세종특별자치시', short: '세종' },
  { code: 'gyeonggi', name: '경기도', short: '경기' },
  { code: 'gangwon', name: '강원특별자치도', short: '강원' },
  { code: 'chungbuk', name: '충청북도', short: '충북' },
  { code: 'chungnam', name: '충청남도', short: '충남' },
  { code: 'jeonbuk', name: '전북특별자치도', short: '전북' },
  { code: 'jeonnam', name: '전라남도', short: '전남' },
  { code: 'gyeongbuk', name: '경상북도', short: '경북' },
  { code: 'gyeongnam', name: '경상남도', short: '경남' },
  { code: 'jeju', name: '제주특별자치도', short: '제주' },
] as const;

export function toRegionSummary(r: RegionItem): RegionSummary {
  return {
    id: r.id,
    sidoCode: r.sidoCode,
    sidoName: r.sidoName,
    sidoShort: r.sidoShort,
    sidoOrder: r.sidoOrder,
    sigungu: r.sigungu,
    name: r.name,
    types: r.types,
    appId: r.appId,
    benefit: {
      discountRate: r.benefit.discountRate,
      specialDiscountRate: r.benefit.specialDiscountRate,
      benefitType: r.benefit.benefitType,
      monthlyLimit: r.benefit.monthlyLimit,
      holdingLimit: r.benefit.holdingLimit,
      issueSchedule: r.benefit.issueSchedule,
      budgetStatus: r.benefit.budgetStatus,
      allowNonResident: r.benefit.allowNonResident,
      isTravelHotspot: r.benefit.isTravelHotspot,
      populationDeclineBonus: r.benefit.populationDeclineBonus,
    },
  };
}

export function toAppSummary(a: AppMaster): AppSummary {
  return {
    id: a.id,
    name: a.name,
    shortName: a.shortName,
    provider: a.provider,
    color: a.color,
  };
}

export function formatManwon(amount: number): string {
  if (!amount) return '0원';
  if (amount >= 10000) {
    const man = amount / 10000;
    return `${Number.isInteger(man) ? man.toLocaleString('ko-KR') : man.toFixed(1)}만 원`;
  }
  return `${amount.toLocaleString('ko-KR')}원`;
}

export function formatWon(amount: number): string {
  return `${Math.round(amount).toLocaleString('ko-KR')}원`;
}

export function getBudgetStatusMeta(status: RegionItem['benefit']['budgetStatus']) {
  switch (status) {
    case 'active':
      return { label: '정상 발행중', className: 'bg-emerald-50 text-emerald-700 border-emerald-200', dot: 'bg-emerald-500' };
    case 'low':
      return { label: '예산 마감임박', className: 'bg-amber-50 text-amber-700 border-amber-200', dot: 'bg-amber-500' };
    case 'exhausted':
      return { label: '당월 예산소진', className: 'bg-rose-50 text-rose-700 border-rose-200', dot: 'bg-rose-500' };
  }
}

export function getNextMonthlyOpenInfo() {
  const nowKst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  const year = nowKst.getUTCFullYear();
  const month = nowKst.getUTCMonth(); // 0-indexed
  const day = nowKst.getUTCDate();

  let targetYear = year;
  let targetMonth = month;
  if (day > 1) {
    targetMonth = month + 1;
    if (targetMonth > 11) {
      targetMonth = 0;
      targetYear += 1;
    }
  }
  const targetDate = new Date(Date.UTC(targetYear, targetMonth, 1, 0, 0, 0));
  const todayStart = new Date(Date.UTC(year, month, day, 0, 0, 0));
  const diffDays = Math.max(0, Math.round((targetDate.getTime() - todayStart.getTime()) / 86400000));
  const targetLabel = `${targetYear}년 ${targetMonth + 1}월 1일`;
  const currentMonthStr = `${year}-${String(month + 1).padStart(2, '0')}`;
  const nextMonthStr = `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}`;

  return {
    diffDays,
    isToday: diffDays === 0,
    targetLabel,
    targetYear,
    targetMonth: targetMonth + 1,
    currentMonthStr,
    nextMonthStr,
  };
}

export interface SavingsCalculation {
  monthlyEligibleSpend: number;
  monthlyDiscountBenefit: number;
  annualDiscountBenefit: number;
  annualSpend: number;
  annualTaxDeductionBase: number;
  estimatedTaxRefund: number;
  creditCardComparisonRefund: number;
  extraTaxAdvantageOverCreditCard: number;
  totalAnnualSavings: number;
  effectiveReturnRate: number;
}

export function calculateLocalGiftSavings(params: {
  monthlySpend: number;
  monthlyLimit: number;
  discountRate: number;
  taxBracketRate: number;
  traditionalMarketRatio: number;
}): SavingsCalculation {
  const { monthlySpend, monthlyLimit, discountRate, taxBracketRate, traditionalMarketRatio } = params;
  const monthlyEligibleSpend = Math.min(monthlySpend, monthlyLimit);
  const monthlyDiscountBenefit = Math.round(monthlyEligibleSpend * (discountRate / 100));
  const annualDiscountBenefit = monthlyDiscountBenefit * 12;

  const annualSpend = monthlySpend * 12;
  const marketSpend = annualSpend * traditionalMarketRatio;
  const generalSpend = annualSpend * (1 - traditionalMarketRatio);

  const localDeduction = Math.min(generalSpend * 0.3, 3000000) + Math.min(marketSpend * 0.4, 1000000);
  const creditDeduction = Math.min(annualSpend * 0.15, 3000000);

  const effectiveTaxRate = taxBracketRate * 1.1;
  const estimatedTaxRefund = Math.round(localDeduction * effectiveTaxRate);
  const creditCardComparisonRefund = Math.round(creditDeduction * effectiveTaxRate);
  const extraTaxAdvantageOverCreditCard = Math.max(0, estimatedTaxRefund - creditCardComparisonRefund);

  const totalAnnualSavings = annualDiscountBenefit + estimatedTaxRefund;
  const effectiveReturnRate = annualSpend > 0 ? (totalAnnualSavings / annualSpend) * 100 : 0;

  return {
    monthlyEligibleSpend,
    monthlyDiscountBenefit,
    annualDiscountBenefit,
    annualSpend,
    annualTaxDeductionBase: Math.round(localDeduction),
    estimatedTaxRefund,
    creditCardComparisonRefund,
    extraTaxAdvantageOverCreditCard,
    totalAnnualSavings,
    effectiveReturnRate,
  };
}
