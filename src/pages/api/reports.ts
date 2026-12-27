import type { APIRoute } from 'astro';
import { addReport } from '../../lib/store';

export const POST: APIRoute = async ({ request, locals }) => {
  try {
    const body = (await request.json()) as any;
    if (!body?.regionId || !body?.message) {
      return new Response(JSON.stringify({ error: '필수 항목이 누락되었습니다.' }), { status: 400 });
    }
    const report = await addReport(locals.runtime?.env, {
      regionId: String(body.regionId),
      regionName: String(body.regionName || body.regionId),
      reportType: body.reportType || 'other',
      message: String(body.message).slice(0, 500),
      suggestedDiscountRate:
        body.suggestedDiscountRate !== undefined && !Number.isNaN(Number(body.suggestedDiscountRate))
          ? Number(body.suggestedDiscountRate)
          : undefined,
      suggestedBudgetStatus: body.suggestedBudgetStatus || undefined,
    });
    return new Response(JSON.stringify({ ok: true, report }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err?.message || 'Error' }), { status: 500 });
  }
};
