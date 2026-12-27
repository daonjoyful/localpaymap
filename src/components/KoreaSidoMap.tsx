import React from 'react';
import type { RegionItem } from '../lib/types';
import { SIDO_LIST } from '../lib/format';

interface Props {
  regions: RegionItem[];
}

// Grid coordinates approximating South Korea's geographic layout for a crisp, fast interactive tile map
const TILE_POSITIONS: Record<string, { col: number; row: number }> = {
  incheon: { col: 1, row: 1 },
  seoul: { col: 2, row: 1 },
  gyeonggi: { col: 3, row: 1 },
  gangwon: { col: 4, row: 1 },
  chungnam: { col: 1, row: 2 },
  sejong: { col: 2, row: 2 },
  chungbuk: { col: 3, row: 2 },
  gyeongbuk: { col: 4, row: 2 },
  daejeon: { col: 2, row: 3 },
  jeonbuk: { col: 1, row: 3 },
  daegu: { col: 3, row: 3 },
  ulsan: { col: 4, row: 3 },
  gwangju: { col: 1, row: 4 },
  jeonnam: { col: 2, row: 4 },
  gyeongnam: { col: 3, row: 4 },
  busan: { col: 4, row: 4 },
  jeju: { col: 2, row: 5 },
};

export default function KoreaSidoMap({ regions }: Props) {
  const stats = SIDO_LIST.map((s) => {
    const list = regions.filter((r) => r.sidoCode === s.code);
    const maxRate = list.reduce((m, r) => Math.max(m, r.benefit.discountRate), 0);
    return { ...s, count: list.length, maxRate };
  });

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h2 className="font-extrabold text-lg text-slate-900">전국 17개 시·도 한눈에 찾기</h2>
          <p className="text-xs sm:text-sm text-slate-500">
            지역을 클릭하면 해당 시·도의 모든 상품권과 최대 할인율을 바로 확인합니다.
          </p>
        </div>
        <a href="/regions" className="text-xs font-bold text-sky-600 hover:underline">
          전체 목록 보기 →
        </a>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {stats.map((s) => {
          const pos = TILE_POSITIONS[s.code];
          const highDiscount = s.maxRate >= 10;
          return (
            <a
              key={s.code}
              href={`/regions/${s.code}`}
              style={pos ? { gridColumnStart: undefined } : undefined}
              className={`group rounded-xl border p-3.5 transition flex flex-col justify-between ${
                highDiscount
                  ? 'border-sky-200 bg-gradient-to-br from-sky-50/70 to-teal-50/40 hover:border-sky-400 hover:shadow-sm'
                  : 'border-slate-200 bg-slate-50/70 hover:border-sky-300 hover:bg-white'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-slate-900 group-hover:text-sky-700 text-sm sm:text-base">
                  {s.short}
                </span>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600">
                  {s.count}개
                </span>
              </div>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-[11px] text-slate-500 truncate">{s.name}</span>
                <span className={`text-xs font-extrabold ${highDiscount ? 'text-sky-700' : 'text-slate-700'}`}>
                  최대 {s.maxRate}%
                </span>
              </div>
            </a>
          );
        })}
      </div>
    </div>
  );
}
