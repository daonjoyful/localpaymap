import type { ThreadsPostSourceData, ThreadsTopicType } from './types';

export interface GeneratedThreadsContent {
  hook: string;
  body: string;
  parts: string[];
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
  if (sourceData.verifiedDate && /^\d{4}-\d{2}-\d{2}$/.test(sourceData.verifiedDate)) {
    const [vy, vm, vd] = sourceData.verifiedDate.split('-');
    allowed.add(`${vy}.${vm}`);
    allowed.add(`${vy}.${Number(vm)}`);
    allowed.add(`${vm}.${vd}`);
    allowed.add(`${Number(vm)}.${Number(vd)}`);
  }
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
  const partsToCheck = Array.isArray(output.parts) && output.parts.length > 0 ? output.parts : [fullBody];
  for (let i = 0; i < partsToCheck.length; i++) {
    if (partsToCheck[i].length > 500) {
      errors.push(`${i + 1}번째 타래가 500자를 초과했습니다 (${partsToCheck[i].length}자).`);
    }
  }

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
      (r, idx) => `${idx + 1}. ${r.regionName} ${r.giftName}: ${r.discountRate}% (월 ${Math.round(r.monthlyLimit / 10000)}만 원 한도)`
    );
    const p1 = `${sourceData.verifiedDate} 기준 전국 지역사랑상품권 중 혜택 조건이 가장 눈에 띄는 상위 3곳을 정리했습니다. (1/3)`;
    const p2 = `이번 주 기준 상위 3곳입니다. (2/3)\n\n${lines.join('\n')}`;
    const p3 = `지자체별 예산 상황에 따라 조기 마감되거나 월초 조건이 달라질 수 있어 충전 전 전용 앱 공지 확인이 필요합니다.\n\n프로필 링크에 전국 196개 지역사랑상품권 할인율·한도 비교표를 열어뒀습니다. 내 동네 조건부터 가볍게 확인해 보세요. (3/3)`;
    const parts = [p1, p2, p3];
    return {
      hook: p1,
      body: parts.join('\n---\n'),
      parts,
      hashtags: ['지역사랑상품권'],
      image_headline: '이번 주 지역화폐 혜택 TOP 3',
      image_subtext: `${sourceData.verifiedDate} 확인 · 전국 할인율·한도 비교`,
      alt_text: `전국 지역사랑상품권 할인율 상위 3곳 비교 카드 (${sourceData.verifiedDate} 기준)`,
      topic_type: 'ranking',
      generator: 'structured-fallback',
    };
  }

  if (sourceData.topicType === 'app') {
    const p1 = `${sourceData.appName} 설치해 두고도 소득공제 신청을 놓쳐서 혜택을 덜 챙기는 경우가 의외로 많습니다.\n\n처음 시작할 때 꼭 거쳐야 할 핵심 순서만 정리했습니다. (1/3)`;
    const p2 = `${sourceData.appName} 시작 3단계입니다. (2/3)\n\n1. 공식 앱 설치 및 본인인증 완료\n2. 본인 명의 계좌 연결 후 월 한도 내 충전\n3. 결제 전 앱 메뉴에서 소득공제(일반 30%, 전통시장 40%) 사전 신청`;
    const p3 = `지자체별 예산과 월 구매한도는 매월 초 앱 공지에서 먼저 확인하는 것이 안전합니다.\n\n프로필 링크에 전국 18개 지역화폐 공식 앱 설치 경로와 이용 가이드를 정리해 뒀습니다. 필요하신 앱부터 가볍게 확인해 보세요. (3/3)`;
    const parts = [p1, p2, p3];
    return {
      hook: p1,
      body: parts.join('\n---\n'),
      parts,
      hashtags: ['지역사랑상품권'],
      image_headline: `${sourceData.appName} 3단계 시작 가이드`,
      image_subtext: '앱 설치 · 계좌연결 · 소득공제 30% 신청',
      alt_text: `${sourceData.appName} 설치 및 충전 가이드 카드`,
      topic_type: 'app',
      generator: 'structured-fallback',
    };
  }

  if (sourceData.topicType === 'guide') {
    const p1 = `${sourceData.articleTitle || '지역사랑상품권 이용 전 꼭 알아야 할 기본 규정'}을 한 번에 정리했습니다.\n\n할인율만 보고 충전했다가 환불 기준이나 가맹점 제한 때문에 당황하는 경우가 적지 않습니다. (1/3)`;
    const p2 = `실사용 전에 꼭 확인해야 할 3가지입니다. (2/3)\n\n1. 유효기간: 발행일로부터 5년\n2. 잔액 환불: 권면 금액의 60% 이상 사용 시 잔액 환불 가능\n3. 가맹점 기준: 연매출 30억 이하 소상공인·전통시장(소득공제 일반 30%, 전통시장 40%)`;
    const p3 = `${sourceData.verifiedDate.slice(0, 7)} 기준 안내이며 세부 기준은 지자체·전용 앱 공지에 따라 일부 달라질 수 있습니다.\n\n프로필 링크에 전국 196개 지역사랑상품권 비교와 온누리상품권 대안 가이드를 정리해 뒀습니다. 내 동네 조건부터 가볍게 확인해 보세요. (3/3)`;
    const parts = [p1, p2, p3];
    return {
      hook: p1,
      body: parts.join('\n---\n'),
      parts,
      hashtags: ['지역사랑상품권'],
      image_headline: sourceData.articleTitle || '지역사랑상품권 필수 규정 3가지',
      image_subtext: '유효기간 5년 · 잔액 60% 환불 · 연매출 30억 기준',
      alt_text: '지역사랑상품권 이용 규정 가이드 카드',
      topic_type: 'guide',
      generator: 'structured-fallback',
    };
  }

  const nonResText = sourceData.allowNonResident ? '타지역 거주자도 앱에서 발급·충전 가능' : '거주지 기준 사전 확인 필요';
  const p1 = `${sourceData.regionName} ${sourceData.giftName} 혜택을 살펴보면, 조건을 알고 쓰는 것만으로 월 ${manSave} 가까이 차이가 납니다.\n\n${sourceData.verifiedDate.slice(0, 7)} 기준 핵심 조건만 정리했습니다. (1/3)`;
  const p2 = `${sourceData.giftName} 핵심 3가지입니다. (2/3)\n\n1. 할인·혜택: ${sourceData.discountRate}% (월 구매한도 ${manLimit}, 최대 ${manSave})\n2. 전용 앱: ${sourceData.appName || '전용 앱 확인'}\n3. 이용 대상·공제: ${nonResText} (소득공제 일반 30%, 전통시장 40%)`;
  const p3 = `지자체 예산 소진이나 월초 정책 개편에 따라 조건이 달라질 수 있어 충전 전 ${sourceData.appName || '전용'} 앱 공지 확인이 필요합니다.\n\n프로필 링크에 전국 196개 지역사랑상품권 할인율·가맹점·앱 설치 안내를 열어뒀습니다. 내 동네 조건부터 가볍게 확인해 보세요. (3/3)`;
  const parts = [p1, p2, p3];
  return {
    hook: p1,
    body: parts.join('\n---\n'),
    parts,
    hashtags: ['지역사랑상품권'],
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
    '당신은 대한민국 전국 지역사랑상품권 포털 "로컬페이맵"을 직접 운영하는 실무 에디터입니다.',
    '반드시 제공된 JSON 데이터 안의 숫자·지역명·상품권명·앱명만 사용하세요. 입력 JSON에 없는 할인율, 한도, 금액, 날짜를 절대 지어내지 마세요.',
    '이모지(✔, 📌, 👆, 👇, 🔍, 🔥 등)와 특수기호(※), 하단 #해시태그를 본문에 절대 쓰지 마세요. 담백하고 신뢰감 있는 한국어 실무 문체("~입니다.", "~합니다.", "~해 보세요.")로 작성하세요.',
    '반드시 3개 타래(parts 배열 3개 요소)로 나누어 작성하세요:',
    '- parts[0] (1/3): 스크롤을 멈추게 하는 핵심 관찰/결론 2~3문장. 프로필 링크나 URL 언급 금지. 마지막에 "(1/3)" 표기.',
    '- parts[1] (2/3): 짧은 리드 1줄 + "1. / 2. / 3." 번호 리스트로 핵심 숫자·규정·조건만 군더더기 없이 정리. 마지막에 "(2/3)" 표기.',
    '- parts[2] (3/3): 기준 시점 및 앱 공지 확인 1문장 + 담백한 프로필 링크 안내("프로필 링크에 전국 지역별 할인율·가맹점·앱 설치 안내를 열어뒀습니다. 내 동네 조건부터 가볍게 확인해 보세요. (3/3)").',
    '어느 파트에도 http/https 외부 URL을 넣지 마세요. 각 파트는 280자 이내로 짧고 읽기 편하게 작성하세요.',
    'hashtags 배열에는 Threads 상단 주제 태그(topic_tag)용 단어 1개만 넣으세요(예: ["지역사랑상품권"]).',
    '과장 표현("무조건 마감", "지금 안 사면 끝", "100% 확정 소진" 등)을 금지합니다.',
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
      parts: { type: 'ARRAY', items: { type: 'STRING' } },
      hashtags: { type: 'ARRAY', items: { type: 'STRING' } },
      image_headline: { type: 'STRING' },
      image_subtext: { type: 'STRING' },
      alt_text: { type: 'STRING' },
      topic_type: {
        type: 'STRING',
        enum: ['ranking', 'region', 'travel', 'calculator', 'weekend', 'app', 'guide'],
      },
    },
    required: ['hook', 'parts', 'hashtags', 'image_headline', 'image_subtext', 'alt_text', 'topic_type'],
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

  const parsed = JSON.parse(rawText) as any;
  const cleanTags = (parsed.hashtags || [])
    .map((t: any) => String(t).replace(/^#+/, '').trim())
    .filter(Boolean)
    .slice(0, 1);

  const rawParts: string[] = Array.isArray(parsed.parts) && parsed.parts.length > 0
    ? parsed.parts
    : [String(parsed.body || '')];

  const cleanParts = rawParts
    .map((p) =>
      String(p || '')
        .replace(/https?:\/\/[^\s]+/g, '')
        .replace(/[✔📌👆👇🔍🔥※]/g, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
        .slice(0, 480)
    )
    .filter(Boolean)
    .slice(0, 3);

  const cleanHook = String(parsed.hook || cleanParts[0] || '').trim();
  const bodyText = cleanParts.join('\n---\n');

  const candidate: GeneratedThreadsContent = {
    hook: cleanHook,
    body: bodyText,
    parts: cleanParts,
    hashtags: cleanTags.length > 0 ? cleanTags : ['지역사랑상품권'],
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
