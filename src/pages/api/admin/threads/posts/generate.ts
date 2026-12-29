import type { APIRoute } from 'astro';
import { verifyAdminSession } from '../../../../../lib/auth';
import { getThreadsEnvHealth } from '../../../../../lib/threads/db';
import { generateThreadsCopyWithGemini } from '../../../../../lib/threads/gemini';
import { generateDraftPost } from '../../../../../lib/threads/orchestrator';
import { selectTopicAndStructuredData } from '../../../../../lib/threads/topicSelector';
import type { ThreadsTopicType } from '../../../../../lib/threads/types';

export const POST: APIRoute = async ({ request, locals }) => {
  const env = locals.runtime?.env;
  const session = await verifyAdminSession(request, env);
  if (!session.authenticated) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  try {
    const body = (await request.json().catch(() => ({}))) as {
      dateStr?: string;
      topicType?: ThreadsTopicType;
      regionId?: string;
      slot?: number;
      batchDays?: number;
      dryRun?: boolean;
    };

    const health = await getThreadsEnvHealth(env);

    // Multi-day batch queue generation (e.g. 3 days x 3 slots = 9 posts scheduled cleanly ahead)
    if (body.batchDays && body.batchDays >= 1 && body.batchDays <= 7 && health.databaseConnected && health.schemaReady) {
      const days = Math.min(5, Math.max(1, Number(body.batchDays) || 3));
      const baseDateStr = body.dateStr || new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
      const baseMs = new Date(`${baseDateStr}T12:00:00+09:00`).getTime();
      const createdPosts: any[] = [];
      const errors: string[] = [];
      for (let d = 0; d < days; d++) {
        const dayStr = new Date(baseMs + d * 86400000 + 9 * 3600000).toISOString().slice(0, 10);
        for (const slot of [1, 2, 3]) {
          try {
            const r = await generateDraftPost(env, {
              dateStr: dayStr,
              slot,
              manual: true,
              skipTelegram: true,
              initialStatusOverride: 'scheduled',
            });
            if (r.post) createdPosts.push(r.post);
          } catch (e: any) {
            errors.push(`${dayStr}#${slot}: ${e?.message || 'error'}`);
          }
        }
      }
      return new Response(
        JSON.stringify({ ok: true, batch: true, createdCount: createdPosts.length, posts: createdPosts, errors }),
        { headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Dry-run preview mode (works even before Neon DATABASE_URL is connected)
    if (body.dryRun || !health.databaseConnected || !health.schemaReady) {
      const selection = await selectTopicAndStructuredData(env, {
        dateStr: body.dateStr,
        slot: body.slot,
        forcedTopic: body.topicType,
        forcedRegionId: body.regionId,
        recent90Days: [],
      });
      const generated = await generateThreadsCopyWithGemini(env, {
        sourceData: selection.sourceData,
        targetUrl: selection.targetUrl,
        promptTemplate: '제공된 구조화 데이터만 사용해 500자 이내 한국어 Threads 글을 작성하세요.',
        recentHooks: [],
      });
      return new Response(
        JSON.stringify({
          ok: true,
          dryRun: true,
          message: health.schemaReady
            ? '미리보기 초안 생성 완료'
            : 'Neon DB 미연결 상태이므로 DB 저장 없이 샘플 초안 미리보기만 생성했습니다.',
          preview: {
            topic_type: selection.topicType,
            region_code: selection.regionCode,
            region_name: selection.regionName,
            title: generated.image_headline || selection.regionName,
            body_text: generated.body,
            hashtags: generated.hashtags,
            alt_text: generated.alt_text,
            source_url: selection.sourceUrl,
            target_url: selection.targetUrl,
            utm_content: selection.utmContent,
            source_data: {
              ...selection.sourceData,
              hook: generated.hook,
              imageHeadline: generated.image_headline,
              imageSubtext: generated.image_subtext,
            },
            generator: generated.generator,
          },
        }),
        { headers: { 'Content-Type': 'application/json' } }
      );
    }

    const result = await generateDraftPost(env, {
      dateStr: body.dateStr,
      forcedTopic: body.topicType,
      forcedRegionId: body.regionId,
      slot: body.slot || 1,
      manual: true,
    });

    return new Response(
      JSON.stringify({
        ok: true,
        dryRun: false,
        post: result.post,
        duplicateWarning: result.duplicateWarning,
      }),
      { headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err: any) {
    return new Response(JSON.stringify({ ok: false, error: err?.message || '초안 생성 실패' }), { status: 500 });
  }
};
