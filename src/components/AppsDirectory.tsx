import React, { useMemo, useState } from 'react';
import type { AppMaster, RegionSummary } from '../lib/types';
import { APP_GROUPS, getAppGroup } from '../lib/visuals';

interface Props {
  apps: AppMaster[];
  regions: RegionSummary[];
}

export default function AppsDirectory({ apps, regions }: Props) {
  const [activeGroup, setActiveGroup] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [expandedAppIds, setExpandedAppIds] = useState<Record<string, boolean>>({});

  const regionsByApp = useMemo(() => {
    const map = new Map<string, RegionSummary[]>();
    for (const r of regions) {
      const list = map.get(r.appId) || [];
      list.push(r);
      map.set(r.appId, list);
    }
    return map;
  }, [regions]);

  const groupStats = useMemo(() => {
    const stats: Record<string, { appCount: number; regionCount: number }> = {};
    for (const g of APP_GROUPS) {
      const groupApps = apps.filter((a) => g.appIds.includes(a.id));
      const regionCount = groupApps.reduce((sum, a) => sum + (regionsByApp.get(a.id)?.length || 0), 0);
      stats[g.id] = { appCount: groupApps.length, regionCount };
    }
    return stats;
  }, [apps, regionsByApp]);

  const filteredApps = useMemo(() => {
    const q = query.trim().toLowerCase();
    return apps.filter((app) => {
      const grp = getAppGroup(app.id);
      if (activeGroup !== 'all' && grp.id !== activeGroup) return false;
      if (!q) return true;
      const supported = regionsByApp.get(app.id) || [];
      const regionNames = supported.map((r) => `${r.sidoShort} ${r.sigungu} ${r.name}`).join(' ');
      const hay = `${app.name} ${app.shortName} ${app.provider} ${app.description} ${regionNames}`.toLowerCase();
      return hay.includes(q);
    });
  }, [apps, regionsByApp, activeGroup, query]);

  const groupedApps = useMemo(() => {
    return APP_GROUPS.map((g) => ({
      group: g,
      items: filteredApps.filter((a) => getAppGroup(a.id).id === g.id),
    })).filter((entry) => entry.items.length > 0);
  }, [filteredApps]);

  const toggleExpand = (id: string) => {
    setExpandedAppIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const renderAppCard = (app: AppMaster) => {
    const group = getAppGroup(app.id);
    const supported = regionsByApp.get(app.id) || [];
    const isExpanded = Boolean(expandedAppIds[app.id]);

    return (
      <article
        key={app.id}
        id={app.id}
        className="scroll-mt-24 bg-white rounded-2xl border border-slate-200 hover:border-sky-300 shadow-sm hover:shadow-md overflow-hidden flex flex-col justify-between transition"
      >
        <div>
          {/* Visual Card Header with Bespoke Category Thumbnail */}
          <div className="relative h-36 sm:h-40 w-full overflow-hidden bg-slate-900">
            <img
              src={group.image}
              alt={`${app.name} 썸네일`}
              loading="lazy"
              className="w-full h-full object-cover opacity-85"
            />
            <div
              className="absolute inset-0"
              style={{
                background: `linear-gradient(135deg, ${app.color}D9 0%, rgba(15, 23, 42, 0.72) 100%)`,
              }}
            />

            {/* Top badges */}
            <div className="absolute top-3 left-3.5 right-3.5 flex items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {app.supportedTypes.map((t) => (
                  <span
                    key={t}
                    className="px-2 py-0.5 rounded-full bg-white/95 text-slate-900 text-[11px] font-extrabold shadow-xs"
                  >
                    {t}
                  </span>
                ))}
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-slate-950/65 text-white text-[11px] font-bold backdrop-blur-xs">
                {supported.length}개 지자체 지원
              </span>
            </div>

            {/* Bottom Title Overlay */}
            <div className="absolute bottom-3 left-3.5 right-3.5 flex items-end gap-3 text-white">
              <div
                className="w-11 h-11 rounded-xl border-2 border-white/80 text-white font-black text-sm flex items-center justify-center shrink-0 shadow-md"
                style={{ backgroundColor: app.color }}
              >
                {app.shortName.slice(0, 2)}
              </div>
              <div className="min-w-0">
                <p className="text-[11px] text-white/80 font-semibold truncate">{app.provider}</p>
                <h3 className="text-lg font-black leading-tight truncate">
                  <a href={`/apps/${app.id}`} className="hover:underline">
                    {app.name}
                  </a>
                </h3>
              </div>
            </div>
          </div>

          {/* Card Body */}
          <div className="p-4 sm:p-5 space-y-4">
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed line-clamp-2">{app.description}</p>

            {/* Primary Download Buttons */}
            <div className="grid grid-cols-2 gap-2">
              <a
                href={app.androidUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition"
              >
                ▶ Google Play
              </a>
              <a
                href={app.iosUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold transition"
              >
                 App Store
              </a>
            </div>

            {/* Quick Supported Preview Chips */}
            {supported.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {supported.slice(0, 5).map((r) => (
                  <a
                    key={r.id}
                    href={`/gift/${r.id}`}
                    className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-sky-100 text-slate-700 hover:text-sky-800 text-[11px] font-semibold transition"
                  >
                    {r.sidoShort} {r.sigungu}
                  </a>
                ))}
                {supported.length > 5 && (
                  <span className="px-2 py-0.5 rounded-md bg-slate-50 text-slate-500 text-[11px] font-semibold">
                    +{supported.length - 5}곳
                  </span>
                )}
              </div>
            )}

            {/* Expandable 4-Step Guide & All Supported Regions */}
            {isExpanded && (
              <div className="pt-3 border-t border-slate-100 space-y-4">
                <div className="space-y-2">
                  <p className="text-xs font-extrabold text-slate-800">4단계 설치 · 충전 순서</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {app.installSteps.map((s) => (
                      <div key={s.step} className="bg-slate-50 rounded-xl p-3 border border-slate-100">
                        <div className="flex items-center gap-1.5 mb-1">
                          <span className="w-4 h-4 rounded-full bg-sky-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                            {s.step}
                          </span>
                          <strong className="text-xs text-slate-900">{s.title}</strong>
                        </div>
                        <p className="text-[11.5px] text-slate-600 leading-relaxed">{s.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {supported.length > 5 && (
                  <div>
                    <p className="text-xs font-extrabold text-slate-800 mb-2">지원 지자체 바로가기 ({supported.length}곳)</p>
                    <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto pr-1">
                      {supported.map((r) => (
                        <a
                          key={r.id}
                          href={`/gift/${r.id}`}
                          className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-sky-100 text-slate-700 hover:text-sky-800 text-[11px] font-medium transition"
                        >
                          {r.sidoShort} {r.sigungu} ({r.name})
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Card Footer */}
        <div className="px-4 sm:px-5 py-3 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
          <button
            type="button"
            onClick={() => toggleExpand(app.id)}
            className="font-bold text-slate-700 hover:text-sky-700 transition"
          >
            {isExpanded ? '설치 가이드 접기 ▲' : '4단계 설치법 · 지원지역 펼치기 ▼'}
          </button>
          <a href={`/apps/${app.id}`} className="font-extrabold text-sky-700 hover:underline shrink-0">
            전용 상세 페이지 →
          </a>
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-7">
      {/* 4 Visual App Category Thumbnail Cards */}
      <section aria-label="앱 유형별 분류">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
            유형별 공식 앱 한눈에 선택
          </h2>
          {activeGroup !== 'all' && (
            <button
              type="button"
              onClick={() => setActiveGroup('all')}
              className="text-xs font-bold text-sky-600 hover:underline"
            >
              전체 {apps.length}개 앱 모두 보기
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {APP_GROUPS.map((g) => {
            const isSelected = activeGroup === g.id;
            const st = groupStats[g.id] || { appCount: 0, regionCount: 0 };
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => setActiveGroup((prev) => (prev === g.id ? 'all' : g.id))}
                className={`group text-left rounded-2xl overflow-hidden border bg-white transition shadow-sm hover:shadow-md flex flex-col ${
                  isSelected
                    ? 'border-sky-600 ring-2 ring-sky-200'
                    : 'border-slate-200 hover:border-sky-300'
                }`}
              >
                <div className="relative aspect-[16/9] w-full overflow-hidden bg-slate-100">
                  <img
                    src={g.image}
                    alt={g.title}
                    loading="eager"
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                  />
                  <div className={`absolute inset-0 bg-gradient-to-t ${g.accentGradient} opacity-80`} />
                  <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-1">
                    <span className="px-2 py-0.5 rounded-full bg-white/95 text-slate-900 text-[11px] font-extrabold">
                      {g.badge}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-900/75 text-white text-[11px] font-bold">
                      앱 {st.appCount}종
                    </span>
                  </div>
                  <div className="absolute bottom-2.5 left-3 right-3 text-white">
                    <h3 className="font-extrabold text-sm sm:text-[15px] leading-snug">{g.title}</h3>
                  </div>
                </div>
                <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <p className="text-[11.5px] text-slate-600 truncate">{g.subtitle}</p>
                  <span className={`text-xs font-bold shrink-0 ${isSelected ? 'text-sky-700' : 'text-slate-400 group-hover:text-sky-600'}`}>
                    {isSelected ? '선택됨 ✓' : '보기 →'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Smart Region-to-App Search Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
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
            placeholder="내 지역명 또는 앱 이름을 입력하세요 (예: 수원, 강남구, 부산, 경주, chak)"
            className="w-full pl-11 pr-14 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-sky-500 outline-none text-sm transition"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-700"
            >
              지우기
            </button>
          )}
        </div>
        <div className="flex items-center justify-between sm:justify-end gap-2 text-xs text-slate-500 shrink-0">
          <span>
            표시 중인 앱 <strong className="text-slate-900">{filteredApps.length}</strong>종
          </span>
        </div>
      </div>

      {/* Grouped Visual App Cards */}
      {groupedApps.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
          <p className="font-bold text-slate-700">일치하는 공식 앱을 찾지 못했습니다.</p>
          <p className="text-xs text-slate-500 mt-1">지역 시·군명(예: 수원, 청주, 제주)이나 앱 이름으로 다시 검색해 보세요.</p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setActiveGroup('all');
            }}
            className="mt-4 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
          >
            전체 앱 보기
          </button>
        </div>
      ) : (
        <div className="space-y-9">
          {groupedApps.map(({ group, items }) => (
            <section key={group.id} className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-2 pb-2 border-b border-slate-200">
                <div>
                  <span className="text-[11px] font-extrabold text-sky-600 uppercase tracking-wider">
                    {group.badge}
                  </span>
                  <h2 className="text-xl font-black text-slate-900">{group.title}</h2>
                  <p className="text-xs text-slate-500 mt-0.5">{group.subtitle}</p>
                </div>
                <span className="text-xs font-bold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full">
                  {items.length}개 공식 앱
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {items.map(renderAppCard)}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
