import type { APIRoute } from 'astro';
import { verifyAdminSession } from '../../../../lib/auth';
import { addThreadsLog, getNeonSql, getThreadsEnvHealth, listTemplates } from '../../../../lib/threads/db';
import type { ThreadsTemplate } from '../../../../lib/threads/types';

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

export const GET: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime?.env;
  const session = await verifyAdminSession(request, env);
  if (!session.authenticated) return json({ error: 'Unauthorized' }, 401);

  const health = await getThreadsEnvHealth(env);
  if (!health.databaseConnected || !health.schemaReady) {
    return json({ ok: true, templates: [], health });
  }
  const templates = await listTemplates(env);
  return json({ ok: true, templates });
};

export const POST: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime?.env;
  const session = await verifyAdminSession(request, env);
  if (!session.authenticated) return json({ error: 'Unauthorized' }, 401);

  try {
    const body = (await request.json()) as Partial<ThreadsTemplate>;
    const sql = getNeonSql(env);
    const rows = (await sql`
      INSERT INTO threads_templates (name, topic_type, weekday, prompt_template, image_style, is_active, version)
      VALUES (
        ${String(body.name || '새 템플릿').trim()},
        ${body.topic_type || 'region'},
        ${Math.min(6, Math.max(0, Number(body.weekday ?? 1)))},
        ${String(body.prompt_template || '').trim()},
        ${String(body.image_style || 'sky-gradient').trim()},
        ${body.is_active !== false},
        ${Math.max(1, Number(body.version || 1))}
      )
      RETURNING *
    `) as ThreadsTemplate[];
    await addThreadsLog(env, { eventType: 'template_create', message: `템플릿 생성: ${rows[0].name}` });
    return json({ ok: true, template: rows[0] });
  } catch (err: any) {
    return json({ ok: false, error: err?.message || '템플릿 생성 실패' }, 500);
  }
};

export const PUT: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime?.env;
  const session = await verifyAdminSession(request, env);
  if (!session.authenticated) return json({ error: 'Unauthorized' }, 401);

  try {
    const body = (await request.json()) as Partial<ThreadsTemplate> & { bumpVersion?: boolean };
    if (!body.id) return json({ error: 'Template ID required' }, 400);
    const sql = getNeonSql(env);
    const rows = (await sql`
      UPDATE threads_templates
      SET
        name = ${String(body.name || '').trim()},
        topic_type = ${body.topic_type || 'region'},
        weekday = ${Math.min(6, Math.max(0, Number(body.weekday ?? 1)))},
        prompt_template = ${String(body.prompt_template || '').trim()},
        image_style = ${String(body.image_style || 'sky-gradient').trim()},
        is_active = ${body.is_active !== false},
        version = version + ${body.bumpVersion ? 1 : 0},
        updated_at = NOW()
      WHERE id = ${body.id}::uuid
      RETURNING *
    `) as ThreadsTemplate[];
    await addThreadsLog(env, { eventType: 'template_update', message: `템플릿 수정: ${rows[0]?.name} (v${rows[0]?.version})` });
    return json({ ok: true, template: rows[0] });
  } catch (err: any) {
    return json({ ok: false, error: err?.message || '템플릿 수정 실패' }, 500);
  }
};

export const DELETE: APIRoute = async ({ request, locals, url }) => {
  const env = locals.runtime?.env;
  const session = await verifyAdminSession(request, env);
  if (!session.authenticated) return json({ error: 'Unauthorized' }, 401);

  const id = url.searchParams.get('id') || ((await request.json().catch(() => ({}))) as any).id;
  if (!id) return json({ error: 'Template ID required' }, 400);
  const sql = getNeonSql(env);
  await sql`DELETE FROM threads_templates WHERE id = ${String(id)}::uuid`;
  await addThreadsLog(env, { eventType: 'template_delete', message: `템플릿 삭제 (${id})` });
  return json({ ok: true });
};
