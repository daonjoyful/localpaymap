import type { APIRoute } from 'astro';
import { verifyAdminSession } from '../../../lib/auth';
import { getSiteSettings } from '../../../lib/store';
import type { Ga4AnalyticsResponse, StatsPeriod } from '../../../lib/types';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const VALID_PERIODS = new Set<StatsPeriod>(['today', 'yesterday', '7d', '14d', '30d', '60d', '90d']);
const EVENT_NAMES = [
  'region_view',
  'app_click',
  'merchant_click',
  'calculator',
  'compare',
  'calendar_download',
  'official_click',
  'search',
];
const PLATFORM_BUCKETS: Array<[string, string]> = [
  ['naver', '네이버'],
  ['google', '구글'],
  ['daum', '다음·카카오'],
  ['bing', '빙 (Bing)'],
  ['other', '기타·SNS'],
  ['direct', '직접 방문'],
];

function jsonRes(body: Ga4AnalyticsResponse | Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

function base64url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function getAccessToken(serviceAccountJson: string): Promise<string> {
  const parsed = JSON.parse(serviceAccountJson) as {
    client_email?: string;
    private_key?: string;
  };
  if (!parsed.client_email || !parsed.private_key) {
    throw new Error('GA4 서비스 계정 JSON에 client_email 또는 private_key가 없습니다.');
  }
  const pem = parsed.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, '');
  const rawKey = atob(pem);
  const keyBytes = new Uint8Array(new ArrayBuffer(rawKey.length));
  for (let i = 0; i < rawKey.length; i++) keyBytes[i] = rawKey.charCodeAt(i);

  const cryptoKey = await crypto.subtle.importKey(
    'pkcs8',
    keyBytes,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const enc = new TextEncoder();
  const iat = Math.floor(Date.now() / 1000);
  const jwtHeader = base64url(enc.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const jwtClaim = base64url(
    enc.encode(
      JSON.stringify({
        iss: parsed.client_email,
        scope: 'https://www.googleapis.com/auth/analytics.readonly',
        aud: TOKEN_URL,
        iat,
        exp: iat + 600,
      })
    )
  );
  const payload = `${jwtHeader}.${jwtClaim}`;
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', cryptoKey, enc.encode(payload));

  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${payload}.${base64url(new Uint8Array(sig))}`,
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Google OAuth HTTP ${res.status}`);
  const data = (await res.json()) as { access_token?: string };
  if (!data.access_token) throw new Error('Google OAuth access_token 응답이 비어 있습니다.');
  return data.access_token;
}

function classifyPlatform(sourceMedium = ''): string {
  const s = String(sourceMedium || '').toLowerCase();
  if (/naver/.test(s)) return 'naver';
  if (/google|discover/.test(s)) return 'google';
  if (/daum|kakao|tistory/.test(s)) return 'daum';
  if (/bing/.test(s)) return 'bing';
  if (/^\(direct\)|^direct\s*\//.test(s)) return 'direct';
  return 'other';
}

function resolveRanges(rawPeriod: string) {
  const norm = /^\d+$/.test(rawPeriod) ? `${rawPeriod}d` : rawPeriod;
  const period: StatsPeriod = VALID_PERIODS.has(norm as StatsPeriod) ? (norm as StatsPeriod) : '14d';
  const days = period === 'today' || period === 'yesterday' ? 1 : Number(period.replace('d', '')) || 14;
  const range =
    period === 'today'
      ? { startDate: 'today', endDate: 'today' }
      : period === 'yesterday'
        ? { startDate: 'yesterday', endDate: 'yesterday' }
        : { startDate: `${days - 1}daysAgo`, endDate: 'today' };
  const previous =
    period === 'today'
      ? { startDate: 'yesterday', endDate: 'yesterday' }
      : period === 'yesterday'
        ? { startDate: '2daysAgo', endDate: '2daysAgo' }
        : { startDate: `${days * 2 - 1}daysAgo`, endDate: `${days}daysAgo` };
  return { period, days, range, previous };
}

interface Ga4Row {
  dimensionValues?: Array<{ value?: string }>;
  metricValues?: Array<{ value?: string }>;
}
interface Ga4ReportRes {
  rows?: Ga4Row[];
}

export const GET: APIRoute = async ({ request, locals, url }) => {
  const env = locals.runtime?.env;
  const session = await verifyAdminSession(request, env);
  if (!session.authenticated) {
    return jsonRes({ ok: false, error: 'Unauthorized' }, 401);
  }

  const settings = await getSiteSettings(env);
  const envProp = String(env?.GA4_PROPERTY_ID || '').trim();
  const envSa = String(env?.GA4_SERVICE_ACCOUNT_JSON || '').trim();
  const kvProp = String(settings.ga4PropertyId || '').trim();
  const kvSa = String(settings.ga4ServiceAccountJson || '').trim();

  const propertyId = (envProp || kvProp).replace(/^properties\//, '');
  const saJson = envSa || kvSa;
  const source: 'env' | 'kv' = envProp && envSa ? 'env' : 'kv';

  if (!propertyId || !saJson) {
    return jsonRes({
      configured: false,
      propertyId: propertyId || undefined,
      message:
        'GA4 속성 ID(GA4_PROPERTY_ID)와 서비스 계정 JSON을 연결하면 최근 30분 실시간 활성 사용자·참여율·체류시간·도시·검색 유입이 자동 집계됩니다.',
    });
  }

  const mode = url.searchParams.get('mode') || 'full';
  const { period, range, previous } = resolveRanges(url.searchParams.get('period') || '14d');
  const base = `https://analyticsdata.googleapis.com/v1beta/properties/${propertyId}`;

  try {
    const token = await getAccessToken(saJson);
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    const run = async (path: string, body: Record<string, unknown>): Promise<Ga4ReportRes> => {
      const r = await fetch(`${base}:${path}`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(8000),
      });
      if (!r.ok) {
        const text = await r.text().catch(() => '');
        throw new Error(`GA4 ${path} HTTP ${r.status}${text ? `: ${text.slice(0, 120)}` : ''}`);
      }
      return (await r.json()) as Ga4ReportRes;
    };

    const cleanTitle = (raw: string) =>
      raw.replace(/\s*[-|]\s*로컬페이맵.*$/, '').trim() || '(알 수 없음)';

    // Fast live-only mode (30s auto-refresh for last 30 minutes)
    if (mode === 'live') {
      const [rtTotal, rtScreens] = await Promise.all([
        run('runRealtimeReport', { metrics: [{ name: 'activeUsers' }] }).catch(() => ({ rows: [] })),
        run('runRealtimeReport', {
          dimensions: [{ name: 'unifiedScreenName' }],
          metrics: [{ name: 'activeUsers' }, { name: 'screenPageViews' }],
          limit: 15,
        }).catch(() => ({ rows: [] })),
      ]);
      const activeUsers30m = Number(rtTotal.rows?.[0]?.metricValues?.[0]?.value || 0);
      const topScreens = (rtScreens.rows || []).map((r) => ({
        title: cleanTitle(String(r.dimensionValues?.[0]?.value || '')),
        users: Number(r.metricValues?.[0]?.value || 0),
        views: Number(r.metricValues?.[1]?.value || 0),
      }));
      return jsonRes({
        configured: true,
        source,
        propertyId,
        activeUsers30m,
        topScreens,
        checkedAt: new Date().toISOString(),
      });
    }

    const [
      rtTotal,
      rtScreens,
      summaryCur,
      summaryPrev,
      dailyRes,
      sourcesRes,
      pagesRes,
      eventsRes,
      devicesRes,
      citiesRes,
    ] = await Promise.all([
      run('runRealtimeReport', { metrics: [{ name: 'activeUsers' }] }).catch(() => ({ rows: [] })),
      run('runRealtimeReport', {
        dimensions: [{ name: 'unifiedScreenName' }],
        metrics: [{ name: 'activeUsers' }, { name: 'screenPageViews' }],
        limit: 15,
      }).catch(() => ({ rows: [] })),
      run('runReport', {
        dateRanges: [range],
        metrics: [
          { name: 'screenPageViews' },
          { name: 'activeUsers' },
          { name: 'sessions' },
          { name: 'engagementRate' },
          { name: 'averageSessionDuration' },
        ],
      }).catch(() => ({ rows: [] })),
      run('runReport', {
        dateRanges: [previous],
        metrics: [{ name: 'screenPageViews' }, { name: 'activeUsers' }],
      }).catch(() => ({ rows: [] })),
      run('runReport', {
        dateRanges: [range],
        dimensions: [{ name: 'date' }],
        metrics: [{ name: 'screenPageViews' }, { name: 'activeUsers' }, { name: 'sessions' }],
        orderBys: [{ dimension: { dimensionName: 'date' } }],
      }).catch(() => ({ rows: [] })),
      run('runReport', {
        dateRanges: [range],
        dimensions: [{ name: 'sessionSourceMedium' }],
        metrics: [{ name: 'sessions' }],
        orderBys: [{ metric: { metricName: 'sessions' }, desc: true }],
        limit: 30,
      }).catch(() => ({ rows: [] })),
      run('runReport', {
        dateRanges: [range],
        dimensions: [{ name: 'pagePath' }, { name: 'pageTitle' }],
        metrics: [{ name: 'screenPageViews' }, { name: 'activeUsers' }],
        orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }],
        limit: 20,
      }).catch(() => ({ rows: [] })),
      run('runReport', {
        dateRanges: [range],
        dimensions: [{ name: 'eventName' }],
        metrics: [{ name: 'eventCount' }],
        dimensionFilter: {
          filter: { fieldName: 'eventName', inListFilter: { values: EVENT_NAMES } },
        },
      }).catch(() => ({ rows: [] })),
      run('runReport', {
        dateRanges: [range],
        dimensions: [{ name: 'deviceCategory' }],
        metrics: [{ name: 'sessions' }],
        orderBys: [{ metric: { metricName: 'sessions' }, desc: true }],
      }).catch(() => ({ rows: [] })),
      run('runReport', {
        dateRanges: [range],
        dimensions: [{ name: 'city' }],
        metrics: [{ name: 'activeUsers' }],
        orderBys: [{ metric: { metricName: 'activeUsers' }, desc: true }],
        limit: 8,
      }).catch(() => ({ rows: [] })),
    ]);

    const activeUsers30m = Number(rtTotal.rows?.[0]?.metricValues?.[0]?.value || 0);
    const topScreens = (rtScreens.rows || []).map((r) => ({
      title: cleanTitle(String(r.dimensionValues?.[0]?.value || '')),
      users: Number(r.metricValues?.[0]?.value || 0),
      views: Number(r.metricValues?.[1]?.value || 0),
    }));

    const curRow = summaryCur.rows?.[0]?.metricValues || [];
    const totalViews = Number(curRow[0]?.value || 0);
    const totalUsers = Number(curRow[1]?.value || 0);
    const totalSessions = Number(curRow[2]?.value || 0);
    const engagementRate = Math.round(Number(curRow[3]?.value || 0) * 1000) / 10;
    const avgSessionDuration = Math.round(Number(curRow[4]?.value || 0));

    const prevRow = summaryPrev.rows?.[0]?.metricValues || [];
    const previousViews = Number(prevRow[0]?.value || 0);
    const previousUsers = Number(prevRow[1]?.value || 0);

    const daily = (dailyRes.rows || []).map((r) => {
      const d = r.dimensionValues?.[0]?.value || '';
      return {
        date: d.length === 8 ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : d,
        views: Number(r.metricValues?.[0]?.value || 0),
        users: Number(r.metricValues?.[1]?.value || 0),
        sessions: Number(r.metricValues?.[2]?.value || 0),
      };
    });

    const platformTotals = new Map<string, number>(PLATFORM_BUCKETS.map(([k]) => [k, 0]));
    const topSources: Array<{ label: string; platform: string; sessions: number }> = [];
    for (const r of sourcesRes.rows || []) {
      const sm = r.dimensionValues?.[0]?.value || '(not set)';
      const sessions = Number(r.metricValues?.[0]?.value || 0);
      const pf = classifyPlatform(sm);
      platformTotals.set(pf, (platformTotals.get(pf) || 0) + sessions);
      if (topSources.length < 10) topSources.push({ label: sm, platform: pf, sessions });
    }
    const platforms = PLATFORM_BUCKETS.map(([key, label]) => ({
      key,
      label,
      sessions: platformTotals.get(key) || 0,
    }));

    const topPages = (pagesRes.rows || []).map((r) => ({
      path: r.dimensionValues?.[0]?.value || '/',
      title: cleanTitle(String(r.dimensionValues?.[1]?.value || '')),
      views: Number(r.metricValues?.[0]?.value || 0),
      users: Number(r.metricValues?.[1]?.value || 0),
    }));

    const events: Record<string, number> = Object.fromEntries(EVENT_NAMES.map((n) => [n, 0]));
    for (const r of eventsRes.rows || []) {
      const name = r.dimensionValues?.[0]?.value;
      if (name && name in events) events[name] = Number(r.metricValues?.[0]?.value || 0);
    }

    const deviceLabels: Record<string, string> = {
      mobile: '모바일',
      desktop: '데스크톱',
      tablet: '태블릿',
    };
    const devices = (devicesRes.rows || []).map((r) => {
      const raw = String(r.dimensionValues?.[0]?.value || 'other').toLowerCase();
      return {
        key: raw,
        label: deviceLabels[raw] || raw,
        sessions: Number(r.metricValues?.[0]?.value || 0),
      };
    });

    const cities = (citiesRes.rows || [])
      .map((r) => ({
        city: r.dimensionValues?.[0]?.value || '(미상)',
        users: Number(r.metricValues?.[0]?.value || 0),
      }))
      .filter((c) => c.city !== '(not set)');

    return jsonRes({
      configured: true,
      source,
      propertyId,
      period,
      activeUsers30m,
      topScreens,
      totalViews,
      totalUsers,
      totalSessions,
      engagementRate,
      avgSessionDuration,
      previousViews,
      previousUsers,
      daily,
      platforms,
      topSources,
      topPages,
      events,
      devices,
      cities,
      checkedAt: new Date().toISOString(),
    });
  } catch (err) {
    return jsonRes(
      {
        configured: true,
        source,
        propertyId,
        error: `GA4 API 조회 오류: ${err instanceof Error ? err.message : String(err)}`,
      },
      502
    );
  }
};
