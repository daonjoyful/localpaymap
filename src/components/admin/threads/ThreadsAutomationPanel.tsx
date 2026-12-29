import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { RegionItem } from '../../../lib/types';
import type {
  ThreadsAccount,
  ThreadsEnvHealth,
  ThreadsLog,
  ThreadsMetric,
  ThreadsPost,
  ThreadsPostStatus,
  ThreadsSchedule,
  ThreadsTemplate,
  ThreadsTopicType,
} from '../../../lib/threads/types';
import { CARD_STYLES, renderThreadsCardPng } from './cardRenderer';

type SubTab = 'dashboard' | 'queue' | 'calendar' | 'templates' | 'settings' | 'metrics' | 'logs';

interface Props {
  regions: RegionItem[];
  onNotify: (msg: string, type?: 'ok' | 'err') => void;
}

const STATUS_META: Record<ThreadsPostStatus, { label: string; badge: string }> = {
  draft: { label: '초안', badge: 'bg-slate-100 text-slate-700' },
  pending_approval: { label: '승인 대기', badge: 'bg-amber-100 text-amber-800' },
  approved: { label: '승인됨', badge: 'bg-sky-100 text-sky-800' },
  scheduled: { label: '예약됨', badge: 'bg-indigo-100 text-indigo-800' },
  publishing: { label: '발행 중', badge: 'bg-violet-100 text-violet-800' },
  published: { label: '발행 완료', badge: 'bg-emerald-100 text-emerald-800' },
  failed: { label: '실패', badge: 'bg-rose-100 text-rose-700' },
  rejected: { label: '반려', badge: 'bg-slate-200 text-slate-500' },
};

const TOPIC_LABELS: Record<ThreadsTopicType, string> = {
  ranking: '월 · 할인율·한도 랭킹',
  region: '화 · 지역 상품권 집중',
  travel: '수 · 여행지·타지역민',
  calculator: '목 · 절약액·소득공제',
  weekend: '금 · 주말 여행·시장',
  app: '토 · 앱 설치·충전',
  guide: '일 · 환불·규정 가이드',
};

const PATTERN_META: Record<string, { label: string; color: string }> = {
  observation: { label: '현실 관찰', color: 'text-rose-600' },
  checklist: { label: '핵심 체크리스트', color: 'text-sky-700' },
  versus: { label: '토론·역발상', color: 'text-amber-700' },
  analogy: { label: '쉬운 비유', color: 'text-indigo-700' },
  daily_life: { label: '일상 공감', color: 'text-emerald-700' },
  thread3: { label: '심층 타래', color: 'text-violet-700' },
};

function fmtShortKst(iso?: string | null): string {
  if (!iso) return '미예약';
  try {
    const d = new Date(new Date(iso).getTime() + 9 * 3600000);
    return d.toISOString().slice(5, 16).replace('T', ' ');
  } catch {
    return iso;
  }
}

const WEEKDAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'];

function fmtKst(iso?: string | null): string {
  if (!iso) return '-';
  try {
    const d = new Date(new Date(iso).getTime() + 9 * 3600000);
    return d.toISOString().slice(0, 16).replace('T', ' ');
  } catch {
    return iso;
  }
}

export default function ThreadsAutomationPanel({ regions, onNotify }: Props) {
  const [subTab, setSubTab] = useState<SubTab>('dashboard');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [health, setHealth] = useState<ThreadsEnvHealth | null>(null);
  const [account, setAccount] = useState<ThreadsAccount | null>(null);
  const [accounts, setAccounts] = useState<ThreadsAccount[]>([]);
  const [schedule, setSchedule] = useState<ThreadsSchedule | null>(null);
  const [summary, setSummary] = useState({
    pendingApproval: 0,
    publishedToday: 0,
    failedCount: 0,
    scheduledCount: 0,
    views7d: 0,
    replies7d: 0,
    sessions7d: 0,
    views30d: 0,
    replies30d: 0,
    sessions30d: 0,
  });
  const [failedPosts, setFailedPosts] = useState<ThreadsPost[]>([]);
  const [todayPosts, setTodayPosts] = useState<ThreadsPost[]>([]);

  // Queue state
  const [posts, setPosts] = useState<ThreadsPost[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [editingPost, setEditingPost] = useState<ThreadsPost | null>(null);
  const [cardStyleDraft, setCardStyleDraft] = useState('sky-gradient');
  const [genTopic, setGenTopic] = useState<'' | ThreadsTopicType>('');
  const [genRegionId, setGenRegionId] = useState('');
  const [genDate, setGenDate] = useState(new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10));
  const [dryRunPreview, setDryRunPreview] = useState<any>(null);

  // Calendar month state
  const [calMonth, setCalMonth] = useState(new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 7));

  // Templates state
  const [templates, setTemplates] = useState<ThreadsTemplate[]>([]);
  const [editingTemplate, setEditingTemplate] = useState<Partial<ThreadsTemplate> | null>(null);

  // Metrics & Logs state
  const [metricsItems, setMetricsItems] = useState<Array<{ post: ThreadsPost; metric: ThreadsMetric | null }>>([]);
  const [byTopic, setByTopic] = useState<Array<{ topic: string; count: number; views: number; likes: number; replies: number; sessions: number }>>([]);
  const [byWeekday, setByWeekday] = useState<Array<{ weekday: number; count: number; views: number; replies: number; sessions: number }>>([]);
  const [logs, setLogs] = useState<ThreadsLog[]>([]);
  const [logLevelFilter, setLogLevelFilter] = useState<'all' | 'info' | 'warn' | 'error'>('all');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [dashRes, postsRes, tplRes, setRes, metRes, logRes] = await Promise.all([
        fetch('/api/admin/threads/dashboard'),
        fetch('/api/admin/threads/posts'),
        fetch('/api/admin/threads/templates'),
        fetch('/api/admin/threads/settings'),
        fetch('/api/admin/threads/metrics'),
        fetch('/api/admin/threads/logs'),
      ]);
      const [dash, postsJson, tplJson, setJson, metJson, logJson] = await Promise.all([
        dashRes.json() as Promise<any>,
        postsRes.json() as Promise<any>,
        tplRes.json() as Promise<any>,
        setRes.json() as Promise<any>,
        metRes.json() as Promise<any>,
        logRes.json() as Promise<any>,
      ]);
      if (dash.health) setHealth(dash.health);
      setAccount(dash.account || null);
      if (dash.summary) setSummary(dash.summary);
      setFailedPosts(dash.failedPosts || []);
      setTodayPosts(dash.todayPosts || []);
      setPosts(postsJson.posts || []);
      setTemplates(tplJson.templates || []);
      setAccounts(setJson.accounts || []);
      setSchedule(setJson.schedule || dash.schedule || null);
      setMetricsItems(metJson.items || []);
      setByTopic(metJson.byTopic || []);
      setByWeekday(metJson.byWeekday || []);
      setLogs(logJson.logs || []);
    } catch {
      onNotify('스레드 자동화 데이터를 불러오지 못했습니다.', 'err');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const filteredPosts = useMemo(() => {
    return posts.filter((p) => statusFilter === 'all' || p.status === statusFilter);
  }, [posts, statusFilter]);

  const calendarDays = useMemo(() => {
    const [y, m] = calMonth.split('-').map(Number);
    const totalDays = new Date(y, m, 0).getDate();
    const firstWeekday = new Date(y, m - 1, 1).getDay();
    const byDate: Record<string, ThreadsPost[]> = {};
    for (const p of posts) {
      const ref = p.scheduled_at || p.created_at;
      const kstDate = new Date(new Date(ref).getTime() + 9 * 3600000).toISOString().slice(0, 10);
      if (!byDate[kstDate]) byDate[kstDate] = [];
      byDate[kstDate].push(p);
    }
    const cells: Array<{ dateStr: string | null; day: number | null; weekday: number; items: ThreadsPost[] }> = [];
    for (let i = 0; i < firstWeekday; i++) cells.push({ dateStr: null, day: null, weekday: i, items: [] });
    for (let d = 1; d <= totalDays; d++) {
      const ds = `${calMonth}-${String(d).padStart(2, '0')}`;
      cells.push({ dateStr: ds, day: d, weekday: (firstWeekday + d - 1) % 7, items: byDate[ds] || [] });
    }
    return cells;
  }, [calMonth, posts]);

  const tokenDaysLeft = useMemo(() => {
    if (!account?.token_expires_at) return null;
    return Math.ceil((new Date(account.token_expires_at).getTime() - Date.now()) / 86400000);
  }, [account]);

  const handleInitSchema = async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/admin/threads/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'init_schema' }),
      });
      const json = (await res.json()) as any;
      if (res.ok && json.ok) {
        onNotify(`Neon 스키마 초기화 완료 (${(json.tables || []).length}개 테이블)`);
        await loadAll();
      } else {
        onNotify(json.error || 'Neon 스키마 초기화 실패', 'err');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleGenerate = async (overrideDate?: string) => {
    setBusy(true);
    try {
      const res = await fetch('/api/admin/threads/posts/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dateStr: overrideDate || genDate,
          topicType: genTopic || undefined,
          regionId: genRegionId || undefined,
        }),
      });
      const json = (await res.json()) as any;
      if (!res.ok || !json.ok) {
        onNotify(json.error || '초안 생성 실패', 'err');
        return;
      }
      if (json.dryRun) {
        setDryRunPreview(json.preview);
        onNotify(json.message || '샘플 초안 미리보기가 생성되었습니다.');
      } else {
        setDryRunPreview(null);
        onNotify(
          json.duplicateWarning
            ? `초안 생성 완료 (주의: ${json.duplicateWarning})`
            : '새 스레드 초안이 발행 큐에 등록되었습니다.'
        );
        await loadAll();
        setSubTab('queue');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSavePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPost) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/threads/posts/${editingPost.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingPost),
      });
      const json = (await res.json()) as any;
      if (res.ok && json.ok) {
        onNotify('게시물 내용이 저장되었습니다.');
        setEditingPost(json.post);
        await loadAll();
      } else {
        onNotify(json.error || '저장 실패', 'err');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateAndUploadCard = async (post: ThreadsPost) => {
    setBusy(true);
    try {
      const dataUrl = renderThreadsCardPng({
        headline: post.source_data?.imageHeadline || post.title,
        subtext: post.source_data?.imageSubtext || '',
        regionName: post.region_name,
        sourceData: post.source_data,
        styleKey: cardStyleDraft,
      });
      const res = await fetch(`/api/admin/threads/posts/${post.id}/image`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataUrl }),
      });
      const json = (await res.json()) as any;
      if (res.ok && json.ok) {
        onNotify('1080×1350 한글 카드 이미지가 R2에 업로드되었습니다.');
        if (editingPost && editingPost.id === post.id) {
          setEditingPost({ ...editingPost, media_url: json.media_url, media_type: 'IMAGE' });
        }
        await loadAll();
      } else {
        onNotify(json.error || '카드 이미지 업로드 실패', 'err');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleFileUploadCard = async (post: ThreadsPost, file: File) => {
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(`/api/admin/threads/posts/${post.id}/image`, { method: 'POST', body: fd });
      const json = (await res.json()) as any;
      if (res.ok && json.ok) {
        onNotify('카드 이미지가 교체되었습니다.');
        if (editingPost && editingPost.id === post.id) {
          setEditingPost({ ...editingPost, media_url: json.media_url, media_type: 'IMAGE' });
        }
        await loadAll();
      } else {
        onNotify(json.error || '이미지 교체 실패', 'err');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDeletePost = async (id: string) => {
    if (!confirm('이 게시물 초안을 완전히 삭제하시겠습니까? (첨부 카드 이미지도 함께 삭제됩니다)')) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/threads/posts/${id}`, { method: 'DELETE' });
      const json = (await res.json()) as any;
      if (res.ok && json.ok) {
        onNotify('게시물 초안이 삭제되었습니다.');
        if (editingPost?.id === id) setEditingPost(null);
        await loadAll();
      } else {
        onNotify(json.error || '삭제 실패', 'err');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleFactAction = async (id: string, action: 'recheck' | 'sync_and_regenerate') => {
    if (
      action === 'sync_and_regenerate' &&
      !confirm('실시간 Google 검색 최신값으로 사이트 상품권 DB를 업데이트하고 초안을 재생성하시겠습니까?')
    ) {
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/threads/posts/${id}/sync-fact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const json = (await res.json()) as any;
      if (res.ok && json.ok) {
        onNotify(
          action === 'sync_and_regenerate'
            ? '최신 검색값을 사이트 DB에 반영하고 초안을 재생성했습니다. 카드 이미지를 다시 생성해 주세요.'
            : '실시간 Google 검색 팩트체크를 갱신했습니다.'
        );
        if (editingPost?.id === id && json.post) setEditingPost(json.post);
        await loadAll();
      } else {
        onNotify(json.error || '팩트체크 처리 실패', 'err');
      }
    } finally {
      setBusy(false);
    }
  };

  const postAction = async (id: string, action: 'approve' | 'reject' | 'publish' | 'retry' | 'unschedule', body?: any) => {
    if (action === 'publish' && !confirm('이 게시물을 연결된 Threads 계정에 즉시 발행하시겠습니까?')) return;
    if (action === 'unschedule' && !confirm('이 게시물의 예약을 해제하고 초안 상태로 되돌리시겠습니까?')) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/threads/posts/${id}/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body || {}),
      });
      const json = (await res.json()) as any;
      if (res.ok && json.ok) {
        const labels = {
          approve: '예약 승인되었습니다.',
          reject: '반려되었습니다.',
          publish: 'Threads에 발행되었습니다!',
          retry: '재시도 발행 완료!',
          unschedule: '예약이 해제되어 초안으로 이동했습니다.',
        };
        onNotify(labels[action]);
        await loadAll();
      } else {
        onNotify(json.error || `${action} 실패`, 'err');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schedule) return;
    setBusy(true);
    try {
      const res = await fetch('/api/admin/threads/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ schedule }),
      });
      const json = (await res.json()) as any;
      if (res.ok && json.ok) {
        setSchedule(json.schedule);
        onNotify('스레드 자동화 설정이 저장되었습니다.');
        await loadAll();
      } else {
        onNotify(json.error || '설정 저장 실패', 'err');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTemplate) return;
    setBusy(true);
    try {
      const isNew = !editingTemplate.id;
      const res = await fetch('/api/admin/threads/templates', {
        method: isNew ? 'POST' : 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...editingTemplate, bumpVersion: !isNew }),
      });
      const json = (await res.json()) as any;
      if (res.ok && json.ok) {
        onNotify(isNew ? '새 템플릿이 등록되었습니다.' : `템플릿 수정 완료 (v${json.template?.version})`);
        setEditingTemplate(null);
        await loadAll();
      } else {
        onNotify(json.error || '템플릿 저장 실패', 'err');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteTemplate = async (id: string) => {
    if (!confirm('이 템플릿을 삭제하시겠습니까?')) return;
    const res = await fetch(`/api/admin/threads/templates?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) {
      onNotify('템플릿이 삭제되었습니다.');
      await loadAll();
    }
  };

  const handleSyncMetrics = async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/admin/threads/metrics', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      const json = (await res.json()) as any;
      if (res.ok && json.ok) {
        onNotify(`지표 수집 완료 (${json.metricsUpdated || 0}건${json.tokenRefreshed ? ', 토큰 갱신됨' : ''})`);
        await loadAll();
      } else {
        onNotify(json.error || '지표 수집 실패', 'err');
      }
    } finally {
      setBusy(false);
    }
  };

  const subTabs: Array<{ key: SubTab; label: string; badge?: number }> = [
    { key: 'dashboard', label: '대시보드' },
    { key: 'queue', label: '발행 큐', badge: summary.pendingApproval || undefined },
    { key: 'calendar', label: '캘린더' },
    { key: 'templates', label: '템플릿', badge: templates.length || undefined },
    { key: 'settings', label: '계정·설정' },
    { key: 'metrics', label: '성과' },
    { key: 'logs', label: '로그', badge: summary.failedCount || undefined },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900">스레드 자동화 (Threads)</h1>
          <p className="text-sm text-slate-500">
            전국 지역사랑상품권 구조화 데이터 기반 초안 생성 · 승인 발행 · 1080×1350 한글 카드 · UTM 성과 추적 (Neon Postgres)
          </p>
        </div>
        <button
          type="button"
          onClick={loadAll}
          disabled={loading}
          className="px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700"
        >
          {loading ? '불러오는 중...' : '새로고침 ↻'}
        </button>
      </div>

      {/* Sub-tab Navigation (7 tabs) */}
      <div className="flex flex-wrap gap-1.5 bg-white rounded-2xl border border-slate-200 p-2 shadow-sm">
        {subTabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setSubTab(t.key)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition ${
              subTab === t.key ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <span>{t.label}</span>
            {t.badge !== undefined && (
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${subTab === t.key ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'}`}>
                {t.badge}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Environment & Neon Readiness Banner */}
      {health && (!health.databaseConnected || !health.schemaReady) && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 space-y-3 text-xs text-amber-950">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="text-sm">⚠ Neon Postgres 연결 또는 스키마 초기화가 필요합니다</strong>
            {health.databaseConnected && !health.schemaReady && (
              <button
                type="button"
                disabled={busy}
                onClick={handleInitSchema}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white font-bold"
              >
                ⚡ Neon threads_* 테이블 원클릭 생성
              </button>
            )}
          </div>
          <p className="leading-relaxed">
            {!health.databaseConnected
              ? 'Cloudflare Pages 환경변수(시크릿)에 Neon Pooled 연결 문자열(DATABASE_URL)을 등록하면 발행 큐·캘린더·템플릿·로그가 영구 저장됩니다. DB 연결 전에도 아래 [샘플 초안 미리보기]로 생성 결과를 바로 테스트할 수 있습니다.'
              : 'Neon DB에 연결되었지만 threads_* 테이블이 아직 생성되지 않았습니다. 우측 버튼 또는 npm run migrate:threads를 실행하세요.'}
          </p>
          <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
            <span className={`px-2 py-0.5 rounded-full ${health.databaseConnected ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'}`}>
              DATABASE_URL {health.databaseConnected ? '연결됨' : '미설정'}
            </span>
            <span className={`px-2 py-0.5 rounded-full ${health.geminiConfigured ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-200 text-amber-900'}`}>
              GEMINI_API_KEY {health.geminiConfigured ? '설정됨' : '미설정(구조화 폴백)'}
            </span>
            <span className={`px-2 py-0.5 rounded-full ${health.threadsOAuthConfigured ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'}`}>
              THREADS_APP {health.threadsOAuthConfigured ? '설정됨' : '미설정'}
            </span>
            <span className={`px-2 py-0.5 rounded-full ${health.encryptionConfigured ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'}`}>
              TOKEN_ENCRYPTION_KEY {health.encryptionConfigured ? 'OK' : '미설정'}
            </span>
            <span className={`px-2 py-0.5 rounded-full ${health.cronSecretConfigured ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'}`}>
              CRON_SECRET {health.cronSecretConfigured ? 'OK' : '미설정'}
            </span>
            <span className={`px-2 py-0.5 rounded-full ${health.r2MediaConfigured ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-200 text-amber-900'}`}>
              R2(THREADS_MEDIA) {health.r2MediaConfigured ? '연결됨' : '미바인딩'}
            </span>
          </div>
        </div>
      )}

      {/* ==================== 1. DASHBOARD ==================== */}
      {subTab === 'dashboard' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <span className="text-xs font-bold text-slate-500">연결 계정 · 토큰 만료</span>
              <strong className="text-lg font-black text-slate-900 block mt-1 truncate">
                {account ? `@${account.username}` : '미연결'}
              </strong>
              <span className={`text-xs font-semibold ${tokenDaysLeft !== null && tokenDaysLeft <= 10 ? 'text-rose-600' : 'text-slate-500'}`}>
                {account?.token_expires_at ? `만료 ${account.token_expires_at.slice(0, 10)} (D-${tokenDaysLeft})` : '계정·설정 탭에서 연결'}
              </span>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <span className="text-xs font-bold text-slate-500">자동화 상태 · 승인 모드</span>
              <strong className={`text-2xl font-black block mt-1 ${schedule?.is_enabled && health?.envAutomationEnabled ? 'text-emerald-700' : 'text-slate-400'}`}>
                {schedule?.is_enabled && health?.envAutomationEnabled ? 'ON (가동 중)' : 'OFF (대기)'}
              </strong>
              <span className="text-xs text-slate-500">
                승인 모드 {schedule?.approval_mode !== false ? 'ON' : 'OFF'} · 일 {schedule?.posts_per_day || 1}건
              </span>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <span className="text-xs font-bold text-slate-500">승인 대기 · 오늘 발행</span>
              <strong className="text-3xl font-black text-amber-600 block mt-1">
                {summary.pendingApproval}건
              </strong>
              <span className="text-xs text-slate-500">
                오늘 발행 {summary.publishedToday}건 · 예약 {summary.scheduledCount}건
              </span>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <span className="text-xs font-bold text-slate-500">최근 7일 / 30일 조회 · 유입</span>
              <strong className="text-2xl font-black text-sky-700 block mt-1">
                {summary.views7d.toLocaleString()} / {summary.views30d.toLocaleString()}
              </strong>
              <span className="text-xs text-slate-500">
                답글 {summary.replies7d}/{summary.replies30d} · 링크 유입 {summary.sessions7d}/{summary.sessions30d}
              </span>
            </div>
          </div>

          {/* Quick Draft Generator */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-extrabold text-sm text-slate-900">초안 즉시 생성 · 샘플 테스트</h2>
                <p className="text-slate-500">요일별 자동 로테이션 또는 원하는 소재·지역을 지정해 구조화 데이터 기반으로 초안을 생성합니다.</p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleGenerate()}
                className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-bold"
              >
                {busy ? '생성 중...' : health?.schemaReady ? '✨ 초안 생성 후 큐 등록' : '✨ 샘플 초안 미리보기 (Dry-Run)'}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-bold text-slate-600 mb-1">기준 날짜 (KST)</label>
                <input type="date" value={genDate} onChange={(e) => setGenDate(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">소재 유형 (비우면 요일 자동)</label>
                <select value={genTopic} onChange={(e) => setGenTopic(e.target.value as any)} className="w-full px-3 py-2 rounded-lg border border-slate-200">
                  <option value="">요일별 자동 로테이션</option>
                  {(Object.keys(TOPIC_LABELS) as ThreadsTopicType[]).map((k) => (
                    <option key={k} value={k}>{TOPIC_LABELS[k]}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">특정 지역 지정 (선택)</label>
                <select value={genRegionId} onChange={(e) => setGenRegionId(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200">
                  <option value="">90일 중복 제외 자동 선정</option>
                  {regions.slice(0, 196).map((r) => (
                    <option key={r.id} value={r.id}>{r.sidoShort} {r.sigungu} - {r.name} ({r.benefit.discountRate}%)</option>
                  ))}
                </select>
              </div>
            </div>

            {dryRunPreview && (
              <div className="rounded-xl bg-slate-50 border border-sky-200 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <strong className="text-sky-800">미리보기 결과 ({dryRunPreview.generator} · {dryRunPreview.topic_type})</strong>
                  <span className="text-slate-400">{dryRunPreview.body_text?.length || 0} / 500자</span>
                </div>
                <p className="whitespace-pre-wrap text-slate-800 bg-white p-3 rounded-lg border border-slate-200 leading-relaxed">
                  {dryRunPreview.body_text}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {(dryRunPreview.hashtags || []).map((h: string) => (
                    <span key={h} className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 font-bold">#{h}</span>
                  ))}
                </div>
                <div className="text-[11px] text-slate-500 break-all">UTM 링크: {dryRunPreview.target_url}</div>
              </div>
            )}
          </div>

          {/* Today Status & Failed Jobs */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
              <h2 className="font-bold text-slate-900 text-sm">오늘 발행 · 예약 현황 ({todayPosts.length})</h2>
              {todayPosts.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">오늘 예정된 게시물이 없습니다.</p>
              ) : (
                <div className="space-y-2 text-xs">
                  {todayPosts.map((p) => (
                    <div key={p.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <strong className="text-slate-900 block truncate">{p.title}</strong>
                        <span className="text-slate-500">{p.region_name} · 예약 {fmtKst(p.scheduled_at)}</span>
                      </div>
                      <span className={`px-2 py-0.5 rounded-full font-bold text-[11px] shrink-0 ${STATUS_META[p.status]?.badge}`}>
                        {STATUS_META[p.status]?.label}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
              <h2 className="font-bold text-rose-700 text-sm">실패한 작업 · 재시도 필요 ({failedPosts.length})</h2>
              {failedPosts.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">실패한 작업이 없습니다.</p>
              ) : (
                <div className="space-y-2 text-xs">
                  {failedPosts.map((p) => (
                    <div key={p.id} className="p-3 rounded-xl bg-rose-50/70 border border-rose-200 space-y-1.5">
                      <div className="flex justify-between font-bold text-rose-900">
                        <span className="truncate">{p.title}</span>
                        <span>재시도 {p.retry_count}/3</span>
                      </div>
                      <p className="text-rose-700">{p.last_error || '오류 상세 없음'}</p>
                      <button
                        type="button"
                        disabled={busy || p.retry_count >= 3}
                        onClick={() => postAction(p.id, 'retry')}
                        className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold disabled:opacity-40"
                      >
                        안전한 재시도
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== 2. QUEUE ==================== */}
      {subTab === 'queue' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'draft', 'pending_approval', 'approved', 'scheduled', 'publishing', 'published', 'failed', 'rejected'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                    statusFilter === st ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {st === 'all' ? `전체 (${posts.length})` : `${STATUS_META[st].label} (${posts.filter((p) => p.status === st).length})`}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleGenerate()}
                className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-bold"
              >
                + 오늘 초안 생성
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  if (!confirm('오늘부터 3일치(하루 3건 · 총 9건) 예약 초안을 일괄 생성하시겠습니까?')) return;
                  setBusy(true);
                  try {
                    const res = await fetch('/api/admin/threads/posts/generate', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ dateStr: genDate, batchDays: 3 }),
                    });
                    const j = (await res.json()) as any;
                    if (res.ok && j.ok) {
                      onNotify(`3일치 예약 초안 ${j.createdCount || 0}건이 생성되었습니다.`);
                      await loadAll();
                    } else {
                      onNotify(j.error || '일괄 생성 실패', 'err');
                    }
                  } finally {
                    setBusy(false);
                  }
                }}
                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold"
              >
                ⚡ 3일치 일괄 예약 생성 (9건)
              </button>
            </div>
          </div>

          {editingPost && (
            <form onSubmit={handleSavePost} className="bg-white rounded-2xl border-2 border-sky-300 p-6 shadow-md space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <h3 className="text-sm font-extrabold text-slate-900">
                  게시물 편집 · 미리보기 ({editingPost.region_name})
                </h3>
                <button type="button" onClick={() => setEditingPost(null)} className="text-slate-400 hover:text-slate-700 font-bold">
                  닫기 ✕
                </button>
              </div>
              {editingPost.source_data?.duplicateWarning && (
                <div className="rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-2 text-amber-900 font-bold">
                  ⚠ {editingPost.source_data.duplicateWarning}
                </div>
              )}
              {editingPost.source_data?.unverifiedWarning && !editingPost.source_data?.manuallyReviewed && (
                <div className="rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-2 text-amber-900 font-bold">
                  ⚠ {editingPost.source_data.unverifiedWarning}
                </div>
              )}
              {editingPost.source_data?.factCheck && editingPost.source_data.factCheck.status !== 'not_applicable' && (
                <div
                  className={`rounded-xl border px-4 py-3 space-y-2 ${
                    editingPost.source_data.factCheck.status === 'mismatch'
                      ? 'bg-rose-50 border-rose-300 text-rose-950'
                      : editingPost.source_data.factCheck.status === 'verified_match'
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                        : 'bg-slate-50 border-slate-300 text-slate-800'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong>
                      {editingPost.source_data.factCheck.status === 'mismatch'
                        ? '🚨 실시간 Google 검색 불일치 감지 (발행 차단됨)'
                        : editingPost.source_data.factCheck.status === 'verified_match'
                          ? '✅ 실시간 Google 검색 최신 공지 일치 확인'
                          : '🔍 실시간 Google 검색 확인 필요'}
                    </strong>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleFactAction(editingPost.id, 'recheck')}
                        className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 font-bold hover:bg-slate-100"
                      >
                        🔍 재검색
                      </button>
                      {(editingPost.source_data.factCheck.liveDiscountRate || editingPost.source_data.factCheck.liveMonthlyLimit) && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleFactAction(editingPost.id, 'sync_and_regenerate')}
                          className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold"
                        >
                          ✅ 최신값으로 사이트 DB 반영 · 초안 재생성
                        </button>
                      )}
                    </div>
                  </div>
                  {editingPost.source_data.factCheck.mismatchDetails && (
                    <div className="font-bold text-rose-800">{editingPost.source_data.factCheck.mismatchDetails}</div>
                  )}
                  <p className="leading-relaxed">{editingPost.source_data.factCheck.summary}</p>
                  {editingPost.source_data.factCheck.sources?.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-0.5 text-[11px]">
                      {editingPost.source_data.factCheck.sources.map((s, i) => (
                        <a
                          key={i}
                          href={s.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline font-semibold hover:opacity-75"
                        >
                          출처 {i + 1}: {s.title} ↗
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 space-y-3">
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">제목 (카드 헤드라인)</label>
                    <input
                      type="text"
                      value={editingPost.title}
                      onChange={(e) => setEditingPost({ ...editingPost, title: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between mb-1">
                      <label className="font-bold text-slate-600">Threads 본문</label>
                      <span className={editingPost.body_text.length > 500 ? 'text-rose-600 font-bold' : 'text-emerald-700 font-bold'}>
                        {editingPost.body_text.length} / 500자
                      </span>
                    </div>
                    <textarea
                      rows={8}
                      value={editingPost.body_text}
                      onChange={(e) => setEditingPost({ ...editingPost, body_text: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 leading-relaxed"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-600 mb-1">해시태그 (쉼표 구분, 최대 5개)</label>
                      <input
                        type="text"
                        value={(editingPost.hashtags || []).join(', ')}
                        onChange={(e) =>
                          setEditingPost({
                            ...editingPost,
                            hashtags: e.target.value.split(',').map((s) => s.trim().replace(/^#+/, '')).filter(Boolean).slice(0, 5),
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-200"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-600 mb-1">예약 발행 시각</label>
                      <input
                        type="datetime-local"
                        value={editingPost.scheduled_at ? new Date(new Date(editingPost.scheduled_at).getTime() + 9 * 3600000).toISOString().slice(0, 16) : ''}
                        onChange={(e) =>
                          setEditingPost({
                            ...editingPost,
                            scheduled_at: e.target.value ? new Date(`${e.target.value}:00+09:00`).toISOString() : null,
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-200"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">참고 링크 (UTM 포함 · 기본은 프로필 링크 유도)</label>
                    <div className="flex gap-2">
                      <input
                        type="url"
                        value={editingPost.target_url}
                        onChange={(e) => setEditingPost({ ...editingPost, target_url: e.target.value })}
                        className="flex-1 px-3 py-2 rounded-lg border border-slate-200 font-mono text-[11px]"
                      />
                      <a href={editingPost.target_url} target="_blank" rel="noopener noreferrer" className="px-3 py-2 rounded-lg bg-slate-100 text-slate-700 font-bold shrink-0">
                        링크 확인 ↗
                      </a>
                    </div>
                    <label className="mt-2 inline-flex items-center gap-2 text-[11px] text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(editingPost.source_data?.attachLinkReply)}
                        onChange={(e) =>
                          setEditingPost({
                            ...editingPost,
                            source_data: {
                              ...(editingPost.source_data || {}),
                              attachLinkReply: e.target.checked,
                            },
                          })
                        }
                      />
                      <span>[선택] 발행 시 2/2 첫 댓글에 이 링크 자동 부착 (기본 OFF · 초기 계정은 프로필 유도 권장)</span>
                    </label>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">이미지 대체 텍스트 (alt_text)</label>
                    <input
                      type="text"
                      value={editingPost.alt_text}
                      onChange={(e) => setEditingPost({ ...editingPost, alt_text: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200"
                    />
                  </div>
                </div>

                {/* Card Image Preview + 1080x1350 Generator + R2 Upload */}
                <div className="lg:col-span-5 space-y-3 rounded-xl bg-slate-50 border border-slate-200 p-4">
                  <strong className="text-slate-900 block">카드 이미지 (1080×1350 PNG · R2 공개 URL)</strong>
                  {editingPost.media_url ? (
                    <img src={editingPost.media_url} alt={editingPost.alt_text} className="w-full max-w-[260px] mx-auto rounded-xl border border-slate-200 shadow-sm" />
                  ) : (
                    <div className="h-52 rounded-xl border border-dashed border-slate-300 flex items-center justify-center text-slate-400">
                      텍스트 전용 (카드 이미지 미첨부)
                    </div>
                  )}
                  <div className="flex gap-2">
                    <select value={cardStyleDraft} onChange={(e) => setCardStyleDraft(e.target.value)} className="flex-1 px-2.5 py-2 rounded-lg border border-slate-200 bg-white">
                      {Object.entries(CARD_STYLES).map(([k, v]) => (
                        <option key={k} value={k}>{v.label}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleGenerateAndUploadCard(editingPost)}
                      className="px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold shrink-0"
                    >
                      카드 자동 생성·업로드
                    </button>
                  </div>
                  <label className="block">
                    <span className="text-[11px] font-bold text-slate-600 block mb-1">직접 이미지 교체 (PNG/JPG, 8MB 이하)</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleFileUploadCard(editingPost, f);
                      }}
                      className="block w-full text-[11px] text-slate-500 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-slate-200 file:font-bold"
                    />
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                <button type="submit" disabled={busy} className="px-4 py-2 rounded-xl bg-slate-900 text-white font-bold">
                  변경사항 저장
                </button>
                <button type="button" disabled={busy} onClick={() => postAction(editingPost.id, 'approve')} className="px-4 py-2 rounded-xl bg-sky-600 text-white font-bold">
                  승인 (예약 등록)
                </button>
                <button type="button" disabled={busy} onClick={() => postAction(editingPost.id, 'publish')} className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-bold">
                  지금 즉시 발행
                </button>
                <button type="button" disabled={busy} onClick={() => postAction(editingPost.id, 'reject')} className="px-4 py-2 rounded-xl bg-rose-50 text-rose-600 font-bold">
                  반려
                </button>
                <button type="button" disabled={busy} onClick={() => handleDeletePost(editingPost.id)} className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-rose-100 text-slate-600 hover:text-rose-700 font-bold ml-auto">
                  🗑 삭제
                </button>
              </div>
            </form>
          )}

          {/* Queue Table — Reference-Style 5-Column High-Density Editorial Layout */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            {filteredPosts.length === 0 ? (
              <p className="p-10 text-center text-sm text-slate-400">해당 상태의 게시물이 없습니다.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredPosts.map((p) => {
                  const patKey = p.source_data?.writingPattern || '';
                  const pat = PATTERN_META[patKey] || {
                    label: TOPIC_LABELS[p.topic_type]?.replace(/^[월화수목금토일]\s*·\s*/, '') || p.topic_type,
                    color: 'text-slate-700',
                  };
                  const topicTag = p.hashtags?.[0] ? `#${String(p.hashtags[0]).replace(/^#+/, '')}` : '#지역사랑상품권';
                  const charLen = (p.body_text || '').replace(/\r?\n---\r?\n/g, ' ').trim().length;
                  const isScheduledLike = p.status === 'scheduled' || p.status === 'approved';
                  return (
                    <div
                      key={p.id}
                      className="px-4 py-3.5 flex flex-col lg:flex-row lg:items-start gap-3 lg:gap-4 hover:bg-slate-50/80 transition text-xs"
                    >
                      {/* Col 1: Status Pill */}
                      <div className="lg:w-20 shrink-0 pt-0.5">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full font-bold text-[11px] ${
                            p.status === 'scheduled' || p.status === 'approved'
                              ? 'bg-indigo-50 text-indigo-700'
                              : STATUS_META[p.status]?.badge
                          }`}
                        >
                          {p.status === 'approved' ? '예약됨' : STATUS_META[p.status]?.label}
                        </span>
                      </div>

                      {/* Col 2: Pattern + Topic Tag + Char Count */}
                      <div className="lg:w-36 shrink-0 space-y-0.5">
                        <div className={`font-extrabold text-[12px] ${pat.color}`}>{pat.label}</div>
                        <div className="text-[11px] text-slate-400 font-medium">
                          {topicTag} · {charLen}자
                        </div>
                      </div>

                      {/* Col 3: Title + Full 2~3 Line Body Preview */}
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <strong className="text-[13px] font-bold text-slate-900 truncate max-w-full">{p.title}</strong>
                          {p.media_url && <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-bold text-[10px]">카드</span>}
                          {p.source_data?.factCheck?.status === 'mismatch' && !p.source_data?.manuallyReviewed && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 font-bold text-[10px]">🚨 불일치</span>
                          )}
                          {p.source_data?.factCheck?.status === 'verified_match' && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold text-[10px]">✓ 검증</span>
                          )}
                          {p.source_data?.unverifiedWarning && !p.source_data?.manuallyReviewed && p.source_data?.factCheck?.status !== 'mismatch' && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-bold text-[10px]">미검증</span>
                          )}
                        </div>
                        <p className="text-slate-600 leading-relaxed whitespace-pre-line line-clamp-3">{p.body_text}</p>
                        {(p.permalink || p.last_error) && (
                          <div className="flex flex-wrap gap-3 pt-0.5 text-[11px]">
                            {p.permalink && (
                              <a href={p.permalink} target="_blank" rel="noopener noreferrer" className="text-emerald-700 font-bold hover:underline">
                                Threads 원문 보기 ↗
                              </a>
                            )}
                            {p.last_error && <span className="text-rose-600 font-semibold">오류: {p.last_error}</span>}
                          </div>
                        )}
                      </div>

                      {/* Col 4: Timestamp (예약: MM-DD HH:mm) */}
                      <div className="lg:w-32 shrink-0 lg:text-right text-[11px] font-medium text-slate-500 tabular-nums pt-0.5 whitespace-nowrap">
                        {p.published_at ? `발행: ${fmtShortKst(p.published_at)}` : p.scheduled_at ? `예약: ${fmtShortKst(p.scheduled_at)}` : '미예약'}
                      </div>

                      {/* Col 5: Clean 4-Button Action Bar */}
                      <div className="flex flex-wrap items-center gap-1 shrink-0">
                        {p.status !== 'published' && (
                          <button
                            type="button"
                            onClick={() => setEditingPost(p)}
                            className="px-2.5 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-semibold text-[11px]"
                          >
                            수정
                          </button>
                        )}
                        {isScheduledLike ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => postAction(p.id, 'unschedule')}
                            className="px-2.5 py-1 rounded-md border border-indigo-200 bg-white hover:bg-indigo-50 text-indigo-700 font-semibold text-[11px]"
                          >
                            예약 해제
                          </button>
                        ) : (p.status === 'pending_approval' || p.status === 'draft') ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => postAction(p.id, 'approve')}
                            className="px-2.5 py-1 rounded-md border border-sky-300 bg-sky-50 hover:bg-sky-100 text-sky-700 font-semibold text-[11px]"
                          >
                            예약 승인
                          </button>
                        ) : null}
                        {(p.status === 'approved' || p.status === 'scheduled' || p.status === 'pending_approval' || p.status === 'draft') && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => postAction(p.id, 'publish')}
                            className="px-2.5 py-1 rounded-md border border-slate-300 bg-white hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-700 text-slate-700 font-semibold text-[11px]"
                          >
                            즉시 발행
                          </button>
                        )}
                        {p.status === 'failed' && (
                          <button
                            type="button"
                            disabled={busy || p.retry_count >= 3}
                            onClick={() => postAction(p.id, 'retry')}
                            className="px-2.5 py-1 rounded-md border border-amber-300 bg-amber-50 text-amber-800 font-semibold text-[11px]"
                          >
                            재시도 ({p.retry_count}/3)
                          </button>
                        )}
                        {p.status !== 'publishing' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDeletePost(p.id)}
                            className="px-2.5 py-1 rounded-md border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 font-semibold text-[11px]"
                          >
                            삭제
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== 3. CALENDAR ==================== */}
      {subTab === 'calendar' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-bold text-slate-900">발행 캘린더 ({calMonth})</h2>
              <p className="text-xs text-slate-500">빈 날짜의 [+ 추가] 버튼을 누르면 해당 날짜에 맞춰 소재 초안을 수동 생성합니다.</p>
            </div>
            <input type="month" value={calMonth} onChange={(e) => setCalMonth(e.target.value)} className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold" />
          </div>

          <div className="grid grid-cols-7 gap-2 text-center text-xs font-bold text-slate-500">
            {WEEKDAY_NAMES.map((w) => (
              <div key={w} className="py-1">{w}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-2">
            {calendarDays.map((cell, idx) => (
              <div key={idx} className={`min-h-[104px] rounded-xl border p-2 text-[11px] flex flex-col justify-between ${cell.dateStr ? 'bg-slate-50 border-slate-200' : 'bg-transparent border-transparent'}`}>
                {cell.dateStr && (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-slate-700">{cell.day}</span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleGenerate(cell.dateStr!)}
                        className="text-[10px] text-sky-700 hover:underline font-bold"
                      >
                        + 추가
                      </button>
                    </div>
                    <div className="space-y-1 mt-1">
                      {cell.items.slice(0, 2).map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setEditingPost(p);
                            setSubTab('queue');
                          }}
                          className={`w-full text-left px-1.5 py-1 rounded text-[10px] font-bold truncate ${STATUS_META[p.status]?.badge}`}
                        >
                          {p.region_name || p.topic_type}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ==================== 4. TEMPLATES ==================== */}
      {subTab === 'templates' && (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-bold text-slate-900">요일별 소재 · Gemini 프롬프트 · 카드 스타일 템플릿</h2>
              <p className="text-xs text-slate-500">수정 저장 시 프롬프트 버전(v1 → v2)이 자동 증가합니다.</p>
            </div>
            <button
              type="button"
              onClick={() =>
                setEditingTemplate({
                  name: '',
                  topic_type: 'region',
                  weekday: 2,
                  prompt_template: '',
                  image_style: 'sky-gradient',
                  is_active: true,
                  version: 1,
                })
              }
              className="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold"
            >
              + 새 템플릿
            </button>
          </div>

          {editingTemplate && (
            <form onSubmit={handleSaveTemplate} className="bg-white rounded-2xl border-2 border-sky-300 p-5 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-600 mb-1">템플릿명</label>
                  <input type="text" required value={editingTemplate.name || ''} onChange={(e) => setEditingTemplate({ ...editingTemplate, name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">요일</label>
                  <select value={editingTemplate.weekday ?? 1} onChange={(e) => setEditingTemplate({ ...editingTemplate, weekday: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-slate-200">
                    {WEEKDAY_NAMES.map((w, i) => (
                      <option key={i} value={i}>{w}요일</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">소재 유형</label>
                  <select value={editingTemplate.topic_type || 'region'} onChange={(e) => setEditingTemplate({ ...editingTemplate, topic_type: e.target.value as ThreadsTopicType })} className="w-full px-3 py-2 rounded-lg border border-slate-200">
                    {(Object.keys(TOPIC_LABELS) as ThreadsTopicType[]).map((k) => (
                      <option key={k} value={k}>{TOPIC_LABELS[k]}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">카드 스타일</label>
                  <select value={editingTemplate.image_style || 'sky-gradient'} onChange={(e) => setEditingTemplate({ ...editingTemplate, image_style: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200">
                    {Object.entries(CARD_STYLES).map(([k, v]) => (
                      <option key={k} value={k}>{v.label}</option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-3 flex items-end">
                  <label className="flex items-center gap-2 font-bold text-slate-700">
                    <input type="checkbox" checked={editingTemplate.is_active !== false} onChange={(e) => setEditingTemplate({ ...editingTemplate, is_active: e.target.checked })} />
                    활성화
                  </label>
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Gemini 프롬프트 지시문</label>
                <textarea rows={4} required value={editingTemplate.prompt_template || ''} onChange={(e) => setEditingTemplate({ ...editingTemplate, prompt_template: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
              </div>
              <div className="flex gap-2">
                <button type="submit" disabled={busy} className="px-4 py-2 rounded-xl bg-slate-900 text-white font-bold">저장</button>
                <button type="button" onClick={() => setEditingTemplate(null)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 font-bold">취소</button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {templates.map((t) => (
              <div key={t.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-800 font-bold">{WEEKDAY_NAMES[t.weekday]}요일</span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-bold">v{t.version}</span>
                    <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-bold">{CARD_STYLES[t.image_style]?.label || t.image_style}</span>
                  </div>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => setEditingTemplate(t)} className="text-sky-700 font-bold">편집</button>
                    <button type="button" onClick={() => handleDeleteTemplate(t.id)} className="text-rose-600 font-bold">삭제</button>
                  </div>
                </div>
                <strong className="text-sm text-slate-900 block">{t.name}</strong>
                <p className="text-slate-600 leading-relaxed">{t.prompt_template}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ==================== 5. ACCOUNT & SETTINGS ==================== */}
      {subTab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Threads Account OAuth */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-slate-900">Threads 계정 연결 (공식 OAuth)</h2>
              <a
                href="/api/admin/threads/oauth/start"
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold"
              >
                Threads 계정 연결 ↗
              </a>
            </div>
            <p className="text-slate-500">
              권한: <code>threads_basic</code>, <code>threads_content_publish</code>, <code>threads_manage_insights</code> · 액세스 토큰은 AES-256-GCM 암호화 후 Neon에 저장됩니다.
            </p>
            {accounts.length === 0 ? (
              <div className="rounded-xl bg-slate-50 border border-dashed border-slate-300 p-6 text-center text-slate-400">
                연결된 Threads 계정이 없습니다. Cloudflare 시크릿에 <code>THREADS_APP_ID</code>, <code>THREADS_APP_SECRET</code> 설정 후 연결하세요.
              </div>
            ) : (
              <div className="space-y-2">
                {accounts.map((acc) => (
                  <div key={acc.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                    <div>
                      <strong className="text-sm text-slate-900">@{acc.username}</strong>
                      <span className={`ml-2 px-2 py-0.5 rounded-full text-[10px] font-bold ${acc.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-500'}`}>
                        {acc.is_active ? '활성' : '해제됨'}
                      </span>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        만료일: {acc.token_expires_at ? acc.token_expires_at.slice(0, 10) : '-'}
                      </div>
                    </div>
                    {acc.is_active && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (!confirm('계정 연결을 해제하고 자동화를 중지하시겠습니까?')) return;
                          await fetch('/api/admin/threads/settings', {
                            method: 'PUT',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ action: 'disconnect_account', accountId: acc.id }),
                          });
                          onNotify('계정 연결이 해제되었습니다.');
                          await loadAll();
                        }}
                        className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-600 font-bold"
                      >
                        연결 해제
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 space-y-2">
              <strong className="text-slate-800 block">필수 Cloudflare Pages 시크릿 목록</strong>
              <ul className="space-y-1 text-[11px] text-slate-600 font-mono">
                <li>• DATABASE_URL ({health?.databaseConnected ? '✅ 연결됨' : '⬜ Neon Pooled URL 필요'})</li>
                <li>• GEMINI_API_KEY ({health?.geminiConfigured ? '✅ 설정됨' : '⬜ Google AI Studio 키'})</li>
                <li>• THREADS_APP_ID / THREADS_APP_SECRET ({health?.threadsOAuthConfigured ? '✅ 설정됨' : '⬜ Meta Threads 앱'})</li>
                <li>• TOKEN_ENCRYPTION_KEY ({health?.encryptionConfigured ? '✅ 등록됨' : '⬜ 미설정'})</li>
                <li>• CRON_SECRET ({health?.cronSecretConfigured ? '✅ 등록됨' : '⬜ 미설정'})</li>
                <li>• THREADS_AUTOMATION_ENABLED ({health?.envAutomationEnabled ? '✅ true' : 'false — 안전 기본값'})</li>
                <li>• TELEGRAM_BOT_TOKEN / CHAT_ID ({health?.telegramConfigured ? '✅ 텔레그램 승인 봇 연결됨' : '⬜ 텔레그램 미설정'})</li>
              </ul>
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <strong className="text-slate-900 block">✈️ 텔레그램 발행 승인 봇 연동</strong>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                매일 07:30 생성된 초안을 텔레그램으로 받아 <b>[✅ 승인] · [🚀 즉시 발행] · [❌ 반려] · [🗑 삭제]</b> 버튼으로 바로 처리합니다.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy || !health?.telegramConfigured}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      const res = await fetch('/api/admin/threads/telegram', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ action: 'test_message' }),
                      });
                      const j = (await res.json()) as any;
                      onNotify(j.message || j.error || '처리 완료', res.ok && j.ok ? 'ok' : 'err');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-40 text-white font-bold"
                >
                  🔔 웹훅 등록 · 테스트 알림
                </button>
                <button
                  type="button"
                  disabled={busy || !health?.telegramConfigured}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      const res = await fetch('/api/admin/threads/telegram', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ action: 'send_pending_queue' }),
                      });
                      const j = (await res.json()) as any;
                      onNotify(j.message || j.error || '처리 완료', res.ok && j.ok ? 'ok' : 'err');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white font-bold"
                >
                  📤 승인 대기 초안 텔레그램 전송
                </button>
              </div>
            </div>
          </div>

          {/* Automation Schedule & UTM Settings */}
          <form onSubmit={handleSaveSchedule} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4 text-xs">
            <h2 className="text-base font-extrabold text-slate-900">발행 스케줄 · 안전장치 · UTM 설정</h2>
            {!schedule ? (
              <p className="text-slate-400 py-6">Neon DB 연결 및 스키마 초기화 후 설정을 편집할 수 있습니다.</p>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">초안 자동 생성 시각 (KST)</label>
                    <input type="time" value={schedule.generate_time} onChange={(e) => setSchedule({ ...schedule, generate_time: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">예약 발행 시각 (KST)</label>
                    <input type="time" value={schedule.publish_time} onChange={(e) => setSchedule({ ...schedule, publish_time: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">하루 발행 상한 (시간대 자동 분산)</label>
                    <select value={schedule.posts_per_day} onChange={(e) => setSchedule({ ...schedule, posts_per_day: Number(e.target.value) })} className="w-full px-3 py-2 rounded-lg border border-slate-200">
                      <option value={1}>하루 1개 (12:00 단일)</option>
                      <option value={2}>하루 2개 (12:00 · 19:30)</option>
                      <option value={3}>하루 3개 (08:30 · 12:00 · 19:30 · 정보성 추천)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">UTM Campaign</label>
                    <input type="text" value={schedule.utm_campaign} onChange={(e) => setSchedule({ ...schedule, utm_campaign: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono" />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">UTM Source</label>
                    <input type="text" value={schedule.utm_source} onChange={(e) => setSchedule({ ...schedule, utm_source: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono" />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-600 mb-1">UTM Medium</label>
                    <input type="text" value={schedule.utm_medium} onChange={(e) => setSchedule({ ...schedule, utm_medium: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono" />
                  </div>
                </div>

                <div className="space-y-2.5 pt-2 border-t border-slate-100">
                  <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                    <div>
                      <strong className="text-slate-900 block">자동화 전체 ON / OFF</strong>
                      <span className="text-slate-500">기본 OFF — 환경변수 THREADS_AUTOMATION_ENABLED=true와 함께 켜야 스케줄러가 작동합니다.</span>
                    </div>
                    <input type="checkbox" checked={schedule.is_enabled} onChange={(e) => setSchedule({ ...schedule, is_enabled: e.target.checked })} className="w-4 h-4 accent-emerald-600" />
                  </label>

                  <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                    <div>
                      <strong className="text-slate-900 block">텔레그램 승인 요청 후 발행 (기본 ON)</strong>
                      <span className="text-slate-500">각 발행 시각 20분 전(08:10 · 11:40 · 19:10) 초안을 생성해 텔레그램 승인 카드를 보냅니다.</span>
                    </div>
                    <input type="checkbox" checked={schedule.approval_mode} onChange={(e) => setSchedule({ ...schedule, approval_mode: e.target.checked })} className="w-4 h-4 accent-sky-600" />
                  </label>

                  <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                    <div>
                      <strong className="text-slate-900 block">10분 무응답 시 자동 승인·발행</strong>
                      <span className="text-slate-500">텔레그램 전송 후 10분 내 [반려/삭제] 반응이 없으면 예약 시각에 자동 발행합니다. (팩트체크 불일치는 자동 차단)</span>
                    </div>
                    <input type="checkbox" checked={schedule.auto_publish_enabled} onChange={(e) => setSchedule({ ...schedule, auto_publish_enabled: e.target.checked })} className="w-4 h-4 accent-amber-600" />
                  </label>

                  <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                    <div>
                      <strong className="text-slate-900 block">AI 생성 콘텐츠 표시 (is_made_with_ai=true)</strong>
                      <span className="text-slate-500">Threads 컨테이너 생성 시 AI 라벨을 안전하게 포함합니다.</span>
                    </div>
                    <input type="checkbox" checked={schedule.is_made_with_ai} onChange={(e) => setSchedule({ ...schedule, is_made_with_ai: e.target.checked })} className="w-4 h-4 accent-indigo-600" />
                  </label>
                </div>

                <button type="submit" disabled={busy} className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold">
                  스케줄 · 안전 설정 저장
                </button>
              </>
            )}
          </form>
        </div>
      )}

      {/* ==================== 6. METRICS ==================== */}
      {subTab === 'metrics' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-bold text-slate-900">스레드 발행 성과 · 소재/요일별 비교</h2>
              <p className="text-xs text-slate-500">최근 14일 발행 게시물의 Threads 인사이트와 UTM 유입 지표를 집계합니다.</p>
            </div>
            <button type="button" disabled={busy} onClick={handleSyncMetrics} className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold">
              {busy ? '수집 중...' : '지표 지금 수집 ↻'}
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2.5 text-xs">
              <h3 className="font-extrabold text-slate-900 text-sm">소재 유형별 성과 비교</h3>
              {byTopic.length === 0 ? (
                <p className="text-slate-400 py-6 text-center">발행된 게시물 성과가 아직 없습니다.</p>
              ) : (
                byTopic.map((row) => (
                  <div key={row.topic} className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50">
                    <span className="font-bold text-slate-800">{TOPIC_LABELS[row.topic as ThreadsTopicType] || row.topic} ({row.count}건)</span>
                    <span className="text-slate-600 tabular-nums">
                      조회 <strong>{row.views}</strong> · 좋아요 {row.likes} · 답글 {row.replies} · 유입 <strong>{row.sessions}</strong>
                    </span>
                  </div>
                ))
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-2.5 text-xs">
              <h3 className="font-extrabold text-slate-900 text-sm">요일별 성과 비교</h3>
              {byWeekday.length === 0 ? (
                <p className="text-slate-400 py-6 text-center">요일별 성과 데이터가 아직 없습니다.</p>
              ) : (
                byWeekday.map((row) => (
                  <div key={row.weekday} className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50">
                    <span className="font-bold text-slate-800">{WEEKDAY_NAMES[row.weekday]}요일 ({row.count}건)</span>
                    <span className="text-slate-600 tabular-nums">
                      조회 <strong>{row.views}</strong> · 답글 {row.replies} · 유입 <strong>{row.sessions}</strong>
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <th className="p-3">게시물 / 지역</th>
                  <th className="p-3">발행일</th>
                  <th className="p-3 text-right">조회</th>
                  <th className="p-3 text-right">좋아요</th>
                  <th className="p-3 text-right">답글</th>
                  <th className="p-3 text-right">리포스트</th>
                  <th className="p-3 text-right">UTM 유입</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {metricsItems.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400">발행 완료된 게시물이 아직 없습니다.</td>
                  </tr>
                ) : (
                  metricsItems.map(({ post, metric }) => (
                    <tr key={post.id} className="hover:bg-slate-50">
                      <td className="p-3">
                        <strong className="text-slate-900 block">{post.title}</strong>
                        <span className="text-slate-500">{post.region_name} · {post.utm_content}</span>
                      </td>
                      <td className="p-3 text-slate-500">{fmtKst(post.published_at)}</td>
                      <td className="p-3 text-right font-bold tabular-nums">{metric?.views ?? 0}</td>
                      <td className="p-3 text-right tabular-nums">{metric?.likes ?? 0}</td>
                      <td className="p-3 text-right tabular-nums">{metric?.replies ?? 0}</td>
                      <td className="p-3 text-right tabular-nums">{metric?.reposts ?? 0}</td>
                      <td className="p-3 text-right font-bold text-sky-700 tabular-nums">{metric?.site_sessions ?? 0}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================== 7. LOGS ==================== */}
      {subTab === 'logs' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold text-slate-900">감사 · 작업 로그 (민감정보·토큰 자동 마스킹)</h2>
            <div className="flex gap-1.5">
              {(['all', 'info', 'warn', 'error'] as const).map((lv) => (
                <button
                  key={lv}
                  type="button"
                  onClick={() => setLogLevelFilter(lv)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold ${logLevelFilter === lv ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600'}`}
                >
                  {lv.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            {logs.filter((l) => logLevelFilter === 'all' || l.level === logLevelFilter).length === 0 ? (
              <p className="p-10 text-center text-sm text-slate-400">기록된 로그가 없습니다.</p>
            ) : (
              <div className="divide-y divide-slate-100 text-xs">
                {logs
                  .filter((l) => logLevelFilter === 'all' || l.level === logLevelFilter)
                  .map((l) => (
                    <div key={l.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              l.level === 'error'
                                ? 'bg-rose-100 text-rose-700'
                                : l.level === 'warn'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {l.level.toUpperCase()}
                          </span>
                          <span className="font-mono text-sky-700 font-bold">{l.event_type}</span>
                        </div>
                        <p className="text-slate-800 mt-1">{l.message}</p>
                      </div>
                      <span className="text-slate-400 font-mono shrink-0">{fmtKst(l.created_at)}</span>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
