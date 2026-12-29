/// <reference path="../.astro/types.d.ts" />

interface CloudflareEnv {
  LOCALPAY_KV?: KVNamespace;
  ADMIN_USERNAME?: string;
  ADMIN_PASSWORD?: string;
  ADMIN_PASSWORD_HASH?: string;
  SESSION_SECRET?: string;
  SITE_URL?: string;
  INDEXNOW_KEY?: string;
  GA4_PROPERTY_ID?: string;
  GA4_SERVICE_ACCOUNT_JSON?: string;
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
