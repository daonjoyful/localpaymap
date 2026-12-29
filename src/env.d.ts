/// <reference path="../.astro/types.d.ts" />

interface CloudflareEnv {
  LOCALPAY_KV?: KVNamespace;
  THREADS_MEDIA?: R2Bucket;
  ADMIN_USERNAME?: string;
  ADMIN_PASSWORD?: string;
  ADMIN_PASSWORD_HASH?: string;
  SESSION_SECRET?: string;
  SITE_URL?: string;
  INDEXNOW_KEY?: string;
  GA4_PROPERTY_ID?: string;
  GA4_SERVICE_ACCOUNT_JSON?: string;
  // Threads Automation + Neon Postgres + Gemini
  DATABASE_URL?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  THREADS_APP_ID?: string;
  THREADS_APP_SECRET?: string;
  THREADS_REDIRECT_URI?: string;
  TOKEN_ENCRYPTION_KEY?: string;
  CRON_SECRET?: string;
  THREADS_AUTOMATION_ENABLED?: string;
  // Telegram Approval Bot
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
  TELEGRAM_WEBHOOK_SECRET?: string;
}

declare namespace App {
  interface Locals {
    runtime?: {
      env: CloudflareEnv;
      ctx?: ExecutionContext;
      cf?: IncomingRequestCfProperties;
    };
  }
}
