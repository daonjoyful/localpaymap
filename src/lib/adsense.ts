import type { SiteSettings } from './types';

const ADMIN_COOKIE_PREFIX = 'lpm_admin_session=';
const AUTOMATION_UA_REGEX = /HeadlessChrome|Playwright|Puppeteer|Selenium|PhantomJS|WebDriver/i;

/**
 * Triple Invalid Traffic (IVT) Guard for Google AdSense:
 * 1) Explicit admin ON/OFF switch (`settings.adsenseEnabled === true`)
 * 2) Exact production hostname match (blocks `*.pages.dev`, `localhost`, preview URLs)
 * 3) Owner admin session cookie exclusion (`lpm_admin_session`) + automation UA exclusion
 */
export function shouldServeAdsense(
  request: Request,
  settings: SiteSettings,
  url: URL
): { allowed: boolean; reason: string } {
  const client = String(settings.adsenseId || '').trim();
  if (!/^ca-pub-\d{10,20}$/.test(client)) {
    return { allowed: false, reason: 'missing_client_id' };
  }

  if (settings.adsenseEnabled !== true) {
    return { allowed: false, reason: 'paused_by_admin' };
  }

  if (url.pathname.startsWith('/admin')) {
    return { allowed: false, reason: 'admin_path' };
  }

  // Only allow exact configured production domain (never *.pages.dev or localhost)
  let prodHost = 'localpay.fairy93.com';
  try {
    prodHost = new URL(settings.siteUrl || 'https://localpay.fairy93.com').hostname.toLowerCase();
  } catch {
    prodHost = 'localpay.fairy93.com';
  }
  const reqHost = url.hostname.toLowerCase();
  if (reqHost !== prodHost) {
    return { allowed: false, reason: 'non_production_host' };
  }

  // Exclude logged-in site owner (admin session cookie present)
  const cookieHeader = request.headers.get('cookie') || '';
  if (cookieHeader.includes(ADMIN_COOKIE_PREFIX)) {
    return { allowed: false, reason: 'admin_session_excluded' };
  }

  // Exclude headless/automation User-Agents
  const ua = request.headers.get('user-agent') || '';
  if (AUTOMATION_UA_REGEX.test(ua)) {
    return { allowed: false, reason: 'automation_ua_excluded' };
  }

  return { allowed: true, reason: 'ok' };
}
