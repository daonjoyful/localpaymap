/// <reference path="../.astro/types.d.ts" />

interface CloudflareEnv {
  LOCALPAY_KV?: KVNamespace;
  ADMIN_USERNAME?: string;
  ADMIN_PASSWORD?: string;
  SESSION_SECRET?: string;
  SITE_URL?: string;
  INDEXNOW_KEY?: string;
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
