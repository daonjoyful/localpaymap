import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { neon } from '@neondatabase/serverless';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isDown = process.argv.includes('--down');
const dbUrl = process.env.DATABASE_URL?.trim();

if (!dbUrl) {
  console.error('❌ DATABASE_URL 환경변수가 설정되지 않았습니다.');
  console.error('예: $env:DATABASE_URL="postgresql://..."; npm run migrate:threads');
  process.exit(1);
}

const sqlFile = path.resolve(
  __dirname,
  '../migrations',
  isDown ? '001_threads_automation.down.sql' : '001_threads_automation.sql'
);
const rawSql = fs.readFileSync(sqlFile, 'utf8');

// Split SQL statements cleanly while preserving comments/strings
const statements = rawSql
  .split(/;\s*(?:\r?\n|$)/)
  .map((s) => s.trim())
  .filter((s) => s.length > 0 && !s.split(/\r?\n/).every((l) => !l.trim() || l.trim().startsWith('--')));

const sql = neon(dbUrl);

console.log(`🚀 Running ${isDown ? 'ROLLBACK' : 'MIGRATION'}: ${path.basename(sqlFile)} (${statements.length} statements)`);

for (let i = 0; i < statements.length; i++) {
  await sql.query(statements[i]);
  console.log(`  [${i + 1}/${statements.length}] OK`);
}

if (!isDown) {
  const tables = await sql`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name LIKE 'threads_%'
    ORDER BY table_name
  `;
  console.log('✅ Verified threads_* tables:', tables.map((r) => r.table_name).join(', '));
} else {
  console.log('✅ Rollback completed cleanly.');
}
