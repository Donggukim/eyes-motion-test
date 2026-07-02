# eyes motion test

아이즈 모션 프로토타입 데모 — 그래프 · 도표 · e등급 포인트 · 가입 완료 렌즈 등 여러 UI 모션 시안을 하나의 뷰어에서 확인.

## 라이브

https://eyes-motion-test.vercel.app

## 로컬 실행

```bash
python3 -m http.server 5173
open http://localhost:5173
```

## 구조

```
demo/
├── index.html          # 사이드바 + 뷰포트 (사이드바에서 모션 선택)
├── motion.js           # 모션 엔진 (counter / slide / typewriter / scramble / point / lensReveal)
├── chart-data.js       # 각 SVG 별 값·타이밍·모드 설정
├── vercel.json         # 정적 캐시 헤더
├── fonts/              # eyes Sans (6 weights, woff2 + woff)
└── svgs/               # 시안 SVG + Lottie 참고
```

## 포함된 모션

- **정보의 양 (1종 / 1종 + 부가 설명)** — 카운트업 + 축에서 상승
- **2종 중첩 없음 (3단 / 4단)** — 다중 계열 카운트업 스태거
- **2종 중첩 있음 (v1 포함)** — 크로스오버 라인 좌→우 카운트업
- **도표 (유가충격 사례)** — 랜덤 스크램블 → 실제 텍스트, 행 단위 위→아래 슬라이드
- **e등급 (포인트 +30)** — 카운터 카운트업 · 게이지 확장 · 남은 포인트 카운트다운
- **가입 완료 (렌즈)** — 볼록 렌즈 픽셀 왜곡 + 무작위 탐색 + 최대 확장
