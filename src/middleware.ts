import { defineMiddleware } from 'astro:middleware';
import { isSameOriginRequest } from './lib/auth';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname } = context.url;
  const isAdminRoute = pathname === '/admin' || pathname.startsWith('/admin/');
  const isAdminApi = pathname.startsWith('/api/admin/');

  // CSRF protection: enforce Same-Origin on all state-changing admin API calls
  if (isAdminApi && STATE_CHANGING_METHODS.has(context.request.method.toUpperCase())) {
    if (!isSameOriginRequest(context.request)) {
      return new Response(JSON.stringify({ ok: false, error: '허용되지 않은 요청 출처(CSRF 차단)입니다.' }), {
        status: 403,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store, private',
        },
      });
    }
  }

  const response = await next();
  const headers = new Headers(response.headers);

  headers.set('X-Content-Type-Options', 'nosniff');

  if (isAdminRoute || isAdminApi) {
    headers.set('Cache-Control', 'no-store, private');
    headers.set('Pragma', 'no-cache');
    headers.set('X-Frame-Options', 'DENY');
    headers.set('Referrer-Policy', 'same-origin');
    headers.set('X-Robots-Tag', 'noindex, nofollow');
  } else {
    if (!headers.has('Referrer-Policy')) {
      headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    }
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
});
