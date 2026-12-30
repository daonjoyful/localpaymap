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
  const allowed = new Set<string>(['1', '2', '3', '4', '5', '10', '14', '15', '17', '18', '30', '40', '60', '80', '100', '196', '2026', '2027']);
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

  // Enforce consistent native Threads tone (reject stiff formal Korean endings)
  if (/(?:입니다|합니다|습니다|바랍니다|드립니다|하세요|세요)(?:[.!?,\s]|$)/.test(fullBody)) {
    errors.push('딱딱한 존댓말(~입니다/~합니다/~하세요)이 포함됨 — 스레드 구어체/음슴체(~함/~임/~더라/~나음)로 다시 작성 필요');
  }

  // Duplicate hook prevention
  const normHook = output.hook.trim().replace(/\s+/g, ' ');
  if (recentHooks.some((h) => h.trim().replace(/\s+/g, ' ') === normHook)) {
    errors.push('최근 90일 이내 동일한 첫 문장(hook)이 이미 사용되었습니다.');
  }

  // Numeric hallucination guard (exclude URL query string; daily_life uses everyday banter without policy claims)
  if (sourceData.writingPattern !== 'daily_life') {
    const bodyWithoutUrls = fullBody.replace(/https?:\/\/[^\s]+/g, ' ');
    const allowedNums = collectAllowedNumbers(sourceData);
    const foundNums = extractNumbers(bodyWithoutUrls);
    const unexpected = foundNums.filter((n) => !allowedNums.has(n));
    if (unexpected.length > 0) {
      errors.push(`입력 데이터에 없는 숫자가 생성되었습니다: ${[...new Set(unexpected)].join(', ')}`);
    }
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
    const p1 = `${sourceData.verifiedDate} 기준 전국 지역사랑상품권 중 조건이 가장 센 상위 3곳 뽑아봄. (1/3)`;
    const p2 = `이번 주 기준 상위 3곳임. (2/3)\n\n${lines.join('\n')}`;
    const p3 = `지자체 예산 빠지면 조기 마감되거나 월초 조건이 바뀔 수 있어서 충전 전 앱 공지부터 보는 게 안전함.\n\n전국 196개 지역 할인율·한도 비교표는 프로필 링크에 열어둠. 내 동네 조건부터 가볍게 체크해 보길. (3/3)`;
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
    const p1 = `${sourceData.appName} 깔아두고도 소득공제 신청 안 눌러놔서 혜택 덜 챙기는 경우 의외로 많음.\n\n처음 쓸 때 딱 거쳐야 할 순서만 추려봄. (1/3)`;
    const p2 = `${sourceData.appName} 시작 3단계임. (2/3)\n\n1. 공식 앱 설치 및 본인인증\n2. 본인 명의 계좌 연결 후 월 한도 내 충전\n3. 결제 전 앱 메뉴에서 소득공제(일반 30%, 전통시장 40%) 사전 신청`;
    const p3 = `매월 초 예산이랑 한도가 달라질 수 있어서 충전 전 앱 공지부터 보는 게 안전함.\n\n전국 18개 지역화폐 공식 앱 설치 경로랑 가이드는 프로필 링크에 정리해 둠. (3/3)`;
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
    const p1 = `${sourceData.articleTitle || '지역사랑상품권 쓰기 전에 알아둘 기본 규정'} 정리해 봄.\n\n할인율만 보고 샀다가 환불 기준이나 가맹점 제한 때문에 당황하는 경우 꽤 많음. (1/3)`;
    const p2 = `실사용 전 꼭 체크할 3가지임. (2/3)\n\n1. 유효기간: 발행일로부터 5년\n2. 잔액 환불: 권면 금액 60% 이상 써야 잔액 환불 가능\n3. 가맹점 기준: 연매출 30억 이하 소상공인·전통시장(소득공제 일반 30%, 전통시장 40%)`;
    const p3 = `${sourceData.verifiedDate.slice(0, 7)} 기준이고 세부 기준은 지자체 앱 공지에 따라 조금씩 다름.\n\n전국 196개 지역사랑상품권 비교랑 온누리 대안 정리는 프로필 링크에 올려둠. (3/3)`;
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

  const nonResText = sourceData.allowNonResident ? '타지역민도 앱에서 발급·충전 가능함' : '거주지 기준 먼저 봐야 함';
  const p1 = `${sourceData.regionName} ${sourceData.giftName} 조건 뜯어보면 알고 쓰는 것만으로 월 ${manSave} 가까이 차이 남.\n\n${sourceData.verifiedDate.slice(0, 7)} 기준 핵심만 추려봄. (1/3)`;
  const p2 = `${sourceData.giftName} 핵심 3가지임. (2/3)\n\n1. 할인·혜택: ${sourceData.discountRate}% (월 한도 ${manLimit}, 최대 ${manSave})\n2. 전용 앱: ${sourceData.appName || '전용 앱 확인'}\n3. 대상·공제: ${nonResText} (소득공제 일반 30%, 전통시장 40%)`;
  const p3 = `예산 빠지거나 월초 정책 바뀌면 조건 달라지니까 충전 전 ${sourceData.appName || '전용'} 앱 공지 확인 필수임.\n\n전국 196개 지역별 할인율·가맹점·앱 안내는 프로필 링크에 정리해 둠. (3/3)`;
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

  const pattern = params.sourceData.writingPattern || 'checklist';
  const patternGuideMap: Record<string, { desc: string; partsCount: string; topicTagPool: string }> = {
    observation: {
      desc: [
        '[패턴 A · 2~3줄 반전·현실 관찰형 — 단일 글]',
        '- parts 배열에 정확히 1개 요소만 출력하세요.',
        '- 총 90~170자 내외로 2~3문장으로 명확하게 작성하세요.',
        '- 담백한 실무자 구어체("~함.", "~임.", "~더라.", "~나음.")로 흔히 놓치는 실수나 의외의 사실을 콕 짚어주세요.',
        '- 중요: "~기준을 미리 체크해라"처럼 핵심 답을 빼고 끝내지 말고, 반드시 구체적 규정·수치(예: 60% 이상 사용 시 잔액 환불, 소득공제 30%·전통시장 40% 등)를 본문 안에 직접 알려주세요.',
        '- 예시 톤: "동네 지역화폐 10% 할인받아 샀다고 좋아했는데, 막상 앱에서 소득공제 신청 안 눌러놔서 30% 공제를 통째로 놓치는 경우 의외로 많음. 충전보다 앱 설정부터 먼저 켜두는 게 훨씬 남음."',
        '- 프로필 링크 언급, URL, 번호 리스트, 이모지 절대 금지! 순수 관찰 2~3문장으로 끝내세요.',
      ].join('\n'),
      partsCount: '1개 (단일 글)',
      topicTagPool: '지역사랑상품권 / 생활비절약 / 재테크 중 주제에 가장 잘 맞는 1개',
    },
    versus: {
      desc: [
        '[패턴 C · A vs B 선택·질문형 — 단일 글]',
        '- parts 배열에 정확히 1개 요소만 출력하세요.',
        '- 총 90~180자 내외로 작성하세요.',
        '- 첫 줄에 가볍고 공감되는 질문 1줄 → "1. ~" / "2. ~" 두 가지 선택지 비교 → 마지막 1줄은 솔직한 체감 결론이나 의견 질문("~함.", "~더라.", "~어떤 쪽이 더 나음?").',
        '- 프로필 링크 언급, URL, 이모지 절대 금지!',
      ].join('\n'),
      partsCount: '1개 (단일 글)',
      topicTagPool: '생활비절약 / 재테크 / 지역사랑상품권 중 1개',
    },
    daily_life: {
      desc: [
        '[패턴 F · 일상 공감·생활비 수다형 — 단일 글]',
        '- parts 배열에 정확히 1개 요소만 출력하세요.',
        '- 총 70~150자 내외로 진짜 사람이 스레드에 가볍게 툭 던지는 일상 공감 글을 작성하세요.',
        '- 반드시 스레드 구어체/음슴체("~함.", "~임.", "~더라.", "~나만 그럼?", "~다들 어떰?")만 사용하세요. 존댓말 절대 금지!',
        '- 소재: 동네 마트 장보기 물가 체감, 점심값·커피값 아끼는 소소한 루틴, 퇴근길 동네 단골 식당/전통시장 들르기, 주말 근교 나들이 소비 이야기 등 생활 밀착형 일상 공감!',
        '- 중요: 특정 지역화폐의 할인율이나 구매한도 숫자를 억지로 끼워 넣거나 홍보하지 마세요(정책 숫자 지어내기 금지). 자연스럽게 동네 소비·생활비·지역화폐 습관 정도만 가볍게 녹이거나 순수 일상 공감을 던지세요.',
        '- 예시 톤: "요즘 동네 마트 가서 장바구니 반도 안 채웠는데 5만 원 훌쩍 넘는 거 나만 체감 큼? 계산대 앞에서 영수증 볼 때마다 동네 페이나 할인 챙길 거 없나 습관처럼 보게 됨. 다들 장보기 아끼는 루틴 있음?"',
        '- 프로필 링크 언급, URL, 번호 리스트, 이모지 절대 금지!',
      ].join('\n'),
      partsCount: '1개 (일상 공감 단일 글)',
      topicTagPool: '일상 / 생활비절약 / 재테크 중 가장 자연스러운 1개',
    },
    analogy: {
      desc: [
        '[패턴 D · 쉬운 비유·한 줄 정리형 — 단일 글]',
        '- parts 배열에 정확히 1개 요소만 출력하세요.',
        '- 총 90~180자 내외로 작성하세요.',
        '- 반드시 스레드 구어체/음슴체("~함.", "~임.", "~더라.", "~나음.")만 사용하세요. "~입니다/~합니다/~하세요" 존댓말 절대 금지!',
        '- 복잡한 상품권·앱·공제 규정을 일상적인 비유("A가 ~라면, B는 ~임.")로 3초 만에 이해되게 풀어주고, 마지막 1줄에 실전 체감을 담백하게 덧붙이세요.',
        '- 예시 톤: "지역사랑상품권이 우리 동네 전용 할인카드라면, 디지털 온누리상품권은 전국 전통시장 공용 할인카드임. 매월 초 동네 예산 조기 마감됐을 때 바로 갈아타면 할인 공백이 안 생김."',
        '- 프로필 링크 언급, URL, 이모지 절대 금지!',
      ].join('\n'),
      partsCount: '1개 (단일 글)',
      topicTagPool: '재테크 / 지역사랑상품권 / 지역화폐 중 1개',
    },
    checklist: {
      desc: [
        '[패턴 B · 3~4줄 핵심 구조 요약형 — 단일 글]',
        '- parts 배열에 정확히 1개 요소만 출력하세요.',
        '- 총 150~260자 내외로 작성하세요.',
        '- 반드시 스레드 구어체/음슴체("~함.", "~임.", "~더라.", "~네.")만 사용하세요. 존댓말 절대 금지!',
        '- 첫 줄: 핵심 관찰 1문장("~뜯어보면 딱 3가지임.") → 줄바꿈 후 "1. ~\\n2. ~\\n3. ~" 각 항목을 반드시 줄바꿈으로 분리 → 마지막 1줄: 담백한 실무 결론 1문장.',
        '- 프로필 링크 언급, URL, 이모지 절대 금지!',
      ].join('\n'),
      partsCount: '1개 (단일 글)',
      topicTagPool: '지역사랑상품권 / 지역화폐 / 생활비절약 중 1개',
    },
    thread3: {
      desc: [
        '[패턴 E · 1/3 → 2/3 → 3/3 심층 타래형 — 3개 파트]',
        '- parts 배열에 정확히 3개 요소를 출력하세요.',
        '- 1/3, 2/3, 3/3 모두 100% 일관된 스레드 구어체/음슴체("~함.", "~임.", "~더라.", "~해 봄.", "~정리해 둠.")로 작성하세요. "~입니다/~합니다/~하시기 바랍니다/~확인하세요" 존댓말 절대 금지!',
        '- parts[0]: 스크롤 멈추는 현실 관찰·핵심 결론 2문장 + 끝 "(1/3)". 프로필 언급 금지.',
        '- parts[1]: 짧은 리드 1줄 + 줄바꿈 + "1. ~\\n2. ~\\n3. ~"(각 번호마다 반드시 \\n 줄바꿈!) + 끝 "(2/3)".',
        '- parts[2]: 기준일·전용 앱 공지 확인 1문장("~기준이라 충전 전 앱 공지 꼭 봐야 함.") + 줄바꿈 + "전국 196개 지역사랑상품권 할인율·가맹점·앱 설치 정리는 프로필 링크에 열어둠. 내 동네 조건부터 가볍게 체크해 보길. (3/3)".',
      ].join('\n'),
      partsCount: '3개 (1/3, 2/3, 3/3 타래)',
      topicTagPool: '지역사랑상품권 / 지역화폐 중 1개',
    },
  };
  const activeGuide = patternGuideMap[pattern] || patternGuideMap.checklist;

  const systemInstruction = [
    '당신은 대한민국 전국 지역사랑상품권 포털 "로컬페이맵"을 직접 만들고 운영하는 실무자입니다.',
    '반드시 제공된 JSON 데이터 안의 숫자·지역명·상품권명·앱명만 사용하세요. 입력 JSON에 없는 할인율, 한도, 금액, 날짜를 절대 지어내지 마세요.',
    '말투 규칙(가장 중요): 모든 문장은 한국 Threads 실무자 특유의 담백한 음슴체/구어체("~함.", "~임.", "~더라.", "~나음.", "~해 봄.", "~어떰?")로 통일하세요.',
    '딱딱한 존댓말("~입니다", "~합니다", "~하세요", "~하시기 바랍니다", "~드립니다", "~보실 수 있어요")는 절대 쓰지 마세요!',
    '이모지(✔, 📌, 👆, 👇, 🔍, 🔥, 💡, 🎉 등)와 특수기호(※), 하단 #해시태그, http/https URL을 본문에 절대 넣지 마세요.',
    'AI가 쓴 것 같은 과장·교과서체("꿀팁 대방출", "놓치지 마세요", "극대화할 수 있습니다")를 금지합니다.',
    `이번 글에 적용할 패턴 (${activeGuide.partsCount}):`,
    activeGuide.desc,
    `hashtags 배열에는 Threads 상단 주제 태그(topic_tag)용 단어 1개만 넣으세요(${activeGuide.topicTagPool}, 앞에 # 없이).`,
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

  const callGeminiOnce = async (extraReminder?: string): Promise<GeneratedThreadsContent> => {
    const promptWithReminder = extraReminder
      ? `${userPrompt}\n\n[필수 재작성 지시]: ${extraReminder}`
      : userPrompt;

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: [{ role: 'user', parts: [{ text: promptWithReminder }] }],
        generationConfig: {
          temperature: 0.45,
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
          .replace(/[✔📌👆👇🔍🔥※💡🎉⭐🌟]/g, '')
          .replace(/\n{3,}/g, '\n\n')
          .trim()
          .slice(0, 480)
      )
      .filter(Boolean)
      .slice(0, pattern === 'thread3' ? 3 : 1);

    const cleanHook = String(parsed.hook || cleanParts[0] || '').trim();
    const bodyText = cleanParts.join('\n---\n');

    return {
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
  };

  let candidate = await callGeminiOnce();
  let validation = validateGeneratedThreadsContent(
    candidate,
    params.sourceData,
    params.targetUrl,
    params.recentHooks
  );
  if (!validation.ok) {
    // 1 automatic corrective retry with exact validation feedback
    candidate = await callGeminiOnce(
      `이전 초안이 검증에 실패함(${validation.errors.join(' / ')}). 모든 문장을 반드시 "~함.", "~임.", "~더라.", "~나음." 음슴체로만 쓰고 존댓말("~입니다/~합니다/~하세요")은 1글자도 쓰지 마.`
    );
    validation = validateGeneratedThreadsContent(
      candidate,
      params.sourceData,
      params.targetUrl,
      params.recentHooks
    );
  }
  if (!validation.ok) {
    throw new Error(`Gemini 생성 검증 실패: ${validation.errors.join(' / ')}`);
  }

  return candidate;
}
