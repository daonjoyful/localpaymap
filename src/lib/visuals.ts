export interface RegionThemeCard {
  id: 'high-discount' | 'travel' | 'card-pay' | 'mobile-qr';
  title: string;
  subtitle: string;
  badge: string;
  image: string;
  accent: string;
  filter: {
    onlyBonus?: boolean;
    onlyTravel?: boolean;
    typeFilter?: string;
  };
}

export const REGION_THEME_CARDS: RegionThemeCard[] = [
  {
    id: 'high-discount',
    title: '할인율 10%+ 우대 지역',
    subtitle: '인구감소·특례 지자체 최대 혜택 모음',
    badge: '최대 13% 혜택',
    image: '/images/thumbs/guide-onnuri.jpg',
    accent: 'from-amber-600/80 via-orange-500/50 to-slate-900/75',
    filter: { onlyBonus: true },
  },
  {
    id: 'travel',
    title: '여행객·타지역 추천 상품권',
    subtitle: '제주·부산·경주·강릉·여수 외지인 구매 OK',
    badge: '타지역민 가능',
    image: '/images/thumbs/guide-travel.jpg',
    accent: 'from-teal-600/80 via-sky-600/45 to-slate-900/75',
    filter: { onlyTravel: true },
  },
  {
    id: 'card-pay',
    title: '카드형 · 삼성페이 결제',
    subtitle: '실물 체크카드처럼 동네 가맹점 간편 사용',
    badge: '카드 · NFC',
    image: '/images/thumbs/app-metro.jpg',
    accent: 'from-indigo-600/80 via-sky-600/45 to-slate-900/75',
    filter: { typeFilter: '카드형' },
  },
  {
    id: 'mobile-qr',
    title: '모바일 QR 즉시 발급',
    subtitle: '카드 배송 없이 앱 설치 후 5분 바로 결제',
    badge: '즉시 충전',
    image: '/images/thumbs/app-capital.jpg',
    accent: 'from-emerald-600/80 via-teal-600/45 to-slate-900/75',
    filter: { typeFilter: '모바일' },
  },
];

export interface AppGroupMeta {
  id: 'national' | 'capital' | 'metro' | 'regional';
  title: string;
  shortTitle: string;
  subtitle: string;
  badge: string;
  image: string;
  accentGradient: string;
  appIds: string[];
}

export const APP_GROUPS: AppGroupMeta[] = [
  {
    id: 'national',
    title: '전국 통합 공식 앱',
    shortTitle: '전국 통합',
    subtitle: 'chak·비플페이 등 앱 하나로 전국 수십 개 지자체 상품권 관리',
    badge: '다지역 통합',
    image: '/images/thumbs/guide-refund.jpg',
    accentGradient: 'from-indigo-700/75 via-sky-600/50 to-slate-900/75',
    appIds: ['chak', 'bplpay', 'grigo', 'chakanpay'],
  },
  {
    id: 'capital',
    title: '수도권 공식 앱',
    shortTitle: '수도권',
    subtitle: '서울Pay+ · 경기지역화폐 · 인천e음 등 수도권 핵심 앱',
    badge: '서울·경기·인천',
    image: '/images/thumbs/app-capital.jpg',
    accentGradient: 'from-emerald-700/80 via-teal-600/60 to-slate-900/75',
    appIds: ['seoulpay', 'gyeonggi', 'incheoneum'],
  },
  {
    id: 'metro',
    title: '광역시 · 세종 대표 앱',
    shortTitle: '광역시·세종',
    subtitle: '동백전 · iM샵(대구) · 대전 · 광주 · 울산 · 여민전 공식 앱',
    badge: '6대 광역시+세종',
    image: '/images/thumbs/app-metro.jpg',
    accentGradient: 'from-rose-600/80 via-indigo-600/60 to-slate-900/75',
    appIds: ['dongbaek', 'imshop', 'daejeon', 'gwangju', 'ulsanpay', 'yeominjeon'],
  },
  {
    id: 'regional',
    title: '관광지 · 지자체 전용 앱',
    shortTitle: '관광지·전용',
    subtitle: '탐나는전(제주) · 경주페이 · 전주 · 청주 · 천안 특화 앱',
    badge: '지역 특화',
    image: '/images/thumbs/app-regional.jpg',
    accentGradient: 'from-amber-600/80 via-orange-600/60 to-slate-900/75',
    appIds: ['tamna', 'gyeongjupay', 'jeonju', 'cheongjupay', 'cheonan'],
  },
];

export function getAppGroup(appId: string): AppGroupMeta {
  return APP_GROUPS.find((g) => g.appIds.includes(appId)) || APP_GROUPS[0];
}

export function getAppThumbnail(appId: string): string {
  return getAppGroup(appId).image;
}

export interface RegionSectionSpec {
  id: string;
  title: string;
  subtitle: string;
  sidoCodes: string[];
  badgeColor: string;
  dotColor: string;
  linkHref?: string;
}

export const REGION_GROUP_SECTIONS: RegionSectionSpec[] = [
  {
    id: 'sec-seoul',
    title: '서울특별시',
    subtitle: '서울사랑상품권 광역 및 25개 자치구 (서울Pay+)',
    sidoCodes: ['seoul'],
    badgeColor: 'bg-sky-50 text-sky-700 border-sky-200',
    dotColor: 'bg-sky-600',
    linkHref: '/regions/seoul',
  },
  {
    id: 'sec-gyeonggi',
    title: '경기도',
    subtitle: '31개 시·군 카드·모바일 지역화폐 (경기지역화폐·chak 등)',
    sidoCodes: ['gyeonggi'],
    badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotColor: 'bg-emerald-600',
    linkHref: '/regions/gyeonggi',
  },
  {
    id: 'sec-metro',
    title: '전국 광역시 · 특별자치시 · 제주',
    subtitle: '인천·부산·대구·대전·광주·울산·세종·제주 대표 지역화폐 한눈에 보기',
    sidoCodes: ['incheon', 'busan', 'daegu', 'daejeon', 'gwangju', 'ulsan', 'sejong', 'jeju'],
    badgeColor: 'bg-rose-50 text-rose-700 border-rose-200',
    dotColor: 'bg-rose-600',
    linkHref: '/compare',
  },
  {
    id: 'sec-gangwon',
    title: '강원특별자치도',
    subtitle: '춘천·원주·강릉·속초 등 18개 시·군 지역사랑상품권',
    sidoCodes: ['gangwon'],
    badgeColor: 'bg-teal-50 text-teal-700 border-teal-200',
    dotColor: 'bg-teal-600',
    linkHref: '/regions/gangwon',
  },
  {
    id: 'sec-chungbuk',
    title: '충청북도',
    subtitle: '청주페이 및 충주·제천·단양 등 11개 시·군',
    sidoCodes: ['chungbuk'],
    badgeColor: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    dotColor: 'bg-indigo-600',
    linkHref: '/regions/chungbuk',
  },
  {
    id: 'sec-chungnam',
    title: '충청남도',
    subtitle: '천안·아산·서산·공주·부여 등 15개 시·군',
    sidoCodes: ['chungnam'],
    badgeColor: 'bg-blue-50 text-blue-700 border-blue-200',
    dotColor: 'bg-blue-600',
    linkHref: '/regions/chungnam',
  },
  {
    id: 'sec-jeonbuk',
    title: '전북특별자치도',
    subtitle: '전주·군산·익산·남원 등 14개 시·군',
    sidoCodes: ['jeonbuk'],
    badgeColor: 'bg-amber-50 text-amber-800 border-amber-200',
    dotColor: 'bg-amber-600',
    linkHref: '/regions/jeonbuk',
  },
  {
    id: 'sec-jeonnam',
    title: '전라남도',
    subtitle: '여수·순천·목포·담양 등 22개 시·군',
    sidoCodes: ['jeonnam'],
    badgeColor: 'bg-lime-50 text-lime-800 border-lime-200',
    dotColor: 'bg-lime-600',
    linkHref: '/regions/jeonnam',
  },
  {
    id: 'sec-gyeongbuk',
    title: '경상북도',
    subtitle: '포항·경주·구미·안동 등 22개 시·군',
    sidoCodes: ['gyeongbuk'],
    badgeColor: 'bg-orange-50 text-orange-800 border-orange-200',
    dotColor: 'bg-orange-600',
    linkHref: '/regions/gyeongbuk',
  },
  {
    id: 'sec-gyeongnam',
    title: '경상남도',
    subtitle: '창원·김해·진주·거제·통영 등 18개 시·군',
    sidoCodes: ['gyeongnam'],
    badgeColor: 'bg-cyan-50 text-cyan-800 border-cyan-200',
    dotColor: 'bg-cyan-600',
    linkHref: '/regions/gyeongnam',
  },
];

const ARTICLE_THUMB_BY_SLUG: Record<string, string> = {
  'monthly-openrun-tips': '/images/thumbs/app-capital.jpg',
  'tax-deduction-30-40-guide': '/images/thumbs/app-metro.jpg',
  'merchant-30b-franchise-ox': '/images/thumbs/guide-merchant.jpg',
  'refund-60-percent-validity-5-years': '/images/thumbs/guide-refund.jpg',
  'onnuri-vs-localpay-comparison': '/images/thumbs/guide-onnuri.jpg',
  'travel-non-resident-localpay-top': '/images/thumbs/guide-travel.jpg',
};

const ARTICLE_THUMB_BY_CATEGORY: Record<string, string> = {
  월초발행: '/images/thumbs/app-capital.jpg',
  소득공제: '/images/thumbs/app-metro.jpg',
  '가맹점·사용처': '/images/thumbs/guide-merchant.jpg',
  '환불·규정': '/images/thumbs/guide-refund.jpg',
  '온누리·대안': '/images/thumbs/guide-onnuri.jpg',
  '여행·꿀팁': '/images/thumbs/guide-travel.jpg',
};

export function getArticleThumbnail(slug?: string, category?: string): string {
  if (slug && ARTICLE_THUMB_BY_SLUG[slug]) return ARTICLE_THUMB_BY_SLUG[slug];
  if (category && ARTICLE_THUMB_BY_CATEGORY[category]) return ARTICLE_THUMB_BY_CATEGORY[category];
  return '/images/thumbs/app-capital.jpg';
}
