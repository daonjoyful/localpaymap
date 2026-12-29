import type { ThreadsPostSourceData } from '../../../lib/threads/types';

export const CARD_STYLES: Record<string, { label: string; bg1: string; bg2: string; accent: string }> = {
  'sky-gradient': { label: '스카이 블루', bg1: '#0369a1', bg2: '#0f172a', accent: '#38bdf8' },
  'navy-gold': { label: '네이비 · 골드 (랭킹)', bg1: '#0f172a', bg2: '#1e293b', accent: '#fbbf24' },
  'teal-ocean': { label: '틸 오션 (여행)', bg1: '#0f766e', bg2: '#042f2e', accent: '#2dd4bf' },
  'emerald-card': { label: '에메랄드 (절약·공제)', bg1: '#047857', bg2: '#064e3b', accent: '#34d399' },
  'amber-warm': { label: '웜 앰버 (주말·시장)', bg1: '#b45309', bg2: '#451a03', accent: '#fcd34d' },
  'indigo-app': { label: '인디고 (앱 가이드)', bg1: '#3730a3', bg2: '#1e1b4b', accent: '#818cf8' },
  'slate-editorial': { label: '슬레이트 에디토리얼', bg1: '#1e293b', bg2: '#020617', accent: '#94a3b8' },
};

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
      if (lines.length >= maxLines) break;
    } else {
      line = test;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  return lines;
}

/**
 * Renders a crisp 1080x1350 Threads 4:5 vertical PNG card with Pretendard Korean font.
 */
export function renderThreadsCardPng(params: {
  headline: string;
  subtext: string;
  regionName: string;
  sourceData?: ThreadsPostSourceData;
  styleKey?: string;
}): string {
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D not supported');

  const theme = CARD_STYLES[params.styleKey || 'sky-gradient'] || CARD_STYLES['sky-gradient'];

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, theme.bg1);
  grad.addColorStop(1, theme.bg2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative circles
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.beginPath();
  ctx.arc(920, 180, 260, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(140, 1200, 300, 0, Math.PI * 2);
  ctx.fill();

  const font = '"Pretendard Variable", Pretendard, "Malgun Gothic", sans-serif';

  // Top badge pill
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath();
  ctx.roundRect(76, 84, 340, 56, 28);
  ctx.fill();

  ctx.fillStyle = theme.accent;
  ctx.font = `800 26px ${font}`;
  ctx.fillText('LOCALPAYMAP · 지역사랑상품권', 104, 121);

  // Region pill
  if (params.regionName) {
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 42px ${font}`;
    ctx.fillText(params.regionName, 80, 232);
  }

  // Main Headline
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 72px ${font}`;
  const headlineLines = wrapLines(ctx, params.headline || '지역사랑상품권 혜택 요약', 920, 3);
  let y = 330;
  for (const l of headlineLines) {
    ctx.fillText(l, 80, y);
    y += 92;
  }

  // Subtext
  ctx.fillStyle = 'rgba(241,245,249,0.9)';
  ctx.font = `600 36px ${font}`;
  const subLines = wrapLines(ctx, params.subtext || '', 920, 2);
  y += 20;
  for (const l of subLines) {
    ctx.fillText(l, 80, y);
    y += 50;
  }

  // Structured KPI metric cards (Discount / Monthly Limit / Max Monthly Savings)
  const sd = params.sourceData;
  const cardY = 700;
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath();
  ctx.roundRect(76, cardY, 928, 390, 36);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.2)';
  ctx.lineWidth = 2;
  ctx.stroke();

  if (sd?.rankingTop && sd.rankingTop.length > 0) {
    ctx.fillStyle = theme.accent;
    ctx.font = `800 30px ${font}`;
    ctx.fillText('이번 주 혜택 상위 지역 TOP 3', 120, cardY + 66);
    let ry = cardY + 145;
    sd.rankingTop.slice(0, 3).forEach((item, idx) => {
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 38px ${font}`;
      ctx.fillText(`${idx + 1}. ${item.regionName} ${item.giftName}`, 120, ry);
      ctx.fillStyle = theme.accent;
      ctx.font = `900 42px ${font}`;
      const stat = `${item.discountRate}% · 월 ${Math.round(item.monthlyLimit / 10000)}만`;
      const sw = ctx.measureText(stat).width;
      ctx.fillText(stat, 960 - sw, ry);
      ry += 92;
    });
  } else if (sd?.discountRate) {
    const boxes = [
      { label: '할인 · 캐시백', value: `${sd.discountRate}%` },
      { label: '월 구매한도', value: sd.monthlyLimit ? `${Math.round(sd.monthlyLimit / 10000)}만 원` : '-' },
      {
        label: '월 최대 절약',
        value: sd.maxMonthlySavings
          ? `${(sd.maxMonthlySavings / 10000).toFixed(sd.maxMonthlySavings % 10000 === 0 ? 0 : 1)}만 원`
          : '-',
      },
    ];
    boxes.forEach((b, i) => {
      const bx = 112 + i * 296;
      ctx.fillStyle = 'rgba(15,23,42,0.45)';
      ctx.beginPath();
      ctx.roundRect(bx, cardY + 54, 272, 200, 24);
      ctx.fill();
      ctx.fillStyle = 'rgba(203,213,225,0.95)';
      ctx.font = `700 28px ${font}`;
      ctx.fillText(b.label, bx + 28, cardY + 114);
      ctx.fillStyle = theme.accent;
      ctx.font = `900 54px ${font}`;
      ctx.fillText(b.value, bx + 28, cardY + 198);
    });

    ctx.fillStyle = '#e2e8f0';
    ctx.font = `700 30px ${font}`;
    const metaLine = [
      sd.appName ? `전용 앱: ${sd.appName}` : '',
      sd.allowNonResident ? '타지역민 구매 가능' : '',
      '소득공제 30~40%',
    ]
      .filter(Boolean)
      .join('  ·  ');
    ctx.fillText(metaLine, 112, cardY + 332);
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 36px ${font}`;
    const infoLines = wrapLines(
      ctx,
      sd?.articleSummary || '전국 17개 시·도 196개 지역사랑상품권 할인율, 가맹점, 앱 설치 방법을 한눈에 확인하세요.',
      840,
      4
    );
    let iy = cardY + 110;
    for (const l of infoLines) {
      ctx.fillText(l, 120, iy);
      iy += 64;
    }
  }

  // Footer
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.font = `700 28px ${font}`;
  ctx.fillText(`확인 기준일: ${sd?.verifiedDate || new Date().toISOString().slice(0, 10)}`, 80, 1228);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 32px ${font}`;
  const urlText = 'localpay.fairy93.com';
  const uw = ctx.measureText(urlText).width;
  ctx.fillText(urlText, width - 80 - uw, 1228);

  return canvas.toDataURL('image/png');
}
