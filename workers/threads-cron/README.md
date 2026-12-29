# LocalPayMap Threads Cron Worker (`localpaymap-threads-cron`)

Cloudflare Pages Functions에는 Cron Trigger를 직접 붙일 수 없으므로, 이 독립 Worker가 정해진 시간에 `https://localpay.fairy93.com/api/internal/threads/run`을 `X-Cron-Secret` 헤더와 함께 호출합니다.

## 스케줄 (UTC → KST)
- `30 2 * * *` → 매일 **11:30 KST**: 초안 자동 생성 (`task: "generate"`)
- `0 * * * *` → **매시 정각**: 예약/승인된 게시물 발행 확인 (`task: "publish"`)
- `30 15 * * *` → 매일 **00:30 KST**: 최근 14일 지표 수집 및 만료 임박 토큰 갱신 (`task: "metrics"`)

## 배포 및 시크릿 설정
```bash
cd workers/threads-cron
npx wrangler deploy
npx wrangler secret put CRON_SECRET
```
(`CRON_SECRET` 값은 Cloudflare Pages `localpaymap`의 `CRON_SECRET`과 동일하게 설정합니다.)
