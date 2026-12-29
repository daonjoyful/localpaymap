const THREADS_GRAPH_BASE = 'https://graph.threads.net/v1.0';
const THREADS_OAUTH_AUTHORIZE = 'https://threads.net/oauth/authorize';

export function buildThreadsAuthorizeUrl(env: any, state: string): string {
  const appId = String(env?.THREADS_APP_ID || '').trim();
  const redirectUri = String(
    env?.THREADS_REDIRECT_URI || 'https://localpay.fairy93.com/api/admin/threads/oauth/callback'
  ).trim();
  if (!appId) throw new Error('THREADS_APP_ID 환경변수가 설정되지 않았습니다.');

  const u = new URL(THREADS_OAUTH_AUTHORIZE);
  u.searchParams.set('client_id', appId);
  u.searchParams.set('redirect_uri', redirectUri);
  u.searchParams.set('scope', 'threads_basic,threads_content_publish,threads_manage_insights,threads_manage_replies');
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('state', state);
  return u.toString();
}

export async function exchangeCodeForLongLivedToken(env: any, code: string): Promise<{
  accessToken: string;
  userId: string;
  expiresIn: number;
}> {
  const appId = String(env?.THREADS_APP_ID || '').trim();
  const appSecret = String(env?.THREADS_APP_SECRET || '').trim();
  const redirectUri = String(
    env?.THREADS_REDIRECT_URI || 'https://localpay.fairy93.com/api/admin/threads/oauth/callback'
  ).trim();
  if (!appId || !appSecret) throw new Error('THREADS_APP_ID / THREADS_APP_SECRET이 설정되지 않았습니다.');

  // Step 1: short-lived token
  const shortRes = await fetch('https://graph.threads.net/oauth/access_token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: appId,
      client_secret: appSecret,
      grant_type: 'authorization_code',
      redirect_uri: redirectUri,
      code,
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!shortRes.ok) {
    throw new Error(`Threads 단기 토큰 교환 실패 (HTTP ${shortRes.status})`);
  }
  const shortData = (await shortRes.json()) as { access_token?: string; user_id?: string };
  if (!shortData.access_token || !shortData.user_id) {
    throw new Error('Threads 단기 토큰 응답이 올바르지 않습니다.');
  }

  // Step 2: exchange for 60-day long-lived token
  const longUrl = new URL('https://graph.threads.net/access_token');
  longUrl.searchParams.set('grant_type', 'th_exchange_token');
  longUrl.searchParams.set('client_secret', appSecret);
  longUrl.searchParams.set('access_token', shortData.access_token);

  const longRes = await fetch(longUrl.toString(), { signal: AbortSignal.timeout(10000) });
  if (!longRes.ok) {
    return { accessToken: shortData.access_token, userId: String(shortData.user_id), expiresIn: 3600 };
  }
  const longData = (await longRes.json()) as { access_token?: string; expires_in?: number };
  return {
    accessToken: longData.access_token || shortData.access_token,
    userId: String(shortData.user_id),
    expiresIn: Number(longData.expires_in || 5184000),
  };
}

export async function refreshLongLivedToken(accessToken: string): Promise<{
  accessToken: string;
  expiresIn: number;
}> {
  const u = new URL('https://graph.threads.net/refresh_access_token');
  u.searchParams.set('grant_type', 'th_refresh_token');
  u.searchParams.set('access_token', accessToken);
  const res = await fetch(u.toString(), { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`Threads 토큰 갱신 실패 (HTTP ${res.status})`);
  const data = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) throw new Error('Threads 토큰 갱신 응답에 토큰이 없습니다.');
  return { accessToken: data.access_token, expiresIn: Number(data.expires_in || 5184000) };
}

export async function fetchThreadsProfile(accessToken: string): Promise<{
  id: string;
  username: string;
  name: string;
}> {
  const u = new URL(`${THREADS_GRAPH_BASE}/me`);
  u.searchParams.set('fields', 'id,username,name');
  u.searchParams.set('access_token', accessToken);
  const res = await fetch(u.toString(), { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Threads 프로필 조회 실패 (HTTP ${res.status})`);
  const data = (await res.json()) as { id?: string; username?: string; name?: string };
  return {
    id: String(data.id || ''),
    username: String(data.username || 'threads_user'),
    name: String(data.name || data.username || ''),
  };
}

export async function checkPublishingLimit(
  userId: string,
  accessToken: string
): Promise<{ quotaUsage: number; quotaTotal: number; rateLimited: boolean }> {
  const u = new URL(`${THREADS_GRAPH_BASE}/${encodeURIComponent(userId)}/threads_publishing_limit`);
  u.searchParams.set('fields', 'quota_usage,config');
  u.searchParams.set('access_token', accessToken);
  const res = await fetch(u.toString(), { signal: AbortSignal.timeout(8000) });
  if (res.status === 429) return { quotaUsage: 999, quotaTotal: 250, rateLimited: true };
  if (!res.ok) return { quotaUsage: 0, quotaTotal: 250, rateLimited: false };
  const json = (await res.json()) as any;
  const item = json?.data?.[0] || {};
  return {
    quotaUsage: Number(item.quota_usage || 0),
    quotaTotal: Number(item.config?.quota_total || 250),
    rateLimited: false,
  };
}

export async function createThreadsContainer(params: {
  userId: string;
  accessToken: string;
  text: string;
  mediaUrl?: string;
  altText?: string;
  isMadeWithAi?: boolean;
  replyToId?: string;
  topicTag?: string;
}): Promise<{ containerId: string; rateLimited?: boolean }> {
  const body = new URLSearchParams();
  body.set('access_token', params.accessToken);
  body.set('text', params.text);
  if (params.replyToId) {
    body.set('reply_to_id', params.replyToId);
  }
  if (!params.replyToId && params.topicTag) {
    const cleanTag = params.topicTag.replace(/^#+/, '').replace(/[.&]/g, '').trim().slice(0, 50);
    if (cleanTag) body.set('topic_tag', cleanTag);
  }
  if (params.mediaUrl && /^https:\/\//i.test(params.mediaUrl)) {
    body.set('media_type', 'IMAGE');
    body.set('image_url', params.mediaUrl);
    if (params.altText) body.set('alt_text', params.altText.slice(0, 500));
  } else {
    body.set('media_type', 'TEXT');
  }
  if (params.isMadeWithAi) {
    body.set('is_made_with_ai', 'true');
  }

  const res = await fetch(`${THREADS_GRAPH_BASE}/${encodeURIComponent(params.userId)}/threads`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
    signal: AbortSignal.timeout(12000),
  });
  if (res.status === 429) {
    return { containerId: '', rateLimited: true };
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Threads 컨테이너 생성 실패 (HTTP ${res.status}): ${errText.slice(0, 140)}`);
  }
  const data = (await res.json()) as { id?: string };
  if (!data.id) throw new Error('Threads 컨테이너 ID가 반환되지 않았습니다.');
  return { containerId: String(data.id) };
}

export async function getContainerStatus(
  containerId: string,
  accessToken: string
): Promise<{ status: string; errorMessage?: string }> {
  const u = new URL(`${THREADS_GRAPH_BASE}/${encodeURIComponent(containerId)}`);
  u.searchParams.set('fields', 'status,error_message');
  u.searchParams.set('access_token', accessToken);
  const res = await fetch(u.toString(), { signal: AbortSignal.timeout(8000) });
  if (!res.ok) return { status: 'UNKNOWN' };
  const data = (await res.json()) as { status?: string; error_message?: string };
  return { status: String(data.status || 'UNKNOWN'), errorMessage: data.error_message };
}

export async function publishThreadsContainer(
  userId: string,
  containerId: string,
  accessToken: string
): Promise<{ postId: string; permalink?: string; rateLimited?: boolean }> {
  const body = new URLSearchParams();
  body.set('creation_id', containerId);
  body.set('access_token', accessToken);

  const res = await fetch(`${THREADS_GRAPH_BASE}/${encodeURIComponent(userId)}/threads_publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
    signal: AbortSignal.timeout(12000),
  });
  if (res.status === 429) return { postId: '', rateLimited: true };
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Threads 게시물 발행 실패 (HTTP ${res.status}): ${errText.slice(0, 140)}`);
  }
  const data = (await res.json()) as { id?: string };
  if (!data.id) throw new Error('Threads 발행 게시물 ID가 반환되지 않았습니다.');

  // Fetch permalink
  let permalink: string | undefined;
  try {
    const pUrl = new URL(`${THREADS_GRAPH_BASE}/${encodeURIComponent(data.id)}`);
    pUrl.searchParams.set('fields', 'id,permalink');
    pUrl.searchParams.set('access_token', accessToken);
    const pRes = await fetch(pUrl.toString(), { signal: AbortSignal.timeout(6000) });
    if (pRes.ok) {
      const pJson = (await pRes.json()) as { permalink?: string };
      permalink = pJson.permalink;
    }
  } catch {
    // optional
  }

  return { postId: String(data.id), permalink };
}

export async function fetchPostInsights(
  threadsPostId: string,
  accessToken: string
): Promise<{
  views: number;
  likes: number;
  replies: number;
  reposts: number;
  quotes: number;
  raw: Record<string, unknown>;
}> {
  const u = new URL(`${THREADS_GRAPH_BASE}/${encodeURIComponent(threadsPostId)}/insights`);
  u.searchParams.set('metric', 'views,likes,replies,reposts,quotes');
  u.searchParams.set('access_token', accessToken);
  const res = await fetch(u.toString(), { signal: AbortSignal.timeout(8000) });
  if (!res.ok) {
    throw new Error(`Threads 인사이트 조회 실패 (HTTP ${res.status})`);
  }
  const json = (await res.json()) as { data?: Array<{ name: string; values?: Array<{ value: number }> }> };
  const map: Record<string, number> = {};
  for (const m of json.data || []) {
    map[m.name] = Number(m.values?.[0]?.value || 0);
  }
  return {
    views: map.views || 0,
    likes: map.likes || 0,
    replies: map.replies || 0,
    reposts: map.reposts || 0,
    quotes: map.quotes || 0,
    raw: map,
  };
}
