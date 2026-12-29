import type { ThreadsFactCheckResult, ThreadsFactCheckSource, ThreadsPostSourceData } from './types';

function extractJsonObject(raw: string): Record<string, any> | null {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch {
    return null;
  }
}

function normalizeRate(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(String(v).replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(n) || n <= 0 || n > 30) return null;
  return Math.round(n * 10) / 10;
}

function normalizeLimitKrw(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(String(v).replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(n) || n <= 0) return null;
  // If model returned man-won (e.g. 100 for 100만원), convert to KRW
  if (n <= 500) return Math.round(n * 10000);
  if (n >= 10000 && n <= 10000000) return Math.round(n);
  return null;
}

/**
 * Live Google Search Grounding fact-check via Gemini 2.5 Flash.
 * Verifies current-month discount rate & monthly limit for a regional gift certificate
 * so outdated seed values are caught before publishing.
 */
export async function runLiveRegionFactCheck(
  env: any,
  sourceData: ThreadsPostSourceData
): Promise<ThreadsFactCheckResult> {
  const targetMonth = (sourceData.verifiedDate || new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10)).slice(0, 7);
  const checkedAt = new Date().toISOString();

  // Evergreen topics without specific regional discount rates do not need live rate verification
  if (!sourceData.regionId || sourceData.discountRate === undefined) {
    return {
      status: 'not_applicable',
      checkedAt,
      targetMonth,
      summary: '지역별 변동 할인율이 없는 상시 정보성 콘텐츠입니다.',
      sources: [],
    };
  }

  const apiKey = String(env?.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return {
      status: 'unverified',
      checkedAt,
      targetMonth,
      summary: 'GEMINI_API_KEY가 미설정되어 실시간 웹 팩트체크를 수행하지 못했습니다.',
      sources: [],
    };
  }

  const model = String(env?.GEMINI_MODEL || 'gemini-2.5-flash').trim();
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const [year, month] = targetMonth.split('-');
  const prompt = [
    `대한민국 ${sourceData.regionName} "${sourceData.giftName}" 지역사랑상품권(지역화폐)의 ${year}년 ${Number(month)}월 기준 최신 공식 할인율(인센티브 %)과 월 구매(충전) 한도(원)를 Google 검색으로 확인하세요.`,
    `현재 사이트 DB에 등록된 값: 할인율 ${sourceData.discountRate}%, 월 구매한도 ${sourceData.monthlyLimit ? `${Math.round(sourceData.monthlyLimit / 10000)}만원` : '미상'}.`,
    `반드시 공식 지자체 공지나 신뢰할 수 있는 최신 기사 기준으로 확인하고, 확인할 수 없으면 null로 답하세요.`,
    `오직 아래 JSON 객체만 출력하세요(마크다운 설명 없이):`,
    `{`,
    `  "liveDiscountRate": 숫자 또는 null (예: 12),`,
    `  "liveMonthlyLimitKrw": 원 단위 숫자 또는 null (예: 1000000),`,
    `  "liveGiftName": "공식 명칭/별칭 또는 null",`,
    `  "summary": "한국어 2문장 이내 최신 기준 요약 (변경 시점·한시 행사 여부 포함)"`,
    `}`,
  ].join('\n');

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        tools: [{ google_search: {} }],
        generationConfig: {
          temperature: 0.1,
        },
      }),
      signal: AbortSignal.timeout(18000),
    });

    if (!res.ok) {
      return {
        status: 'unverified',
        checkedAt,
        targetMonth,
        summary: `실시간 검색 팩트체크 응답 오류(HTTP ${res.status}) — 발행 전 직접 공지를 확인하세요.`,
        sources: [],
      };
    }

    const data = (await res.json()) as any;
    const candidate = data?.candidates?.[0];
    const parts = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
    const fullText = parts.map((p: any) => p?.text || '').join('\n').trim();
    const parsed = extractJsonObject(fullText);

    const chunks = candidate?.groundingMetadata?.groundingChunks || [];
    const sources: ThreadsFactCheckSource[] = [];
    const seenUrls = new Set<string>();
    for (const ch of chunks) {
      const url = String(ch?.web?.uri || '').trim();
      const title = String(ch?.web?.title || url).trim();
      if (url && !seenUrls.has(url)) {
        seenUrls.add(url);
        sources.push({ title: title.slice(0, 80), url });
      }
      if (sources.length >= 4) break;
    }

    const liveRate = normalizeRate(parsed?.liveDiscountRate);
    const liveLimit = normalizeLimitKrw(parsed?.liveMonthlyLimitKrw);
    const liveGiftName = parsed?.liveGiftName ? String(parsed.liveGiftName).trim() : null;
    const summary = parsed?.summary
      ? String(parsed.summary).trim().slice(0, 260)
      : fullText.slice(0, 200) || '실시간 검색 결과를 파싱하지 못했습니다.';

    if (liveRate === null && liveLimit === null) {
      return {
        status: 'unverified',
        checkedAt,
        targetMonth,
        liveDiscountRate: null,
        liveMonthlyLimit: null,
        liveGiftName,
        summary,
        sources,
      };
    }

    const diffs: string[] = [];
    if (liveRate !== null && sourceData.discountRate !== undefined && Math.abs(liveRate - sourceData.discountRate) >= 0.5) {
      diffs.push(`할인율: 사이트 DB ${sourceData.discountRate}% ≠ 최신 검색 ${liveRate}%`);
    }
    if (liveLimit !== null && sourceData.monthlyLimit && Math.abs(liveLimit - sourceData.monthlyLimit) >= 50000) {
      diffs.push(
        `월 한도: 사이트 DB ${Math.round(sourceData.monthlyLimit / 10000)}만 원 ≠ 최신 검색 ${Math.round(liveLimit / 10000)}만 원`
      );
    }

    return {
      status: diffs.length > 0 ? 'mismatch' : 'verified_match',
      checkedAt,
      targetMonth,
      liveDiscountRate: liveRate,
      liveMonthlyLimit: liveLimit,
      liveGiftName,
      summary,
      mismatchDetails: diffs.length > 0 ? diffs.join(' · ') : undefined,
      sources,
    };
  } catch (err: any) {
    return {
      status: 'unverified',
      checkedAt,
      targetMonth,
      summary: `실시간 검색 팩트체크 시간 초과/오류(${err?.message || 'timeout'}) — 발행 전 직접 확인하세요.`,
      sources: [],
    };
  }
}
