import type { APIRoute } from 'astro';
import { verifyAdminSession } from '../../../lib/auth';
import { bulkPatchRegions, deleteRegion, upsertRegion } from '../../../lib/store';
import type { RegionItem } from '../../../lib/types';

export const POST: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime?.env;
  const session = await verifyAdminSession(request, env);
  if (!session.authenticated) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  try {
    const body = (await request.json()) as any;
    if (body.action === 'bulk') {
      const count = await bulkPatchRegions(env, body.ids || [], body.patch || {});
      return new Response(JSON.stringify({ ok: true, count }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (body.action === 'delete' && body.id) {
      await deleteRegion(env, String(body.id));
      return new Response(JSON.stringify({ ok: true }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (body.region) {
      const saved = await upsertRegion(env, body.region as RegionItem);
      return new Response(JSON.stringify({ ok: true, region: saved }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ error: 'Invalid payload' }), { status: 400 });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err?.message || 'Error' }), { status: 500 });
  }
};
