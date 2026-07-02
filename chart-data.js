// 각 SVG의 숫자 값 및 애니메이션 파라미터.
// numbers 순서 = SVG paths를 (x cluster asc → 내부 y asc) 로 정렬한 순서.
//
// numbers 배열이 비어 있으면 → 모든 chart-region path 를 slide-up 만 함 (카운트 없음).
// numbers 가 있으면 → 각 path 위치에 HTML 카운터 오버레이 + 0→value 카운트업.
export const CHART_DATA = {
  // 박물관 연간 방문객 증가율 (%) — 5개 값
  '1jong.svg': {
    axisY: 610,
    duration: 1200,
    stagger: 90,
    numbers: [
      { value: 72.8, decimals: 1, opacity: 1 },
      { value: 11.3, decimals: 1, opacity: 1 },
      { value: 6.3, decimals: 1, opacity: 1 },
      { value: 3.0, decimals: 1, opacity: 1 },
      { value: 1.0, decimals: 1, opacity: 1 },
    ],
  },

  // 당해수익금 및 수익률 추이 (조 원) — 3열 × [주값, 부가율%]
  // 열 순: 2023 → 2024 → 2025, 각 열 내부는 (x asc → y asc)
  '1jong_desc.svg': {
    axisY: 590,
    duration: 1300,
    stagger: 110,
    numbers: [
      { value: 126.7, decimals: 1, opacity: 1 },
      { value: 13.5, decimals: 1, opacity: 0.4, suffix: '%' },
      { value: 159.7, decimals: 1, opacity: 1 },
      { value: 15.0, decimals: 1, opacity: 0.4, suffix: '%' },
      { value: 231.6, decimals: 1, opacity: 1 },
      { value: 18.8, decimals: 1, opacity: 0.4, suffix: '%' },
    ],
  },

  // 올리브영·다이소 연도별 매출 (억 원) — 3열 × [올리브영 위, 다이소 아래]
  '2jong_no_overlap_3.svg': {
    axisY: 600,
    duration: 1300,
    stagger: 90,
    numbers: [
      { value: 38682, decimals: 0, thousands: true, opacity: 0.4 },
      { value: 34604, decimals: 0, thousands: true, opacity: 1 },
      { value: 47934, decimals: 0, thousands: true, opacity: 0.4 },
      { value: 39689, decimals: 0, thousands: true, opacity: 1 },
      { value: 58538, decimals: 0, thousands: true, opacity: 0.4 },
      { value: 45363, decimals: 0, thousands: true, opacity: 1 },
    ],
  },

  // 연도별 매출·영업이익 성장 추이 (억 원) — 4열 × [매출(진, 위), 영업이익(연, 아래)]
  '2jong_no_overlap_4.svg': {
    axisY: 605,
    duration: 1300,
    stagger: 80,
    numbers: [
      { value: 29457, decimals: 0, thousands: true, opacity: 1 },
      { value: 2393, decimals: 0, thousands: true, opacity: 0.4 },
      { value: 34604, decimals: 0, thousands: true, opacity: 1 },
      { value: 2617, decimals: 0, thousands: true, opacity: 0.4 },
      { value: 39689, decimals: 0, thousands: true, opacity: 1 },
      { value: 3711, decimals: 0, thousands: true, opacity: 0.4 },
      { value: 45363, decimals: 0, thousands: true, opacity: 1 },
      { value: 4424, decimals: 0, thousands: true, opacity: 0.4 },
    ],
  },

  // 출생자 수 대비 사망자 수 (만 명) — 10열 × 2 series (사망자수=진하게, 출생자수=연하게)
  // 순서(x cluster asc → 컬럼 내부 y asc): 컬럼 1~4는 [light top, dark bottom],
  // 컬럼 5~10은 크로스오버 후 [dark top, light bottom]
  '2jong_overlap.svg': {
    axisY: 605,
    duration: 1100,
    stagger: 55,
    numbers: [
      // 2016
      { value: 45, decimals: 0, opacity: 0.4 },
      { value: 28, decimals: 0, opacity: 1 },
      // 2017
      { value: 42, decimals: 0, opacity: 0.4 },
      { value: 27, decimals: 0, opacity: 1 },
      // 2018
      { value: 37, decimals: 0, opacity: 0.4 },
      { value: 29, decimals: 0, opacity: 1 },
      // 2019
      { value: 32, decimals: 0, opacity: 0.4 },
      { value: 30, decimals: 0, opacity: 1 },
      // 2020 (크로스오버)
      { value: 33, decimals: 0, opacity: 1 },
      { value: 29, decimals: 0, opacity: 0.4 },
      // 2021
      { value: 32, decimals: 0, opacity: 1 },
      { value: 28, decimals: 0, opacity: 0.4 },
      // 2022
      { value: 34, decimals: 0, opacity: 1 },
      { value: 27, decimals: 0, opacity: 0.4 },
      // 2023
      { value: 40, decimals: 0, opacity: 1 },
      { value: 25, decimals: 0, opacity: 0.4 },
      // 2024
      { value: 37, decimals: 0, opacity: 1 },
      { value: 22, decimals: 0, opacity: 0.4 },
      // 2025
      { value: 38, decimals: 0, opacity: 1 },
      { value: 24, decimals: 0, opacity: 0.4 },
    ],
  },

  // 연도별 출산율·저출산 예산 변화 — 9열 × 2 series (출산율=진하게 1자리, 저출산 예산=연하게 정수)
  // 컬럼 1~6은 [dark top, light bottom], 컬럼 7~9는 크로스오버 후 [light top, dark bottom]
  '2jong_overlap_1.svg': {
    axisY: 620,
    duration: 1100,
    stagger: 55,
    numbers: [
      // 2006
      { value: 1.0, decimals: 1, opacity: 1 },
      { value: 9, decimals: 0, opacity: 0.4 },
      // 2008
      { value: 1.2, decimals: 1, opacity: 1 },
      { value: 12, decimals: 0, opacity: 0.4 },
      // 2010
      { value: 1.1, decimals: 1, opacity: 1 },
      { value: 15, decimals: 0, opacity: 0.4 },
      // 2012
      { value: 1.3, decimals: 1, opacity: 1 },
      { value: 20, decimals: 0, opacity: 0.4 },
      // 2014
      { value: 1.2, decimals: 1, opacity: 1 },
      { value: 29, decimals: 0, opacity: 0.4 },
      // 2016
      { value: 1.1, decimals: 1, opacity: 1 },
      { value: 38, decimals: 0, opacity: 0.4 },
      // 2018 (크로스오버)
      { value: 45, decimals: 0, opacity: 0.4 },
      { value: 0.8, decimals: 1, opacity: 1 },
      // 2020
      { value: 58, decimals: 0, opacity: 0.4 },
      { value: 0.7, decimals: 1, opacity: 1 },
      // 2022
      { value: 43, decimals: 0, opacity: 0.4 },
      { value: 0.6, decimals: 1, opacity: 1 },
    ],
  },

  // 국제 유가 충격 사례 비교 — 표. 각 셀 텍스트가 랜덤 문자열에서 실제 문자로 해독되고
  // 각 행은 위에서 아래로 밀려 들어옴. 같은 행 셀은 동시 시작.
  'chart.svg': {
    axisY: 590,
    mode: 'scramble',
    scrambleRate: 45, // 랜덤 문자 교체 간격 (ms)
    charLockMs: 42, // 왼→오 순으로 글자 고정되는 간격 (ms)
    riseDelta: -32, // 시작 위치 = 최종 y - 32 (위에서 밀려 내려옴)
    riseDur: 520, // slide-down + fade-in 지속시간
    rowDelay: 180, // 다음 행이 시작되는 간격 (짧게)
    intraRowStagger: 0,
    rowMode: true,
    extract: {
      xMin: 20,
      yMin: 350,
      yMax: 590,
      rowTol: 20,
    },
    rowTexts: [
      ['사건발생', '사건분류', '유가변동', '안정화 시점'],
      ['1971년', '1차 오일쇼크', '약 7달러 → 12달러', '장기화'],
      ['1979년', '2차 오일쇼크', '약 13달러 → 30달러', '약 3년'],
      ['1990년', '걸프 전쟁', '약 15달러 → 30달러', '약 6개월'],
      ['2003년', '이라크 전쟁', '약 25달러 → 40달러', '약 1년'],
      ['현재', '미국-이스라엘-이란 공습', '약 68달러 → 100달러', '장기화'],
    ],
    numbers: [],
  },

  // e등급 화면 — 포인트 +30 애니메이션. 카운터 2,720 → 2,750 + 게이지 미세 확장 + +30P 뱃지
  //                                    + "다음 등급까지 남은 포인트 2,280P" → "2,250P" 동기 카운트다운
  'egrade.svg': {
    mode: 'point',
    duration: 1300,
    startValue: 2720,
    endValue: 2750,
    gaugeEndWidth: 200,
    // 다음 등급까지 남은 포인트 (감소)
    remaining: {
      startValue: 2280,
      endValue: 2250,
      prefix: '다음 등급까지 남은 포인트 ',
      suffix: 'P',
      color: '#636363',
    },
  },

  // 가입 완료 — 볼록 렌즈가 텍스트 주위를 짧게 탐색 후 중앙에서 확장.
  // 전체 시퀀스: fadeIn(0.26) + scan(≈2.6s) + grow(1.0s) ≈ 3.9s → 5초 안에 확장 완료.
  'signup_complete.svg': {
    mode: 'lensReveal',
    motionMode: 'search', // 무작위 탐색 — waypoints 로 지그재그, hold 로 잠깐씩 살펴봄
    lensRadius: 74,
    fadeInDuration: 400,
    // 규칙성이 안 보이도록 배치. 각 지점에서 잠깐 hold 하며 뒤지는 느낌.
    waypoints: [
      { x: 30, y: 385, hold: 180 },   // 시작 좌하
      { x: 200, y: 410 },              // 오른쪽 아래로 급히 이동
      { x: 215, y: 265, hold: 200 },   // 우측 위로 올라가 잠시 살핌
      { x: 145, y: 195 },              // 위쪽으로 지나감
      { x: 20, y: 245, hold: 220 },    // 왼쪽 위로 순간 이동, 살펴봄
      { x: 100, y: 340 },              // 아래 중앙으로 훑고 지나감
      { x: 175, y: 300, hold: 160 },   // 오른쪽 안쪽 훔쳐봄
      { x: 60, y: 380 },               // 왼쪽 아래로 다시 내려감 (grow 대기 지점)
    ],
    segmentDuration: 640, // 각 이동 시간 늘려 더 천천히
    // 최대 확장 위치: y 288(정중심) 과 y 230(위) 의 중간인 y=259
    growTo: { x: 100, y: 259, radius: 180 },
    growDuration: 1100,
    holdEnd: 2200,
    distortK: 0.32,
    flatRatio: 0.8,
  },
};

export const FILES = [
  { id: '1jong', file: '1jong.svg', title: '정보의 양 (1종)' },
  { id: '1jong_desc', file: '1jong_desc.svg', title: '1종 + 부가 설명' },
  { id: '2jong_no_overlap_3', file: '2jong_no_overlap_3.svg', title: '2종 중첩 없음 · 3단' },
  { id: '2jong_no_overlap_4', file: '2jong_no_overlap_4.svg', title: '2종 중첩 없음 · 4단' },
  { id: '2jong_overlap', file: '2jong_overlap.svg', title: '2종 중첩 있음' },
  { id: '2jong_overlap_1', file: '2jong_overlap_1.svg', title: '2종 중첩 있음 (v1)' },
  { id: 'chart', file: 'chart.svg', title: '도표 (유가충격 사례)' },
  { id: 'egrade', file: 'egrade.svg', title: 'e등급 (포인트 +30)' },
  { id: 'signup', file: 'signup_complete.svg', title: '가입 완료 (렌즈)' },
];
