import React, { useMemo, useState } from 'react';
import type { RegionSummary } from '../lib/types';
import { SIDO_LIST } from '../lib/format';

interface Props {
  regions: RegionSummary[];
}

// Stylized geographic SVG regions for South Korea's 17 metropolitan cities & provinces
// Render outer provinces first, then metropolitan cities on top so enclosed cities (서울·세종·대전·대구·광주) are never covered
const RENDER_ORDER = [
  'gyeonggi', 'gangwon', 'chungnam', 'chungbuk', 'gyeongbuk', 'jeonbuk', 'jeonnam', 'gyeongnam', 'jeju',
  'incheon', 'seoul', 'sejong', 'daejeon', 'daegu', 'ulsan', 'gwangju', 'busan',
];

const MAP_SHAPES: Record<string, { path: string; cx: number; cy: number }> = {
  incheon: { path: 'M58,72 L94,68 L100,98 L68,104 Z', cx: 79, cy: 87 },
  seoul: { path: 'M100,74 L134,74 L136,102 L100,102 Z', cx: 118, cy: 88 },
  gyeonggi: { path: 'M82,40 L158,36 L170,128 L90,134 L80,106 Z', cx: 148, cy: 116 },
  gangwon: { path: 'M160,32 L246,24 L276,114 L172,126 Z', cx: 216, cy: 76 },
  chungnam: { path: 'M68,136 L142,132 L148,198 L82,204 L60,172 Z', cx: 98, cy: 170 },
  sejong: { path: 'M126,148 L156,146 L158,170 L128,172 Z', cx: 142, cy: 159 },
  daejeon: { path: 'M130,174 L162,172 L164,198 L132,200 Z', cx: 147, cy: 186 },
  chungbuk: { path: 'M146,130 L206,124 L208,190 L160,196 L154,148 Z', cx: 184, cy: 158 },
  gyeongbuk: { path: 'M208,122 L286,118 L294,228 L206,226 L202,190 Z', cx: 256, cy: 164 },
  daegu: { path: 'M216,196 L254,194 L256,224 L218,226 Z', cx: 236, cy: 210 },
  ulsan: { path: 'M264,228 L300,228 L298,260 L264,258 Z', cx: 282, cy: 244 },
  jeonbuk: { path: 'M80,206 L172,200 L180,256 L78,260 Z', cx: 128, cy: 232 },
  gwangju: { path: 'M98,274 L136,274 L138,300 L100,300 Z', cx: 118, cy: 287 },
  jeonnam: { path: 'M60,262 L176,258 L174,342 L74,348 L52,304 Z', cx: 122, cy: 325 },
  gyeongnam: { path: 'M178,230 L264,230 L262,312 L176,318 Z', cx: 216, cy: 274 },
  busan: { path: 'M258,262 L298,264 L290,300 L254,296 Z', cx: 276, cy: 281 },
  jeju: { path: 'M88,374 L164,370 L168,398 L84,402 Z', cx: 126, cy: 387 },
};

export default function KoreaSidoMap({ regions }: Props) {
  const [hovered, setHovered] = useState<string>('seoul');

  const stats = useMemo(
    () =>
      SIDO_LIST.map((s) => {
        const list = regions.filter((r) => r.sidoCode === s.code);
        const maxRate = list.reduce((m, r) => Math.max(m, r.benefit.discountRate), 0);
        const top3 = [...list]
          .sort((a, b) => b.benefit.discountRate - a.benefit.discountRate || b.benefit.monthlyLimit - a.benefit.monthlyLimit)
          .slice(0, 3);
        return { ...s, count: list.length, maxRate, top3 };
      }),
    [regions]
  );

  const activeStat = stats.find((s) => s.code === hovered) || stats[0];

  return (
    <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-7 shadow-sm">
      <div className="flex flex-wrap items-end justify-between gap-2 mb-6">
        <div>
          <span className="text-xs font-bold text-sky-600 uppercase tracking-wide">INTERACTIVE KOREA MAP</span>
          <h2 className="font-extrabold text-xl sm:text-2xl text-slate-900">전국 17개 시·도 지역화폐 지도</h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            지도나 지역 버튼을 선택하면 해당 시·도의 모든 상품권과 최대 할인율을 바로 확인할 수 있습니다.
          </p>
        </div>
        <a href="/regions" className="text-xs sm:text-sm font-bold text-sky-600 hover:underline">
          전국 {regions.length}개 전체 보기 →
        </a>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Left: Interactive SVG Korea Map */}
        <div className="lg:col-span-5 bg-gradient-to-b from-sky-50/70 to-slate-50 rounded-2xl border border-slate-100 p-4 flex flex-col items-center">
          <svg
            viewBox="0 0 340 420"
            className="w-full max-w-[300px] h-auto select-none"
            role="img"
            aria-label="대한민국 17개 시·도 지역사랑상품권 지도"
          >
            {RENDER_ORDER.map((code) => {
              const s = stats.find((x) => x.code === code);
              const shape = MAP_SHAPES[code];
              if (!s || !shape) return null;
              const isActive = hovered === s.code;
              const highBonus = s.maxRate >= 10;
              return (
                <a
                  key={s.code}
                  href={`/regions/${s.code}`}
                  onMouseEnter={() => setHovered(s.code)}
                  onFocus={() => setHovered(s.code)}
                  className="cursor-pointer outline-none"
                >
                  <path
                    d={shape.path}
                    fill={isActive ? '#0284c7' : highBonus ? '#bae6fd' : '#e2e8f0'}
                    stroke="#ffffff"
                    strokeWidth={isActive ? 2.5 : 1.5}
                    className="transition-colors duration-150"
                  />
                  <text
                    x={shape.cx}
                    y={shape.cy}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={s.code === 'sejong' || s.code === 'gwangju' ? '9' : '11'}
                    fontWeight="800"
                    fill={isActive ? '#ffffff' : '#0f172a'}
                    className="pointer-events-none"
                  >
                    {s.short}
                  </text>
                </a>
              );
            })}
          </svg>
          <div className="flex items-center gap-4 text-[11px] text-slate-500 mt-2">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-sky-200 border border-sky-300" /> 최대 10%+ 우대 지역 포함
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-sky-600" /> 선택 지역
            </span>
          </div>
        </div>

        {/* Right: Active Sido Spotlight + 17 Tiles */}
        <div className="lg:col-span-7 space-y-4">
          {/* Active Region Preview Box */}
          <div className="rounded-2xl bg-slate-900 text-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-black">{activeStat.name}</span>
                <span className="px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 text-xs font-bold">
                  {activeStat.count}개 상품권
                </span>
                <span className="px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 text-xs font-bold">
                  최대 {activeStat.maxRate}%
                </span>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {activeStat.top3.map((r) => (
                  <a
                    key={r.id}
                    href={`/gift/${r.id}`}
                    className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-slate-100 transition"
                  >
                    {r.name} ({r.benefit.discountRate}%)
                  </a>
                ))}
              </div>
            </div>
            <a
              href={`/regions/${activeStat.code}`}
              className="px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs font-extrabold whitespace-nowrap text-center transition shrink-0"
            >
              {activeStat.short} 전체 보기 →
            </a>
          </div>

          {/* 17 Sido Grid */}
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
            {stats.map((s) => {
              const isActive = hovered === s.code;
              return (
                <a
                  key={s.code}
                  href={`/regions/${s.code}`}
                  onMouseEnter={() => setHovered(s.code)}
                  className={`rounded-xl border px-3 py-2.5 transition flex flex-col justify-between ${
                    isActive
                      ? 'border-sky-500 bg-sky-50 shadow-sm'
                      : 'border-slate-200 bg-slate-50/70 hover:bg-white hover:border-sky-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-slate-900 text-xs sm:text-sm">{s.short}</span>
                    <span className="text-[10px] font-bold text-slate-500">{s.count}</span>
                  </div>
                  <span className={`text-[11px] font-extrabold mt-1 ${s.maxRate >= 10 ? 'text-sky-700' : 'text-slate-600'}`}>
                    최대 {s.maxRate}%
                  </span>
                </a>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
