import React, { useState } from 'react';
import type { SiteSettings } from '../../lib/types';

interface AuditCheck {
  label: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

interface SiteAuditResult {
  ok: boolean;
  mode: 'site';
  base: string;
  checkedAt: string;
  sitemapCount: number;
  rssCount: number;
  summary: { pass: number; warn: number; fail: number; total: number };
  checks: AuditCheck[];
}

interface SingleAuditResult {
  ok: boolean;
  mode: 'single';
  checkedAt: string;
  path: string;
  url: string;
  statusCode: number;
  latencyMs: number;
  summary: { pass: number; warn: number; fail: number; total: number };
  checks: AuditCheck[];
  meta: {
    title: string;
    description: string;
    canonical: string;
    ogTitle: string;
    ogDesc: string;
    h1s: string[];
    jsonLdTypes: string[];
  };
}

interface Props {
  settings: SiteSettings;
  onNotify: (msg: string, type?: 'ok' | 'err') => void;
}

const SAMPLE_PATHS = [
  { label: '홈 (/)', path: '/' },
  { label: '전국 상품권', path: '/regions' },
  { label: '서울사랑상품권', path: '/gift/seoul-main' },
  { label: '부산 동백전 가맹점', path: '/gift/busan-main/merchants' },
  { label: '월초 캘린더', path: '/calendar' },
  { label: '절약 계산기', path: '/calculator' },
  { label: '오픈런 가이드 글', path: '/articles/monthly-openrun-tips' },
];

export default function SeoAuditPanel({ settings, onNotify }: Props) {
  const [siteAudit, setSiteAudit] = useState<SiteAuditResult | null>(null);
  const [busySite, setBusySite] = useState(false);

  const [inspectPath, setInspectPath] = useState('/gift/seoul-main');
  const [singleAudit, setSingleAudit] = useState<SingleAuditResult | null>(null);
  const [busySingle, setBusySingle] = useState(false);

  const runSiteAudit = async () => {
    setBusySite(true);
    try {
      const res = await fetch('/api/admin/seo-audit');
      const json = (await res.json()) as SiteAuditResult;
      if (!res.ok || !json.ok) {
        onNotify('사이트 전체 SEO 점검 중 오류가 발생했습니다.', 'err');
      } else {
        setSiteAudit(json);
        onNotify(`전체 ${json.summary.total}항목 점검 완료 (정상 ${json.summary.pass} · 주의 ${json.summary.warn} · 오류 ${json.summary.fail})`);
      }
    } catch {
      onNotify('네트워크 오류로 점검에 실패했습니다.', 'err');
    } finally {
      setBusySite(false);
    }
  };

  const runSingleAudit = async (pathOverride?: string) => {
    const target = (pathOverride ?? inspectPath).trim() || '/';
    if (pathOverride !== undefined) setInspectPath(target);
    setBusySingle(true);
    try {
      const res = await fetch(`/api/admin/seo-audit?path=${encodeURIComponent(target)}`);
      const json = (await res.json()) as SingleAuditResult & { error?: string };
      if (!res.ok || !json.ok) {
        onNotify(json.error || '단일 URL SEO 검사 실패', 'err');
      } else {
        setSingleAudit(json);
        onNotify(`${target} 정밀 진단 완료 (HTTP ${json.statusCode}, ${json.latencyMs}ms)`);
      }
    } catch {
      onNotify('URL 진단 요청에 실패했습니다.', 'err');
    } finally {
      setBusySingle(false);
    }
  };

  const statusBadge = (status: 'pass' | 'warn' | 'fail') => {
    if (status === 'pass') return <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[11px]">정상</span>;
    if (status === 'warn') return <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[11px]">주의</span>;
    return <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-bold text-[11px]">오류</span>;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900">SEO · 라이브 엔드포인트 정밀 진단</h1>
          <p className="text-sm text-slate-500">
            실제 운영 페이지의 HTTP 응답, 메타태그, Canonical, JSON-LD, robots.txt, sitemap.xml, rss.xml, ads.txt를 실시간 검사합니다.
          </p>
        </div>
        <button
          type="button"
          disabled={busySite}
          onClick={runSiteAudit}
          className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-bold shadow-sm"
        >
          {busySite ? '실시간 점검 실행 중...' : '⚡ 사이트 전체 14항목 라이브 점검 실행'}
        </button>
      </div>

      {/* Site-wide 14-point audit */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-bold text-slate-900">1. 사이트 핵심 엔드포인트 · SEO 종합 점검</h2>
            <p className="text-xs text-slate-500">
              대상 도메인: <code className="text-sky-700">{settings.siteUrl}</code>
              {siteAudit && ` · 최근 점검: ${siteAudit.checkedAt.slice(0, 19).replace('T', ' ')} UTC`}
            </p>
          </div>
          {siteAudit && (
            <div className="flex items-center gap-2 text-xs font-bold">
              <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">정상 {siteAudit.summary.pass}</span>
              <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800">주의 {siteAudit.summary.warn}</span>
              <span className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-700">오류 {siteAudit.summary.fail}</span>
            </div>
          )}
        </div>

        {!siteAudit ? (
          <div className="rounded-xl bg-slate-50 border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500 space-y-2">
            <p>우측 상단 <strong>[⚡ 사이트 전체 14항목 라이브 점검 실행]</strong> 버튼을 누르면 실제 라이브 페이지를 호출하여 즉시 진단합니다.</p>
            <p className="text-[11px] text-slate-400">
              점검 항목: 홈·상품권상세·가맹점·캘린더·아티클 · robots.txt · sitemap.xml · rss.xml · ads.txt · IndexNow 키 · 소유인증 · AdSense/NaverWCS · 404 방지
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {siteAudit.checks.map((c, i) => (
              <div
                key={i}
                className={`p-3 rounded-xl border text-xs flex items-start justify-between gap-3 ${
                  c.status === 'pass'
                    ? 'bg-emerald-50/40 border-emerald-200'
                    : c.status === 'warn'
                      ? 'bg-amber-50/50 border-amber-200'
                      : 'bg-rose-50/60 border-rose-200'
                }`}
              >
                <div className="min-w-0">
                  <strong className="text-slate-900 block">{c.label}</strong>
                  <span className="text-slate-600 break-all">{c.detail}</span>
                </div>
                <div className="shrink-0">{statusBadge(c.status)}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Single URL Deep Inspector */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div>
          <h2 className="font-bold text-slate-900">2. 단일 URL 정밀 SEO 검사기 & 검색결과(SERP) 미리보기</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            특정 상품권·가맹점·가이드 글 경로를 입력하면 제목/설명 글자수, Canonical, H1, JSON-LD, 사이트맵 포함 여부를 정밀 진단합니다.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {SAMPLE_PATHS.map((s) => (
            <button
              key={s.path}
              type="button"
              onClick={() => runSingleAudit(s.path)}
              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-sky-50 hover:text-sky-700 text-slate-600 text-[11px] font-bold transition"
            >
              {s.label}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runSingleAudit();
          }}
          className="flex flex-col sm:flex-row gap-2"
        >
          <input
            type="text"
            value={inspectPath}
            onChange={(e) => setInspectPath(e.target.value)}
            placeholder="/gift/busan-main 또는 /gift/busan-main/merchants"
            className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs font-mono"
          />
          <button
            type="submit"
            disabled={busySingle}
            className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold shrink-0"
          >
            {busySingle ? '분석 중...' : 'URL 정밀 검사'}
          </button>
        </form>

        {singleAudit && (
          <div className="space-y-4 pt-2 border-t border-slate-100">
            {/* SERP Preview */}
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-1">
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>구글 · 네이버 검색결과(SERP) 미리보기</span>
                <span className="font-mono">
                  HTTP {singleAudit.statusCode} · {singleAudit.latencyMs}ms · 통과 {singleAudit.summary.pass}/{singleAudit.summary.total}
                </span>
              </div>
              <div className="text-xs text-emerald-700 truncate">{singleAudit.meta.canonical || singleAudit.url}</div>
              <div className="text-base font-bold text-blue-700 leading-snug">{singleAudit.meta.title || '(제목 없음)'}</div>
              <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                {singleAudit.meta.description || '(메타 설명 없음)'}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {singleAudit.checks.map((c, i) => (
                <div
                  key={i}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <strong className="text-slate-900 block">{c.label}</strong>
                    <span className="text-slate-600 break-all">{c.detail}</span>
                  </div>
                  <div className="shrink-0">{statusBadge(c.status)}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
