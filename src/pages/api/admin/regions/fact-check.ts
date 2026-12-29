import type { APIRoute } from 'astro';
import { verifyAdminSession } from '../../../../lib/auth';
import { getRegionById, upsertRegion } from '../../../../lib/store';
import { runLiveRegionFactCheck } from '../../../../lib/threads/factCheck';

export const POST: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime?.env;
  const session = await verifyAdminSession(request, env);
  if (!session.authenticated) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      regionId?: string;
      targetMonth?: string;
      apply?: boolean;
    };
    const regionId = String(body.regionId || '').trim();
    if (!regionId) {
      return new Response(JSON.stringify({ error: 'regionId가 필요합니다.' }), { status: 400 });
    }
    const region = await getRegionById(env, regionId);
    if (!region) {
      return new Response(JSON.stringify({ error: '지역 정보를 찾을 수 없습니다.' }), { status: 404 });
    }

    const kstToday = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
    const targetMonth = body.targetMonth && /^\d{4}-\d{2}$/.test(body.targetMonth)
      ? body.targetMonth
      : kstToday.slice(0, 7);

    const factCheck = await runLiveRegionFactCheck(env, {
      topicType: 'region',
      verifiedDate: `${targetMonth}-01`,
      regionId: region.id,
      regionName: `${region.sidoShort} ${region.sigungu}`,
      giftName: region.name,
      discountRate: region.benefit.discountRate,
      monthlyLimit: region.benefit.monthlyLimit,
      sourcePath: `/gift/${region.id}`,
      sourceUrl: `https://localpay.fairy93.com/gift/${region.id}`,
    });

    let updatedRegion = region;
    if (body.apply && (factCheck.liveDiscountRate || factCheck.liveMonthlyLimit)) {
      updatedRegion = await upsertRegion(env, {
        ...region,
        verifiedMonth: targetMonth,
        benefit: {
          ...region.benefit,
          discountRate: factCheck.liveDiscountRate ?? region.benefit.discountRate,
          monthlyLimit: factCheck.liveMonthlyLimit ?? region.benefit.monthlyLimit,
          note: factCheck.summary
            ? `${factCheck.summary} (${targetMonth} 실시간 확인)`
            : region.benefit.note,
        },
      });
    }

    return new Response(JSON.stringify({ ok: true, factCheck, region: updatedRegion }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ ok: false, error: err?.message || 'AI 최신 공지 조회 실패' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
};
