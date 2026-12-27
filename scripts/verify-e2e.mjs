import { spawn, execSync } from 'node:child_process';

const PORT = 4329;
const BASE = `http://127.0.0.1:${PORT}`;
const srv = spawn('npx.cmd', ['astro', 'dev', '--port', String(PORT), '--host', '127.0.0.1'], {
  shell: true,
  stdio: 'pipe',
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;

function check(cond, label, detail = '') {
  if (cond) {
    console.log(`PASS  ${label} ${detail}`);
  } else {
    failed++;
    console.error(`FAIL  ${label} ${detail}`);
  }
}

async function main() {
  let started = false;
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`${BASE}/robots.txt`);
      if (r.ok) {
        started = true;
        break;
      }
    } catch {}
    await sleep(500);
  }
  if (!started) {
    console.error('Dev server failed to start');
    failed++;
    return;
  }

  const publicRoutes = [
    '/',
    '/regions',
    '/regions/seoul',
    '/regions/jeju',
    '/calculator',
    '/compare',
    '/apps',
    '/travel',
    '/sitemap.xml',
    '/robots.txt',
    '/localpaymapindexnowkey2026.txt',
    '/admin/login',
  ];

  for (const p of publicRoutes) {
    const res = await fetch(`${BASE}${p}`);
    const text = await res.text();
    check(res.status === 200 && text.length > 10, `GET ${p}`, `status=${res.status} len=${text.length}`);
  }

  // Verify sitemap count & test a real /gift/:slug detail page
  const sm = await (await fetch(`${BASE}/sitemap.xml`)).text();
  const giftMatches = [...sm.matchAll(/<loc>[^<]*\/gift\/([^<]+)<\/loc>/g)];
  check(giftMatches.length >= 190, 'Sitemap gift URLs count', `count=${giftMatches.length}`);

  if (giftMatches[0]) {
    const slug = giftMatches[0][1];
    const gRes = await fetch(`${BASE}/gift/${slug}`);
    const gTxt = await gRes.text();
    check(
      gRes.status === 200 && gTxt.includes('application/ld+json') && gTxt.includes('Google Play'),
      `GET /gift/${slug}`,
      `status=${gRes.status} len=${gTxt.length}`
    );
  }

  // Unauthenticated /admin redirect
  const unauthRes = await fetch(`${BASE}/admin`, { redirect: 'manual' });
  check(unauthRes.status === 302, 'GET /admin (unauth redirect)', `status=${unauthRes.status}`);

  // Admin login
  const loginRes = await fetch(`${BASE}/api/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'localpay2026!' }),
  });
  const cookie = (loginRes.headers.get('set-cookie') || '').split(';')[0];
  check(loginRes.status === 200 && cookie.includes('lpm_admin_session'), 'POST /api/admin/login', `status=${loginRes.status}`);

  // Track event & user report
  const trackRes = await fetch(`${BASE}/api/track`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'search', query: '동백전', resultCount: 1 }),
  });
  check(trackRes.status === 200, 'POST /api/track', `status=${trackRes.status}`);

  const rptRes = await fetch(`${BASE}/api/reports`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      regionId: giftMatches[0]?.[1] || 'busan-main',
      regionName: '테스트 지역',
      reportType: 'discount',
      message: '테스트 제보입니다',
      suggestedDiscountRate: 10,
    }),
  });
  check(rptRes.status === 200, 'POST /api/reports', `status=${rptRes.status}`);

  // Authenticated admin overview
  const ovRes = await fetch(`${BASE}/api/admin/overview`, { headers: { Cookie: cookie } });
  const ov = await ovRes.json();
  check(
    ovRes.status === 200 && ov.regions?.length === 196 && ov.apps?.length === 18,
    'GET /api/admin/overview',
    `regions=${ov.regions?.length} apps=${ov.apps?.length} kv=${ov.kvStatus?.mode}`
  );

  // Authenticated /admin page
  const admRes = await fetch(`${BASE}/admin`, { headers: { Cookie: cookie }, redirect: 'manual' });
  check(admRes.status === 200, 'GET /admin (authenticated)', `status=${admRes.status}`);
}

main().finally(() => {
  try {
    execSync(`taskkill /PID ${srv.pid} /T /F`, { stdio: 'ignore' });
  } catch {}
  console.log(failed === 0 ? '\nALL E2E CHECKS PASSED!' : `\nFAILED CHECKS: ${failed}`);
  process.exit(failed === 0 ? 0 : 1);
});
