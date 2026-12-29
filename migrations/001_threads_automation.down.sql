-- Rollback for LocalPayMap Threads Automation Schema
-- Drops only `threads_` prefixed tables; does not touch any other tables.

DROP TABLE IF EXISTS threads_logs CASCADE;
DROP TABLE IF EXISTS threads_metrics CASCADE;
DROP TABLE IF EXISTS threads_schedules CASCADE;
DROP TABLE IF EXISTS threads_templates CASCADE;
DROP TABLE IF EXISTS threads_posts CASCADE;
DROP TABLE IF EXISTS threads_accounts CASCADE;
