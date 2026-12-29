# 로컬페이맵 (LocalPayMap) — 전국 지역사랑상품권 통합 포털 & 관리자 콘솔

행정안전부 **내고장알리미(`laiis.go.kr`)** 공개 데이터를 기반으로 전국 **17개 시·도 196개 지역사랑상품권**의 할인 혜택, 사용처(가맹점), 이용방법, 전용 앱 설치 및 다운로드 경로를 제공하는 풀스택 웹 플랫폼입니다.

- **프레임워크**: Astro 5 + React 19 + Tailwind CSS v4 (`@astrojs/cloudflare` SSR)
- **저장소**: **Cloudflare KV (`LOCALPAY_KV`)** — D1 한도와 무관하게 무료 플랜에서 최대 100개 KV 네임스페이스 사용 가능
- **배포**: GitHub ↔ Cloudflare Pages 자동 CI/CD

---

## 주요 기능

### 사용자 페이지
- **메인 홈 (`/`)**: 통합 검색, 전국 17개 시·도 인터랙티브 맵, 이달의 혜택 TOP 6, 여행지 추천 상품권, 주요 앱 바로가기
- **전국 목록 및 시·도별 SEO 페이지 (`/regions`, `/regions/[sido]`)**: 17개 시·도 필터, 발행형태(카드/모바일/지류), 인구감소 우대(10%+), 여행지 필터
- **지역별 상세 페이지 (`/gift/[id]` — 196개 SEO 랜딩페이지)**:
  - 할인율·특별할인·월 구매한도·보유한도·소득공제(30%/40%)·발행일정·예산상태
  - **전용 앱 설치 4단계 가이드 + Google Play / App Store 다운로드**
  - **사용처(가맹점) 안내 + 업종별 OX 빠른 검색 + 공식 가맹점 조회 바로가기**
  - 해당 지역 미니 절약 시뮬레이터 + FAQ(JSON-LD 구조화 데이터) + 사용자 정보 수정 제보
- **실시간 혜택 + 연말정산 소득공제 절약 계산기 (`/calculator`)**
- **전국 할인율 TOP 랭킹 & 최대 3개 지역 나란히 비교 (`/compare`)**
- **전국 18개 공식 앱 설치·다운로드 디렉토리 (`/apps`)**
- **여행객·외지인 구매 가능 여행지 상품권 가이드 (`/travel`)**

### 관리자 콘솔 (`/admin`)
- **자체 암호화 쿠키 세션 로그인 (`/admin/login`)**: Fail-Closed 보안 방식 (`SESSION_SECRET` 시크릿 + KV/환경변수 비밀번호 필수, 기본 비밀번호 미사용)
- **대시보드**: 등록 현황, 트래픽·앱 클릭·가맹점 클릭 KPI, 대기 제보 즉시 승인
- **색인 · SEO 관리**: 220+ URL 색인 상태 추적, **IndexNow 원클릭 제출**, `sitemap.xml` / `robots.txt` / 키 파일 자동 생성, 지자체 공식 링크 404 헬스체크
- **통계 · 전환 분석**: 7/14/30일 페이지뷰 차트, 인기 지역 TOP 10, 앱 다운로드 클릭수, 검색어 & 결과 0건 검색어 분석, **CSV 다운로드**
- **상품권 상세 관리 (CMS)**: 검색/필터, 다중 선택 일괄 수정(할인율·한도·예산상태), 신규 추가/편집/숨김/삭제
- **앱 마스터 관리**: 앱 링크·설치 가이드 1회 수정으로 연동 지자체 전체 자동 반영
- **제보함 · 사이트 설정**: 브랜드명, 도메인, 공지 배너, GA4, 네이버/구글 인증, 애드센스, IndexNow 키, 공공데이터 API 키, 비밀번호 변경

---

## 로컬 실행

```bash
npm install
npm run dev
```

데이터 최신화(`laiis.go.kr` 재수집):
```bash
npm run sync:laiis
```

---

## Cloudflare Pages + GitHub 배포 설정

1. **Cloudflare Dashboard → Workers & Pages → KV**에서 새 네임스페이스 생성 (예: `localpay-kv`)
2. **Pages → Create application → Connect to Git**에서 본 GitHub 리포지토리 연결
   - **Framework preset**: `Astro`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
3. **Pages 프로젝트 → Settings → Functions → KV namespace bindings**에 바인딩 추가
   - Variable name: `LOCALPAY_KV`
   - KV namespace: 방금 생성한 `localpay-kv`
4. **Pages 프로젝트 → Settings → Environment variables** 설정 (권장)
   - `ADMIN_USERNAME`: 관리자 아이디 (예: `admin`)
   - `ADMIN_PASSWORD`: 강력한 관리자 비밀번호
   - `SESSION_SECRET`: 32자 이상 랜덤 문자열
   - `SITE_URL`: 배포된 도메인 (예: `https://localpaymap.pages.dev`)
   - `INDEXNOW_KEY`: IndexNow 인증 키
