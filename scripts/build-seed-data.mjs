import fs from 'node:fs';
import path from 'node:path';

const rawPath = path.resolve('scripts/laiis-raw.json');
const raw = JSON.parse(fs.readFileSync(rawPath, 'utf8'));

// 18 Major Local Gift Certificate Apps in Korea
const APPS = [
  {
    id: 'seoulpay',
    name: '서울Pay+ (서울페이플러스)',
    shortName: '서울Pay+',
    provider: '비즈플레이 컨소시엄 / 서울특별시',
    color: '#0066CC',
    description: '서울사랑상품권(광역 및 25개 자치구) 구매·결제·선물하기와 서울시 정책수당을 통합 관리하는 공식 앱입니다.',
    supportedTypes: ['모바일'],
    androidUrl: 'https://play.google.com/store/search?q=%EC%84%9C%EC%9A%B8Pay%2B&c=apps',
    iosUrl: 'https://apps.apple.com/kr/search?term=%EC%84%9C%EC%9A%B8Pay%2B',
    officialUrl: 'https://seoulpay.shinhancard.com/',
    merchantSearchGuide: '서울Pay+ 앱 실행 > 하단 [가맹점 찾기] 메뉴에서 지도 및 업종별 실시간 검색 가능',
    installSteps: [
      { step: 1, title: '서울Pay+ 앱 설치 및 회원가입', detail: '구글 플레이스토어 또는 애플 앱스토어에서 "서울Pay+"를 검색해 설치하고 본인인증(휴대폰)으로 가입합니다.' },
      { step: 2, title: '결제 계좌 또는 카드 등록', detail: '앱 내 [계좌/카드 관리]에서 상품권 구매에 사용할 본인 명의 은행 계좌 또는 신용·체크카드를 연결합니다.' },
      { step: 3, title: '자치구 상품권 구매 (할인 적용)', detail: '[상품권 구매] 메뉴에서 원하는 자치구(예: 강남사랑상품권)를 선택해 할인된 금액으로 구매합니다.' },
      { step: 4, title: '가맹점 QR 스캔 또는 바코드 결제', detail: '서울시 내 가맹점에서 [결제하기]를 눌러 매장 QR코드를 스캔하거나 내 QR을 제시해 결제합니다.' },
    ],
  },
  {
    id: 'gyeonggi',
    name: '경기지역화폐',
    shortName: '경기지역화폐',
    provider: '코나아이 / 경기도',
    color: '#007C5C',
    description: '경기도 내 대부분 시·군(수원, 용인, 고양, 화성 등)의 카드형 지역화폐 발급, 충전, 인센티브 및 소득공제를 지원하는 공식 앱입니다.',
    supportedTypes: ['카드형'],
    androidUrl: 'https://play.google.com/store/apps/details?id=gov.gyeonggi.ggcard',
    iosUrl: 'https://apps.apple.com/kr/search?term=%EA%B2%BD%EA%B8%B0%EC%A7%80%EC%97%AD%ED%99%94%ED%8F%90',
    officialUrl: 'https://www.gmoney.or.kr/',
    merchantSearchGuide: '경기지역화폐 앱 > [가맹점 찾기] 또는 gmoney.or.kr 공식 포털에서 시·군별 가맹점 조회 가능',
    installSteps: [
      { step: 1, title: '경기지역화폐 앱 설치 및 로그인', detail: '스토어에서 "경기지역화폐" 앱을 다운로드하고 본인인증 후 로그인합니다.' },
      { step: 2, title: '무료 카드 신청 및 등록', detail: '[카드 신청하기]에서 원하는 경기도 시·군을 선택해 무료 실물 카드를 배송받고, 수령 후 앱에 카드 번호를 등록합니다.' },
      { step: 3, title: '계좌 연결 및 금액 충전 (인센티브 적립)', detail: '본인 명의 은행 계좌를 연결한 뒤 금액을 충전하면 6~10% 인센티브가 즉시 함께 적립됩니다.' },
      { step: 4, title: '가맹점 실물카드 또는 삼성페이 결제', detail: '해당 시·군 가맹점에서 일반 체크카드처럼 결제하며, 앱에서 [소득공제 신청]을 미리 켜두면 30% 공제가 적용됩니다.' },
    ],
  },
  {
    id: 'chak',
    name: '지역상품권 chak (착)',
    shortName: '지역상품권 chak',
    provider: '한국조폐공사',
    color: '#1D4ED8',
    description: '한국조폐공사가 운영하는 전국 통합 지역사랑상품권 플랫폼으로, 80여 개 지자체의 모바일 QR·카드형 상품권을 하나의 앱에서 이용할 수 있습니다.',
    supportedTypes: ['모바일', '카드형'],
    androidUrl: 'https://play.google.com/store/search?q=%EC%A7%80%EC%97%AD%EC%83%81%ED%92%88%EA%B6%8C+chak&c=apps',
    iosUrl: 'https://apps.apple.com/kr/search?term=%EC%A7%80%EC%97%AD%EC%83%81%ED%92%88%EA%B6%8C+chak',
    officialUrl: 'https://www.komsco.com/',
    merchantSearchGuide: '지역상품권 chak 앱 실행 > 지자체 선택 > [가맹점 찾기]에서 지도·상호명으로 검색 가능',
    installSteps: [
      { step: 1, title: '지역상품권 chak 앱 설치 및 지역 선택', detail: '스토어에서 "지역상품권 chak"을 설치하고 본인인증 후 이용할 지자체(복수 선택 가능)를 추가합니다.' },
      { step: 2, title: '계좌 연결 및 카드 발급(선택)', detail: '충전할 은행 계좌를 등록하고, 카드형 사용을 원하면 앱에서 제휴 체크카드(농협·우체국·새마을금고 등)를 신청합니다.' },
      { step: 3, title: '모바일 상품권 구매·충전', detail: '[충전하기]에서 월 한도 내 금액을 입력하면 선할인 또는 캐시백 혜택이 적용됩니다.' },
      { step: 4, title: 'QR 결제 또는 연동 카드로 간편 결제', detail: '매장 QR 스캔으로 모바일 결제하거나 연동된 실물 카드로 결제하면 충전금에서 자동 차감됩니다.' },
    ],
  },
  {
    id: 'bplpay',
    name: '비플페이 (비플제로페이)',
    shortName: '비플페이',
    provider: '비즈플레이',
    color: '#2563EB',
    description: '경남·강원·전북·충남 등 전국 다수 지자체의 모바일 지역사랑상품권과 온누리·농할상품권을 지원하는 통합 제로페이 결제 앱입니다.',
    supportedTypes: ['모바일'],
    androidUrl: 'https://play.google.com/store/search?q=%EB%B9%84%ED%94%8C%ED%8E%98%EC%9D%B4&c=apps',
    iosUrl: 'https://apps.apple.com/kr/search?term=%EB%B9%84%ED%94%8C%ED%8E%98%EC%9D%B4',
    officialUrl: 'https://www.bizplaypay.co.kr/',
    merchantSearchGuide: '비플페이 앱 > [가맹점 찾기] 또는 제로페이맵(Z-MAP) 앱에서 주변 가맹점 위치 확인',
    installSteps: [
      { step: 1, title: '비플페이 앱 다운로드 및 가입', detail: '스토어에서 "비플페이"를 설치하고 본인인증 및 결제 비밀번호를 설정합니다.' },
      { step: 2, title: '입출금 계좌 등록', detail: '[계좌 관리]에서 본인 명의 은행 계좌를 연결합니다.' },
      { step: 3, title: '모바일 상품권 구매하기', detail: '홈 화면 [모바일 상품권] > [구매하기]에서 해당 지자체 지역사랑상품권을 선택해 할인 구매합니다.' },
      { step: 4, title: '제로페이 QR/바코드 결제', detail: '가맹점에서 [결제하기]를 눌러 QR코드를 스캔하거나 바코드를 제시해 결제합니다.' },
    ],
  },
  {
    id: 'dongbaek',
    name: '부산이즈굿 동백전',
    shortName: '동백전',
    provider: 'BNK부산은행 / 부산광역시',
    color: '#E11D48',
    description: '부산광역시 공식 지역화폐 앱으로, 결제 캐시백과 동백택시, 동백통, 정책지원금 신청까지 지원하는 부산 생활 플랫폼입니다.',
    supportedTypes: ['카드형', '모바일'],
    androidUrl: 'https://play.google.com/store/search?q=%EB%8F%99%EB%B0%B1%EC%A0%84&c=apps',
    iosUrl: 'https://apps.apple.com/kr/search?term=%EB%8F%99%EB%B0%B1%EC%A0%84',
    officialUrl: 'https://busandong100.kr/',
    merchantSearchGuide: '동백전 앱 > [가맹점 찾기]에서 부산 전역 동백전·동백플러스 가맹점 검색 가능',
    installSteps: [
      { step: 1, title: '동백전 앱 설치 및 본인인증', detail: '스토어에서 "동백전(부산이즈굿)"을 검색해 설치하고 회원가입을 완료합니다.' },
      { step: 2, title: '동백전 체크카드 발급', detail: '부산은행·하나카드·농협카드 등 제휴 동백전 카드를 앱에서 비대면 신청하거나 기존 교통카드 겸용 카드를 등록합니다.' },
      { step: 3, title: '충전 계좌 연결 및 충전', detail: '계좌 연결 후 원하는 금액을 충전합니다. (동백전은 결제 시 실시간 캐시백 적립 방식)' },
      { step: 4, title: '부산 가맹점 결제 및 캐시백 사용', detail: '부산시 가맹점에서 결제하면 적립된 캐시백을 다음 결제 시 우선 사용하도록 설정할 수 있습니다.' },
    ],
  },
  {
    id: 'incheoneum',
    name: '인천e음 (인천사랑상품권)',
    shortName: '인천e음',
    provider: '코나아이 / 인천광역시',
    color: '#0284C7',
    description: '인천광역시 및 군·구별 특화카드(서로e음, 연수e음, 미추홀e음 등)를 통합 관리하고 캐시백·배달e음 혜택을 제공하는 앱입니다.',
    supportedTypes: ['카드형', '모바일'],
    androidUrl: 'https://play.google.com/store/search?q=%EC%9D%B8%EC%B2%9Ce%EC%9D%8C&c=apps',
    iosUrl: 'https://apps.apple.com/kr/search?term=%EC%9D%B8%EC%B2%9Ce%EC%9D%8C',
    officialUrl: 'https://incheoneum.or.kr/',
    merchantSearchGuide: '인천e음 앱 > [가맹점 찾기] 및 [혜택플러스 가맹점] 메뉴에서 추가 할인 매장 확인 가능',
    installSteps: [
      { step: 1, title: '인천e음 앱 설치 및 가입', detail: '스토어에서 "인천e음"을 설치하고 휴대폰 본인인증으로 가입합니다.' },
      { step: 2, title: '인천e음 / 구별 특화카드 신청', detail: '앱에서 무료 실물 카드를 신청하고 배송 후 카드 뒷면 바코드로 간편 등록합니다.' },
      { step: 3, title: '계좌 연결 및 충전', detail: '은행 계좌를 연결해 충전하며, 결제 시 연매출 구간별 5~10% 캐시백이 적립됩니다.' },
      { step: 4, title: '가맹점 결제 및 소득공제 활성화', detail: '인천 전역 가맹점에서 결제하고 앱 설정에서 [소득공제 신청]을 완료합니다.' },
    ],
  },
  {
    id: 'imshop',
    name: 'iM샵 (#) - 대구로페이·포항사랑카드',
    shortName: 'iM샵',
    provider: 'iM뱅크 (구 대구은행)',
    color: '#0EA5E9',
    description: '대구광역시 대구로페이, 포항사랑카드 등 대구·경북 주요 지역사랑상품권의 발급·충전·결제와 지역 쿠폰을 제공하는 앱입니다.',
    supportedTypes: ['모바일', '카드형'],
    androidUrl: 'https://play.google.com/store/search?q=iM%EC%83%B5&c=apps',
    iosUrl: 'https://apps.apple.com/kr/search?term=iM%EC%83%B5',
    officialUrl: 'https://www.imbank.co.kr/',
    merchantSearchGuide: 'iM샵 앱 내 [가맹점 찾기] 및 대구로 앱 연동 가맹점 조회 지원',
    installSteps: [
      { step: 1, title: 'iM샵 앱 설치 및 본인인증', detail: '스토어에서 "iM샵"을 설치하고 본인인증 후 회원가입합니다.' },
      { step: 2, title: '지역사랑상품권 카드 발급', detail: '앱 홈에서 대구로페이 또는 포항사랑카드를 선택해 모바일 카드(또는 실물카드)를 발급받습니다.' },
      { step: 3, title: '계좌 연결 및 할인 충전', detail: '본인 계좌를 연결하고 매월 1일 등 발행 일정에 맞춰 할인된 금액으로 충전합니다.' },
      { step: 4, title: '삼성페이·QR·실물카드 결제', detail: '모바일 카드를 삼성페이에 등록하거나 매장 QR·실물카드로 간편하게 결제합니다.' },
    ],
  },
  {
    id: 'grigo',
    name: '그리고 (지역화폐 통합 플랫폼)',
    shortName: '그리고',
    provider: '코나아이',
    color: '#059669',
    description: '강원·충북·경북·경남 등 전국 여러 지자체(동해페이, 삼척사랑카드, 횡성사랑카드, 김천사랑카드 등)의 카드형 지역화폐를 통합 지원하는 앱입니다.',
    supportedTypes: ['카드형'],
    androidUrl: 'https://play.google.com/store/search?q=%EA%B7%B8%EB%A6%AC%EA%B3%A0+%EC%A7%80%EC%97%AD%ED%99%94%ED%8F%90&c=apps',
    iosUrl: 'https://apps.apple.com/kr/search?term=%EA%B7%B8%EB%A6%AC%EA%B3%A0',
    officialUrl: 'https://www.konacard.co.kr/',
    merchantSearchGuide: '그리고 앱 실행 > 해당 지역 선택 > [결제 매장 찾기]에서 주변 가맹점 조회 가능',
    installSteps: [
      { step: 1, title: '그리고 앱 설치 및 지역 추가', detail: '스토어에서 "그리고(지역화폐)"를 설치하고 가입 후 이용할 시·군 지역화폐를 선택합니다.' },
      { step: 2, title: '카드 신청 및 등록', detail: '앱에서 무료 실물 카드를 신청하거나 지자체 지정 판매처에서 수령해 앱에 등록합니다.' },
      { step: 3, title: '계좌 연결 및 충전', detail: '계좌 연결 후 금액을 충전하면 지자체 정책에 따라 인센티브 또는 캐시백이 적용됩니다.' },
      { step: 4, title: '가맹점 결제 및 소득공제 등록', detail: '해당 지역 가맹점에서 체크카드처럼 결제하고 앱에서 소득공제를 신청합니다.' },
    ],
  },
  {
    id: 'tamna',
    name: '탐나는전 (제주 지역화폐)',
    shortName: '탐나는전',
    provider: '비즈플레이 / 제주특별자치도',
    color: '#EA580C',
    description: '제주특별자치도 공식 지역화폐 앱으로, 도민뿐 아니라 제주 여행객도 누구나 발급해 제주 전역 가맹점에서 할인·적립 혜택을 받을 수 있습니다.',
    supportedTypes: ['카드형', '모바일'],
    androidUrl: 'https://play.google.com/store/search?q=%ED%83%90%EB%82%98%EB%8A%94%EC%A0%84&c=apps',
    iosUrl: 'https://apps.apple.com/kr/search?term=%ED%83%90%EB%82%98%EB%8A%94%EC%A0%84',
    officialUrl: 'https://tamna.bizplay.co.kr/view/main',
    merchantSearchGuide: '탐나는전 앱 > [가맹점 찾기]에서 제주시·서귀포시 맛집, 카페, 시장 가맹점 검색 가능',
    installSteps: [
      { step: 1, title: '탐나는전 앱 설치 및 가입', detail: '스토어에서 "탐나는전" 앱을 설치하고 본인인증 후 회원가입합니다. (타지역 여행객도 가능)' },
      { step: 2, title: '모바일 또는 실물 카드 발급', detail: '앱에서 모바일 QR 결제를 바로 쓰거나, 여행 전 실물 카드를 무료 배송받아 등록할 수 있습니다.' },
      { step: 3, title: '계좌 연결 및 충전', detail: '연결 계좌로 충전하면 제주도 정책에 따른 포인트 적립(7~10% 이상) 혜택을 받습니다.' },
      { step: 4, title: '제주 전역 가맹점 결제', detail: '제주 전통시장, 식당, 카페 등 연매출 기준 충족 가맹점에서 QR 또는 카드로 결제합니다.' },
    ],
  },
  {
    id: 'yeominjeon',
    name: '여민전 (세종사랑상품권)',
    shortName: '여민전',
    provider: 'KT / 세종특별자치시',
    color: '#7C3AED',
    description: '세종특별자치시 공식 지역화폐 앱으로, 카드 발급·충전, 캐시백 적립, QR 결제 및 정책수당 관리를 지원합니다.',
    supportedTypes: ['카드형', '모바일'],
    androidUrl: 'https://play.google.com/store/search?q=%EC%97%AC%EB%AF%BC%EC%A0%84&c=apps',
    iosUrl: 'https://apps.apple.com/kr/search?term=%EC%97%AC%EB%AF%BC%EC%A0%84',
    officialUrl: 'https://www.sejong.go.kr/',
    merchantSearchGuide: '여민전 앱 내 [가맹점 찾기]에서 세종시 생활권별 가맹점 조회 가능',
    installSteps: [
      { step: 1, title: '여민전 앱 설치 및 본인인증', detail: '스토어에서 "여민전"을 설치하고 본인인증 후 가입합니다.' },
      { step: 2, title: '여민전 제휴 카드 신청', detail: '앱에서 하나카드·농협카드 등 여민전 전용 카드를 신청해 수령 후 등록합니다.' },
      { step: 3, title: '매월 1일 충전 및 캐시백 확인', detail: '충전 계좌를 연결해 발행 일정에 맞춰 충전합니다.' },
      { step: 4, title: '세종시 가맹점 결제', detail: '세종시 내 가맹점에서 카드 또는 QR로 결제하고 캐시백과 소득공제 혜택을 받습니다.' },
    ],
  },
  {
    id: 'ulsanpay',
    name: '울산페이',
    shortName: '울산페이',
    provider: 'KT / 울산광역시',
    color: '#0369A1',
    description: '울산광역시 공식 지역사랑상품권 앱으로, 모바일 QR 결제, 체크카드 연계, 울산페달·울산몰 연동 혜택을 제공합니다.',
    supportedTypes: ['모바일', '카드형'],
    androidUrl: 'https://play.google.com/store/search?q=%EC%9A%B8%EC%82%B0%ED%8E%98%EC%9D%B4&c=apps',
    iosUrl: 'https://apps.apple.com/kr/search?term=%EC%9A%B8%EC%82%B0%ED%8E%98%EC%9D%B4',
    officialUrl: 'https://www.ulsan.go.kr/',
    merchantSearchGuide: '울산페이 앱 > [가맹점 찾기] 및 울산페달 가맹점 목록에서 조회 가능',
    installSteps: [
      { step: 1, title: '울산페이 앱 다운로드 및 가입', detail: '스토어에서 "울산페이"를 설치하고 회원가입 및 본인인증을 진행합니다.' },
      { step: 2, title: '계좌 연결 및 체크카드 발급(선택)', detail: '충전 계좌를 연결하고 실물 카드가 필요하면 앱 내 카드 신청을 진행합니다.' },
      { step: 3, title: '금액 충전', detail: '매월 예산 범위 내에서 충전 후 결제 시 7% 내외 캐시백이 적립됩니다.' },
      { step: 4, title: 'QR·카드·울산페달 결제', detail: '울산 지역 가맹점 및 공공배달앱 울산페달에서 간편 결제합니다.' },
    ],
  },
  {
    id: 'daejeon',
    name: '대전사랑카드 (구 온통대전)',
    shortName: '대전사랑카드',
    provider: '하나카드 / 대전광역시',
    color: '#2563EB',
    description: '대전광역시 공식 지역사랑상품권 플랫폼으로, 대전사랑카드 충전·캐시백 및 전통시장·소상공인 특화 혜택을 제공합니다.',
    supportedTypes: ['카드형'],
    androidUrl: 'https://play.google.com/store/search?q=%EB%8C%80%EC%A0%84%EC%82%AC%EB%9E%91%EC%B9%B4%EB%93%9C&c=apps',
    iosUrl: 'https://apps.apple.com/kr/search?term=%EB%8C%80%EC%A0%84%EC%82%AC%EB%9E%91%EC%B9%B4%EB%93%9C',
    officialUrl: 'https://www.daejeonsarangcard.kr/',
    merchantSearchGuide: '대전사랑카드 앱 또는 공식 홈페이지에서 대전시 가맹점 검색 가능',
    installSteps: [
      { step: 1, title: '대전사랑카드 앱 설치', detail: '스토어에서 "대전사랑카드"를 설치하고 본인인증 후 로그인합니다.' },
      { step: 2, title: '대전사랑카드 발급·등록', detail: '앱 또는 하나은행 영업점에서 대전사랑카드를 발급받아 등록합니다.' },
      { step: 3, title: '충전 계좌 연결 및 충전', detail: '본인 계좌를 연결해 원하는 금액을 충전합니다.' },
      { step: 4, title: '대전 가맹점 결제 및 캐시백 수령', detail: '대전 지역 가맹점 결제 시 정책 캐시백과 연말정산 소득공제 혜택을 받습니다.' },
    ],
  },
  {
    id: 'gwangju',
    name: '광주상생카드 (광주은행/농협)',
    shortName: '광주상생카드',
    provider: '광주은행 / 광주광역시',
    color: '#0D9488',
    description: '광주광역시 공식 지역화폐로, 광주은행 스마트뱅킹(광주Wa뱅크) 및 영업점을 통해 선불·체크카드 충전과 할인 혜택을 제공합니다.',
    supportedTypes: ['카드형'],
    androidUrl: 'https://play.google.com/store/search?q=%EA%B4%91%EC%A3%BCWa%EB%B1%85%ED%81%AC&c=apps',
    iosUrl: 'https://apps.apple.com/kr/search?term=%EA%B4%91%EC%A3%BCWa%EB%B1%85%ED%81%AC',
    officialUrl: 'https://www.gwangju.go.kr/economy/contentsView.do?pageId=economy122',
    merchantSearchGuide: '광주은행 앱 또는 광주시청 홈페이지에서 광주상생카드 가맹점 안내 확인',
    installSteps: [
      { step: 1, title: '광주Wa뱅크 앱 설치 또는 영업점 방문', detail: '스토어에서 "광주Wa뱅크"를 설치하거나 광주은행 영업점에서 광주상생카드를 발급받습니다.' },
      { step: 2, title: '상생카드 등록 및 충전', detail: '앱 내 [광주상생카드] 메뉴에서 카드를 등록하고 할인율(7% 내외)을 적용받아 충전합니다.' },
      { step: 3, title: '소득공제 등록', detail: '선불카드의 경우 앱 또는 광주은행 홈페이지에서 기명 등록을 해야 30% 소득공제를 받을 수 있습니다.' },
      { step: 4, title: '광주시 가맹점 결제', detail: '광주광역시 내 소상공인 가맹점에서 일반 카드처럼 결제합니다.' },
    ],
  },
  {
    id: 'cheongjupay',
    name: '청주페이',
    shortName: '청주페이',
    provider: '코나아이 / 청주시',
    color: '#4F46E5',
    description: '충북 청주시 공식 지역화폐 앱으로, 카드 발급·충전 인센티브, 청주페이플러스샵 및 기부 기능을 제공합니다.',
    supportedTypes: ['카드형'],
    androidUrl: 'https://play.google.com/store/search?q=%EC%B2%AD%EC%A3%BC%ED%8E%98%EC%9D%B4&c=apps',
    iosUrl: 'https://apps.apple.com/kr/search?term=%EC%B2%AD%EC%A3%BC%ED%8E%98%EC%9D%B4',
    officialUrl: 'https://www.cheongju.go.kr/',
    merchantSearchGuide: '청주페이 앱 > [결제 매장 찾기]에서 청주시 가맹점 실시간 검색 가능',
    installSteps: [
      { step: 1, title: '청주페이 앱 설치 및 가입', detail: '스토어에서 "청주페이"를 설치하고 본인인증으로 가입합니다.' },
      { step: 2, title: '무료 카드 신청 및 등록', detail: '앱에서 카드를 무료 신청해 우편 수령 후 앱에 등록합니다.' },
      { step: 3, title: '계좌 연결 및 충전', detail: '본인 계좌를 연결해 충전하고 인센티브 혜택을 받습니다.' },
      { step: 4, title: '청주 가맹점 결제', detail: '청주시 내 가맹점에서 실물카드 또는 삼성페이로 결제합니다.' },
    ],
  },
  {
    id: 'cheonan',
    name: '천안사랑카드',
    shortName: '천안사랑카드',
    provider: '코나아이 / 천안시',
    color: '#DC2626',
    description: '충남 천안시 공식 지역화폐 앱으로, 결제 캐시백과 천안시 정책수당·소상공인 할인 혜택을 제공합니다.',
    supportedTypes: ['카드형'],
    androidUrl: 'https://play.google.com/store/search?q=%EC%B2%9C%EC%95%88%EC%82%AC%EB%9E%91%EC%B9%B4%EB%93%9C&c=apps',
    iosUrl: 'https://apps.apple.com/kr/search?term=%EC%B2%9C%EC%95%88%EC%82%AC%EB%9E%91%EC%B9%B4%EB%93%9C',
    officialUrl: 'https://www.cheonan.go.kr/',
    merchantSearchGuide: '천안사랑카드 앱 > [가맹점 찾기]에서 천안시 전역 가맹점 검색 가능',
    installSteps: [
      { step: 1, title: '천안사랑카드 앱 설치', detail: '스토어에서 "천안사랑카드" 앱을 설치하고 가입합니다.' },
      { step: 2, title: '카드 발급 및 등록', detail: '앱에서 무료 카드 신청 후 배송된 카드를 등록합니다.' },
      { step: 3, title: '계좌 연결 및 충전', detail: '연결 계좌로 금액을 충전하고 결제 시 캐시백을 적립받습니다.' },
      { step: 4, title: '천안시 가맹점 결제', detail: '천안시 소상공인 가맹점에서 간편 결제 및 30% 소득공제 적용.' },
    ],
  },
  {
    id: 'jeonju',
    name: '전주사랑상품권 (돼지카드)',
    shortName: '전주사랑상품권',
    provider: '전북은행 / 전주시',
    color: '#D97706',
    description: '전북 전주시 공식 지역화폐 앱으로, 전주사랑상품권(돼지카드) 발급, 충전, 캐시백 및 가맹점 검색을 지원합니다.',
    supportedTypes: ['카드형'],
    androidUrl: 'https://play.google.com/store/search?q=%EC%A0%84%EC%A3%BC%EC%82%AC%EB%9E%91%EC%83%81%ED%92%88%EA%B6%8C&c=apps',
    iosUrl: 'https://apps.apple.com/kr/search?term=%EC%A0%84%EC%A3%BC%EC%82%AC%EB%9E%91%EC%83%81%ED%92%88%EA%B6%8C',
    officialUrl: 'https://www.jeonju.go.kr/',
    merchantSearchGuide: '전주사랑상품권 앱 내 [가맹점 찾기]에서 전주 한옥마을·시내 가맹점 확인 가능',
    installSteps: [
      { step: 1, title: '전주사랑상품권 앱 설치', detail: '스토어에서 "전주사랑상품권" 앱을 설치하고 본인인증으로 가입합니다.' },
      { step: 2, title: '돼지카드 발급 및 등록', detail: '앱에서 실물 카드를 신청하거나 전북은행 영업점에서 즉시 발급받아 등록합니다.' },
      { step: 3, title: '충전 및 캐시백 적립', detail: '연결 계좌로 충전 후 결제 시 캐시백 혜택을 받습니다.' },
      { step: 4, title: '전주시 가맹점 결제', detail: '전주시 전역 가맹점에서 카드 결제 및 소득공제 30% 혜택 적용.' },
    ],
  },
  {
    id: 'gyeongjupay',
    name: '경주페이',
    shortName: '경주페이',
    provider: '코나아이 / 경주시',
    color: '#B45309',
    description: '경북 경주시 공식 지역화폐 앱으로, 경주 시민뿐 아니라 황리단길·불국사 여행객도 충전 후 캐시백 혜택을 누릴 수 있습니다.',
    supportedTypes: ['카드형'],
    androidUrl: 'https://play.google.com/store/search?q=%EA%B2%BD%EC%A3%BC%ED%8E%98%EC%9D%B4&c=apps',
    iosUrl: 'https://apps.apple.com/kr/search?term=%EA%B2%BD%EC%A3%BC%ED%8E%98%EC%9D%B4',
    officialUrl: 'https://www.gyeongju.go.kr/',
    merchantSearchGuide: '경주페이 앱 > [결제 매장 찾기]에서 황리단길·시내 가맹점 검색 가능',
    installSteps: [
      { step: 1, title: '경주페이 앱 설치 및 가입', detail: '스토어에서 "경주페이"를 설치하고 본인인증으로 가입합니다.' },
      { step: 2, title: '카드 발급 및 등록', detail: '앱에서 무료 카드 배송 신청 또는 경주시 지정 판매처에서 수령 후 등록합니다.' },
      { step: 3, title: '계좌 연결 및 충전', detail: '본인 계좌를 연결해 충전합니다.' },
      { step: 4, title: '경주시 가맹점 결제', detail: '경주시 전역 가맹점 결제 시 캐시백 적립 및 소득공제 혜택 적용.' },
    ],
  },
  {
    id: 'chakanpay',
    name: '착한페이 (지자체 카드형)',
    shortName: '착한페이',
    provider: 'KT',
    color: '#10B981',
    description: 'KT가 운영하는 지역사랑상품권 플랫폼으로, 익산 다이로움·김포페이·공주페이 등 여러 지자체의 카드·QR 결제를 지원합니다.',
    supportedTypes: ['모바일', '카드형'],
    androidUrl: 'https://play.google.com/store/search?q=%EC%B0%A9%ED%95%9C%ED%8E%98%EC%9D%B4&c=apps',
    iosUrl: 'https://apps.apple.com/kr/search?term=%EC%B0%A9%ED%95%9C%ED%8E%98%EC%9D%B4',
    officialUrl: 'https://www.kt.com/',
    merchantSearchGuide: '착한페이 앱 실행 > 해당 지역 선택 > [가맹점 찾기]에서 조회 가능',
    installSteps: [
      { step: 1, title: '착한페이 앱 설치 및 지역 선택', detail: '스토어에서 "착한페이"를 설치하고 본인인증 후 이용할 지자체를 선택합니다.' },
      { step: 2, title: '계좌 연결 및 카드 발급', detail: '충전할 은행 계좌를 연결하고 필요 시 실물 체크카드를 신청합니다.' },
      { step: 3, title: '상품권 충전', detail: '월 구매 한도 내에서 충전하면 할인 또는 적립 혜택이 제공됩니다.' },
      { step: 4, title: '가맹점 QR·카드 결제', detail: '해당 지자체 가맹점에서 QR 스캔 또는 실물 카드로 결제합니다.' },
    ],
  },
];

// Sido metadata (all 17 official metropolitan regions)
const SIDO_META = {
  seoul: { code: 'seoul', name: '서울특별시', short: '서울', order: 1 },
  busan: { code: 'busan', name: '부산광역시', short: '부산', order: 2 },
  daegu: { code: 'daegu', name: '대구광역시', short: '대구', order: 3 },
  incheon: { code: 'incheon', name: '인천광역시', short: '인천', order: 4 },
  gwangju: { code: 'gwangju', name: '광주광역시', short: '광주', order: 5 },
  daejeon: { code: 'daejeon', name: '대전광역시', short: '대전', order: 6 },
  ulsan: { code: 'ulsan', name: '울산광역시', short: '울산', order: 7 },
  sejong: { code: 'sejong', name: '세종특별자치시', short: '세종', order: 8 },
  gyeonggi: { code: 'gyeonggi', name: '경기도', short: '경기', order: 9 },
  gangwon: { code: 'gangwon', name: '강원특별자치도', short: '강원', order: 10 },
  chungbuk: { code: 'chungbuk', name: '충청북도', short: '충북', order: 11 },
  chungnam: { code: 'chungnam', name: '충청남도', short: '충남', order: 12 },
  jeonbuk: { code: 'jeonbuk', name: '전북특별자치도', short: '전북', order: 13 },
  jeonnam: { code: 'jeonnam', name: '전라남도', short: '전남', order: 14 },
  gyeongbuk: { code: 'gyeongbuk', name: '경상북도', short: '경북', order: 15 },
  gyeongnam: { code: 'gyeongnam', name: '경상남도', short: '경남', order: 16 },
  jeju: { code: 'jeju', name: '제주특별자치도', short: '제주', order: 17 },
};

function mapSidoLabelToCode(label) {
  if (label.includes('서울')) return 'seoul';
  if (label.includes('부산')) return 'busan';
  if (label.includes('대구')) return 'daegu';
  if (label.includes('인천')) return 'incheon';
  if (label.includes('광주')) return 'gwangju';
  if (label.includes('대전')) return 'daejeon';
  if (label.includes('울산')) return 'ulsan';
  if (label.includes('세종')) return 'sejong';
  if (label.includes('경기')) return 'gyeonggi';
  if (label.includes('강원')) return 'gangwon';
  if (label.includes('충북')) return 'chungbuk';
  if (label.includes('충남')) return 'chungnam';
  if (label.includes('전북')) return 'jeonbuk';
  if (label.includes('전남')) return 'jeonnam';
  if (label.includes('경북')) return 'gyeongbuk';
  if (label.includes('경남')) return 'gyeongnam';
  if (label.includes('제주')) return 'jeju';
  return 'seoul';
}

// Travel hotspot sigungu set
const TRAVEL_HOTSPOTS = new Set([
  '제주특별자치도', '부산광역시', '경주시', '강릉시', '속초시', '여수시', '전주시',
  '통영시', '거제시', '남해군', '순천시', '안동시', '포항시', '춘천시', '양양군',
  '단양군', '태안군', '보령시', '담양군', '목포시', '군산시', '인천광역시', '강화군',
  '가평군', '양평군', '수원시', '평창군', '정선군', '울릉군', '완도군', '신안군', '부여군', '공주시',
]);

// Population decline bonus regions (행정안전부 지정 인구감소지역 주요 시·군)
const POPULATION_DECLINE = new Set([
  '강화군', '옹진군', '가평군', '연천군', '고성군', '삼척시', '양구군', '양양군',
  '영월군', '정선군', '철원군', '태백시', '평창군', '홍천군', '화천군', '횡성군',
  '괴산군', '단양군', '보은군', '영동군', '옥천군', '제천시', '공주시', '금산군',
  '논산시', '보령시', '부여군', '서천군', '예산군', '청양군', '태안군', '고창군',
  '김제시', '남원시', '무주군', '부안군', '순창군', '임실군', '장수군', '정읍시',
  '진안군', '강진군', '고흥군', '곡성군', '구례군', '담양군', '보성군', '신안군',
  '영광군', '영암군', '완도군', '장성군', '장흥군', '진도군', '함평군', '해남군',
  '화순군', '고령군', '군위군', '문경시', '봉화군', '상주시', '성주군', '안동시',
  '영덕군', '영양군', '영주시', '영천시', '울릉군', '울진군', '의성군', '청도군',
  '청송군', '거창군', '고성군', '남해군', '밀양시', '산청군', '의령군', '창녕군',
  '하동군', '함안군', '함양군', '합천군', '동구', '서구', '영도구', '남구',
]);

function pickAppId(sidoCode, sigungu, name) {
  if (sidoCode === 'seoul') return 'seoulpay';
  if (sidoCode === 'busan') {
    if (name.includes('동백전')) return 'dongbaek';
    return 'dongbaek';
  }
  if (sidoCode === 'daegu') return 'imshop';
  if (sidoCode === 'incheon') return 'incheoneum';
  if (sidoCode === 'gwangju') return 'gwangju';
  if (sidoCode === 'daejeon') return 'daejeon';
  if (sidoCode === 'ulsan') return 'ulsanpay';
  if (sidoCode === 'sejong') return 'yeominjeon';
  if (sidoCode === 'jeju') return 'tamna';

  if (sidoCode === 'gyeonggi') {
    if (sigungu.includes('성남') || sigungu.includes('시흥')) return 'chak';
    if (sigungu.includes('김포')) return 'chakanpay';
    return 'gyeonggi';
  }
  if (sidoCode === 'gangwon') {
    if (sigungu.includes('강원') || sigungu.includes('춘천') || sigungu.includes('원주') || sigungu.includes('강릉') || sigungu.includes('속초')) return 'bplpay';
    if (sigungu.includes('삼척') || sigungu.includes('동해') || sigungu.includes('횡성') || sigungu.includes('태백')) return 'grigo';
    return 'chak';
  }
  if (sidoCode === 'chungbuk') {
    if (sigungu.includes('청주')) return 'cheongjupay';
    if (sigungu.includes('음성') || sigungu.includes('진천') || sigungu.includes('증평')) return 'grigo';
    return 'chak';
  }
  if (sidoCode === 'chungnam') {
    if (sigungu.includes('천안')) return 'cheonan';
    if (sigungu.includes('공주') || sigungu.includes('부여')) return 'chakanpay';
    return 'chak';
  }
  if (sidoCode === 'jeonbuk') {
    if (sigungu.includes('전주')) return 'jeonju';
    if (sigungu.includes('익산')) return 'chakanpay';
    return 'chak';
  }
  if (sidoCode === 'jeonnam') {
    return 'chak';
  }
  if (sidoCode === 'gyeongbuk') {
    if (sigungu.includes('포항')) return 'imshop';
    if (sigungu.includes('경주')) return 'gyeongjupay';
    if (sigungu.includes('김천') || sigungu.includes('구미')) return 'grigo';
    return 'chak';
  }
  if (sidoCode === 'gyeongnam') {
    if (sigungu.includes('경상남도') || sigungu.includes('창원') || sigungu.includes('김해') || sigungu.includes('진주') || sigungu.includes('양산') || sigungu.includes('거제') || sigungu.includes('통영')) return 'bplpay';
    return 'chak';
  }
  return 'chak';
}

// Simple deterministic Korean Hangul to Romanized slug for clean SEO URLs
const CHO = ['g','kk','n','d','tt','r','m','b','pp','s','ss','','j','jj','ch','k','t','p','h'];
const JUNG = ['a','ae','ya','yae','eo','e','yeo','ye','o','wa','wae','oe','yo','u','wo','we','wi','yu','eu','ui','i'];
const JONG = ['','k','k','k','n','n','n','t','l','l','l','l','l','l','l','l','m','p','p','t','t','ng','t','t','k','t','p','t'];

function romanize(str) {
  let out = '';
  for (const ch of str) {
    const code = ch.charCodeAt(0);
    if (code >= 0xac00 && code <= 0xd7a3) {
      const idx = code - 0xac00;
      const cho = Math.floor(idx / 588);
      const jung = Math.floor((idx % 588) / 28);
      const jong = idx % 28;
      out += CHO[cho] + JUNG[jung] + JONG[jong];
    } else if (/[a-zA-Z0-9]/.test(ch)) {
      out += ch.toLowerCase();
    } else if (/[\s\-_]/.test(ch)) {
      out += '-';
    }
  }
  return out.replace(/-+/g, '-').replace(/^-|-$/g, '');
}

const usedSlugs = new Set();
const regions = [];

// Special highlight overrides for famous flagship regional currencies
const FLAGSHIP_OVERRIDES = {
  '서울특별시': { discountRate: 5, specialDiscountRate: 7, monthlyLimit: 500000, holdingLimit: 1500000, benefitType: '선할인', issueSchedule: '분기/월별 공지 발행 (오전 10시)' },
  '부산광역시': { discountRate: 7, specialDiscountRate: 10, monthlyLimit: 500000, holdingLimit: 1500000, benefitType: '캐시백', issueSchedule: '상시 충전 가능 (예산 소진 시 종료)' },
  '대구광역시': { discountRate: 7, specialDiscountRate: 10, monthlyLimit: 500000, holdingLimit: 1500000, benefitType: '선할인', issueSchedule: '매월 1일 오전 0시 15분 발행' },
  '인천광역시': { discountRate: 7, specialDiscountRate: 10, monthlyLimit: 300000, holdingLimit: 1500000, benefitType: '캐시백', issueSchedule: '상시 충전 가능 (매출 구간별 5~10%)' },
  '광주광역시': { discountRate: 7, specialDiscountRate: 10, monthlyLimit: 500000, holdingLimit: 1500000, benefitType: '선할인', issueSchedule: '매월 1일 오전 9시 발행' },
  '대전광역시': { discountRate: 7, specialDiscountRate: 10, monthlyLimit: 300000, holdingLimit: 1000000, benefitType: '캐시백', issueSchedule: '매월 1일 발행 (예산 범위 내)' },
  '울산광역시': { discountRate: 7, specialDiscountRate: 10, monthlyLimit: 200000, holdingLimit: 1000000, benefitType: '캐시백', issueSchedule: '매월 1일 발행' },
  '세종특별자치시': { discountRate: 7, specialDiscountRate: 10, monthlyLimit: 300000, holdingLimit: 1500000, benefitType: '캐시백', issueSchedule: '매월 1일 오전 10시 오픈' },
  '제주특별자치도': { discountRate: 7, specialDiscountRate: 10, monthlyLimit: 700000, holdingLimit: 2000000, benefitType: '캐시백', issueSchedule: '상시 충전 가능 (연매출 10억 이하 가맹점 우대)' },
};

for (const group of raw.groups) {
  const baseSidoCode = mapSidoLabelToCode(group.sidoLabel);

  for (const item of group.items) {
    let sidoCode = baseSidoCode;
    let sigungu = item.region;
    let name = item.name;
    let types = item.types && item.types.length > 0 ? [...item.types] : [];

    // Fix laiis.go.kr quirk: 전라남도 22개 시·군이 광주 그룹에 섞여있는 오류 정정!
    if (baseSidoCode === 'gwangju') {
      if (sigungu.includes('광주')) {
        sidoCode = 'gwangju';
        sigungu = '광주광역시';
      } else {
        sidoCode = 'jeonnam';
      }
    }

    // Fix Seoul districts missing types in laiis.go.kr (all Seoul 자치구 사랑상품권 are 모바일형)
    if (sidoCode === 'seoul' && types.length === 0) {
      types = ['모바일'];
    }
    if (types.length === 0) {
      types = ['카드형', '모바일'];
    }

    // Fix 온통대전 -> 대전사랑카드(구 온통대전)
    if (name === '온통대전') {
      name = '대전사랑카드 (구 온통대전)';
    }

    const sidoInfo = SIDO_META[sidoCode];
    const appId = pickAppId(sidoCode, sigungu, name);
    const appObj = APPS.find((a) => a.id === appId) || APPS[2];

    const isDecline = POPULATION_DECLINE.has(sigungu) && !['seoul', 'gyeonggi'].includes(sidoCode) || (sidoCode === 'gyeonggi' && ['가평군', '연천군'].includes(sigungu)) || (sidoCode === 'incheon' && ['강화군', '옹진군'].includes(sigungu));
    const isTravel = TRAVEL_HOTSPOTS.has(sigungu);
    const flagship = FLAGSHIP_OVERRIDES[sigungu];

    // Determine realistic benefits
    let discountRate = flagship ? flagship.discountRate : isDecline ? 10 : sidoCode === 'seoul' ? 5 : sidoCode === 'gyeonggi' ? 6 : 7;
    let specialDiscountRate = flagship ? flagship.specialDiscountRate : isDecline ? 15 : 10;
    let monthlyLimit = flagship ? flagship.monthlyLimit : isDecline ? 700000 : sidoCode === 'seoul' ? 500000 : 500000;
    let holdingLimit = flagship ? flagship.holdingLimit : 1500000;
    let benefitType = flagship ? flagship.benefitType : (['dongbaek', 'incheoneum', 'tamna', 'yeominjeon', 'ulsanpay', 'daejeon', 'gyeongjupay', 'cheonan', 'jeonju'].includes(appId) ? '캐시백' : '선할인');
    let issueSchedule = flagship ? flagship.issueSchedule : (sidoCode === 'seoul' ? '자치구별 공지일 오전 10시 선착순 발행' : '매월 1일 오전 9시 발행 (예산 소진 시 종료)');

    // Build clean unique slug
    let baseSlug = `${sidoCode}-${romanize(sigungu)}`;
    if (sigungu === sidoInfo.name || sigungu.startsWith(sidoInfo.short) && sigungu.length <= 6 && baseSlug === `${sidoCode}-${sidoCode}`) {
      baseSlug = `${sidoCode}-main`;
    }
    let slug = baseSlug;
    let suffix = 2;
    while (usedSlugs.has(slug)) {
      slug = `${baseSlug}-${suffix++}`;
    }
    usedSlugs.add(slug);

    const allowedCategories = [
      '동네 음식점·카페·베이커리',
      '전통시장·동네마트·슈퍼마켓',
      '병원·치과·한의원·약국',
      '학원·서점·문구점',
      '미용실·세탁소·안경원·주유소',
    ];
    const restrictedCategories = [
      '대형마트(이마트·홈플러스·롯데마트 등) 및 백화점',
      '기업형 슈퍼마켓(SSM) 및 대형 프랜차이즈 직영점',
      '연매출 30억 원 초과 사업장 (지자체 기준 상이)',
      '유흥·사행성 업종 및 온라인 대형 쇼핑몰',
    ];

    const usageSteps = [
      {
        title: `${appObj.shortName} 앱 설치 또는 판매처 방문`,
        detail: types.includes('지류형')
          ? `모바일·카드형은 [${appObj.name}] 앱에서 간편 가입할 수 있으며, 지류형 상품권은 ${sigungu} 관내 지정 금융기관(농협·신협·새마을금고 등)에서 신분증 지참 후 구매합니다.`
          : `[${appObj.name}] 앱을 스마트폰에 설치하고 본인인증 및 회원가입을 완료합니다.`,
      },
      {
        title: '계좌 연결 및 할인 충전·구매',
        detail: `본인 명의 은행 계좌를 연결한 뒤 월 구매한도(${(monthlyLimit / 10000).toLocaleString()}만 원) 내에서 충전하면 ${discountRate}% ${benefitType} 혜택이 적용됩니다.`,
      },
      {
        title: `${sigungu} 가맹점에서 간편 결제`,
        detail: `${sigungu} 관내 지역사랑상품권 가맹점에서 ${types.join('·')} 방식으로 결제합니다. 결제 전 앱 [가맹점 찾기]로 사용 가능 여부를 확인하면 편리합니다.`,
      },
      {
        title: '연말정산 소득공제 30% 신청',
        detail: `앱 설정에서 [소득공제 신청]을 미리 등록하면 일반 가맹점 30%, 전통시장 40%의 높은 소득공제 혜택을 받을 수 있습니다.`,
      },
    ];

    const faqs = [
      {
        q: `${sigungu}에 살지 않는 타지역 거주자도 ${name}을(를) 구매할 수 있나요?`,
        a: `네, 대부분의 지역사랑상품권은 만 14세 이상 본인 명의 계좌가 있다면 거주지와 관계없이 ${appObj.shortName} 앱에서 구매·충전해 ${sigungu} 방문 및 여행 시 사용할 수 있습니다. (단, 일부 정책수당·지류형 특별판매는 지역민 한정일 수 있습니다.)`,
      },
      {
        q: `${name}은(는) 어디에서 사용할 수 있나요?`,
        a: `${sigungu} 관내 연매출 30억 원 이하 소상공인 가맹점(음식점, 카페, 병원, 약국, 학원, 전통시장, 미용실 등)에서 사용할 수 있으며, 대형마트·백화점·유흥업소에서는 사용이 제한됩니다.`,
      },
      {
        q: `예산이 소진되면 할인 혜택을 못 받나요?`,
        a: `지자체 월별 예산이 소진되면 당월 할인/캐시백 발행이 조기 종료될 수 있습니다. 매월 발행일(${issueSchedule})에 맞춰 충전하는 것을 권장하며, 할인 미적용 일반 충전은 상시 가능한 경우가 많습니다.`,
      },
    ];

    regions.push({
      id: slug,
      sidoCode,
      sidoName: sidoInfo.name,
      sidoShort: sidoInfo.short,
      sidoOrder: sidoInfo.order,
      sigungu,
      name,
      types,
      officialUrl: item.url,
      appId: appObj.id,
      benefit: {
        discountRate,
        specialDiscountRate,
        benefitType,
        monthlyLimit,
        holdingLimit,
        taxDeductionRate: 30,
        traditionalMarketTaxRate: 40,
        issueSchedule,
        budgetStatus: 'active', // active | low | exhausted
        allowNonResident: true,
        isTravelHotspot: isTravel,
        populationDeclineBonus: isDecline,
        note: isDecline
          ? '행정안전부 지정 인구감소지역 우대 대상(명절·특별기간 최대 15% 내외 추가 혜택 가능)'
          : '지자체 월별 예산 및 행사 일정에 따라 할인율·한도가 변동될 수 있습니다.',
      },
      merchants: {
        summary: `${sigungu} 관내 등록 소상공인 가맹점 (음식점, 전통시장, 병원·약국, 학원, 동네마트 등)`,
        allowedCategories,
        restrictedCategories,
        merchantSearchUrl: item.url || appObj.officialUrl,
        merchantSearchTip: appObj.merchantSearchGuide,
        publicDataCode: '',
      },
      usageSteps,
      faqs,
      seo: {
        metaTitle: `${name} (${sigungu}) 할인율·가맹점·앱 설치 방법 총정리`,
        metaDescription: `${sidoInfo.short} ${sigungu} ${name} ${discountRate}% ${benefitType} 혜택, 월 ${(monthlyLimit / 10000).toLocaleString()}만원 한도, 사용처(가맹점) 조회, ${appObj.shortName} 앱 다운로드 및 이용방법 안내.`,
        keywords: `${name}, ${sigungu} 지역화폐, ${sigungu} 사랑상품권, ${name} 가맹점, ${name} 앱 설치, ${appObj.shortName}`,
      },
      updatedAt: new Date().toISOString().slice(0, 10),
    });
  }
}

// Sort regions cleanly by sidoOrder then sigungu
regions.sort((a, b) => a.sidoOrder - b.sidoOrder || a.sigungu.localeCompare(b.sigungu, 'ko'));

const dataDir = path.resolve('src/data');
fs.mkdirSync(dataDir, { recursive: true });
fs.writeFileSync(path.join(dataDir, 'apps.seed.json'), JSON.stringify(APPS, null, 2), 'utf8');
fs.writeFileSync(path.join(dataDir, 'regions.seed.json'), JSON.stringify(regions, null, 2), 'utf8');

// Print summary by sido
const bySido = {};
for (const r of regions) {
  bySido[r.sidoName] = (bySido[r.sidoName] || 0) + 1;
}
console.log(`Generated ${APPS.length} apps and ${regions.length} regional gift certificates across ${Object.keys(bySido).length} sidos:`);
for (const [k, v] of Object.entries(bySido)) {
  console.log(`  - ${k}: ${v}`);
}
