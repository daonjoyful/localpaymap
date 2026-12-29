import type { ThreadsPostSourceData, ThreadsTopicType } from './types';

export interface GeneratedThreadsContent {
  hook: string;
  body: string;
  hashtags: string[];
  image_headline: string;
  image_subtext: string;
  alt_text: string;
  topic_type: ThreadsTopicType;
  generator: 'gemini' | 'structured-fallback';
}

const FORBIDDEN_PATTERNS = [
  /무조건\s*마감/,
  /지금\s*안\s*사면\s*끝/,
  /100%\s*확정\s*소진/,
  /반드시\s*소진/,
  /절대\s*놓치지/,
];

function extractNumbers(text: string): string[] {
  const matches = text.match(/\d[\d,]*(?:\.\d+)?/g) || [];
  return matches.map((m) => m.replace(/,/g, ''));
}

function collectAllowedNumbers(sourceData: ThreadsPostSourceData): Set<string> {
  const allowed = new Set<string>(['1', '2', '3', '4', '5', '10', '14', '15', '30', '40', '60', '80', '100', '2026', '2027']);
  const addNum = (n?: number) => {
    if (n === undefined || n === null || Number.isNaN(n)) return;
    allowed.add(String(n));
    if (n >= 10000) {
      allowed.add(String(Math.round(n / 10000))); // 만원 단위
      allowed.add(String(Math.round((n * 12) / 10000))); // 연 합계 만원
      allowed.add(String(n * 12));
    }
  };
  addNum(sourceData.discountRate);
  addNum(sourceData.specialDiscountRate);
  addNum(sourceData.monthlyLimit);
  addNum(sourceData.maxMonthlySavings);
  addNum(sourceData.taxDeductionRate);
  addNum(sourceData.traditionalMarketTaxRate);
  for (const r of sourceData.rankingTop || []) {
    addNum(r.discountRate);
    addNum(r.monthlyLimit);
    addNum(r.maxMonthlySavings);
  }
  for (const part of extractNumbers(sourceData.verifiedDate || '')) allowed.add(part);
  for (const part of extractNumbers(sourceData.issueSchedule || '')) allowed.add(part);
  for (const part of extractNumbers(sourceData.articleTitle || '')) allowed.add(part);
  for (const part of extractNumbers(sourceData.articleSummary || '')) allowed.add(part);
  for (const part of extractNumbers(sourceData.regionName || '')) allowed.add(part);
  return allowed;
}

export function validateGeneratedThreadsContent(
  output: GeneratedThreadsContent,
  sourceData: ThreadsPostSourceData,
  targetUrl: string,
  recentHooks: string[]
): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  const fullBody = (output.body || '').trim();

  if (!output.hook?.trim()) errors.push('hook(첫 문장)이 비어 있습니다.');
  if (!fullBody) errors.push('본문이 비어 있습니다.');
  if (fullBody.length > 500) errors.push(`본문이 500자를 초과했습니다 (${fullBody.length}자).`);

  // Exactly 1 link allowed in final post body
  const urls = fullBody.match(/https?:\/\/[^\s]+/g) || [];
  if (urls.length > 1) errors.push(`본문에 링크가 ${urls.length}개 포함되어 있습니다 (최대 1개).`);
  if (urls.length === 1 && !urls[0].startsWith(targetUrl.split('?')[0])) {
    errors.push('본문 링크가 허용된 대상 URL과 일치하지 않습니다.');
  }

  // Max 5 hashtags
  if (!Array.isArray(output.hashtags) || output.hashtags.length > 5) {
    errors.push('해시태그는 최대 5개까지만 허용됩니다.');
  }

  // Forbidden exaggeration expressions
  for (const re of FORBIDDEN_PATTERNS) {
    if (re.test(fullBody) || re.test(output.hook)) {
      errors.push(`과장·단정 표현 금지 규칙 위반: ${re.source}`);
    }
  }

  // Duplicate hook prevention
  const normHook = output.hook.trim().replace(/\s+/g, ' ');
  if (recentHooks.some((h) => h.trim().replace(/\s+/g, ' ') === normHook)) {
    errors.push('최근 90일 이내 동일한 첫 문장(hook)이 이미 사용되었습니다.');
  }

  // Numeric hallucination guard (exclude URL query string)
  const bodyWithoutUrls = fullBody.replace(/https?:\/\/[^\s]+/g, ' ');
  const allowedNums = collectAllowedNumbers(sourceData);
  const foundNums = extractNumbers(bodyWithoutUrls);
  const unexpected = foundNums.filter((n) => !allowedNums.has(n));
  if (unexpected.length > 0) {
    errors.push(`입력 데이터에 없는 숫자가 생성되었습니다: ${[...new Set(unexpected)].join(', ')}`);
  }

  return { ok: errors.length === 0, errors };
}

function buildDeterministicDraft(
  sourceData: ThreadsPostSourceData,
  targetUrl: string
): GeneratedThreadsContent {
  const manLimit = sourceData.monthlyLimit ? `${Math.round(sourceData.monthlyLimit / 10000)}만 원` : '';
  const manSave = sourceData.maxMonthlySavings
    ? sourceData.maxMonthlySavings >= 10000
      ? `${(sourceData.maxMonthlySavings / 10000).toFixed(sourceData.maxMonthlySavings % 10000 === 0 ? 0 : 1)}만 원`
      : `${sourceData.maxMonthlySavings.toLocaleString()}원`
    : '';

  if (sourceData.topicType === 'ranking' && sourceData.rankingTop?.length) {
    const lines = sourceData.rankingTop.map(
      (r, idx) => `${idx + 1}. ${r.regionName} ${r.giftName} — ${r.discountRate}% (월 ${Math.round(r.monthlyLimit / 10000)}만 원 한도)`
    );
    const hook = `${sourceData.verifiedDate} 기준 지역사랑상품권 혜택 상위 3곳을 정리했습니다.`;
    const body = `${hook}\n\n${lines.join('\n')}\n\n지자체별 예산 상황에 따라 조기 마감될 수 있으니 충전 전 최신 조건을 확인해 보세요.\n${targetUrl}`;
    return {
      hook,
      body: body.slice(0, 500),
      hashtags: ['지역사랑상품권', '지역화폐', '생활비절약', '로컬페이맵'],
      image_headline: '이번 주 지역화폐 혜택 TOP 3',
      image_subtext: `${sourceData.verifiedDate} 확인 · 전국 할인율·한도 비교`,
      alt_text: `전국 지역사랑상품권 할인율 상위 3곳 비교 카드 (${sourceData.verifiedDate} 기준)`,
      topic_type: 'ranking',
      generator: 'structured-fallback',
    };
  }

  if (sourceData.topicType === 'app') {
    const hook = `${sourceData.appName} 설치부터 할인 충전까지 핵심 순서만 간단히 정리했습니다.`;
    const body = `${hook}\n\n1. 공식 앱 설치 및 본인인증\n2. 본인 명의 계좌 연결 후 월 한도 내 충전\n3. 결제 전 앱 메뉴에서 소득공제(30%, 전통시장 40%) 신청\n\n설치 링크와 상세 가이드는 아래에서 바로 확인하세요.\n${targetUrl}`;
    return {
      hook,
      body: body.slice(0, 500),
      hashtags: ['지역사랑상품권', '지역화폐앱', sourceData.appName?.replace(/\s+/g, '') || '로컬페이맵'],
      image_headline: `${sourceData.appName} 3단계 시작 가이드`,
      image_subtext: '앱 설치 · 계좌연결 · 소득공제 30% 신청',
      alt_text: `${sourceData.appName} 설치 및 충전 가이드 카드`,
      topic_type: 'app',
      generator: 'structured-fallback',
    };
  }

  if (sourceData.topicType === 'guide') {
    const hook = `${sourceData.articleTitle || '지역사랑상품권 이용 전 꼭 알아야 할 핵심 규정'} 요약입니다.`;
    const body = `${hook}\n\n${sourceData.articleSummary || '잔액 60% 환불 기준과 유효기간 5년, 가맹점 사용 기준을 한눈에 정리했습니다.'}\n\n전체 체크리스트는 아래 가이드에서 확인해 보세요.\n${targetUrl}`;
    return {
      hook,
      body: body.slice(0, 500),
      hashtags: ['지역사랑상품권', '지역화폐가이드', '소득공제', '로컬페이맵'],
      image_headline: '지역화폐 필수 규정 핵심 요약',
      image_subtext: '환불 60% · 유효기간 5년 · 가맹점 기준',
      alt_text: '지역사랑상품권 이용 규정 가이드 카드',
      topic_type: 'guide',
      generator: 'structured-fallback',
    };
  }

  const hook = `${sourceData.regionName} ${sourceData.giftName}, 현재 ${sourceData.discountRate}% 혜택 기준을 확인해 보세요.`;
  const nonResText = sourceData.allowNonResident ? '타지역민도 앱에서 발급·충전 가능' : '거주지 기준 확인 필요';
  const body = `${hook}\n\n• 할인·혜택: ${sourceData.discountRate}% (월 구매한도 ${manLimit})\n• 월 최대 혜택: 약 ${manSave}\n• 전용 앱: ${sourceData.appName || '전용 앱 확인'}\n• 구매 대상: ${nonResText}\n• 소득공제: 일반 30% / 전통시장 40%\n\n가맹점 조회와 상세 조건 확인:\n${targetUrl}`;
  return {
    hook,
    body: body.slice(0, 500),
    hashtags: ['지역사랑상품권', sourceData.giftName?.replace(/\s+/g, '') || '지역화폐', '절약꿀팁', '로컬페이맵'].slice(0, 5),
    image_headline: `${sourceData.regionName} ${sourceData.giftName}`,
    image_subtext: `${sourceData.discountRate}% 혜택 · 월 ${manLimit} 한도 · 최대 ${manSave} 절약`,
    alt_text: `${sourceData.regionName} ${sourceData.giftName} 할인율 ${sourceData.discountRate}% 안내 카드`,
    topic_type: sourceData.topicType,
    generator: 'structured-fallback',
  };
}

export async function generateThreadsCopyWithGemini(
  env: any,
  params: {
    sourceData: ThreadsPostSourceData;
    targetUrl: string;
    promptTemplate: string;
    recentHooks: string[];
  }
): Promise<GeneratedThreadsContent> {
  const apiKey = String(env?.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return buildDeterministicDraft(params.sourceData, params.targetUrl);
  }

  const model = String(env?.GEMINI_MODEL || 'gemini-2.5-flash').trim();
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const systemInstruction = [
    '당신은 대한민국 지역사랑상품권 포털 "로컬페이맵"의 Threads 에디터입니다.',
    '반드시 제공된 JSON 데이터 안의 숫자·지역명·상품권명·앱명만 사용하세요. 입력 JSON에 없는 할인율, 한도, 금액, 날짜를 절대 지어내지 마세요.',
    '본문(body)은 반드시 500자 이내(링크 포함)로 작성하고, 링크는 제공된 target_url 단 1개만 마지막 줄에 넣으세요.',
    '과장 표현("무조건 마감", "지금 안 사면 끝", "100% 확정 소진" 등)을 금지합니다.',
    '해시태그는 최대 5개(앞에 # 없이 단어만)로 작성하세요.',
    '최근 사용된 hook 목록과 겹치지 않는 새로운 첫 문장(hook)을 작성하세요.',
    '반드시 지정된 JSON 스키마만 출력하세요.',
  ].join('\n');

  const userPrompt = JSON.stringify(
    {
      template_instruction: params.promptTemplate,
      target_url: params.targetUrl,
      structured_site_data: params.sourceData,
      recent_hooks_to_avoid: params.recentHooks.slice(0, 20),
    },
    null,
    2
  );

  const responseSchema = {
    type: 'OBJECT',
    properties: {
      hook: { type: 'STRING' },
      body: { type: 'STRING' },
      hashtags: { type: 'ARRAY', items: { type: 'STRING' } },
      image_headline: { type: 'STRING' },
      image_subtext: { type: 'STRING' },
      alt_text: { type: 'STRING' },
      topic_type: {
        type: 'STRING',
        enum: ['ranking', 'region', 'travel', 'calculator', 'weekend', 'app', 'guide'],
      },
    },
    required: ['hook', 'body', 'hashtags', 'image_headline', 'image_subtext', 'alt_text', 'topic_type'],
  };

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature: 0.4,
        responseMimeType: 'application/json',
        responseSchema,
      },
    }),
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    throw new Error(`Gemini API HTTP ${res.status}`);
  }
  const data = (await res.json()) as any;
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new Error('Gemini API 응답 본문이 비어 있습니다.');
  }

  const parsed = JSON.parse(rawText) as Omit<GeneratedThreadsContent, 'generator'>;
  const cleanTags = (parsed.hashtags || [])
    .map((t) => String(t).replace(/^#+/, '').trim())
    .filter(Boolean)
    .slice(0, 5);

  let bodyText = String(parsed.body || '').trim();
  if (!bodyText.includes(params.targetUrl)) {
    bodyText = `${bodyText}\n${params.targetUrl}`.trim();
  }

  const candidate: GeneratedThreadsContent = {
    hook: String(parsed.hook || '').trim(),
    body: bodyText,
    hashtags: cleanTags,
    image_headline: String(parsed.image_headline || '').trim(),
    image_subtext: String(parsed.image_subtext || '').trim(),
    alt_text: String(parsed.alt_text || '').trim(),
    topic_type: params.sourceData.topicType,
    generator: 'gemini',
  };

  const validation = validateGeneratedThreadsContent(
    candidate,
    params.sourceData,
    params.targetUrl,
    params.recentHooks
  );
  if (!validation.ok) {
    throw new Error(`Gemini 생성 검증 실패: ${validation.errors.join(' / ')}`);
  }

  return candidate;
}
