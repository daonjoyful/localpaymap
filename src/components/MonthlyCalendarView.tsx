import React, { useMemo, useState } from 'react';
import type { MonthlyNotice, RegionSummary } from '../lib/types';
import { SIDO_LIST, formatManwon, getBudgetStatusMeta, getNextMonthlyOpenInfo } from '../lib/format';

interface Props {
  regions: RegionSummary[];
  notices: MonthlyNotice[];
}

const CATEGORY_COLORS: Record<MonthlyNotice['category'], string> = {
  발행일정: 'bg-sky-100 text-sky-800 border-sky-200',
  할인상향: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  예산소진: 'bg-rose-100 text-rose-800 border-rose-200',
  명절특판: 'bg-amber-100 text-amber-800 border-amber-200',
  제도변경: 'bg-indigo-100 text-indigo-800 border-indigo-200',
};

export default function MonthlyCalendarView({ regions, notices }: Props) {
  const [noticeCategory, setNoticeCategory] = useState<string>('all');
  const [slotTab, setSlotTab] = useState<'morning9' | 'morning10' | 'midnight' | 'always'>('morning9');
  const [slotSido, setSlotSido] = useState<string>('all');

  const openInfo = useMemo(() => getNextMonthlyOpenInfo(), []);

  const filteredNotices = useMemo(() => {
    return notices.filter((n) => noticeCategory === 'all' || n.category === noticeCategory);
  }, [notices, noticeCategory]);

  const buckets = useMemo(() => {
    const midnight: RegionSummary[] = [];
    const morning9: RegionSummary[] = [];
    const morning10: RegionSummary[] = [];
    const always: RegionSummary[] = [];

    for (const r of regions) {
      const sch = r.benefit.issueSchedule || '';
      if (sch.includes('0시') || sch.includes('00:')) {
        midnight.push(r);
      } else if (sch.includes('상시')) {
        always.push(r);
      } else if (sch.includes('10시')) {
        morning10.push(r);
      } else {
        morning9.push(r);
      }
    }
    return { midnight, morning9, morning10, always };
  }, [regions]);

  const currentSlotList = useMemo(() => {
    const list = buckets[slotTab];
    return slotSido === 'all' ? list : list.filter((r) => r.sidoCode === slotSido);
  }, [buckets, slotTab, slotSido]);

  const downloadIcs = () => {
    const y = openInfo.targetYear;
    const m = String(openInfo.targetMonth).padStart(2, '0');
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//LocalPayMap//Monthly OpenRun//KO',
      'BEGIN:VEVENT',
      `DTSTART:${y}${m}01T085000`,
      `DTEND:${y}${m}01T092000`,
      'RRULE:FREQ=MONTHLY;BYMONTHDAY=1',
      'SUMMARY:[로컬페이맵] 지역사랑상품권 매월 1일 충전 오픈런 알림',
      'DESCRIPTION:매월 1일 오전 9시~10시 지역사랑상품권 예산 발행 시간입니다. https://localpay.fairy93.com/calendar',
      'BEGIN:VALARM',
      'TRIGGER:-PT10M',
      'ACTION:DISPLAY',
      'DESCRIPTION:지역사랑상품권 충전 오픈 10분 전입니다!',
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'localpay-monthly-openrun.ics';
    a.click();
    URL.revokeObjectURL(url);
  };

  const googleCalUrl = useMemo(() => {
    const y = openInfo.targetYear;
    const m = String(openInfo.targetMonth).padStart(2, '0');
    const params = new URLSearchParams({
      action: 'TEMPLATE',
      text: '[로컬페이맵] 지역사랑상품권 월초 충전 오픈런',
      dates: `${y}${m}01T085000/${y}${m}01T092000`,
      recur: 'RRULE:FREQ=MONTHLY;BYMONTHDAY=1',
      details: '매월 1일 오전 9시~10시 지역사랑상품권 할인 충전 시간입니다. https://localpay.fairy93.com/calendar',
    });
    return `https://calendar.google.com/calendar/render?${params.toString()}`;
  }, [openInfo]);

  return (
    <div className="space-y-8">
      {/* D-Day Open-Run Hero Banner */}
      <section className="bg-gradient-to-br from-slate-900 via-sky-950 to-teal-950 text-white rounded-3xl p-6 sm:p-8 shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/20 text-amber-300 text-xs font-extrabold">
              <span>다음 정기 발행일: {openInfo.targetLabel}</span>
              <span>·</span>
              <span>{openInfo.isToday ? '오늘 오픈!' : `D-${openInfo.diffDays}`}</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
              매월 1일 충전 오픈런, 미리 알림 받아두세요
            </h2>
            <p className="text-sm text-slate-300 max-w-2xl leading-relaxed">
              전국 160여 개 지자체는 매월 1일 오전 0시~10시에 당월 할인 예산을 일괄 오픈합니다.
              캘린더에 매월 반복 알림을 등록해 두면 예산 조기 소진 전에 놓치지 않고 충전할 수 있습니다.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row lg:flex-col gap-2.5 shrink-0">
            <a
              href={googleCalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-5 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-sm text-center shadow-sm transition"
            >
              Google 캘린더 반복 알림 추가 ↗
            </a>
            <button
              type="button"
              onClick={downloadIcs}
              className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold text-xs sm:text-sm transition"
            >
              아이폰 · 삼성 캘린더(.ics) 저장 ↓
            </button>
          </div>
        </div>
      </section>

      {/* Monthly Policy & Changes Feed */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <span className="text-xs font-bold text-sky-600 uppercase">MONTHLY POLICY FEED</span>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">이달의 월초 발표 · 정책 변동 소식</h2>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {['all', '발행일정', '할인상향', '명절특판', '예산소진', '제도변경'].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setNoticeCategory(cat)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold transition ${
                  noticeCategory === cat
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {cat === 'all' ? '전체' : cat}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredNotices.map((n) => {
            const sidoObj = SIDO_LIST.find((s) => s.code === n.sidoCode);
            return (
              <article
                key={n.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:border-sky-300 transition flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold border ${CATEGORY_COLORS[n.category]}`}>
                      {n.category}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-semibold">
                      {sidoObj ? sidoObj.short : '전국'}
                    </span>
                    <span className="text-[11px] text-slate-400 ml-auto">{n.month}</span>
                  </div>
                  <h3 className="font-extrabold text-base text-slate-900 leading-snug">{n.title}</h3>
                  <p className="text-xs sm:text-sm text-slate-600 mt-1.5 leading-relaxed">{n.summary}</p>
                </div>
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="font-semibold text-sky-700">{n.eventDate || '상시 참고'}</span>
                  {n.regionId ? (
                    <a href={`/gift/${n.regionId}`} className="font-bold text-slate-700 hover:text-sky-700">
                      해당 지역 상세 보기 →
                    </a>
                  ) : n.linkUrl ? (
                    <a href={n.linkUrl} className="font-bold text-slate-700 hover:text-sky-700">
                      자세히 보기 →
                    </a>
                  ) : (
                    <span className="text-slate-400">등록일 {n.createdAt}</span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Time-slot Issuance Schedule */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900">시간대별 전국 발행 일정표</h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              발행 시간대를 눌러 우리 동네 상품권이 언제 열리는지 확인하세요.
            </p>
          </div>
          <select
            value={slotSido}
            onChange={(e) => setSlotSido(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 bg-slate-50"
          >
            <option value="all">전국 시·도 전체</option>
            {SIDO_LIST.map((s) => (
              <option key={s.code} value={s.code}>{s.name}</option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          {[
            { key: 'morning9', title: '매월 1일 09:00', sub: '경기·강원·충청·전라·경상', count: buckets.morning9.length },
            { key: 'morning10', title: '오전 10:00 / 공지일', sub: '서울 자치구 · 세종 여민전', count: buckets.morning10.length },
            { key: 'always', title: '상시 충전 (예산 내)', sub: '부산 · 인천 · 제주', count: buckets.always.length },
            { key: 'midnight', title: '매월 1일 00:15', sub: '대구로페이 등 자정 오픈', count: buckets.midnight.length },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setSlotTab(t.key as any)}
              className={`text-left p-4 rounded-xl border transition ${
                slotTab === t.key
                  ? 'bg-sky-50 border-sky-400 ring-2 ring-sky-100'
                  : 'bg-slate-50 border-slate-200 hover:bg-white'
              }`}
            >
              <div className="flex items-center justify-between">
                <strong className="text-sm font-extrabold text-slate-900">{t.title}</strong>
                <span className="px-2 py-0.5 rounded-full bg-white text-sky-700 text-xs font-extrabold border border-slate-200">
                  {t.count}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">{t.sub}</p>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[460px] overflow-y-auto pr-1">
          {currentSlotList.map((r) => {
            const st = getBudgetStatusMeta(r.benefit.budgetStatus);
            return (
              <a
                key={r.id}
                href={`/gift/${r.id}`}
                className="rounded-xl border border-slate-200 hover:border-sky-300 p-3.5 flex items-center justify-between gap-3 transition bg-white"
              >
                <div className="min-w-0">
                  <span className="text-[11px] font-bold text-slate-500 block">
                    {r.sidoShort} · {r.sigungu}
                  </span>
                  <strong className="text-sm font-extrabold text-slate-900 truncate block">{r.name}</strong>
                  <span className="text-[11px] text-slate-500 block truncate mt-0.5">{r.benefit.issueSchedule}</span>
                </div>
                <div className="text-right shrink-0">
                  <strong className="text-base font-black text-sky-700 block">{r.benefit.discountRate}%</strong>
                  <span className="text-[11px] text-slate-500 block">{formatManwon(r.benefit.monthlyLimit)}</span>
                  <span className={`inline-block mt-1 px-1.5 py-0.5 rounded text-[10px] font-bold border ${st.className}`}>
                    {st.label}
                  </span>
                </div>
              </a>
            );
          })}
        </div>
      </section>
    </div>
  );
}
