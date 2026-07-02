// SVG 차트 숫자 카운트업 + 축에서 상승 애니메이션 엔진
//
// 동작:
// 1) 인라인 SVG를 로드
// 2) chart 영역(y ∈ [CHART_Y_MIN, CHART_Y_MAX])에 있는 <path>들을 "숫자 후보"로 식별
// 3) x asc → y asc 로 정렬해 config.numbers 배열과 1:1 매칭
// 4) 각 path를 숨기고, 같은 화면 좌표에 HTML <span> 카운터를 얹음
// 5) 카운터가 axisY → 최종y로 상승하면서 0 → target value 로 카운트업
// 6) prefers-reduced-motion 이면 즉시 최종 상태로

// 차트 안 숫자 라벨이 존재할 수 있는 SVG 좌표 범위.
// 실제 데이터 라벨은 y=370 이후에 존재. y<370 영역엔 "(%)", "억 원" 같은 단위 라벨이 있어 제외해야 함.
const CHART_Y_MIN = 370;
const CHART_Y_MAX = 590;
const EASE_OUT_EXPO = 'cubic-bezier(0.16, 1, 0.3, 1)';

// -------- utils --------
function formatValue(v, { decimals = 0, thousands = false, suffix = '' } = {}) {
  let s = v.toFixed(decimals);
  if (thousands) {
    const [i, d] = s.split('.');
    s = i.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (d ? '.' + d : '');
  }
  return s + suffix;
}

function easeOutExpo(t) {
  return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

async function loadSVGInto(container, url) {
  const res = await fetch(url);
  const text = await res.text();
  container.innerHTML = text;
  const svg = container.querySelector('svg');
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  svg.style.width = '100%';
  svg.style.height = '100%';
  return svg;
}

// 축(x축)에 있어야 할 y 하한선을 SVG 안에서 찾음.
// opacity=0.2 인 카테고리 라벨 그룹의 top y가 축.
function detectAxisY(svg) {
  const dimPaths = svg.querySelectorAll('path[opacity="0.2"]');
  let minY = Infinity;
  dimPaths.forEach((p) => {
    try {
      const b = p.getBBox();
      if (b.y > 580 && b.y < minY) minY = b.y;
    } catch {}
  });
  return Number.isFinite(minY) ? minY : 615;
}

// chart 영역 안 숫자 후보 path 추출
function extractNumberPaths(svg, opts = {}) {
  const xMin = opts.xMin ?? 30; // y축 라벨(x=24 근방) 제외, 최좌 데이터 컬럼(x≈34)은 포함
  const xMax = opts.xMax ?? 370; // 오른쪽 y축 라벨(x≈353+) 제외
  const yAxisXBand = opts.yAxisXBand ?? 10; // x < yAxisXBand 는 무조건 제외
  const yMin = opts.yMin ?? CHART_Y_MIN;
  const yMax = opts.yMax ?? CHART_Y_MAX;
  const paths = Array.from(svg.querySelectorAll('path'));
  const items = [];
  for (const p of paths) {
    // 필터: stroke만 있는 UI 라인 제외
    if (p.getAttribute('stroke') && !p.getAttribute('fill')) continue;
    if (p.getAttribute('fill') === 'none') continue;
    // fill="url(...)" 는 챠트 상단 이미지/그라디언트 → 제외
    const fill = p.getAttribute('fill') || '';
    if (fill.startsWith('url(')) continue;
    try {
      const b = p.getBBox();
      if (b.y < yMin || b.y > yMax) continue;
      if (b.x < xMin || b.x > xMax) continue;
      // opacity=0.2 짜리 y축 라벨(폭 좁고 왼쪽 or 오른쪽 끝)은 제외
      const opacity = parseFloat(p.getAttribute('opacity') || '1');
      if (opacity <= 0.25 && (b.x < 45 || b.x > 340)) continue;
      // 폭이 너무 좁거나 넓은 것은 숫자 후보에서 제외
      if (b.width < 4 || b.width > 130) continue;
      if (b.height < 4 || b.height > 40) continue;
      items.push({ path: p, bbox: b });
    } catch {}
  }
  // 클러스터링: 기본은 컬럼(x) 기준, rowMode=true 면 행(y) 기준으로 묶은 뒤 각 행 내부 x asc
  const rowMode = !!opts.rowMode;
  const primaryKey = rowMode ? 'y' : 'x';
  const secondaryKey = rowMode ? 'x' : 'y';
  const TOL = opts.clusterTol ?? (rowMode ? opts.rowTol ?? 15 : opts.columnTol ?? 20);
  items.sort((a, b) => a.bbox[primaryKey] - b.bbox[primaryKey]);
  const clusters = [];
  items.forEach((it) => {
    const last = clusters[clusters.length - 1];
    const lastP = last ? last.items[last.items.length - 1].bbox[primaryKey] : null;
    if (last && it.bbox[primaryKey] - lastP < TOL) {
      last.items.push(it);
    } else {
      clusters.push({ items: [it] });
    }
  });
  const ordered = [];
  clusters.forEach((c) => {
    c.items.sort((a, b) => a.bbox[secondaryKey] - b.bbox[secondaryKey]);
    // 각 클러스터에 인덱스와 클러스터 정보 부여 — 스태거 계산에 활용
    c.items.forEach((it, idx) => {
      it.clusterIndex = clusters.indexOf(c);
      it.indexInCluster = idx;
    });
    ordered.push(...c.items);
  });
  return ordered;
}

// SVG viewport → 화면 픽셀 변환
function svgToScreenRect(svg, bbox) {
  const ctm = svg.getScreenCTM();
  const svgRect = svg.getBoundingClientRect();
  const p1 = svg.createSVGPoint();
  p1.x = bbox.x;
  p1.y = bbox.y;
  const p2 = svg.createSVGPoint();
  p2.x = bbox.x + bbox.width;
  p2.y = bbox.y + bbox.height;
  const s1 = p1.matrixTransform(ctm);
  const s2 = p2.matrixTransform(ctm);
  return {
    left: s1.x - svgRect.left,
    top: s1.y - svgRect.top,
    width: s2.x - s1.x,
    height: s2.y - s1.y,
  };
}

function svgYToScreenY(svg, svgY) {
  const ctm = svg.getScreenCTM();
  const svgRect = svg.getBoundingClientRect();
  const p = svg.createSVGPoint();
  p.x = 0;
  p.y = svgY;
  return p.matrixTransform(ctm).y - svgRect.top;
}

// -------- main engine --------
export async function renderChart({ container, svgUrl, config }) {
  container.innerHTML = '';
  container.style.position = 'relative';

  const svg = await loadSVGInto(container, svgUrl);
  await new Promise((r) => requestAnimationFrame(r));

  // axisSvgY = x축 카테고리 라벨의 top y. 그 위치에서 그대로 애니메이션을 시작하면
  // 카운트업 중의 '0' 값이 라벨(2016, 2017 …)과 겹쳐 보인다. labelGap 만큼 위로 올려서
  // 라벨 상단과 겹치지 않는 여백을 확보.
  const labelGap = config.labelGap ?? 14;
  const axisSvgY = (config.axisY ?? detectAxisY(svg)) - labelGap;
  const axisScreenY = svgYToScreenY(svg, axisSvgY);

  const found = extractNumberPaths(svg, { ...(config.extract || {}), rowMode: config.rowMode });
  const counters = [];
  const typers = [];
  const scramblers = [];
  const slidePaths = [];
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // LensReveal: 볼록 렌즈. framebrace/test2 참고 — offscreen canvas 에 SVG 렌더 후
  // 프레임마다 렌즈 영역의 픽셀을 배럴 왜곡(barrel distortion)으로 오버레이 canvas 에 재배치.
  // 중심(FLAT 비율)은 flat 확대, 가장자리는 안으로 눌러 굴절 효과.
  if (config.mode === 'lensReveal') {
    const waypoints = config.waypoints || [];
    // orbit 모드는 waypoints 대신 orbitCenter/Radius/Angle 을 씀
    if (config.motionMode !== 'orbit' && !waypoints.length) {
      return { play: () => {}, reset: () => {} };
    }
    const R = config.lensRadius ?? 60;
    const scanDur = config.scanDuration ?? 3200;
    const growTo = config.growTo; // { x, y, radius }
    const growDur = config.growDuration ?? 900;
    const holdEnd = config.holdEnd ?? 1500;
    const K = config.distortK ?? 0.55;
    const FLAT = config.flatRatio ?? 0.65;
    const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
    // 부드러운 확장용 — quart 는 cubic 보다 후반부 감속이 부드러움
    const easeOutQuart = (t) => 1 - Math.pow(1 - t, 4);

    const ctm = svg.getScreenCTM();
    const svgScreenRect = svg.getBoundingClientRect();
    const svgW = svgScreenRect.width;
    const svgH = svgScreenRect.height;
    const DPR = Math.min(2, window.devicePixelRatio || 1);

    const toScreen = (sx, sy) => {
      const p = svg.createSVGPoint();
      p.x = sx;
      p.y = sy;
      const s = p.matrixTransform(ctm);
      return { x: s.x - svgScreenRect.left, y: s.y - svgScreenRect.top };
    };

    // 오프스크린(원본) + 오버레이 canvas
    const off = document.createElement('canvas');
    off.width = svgW * DPR;
    off.height = svgH * DPR;
    const octx = off.getContext('2d', { willReadFrequently: true });

    const overlay = document.createElement('canvas');
    overlay.width = svgW * DPR;
    overlay.height = svgH * DPR;
    overlay.style.cssText = `position:absolute;left:0;top:0;width:${svgW}px;height:${svgH}px;pointer-events:none;z-index:5;`;
    const ctx = overlay.getContext('2d');
    container.appendChild(overlay);

    // SVG → offscreen canvas 로 래스터
    async function renderSvgToCanvas() {
      const svgStr = new XMLSerializer().serializeToString(svg);
      const blob = new Blob([svgStr], { type: 'image/svg+xml' });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = url;
      });
      octx.setTransform(1, 0, 0, 1, 0, 0);
      octx.clearRect(0, 0, off.width, off.height);
      octx.drawImage(img, 0, 0, off.width, off.height);
      URL.revokeObjectURL(url);
    }

    // 마스킹: 래스터화 후 원본 SVG 를 숨겨 렌즈 내부에서만 텍스트가 보이도록 함
    function hideSourceSvg() {
      svg.style.opacity = '0';
      svg.style.pointerEvents = 'none';
    }
    function showSourceSvg() {
      svg.style.opacity = '';
      svg.style.pointerEvents = '';
    }

    // 렌즈 상태
    let lensX = 0,
      lensY = 0,
      lensStrength = 0, // 0 = 왜곡 없음, 1 = 최대
      lensRadiusPx = R; // 동적 반경 (grow 단계에서 커짐)
    let cancelled = false;
    let raf = null;

    // 경로 전체 길이 사전 계산 → 균일 속도 이동
    const pathLens = [0];
    for (let i = 0; i < waypoints.length - 1; i++) {
      const a = waypoints[i],
        b = waypoints[i + 1];
      const dx = b.x - a.x,
        dy = b.y - a.y;
      pathLens.push(pathLens[i] + Math.sqrt(dx * dx + dy * dy));
    }
    const pathTotal = pathLens[pathLens.length - 1];
    function samplePath(t) {
      // t: 0..1 → SVG 좌표 반환. 균일 속도.
      const target = t * pathTotal;
      let seg = 0;
      while (seg < pathLens.length - 1 && pathLens[seg + 1] < target) seg++;
      const segStart = pathLens[seg];
      const segEnd = pathLens[seg + 1] ?? segStart;
      const segLen = Math.max(1e-6, segEnd - segStart);
      const localT = (target - segStart) / segLen;
      const a = waypoints[seg];
      const b = waypoints[Math.min(waypoints.length - 1, seg + 1)];
      return { x: a.x + (b.x - a.x) * localT, y: a.y + (b.y - a.y) * localT };
    }

    // 픽셀 왜곡 (배럴): 중심 FLAT 영역은 그대로, 바깥은 sxp = cxp + ddx * (1 - t^2*K) 로 안쪽 픽셀 끌어옴
    function applyLens(cxp, cyp, Rpx, strength) {
      const x0 = Math.max(0, Math.floor(cxp - Rpx));
      const y0 = Math.max(0, Math.floor(cyp - Rpx));
      const x1 = Math.min(overlay.width, Math.ceil(cxp + Rpx));
      const y1 = Math.min(overlay.height, Math.ceil(cyp + Rpx));
      const bw = x1 - x0;
      const bh = y1 - y0;
      if (bw <= 0 || bh <= 0) return;

      const src = octx.getImageData(x0, y0, bw, bh);
      const s = src.data;
      const out = ctx.createImageData(bw, bh);
      const d = out.data;
      const Kk = K * strength;
      const flatR = FLAT * Rpx;
      const ring = Rpx - flatR;

      for (let yy = 0; yy < bh; yy++) {
        for (let xx = 0; xx < bw; xx++) {
          const gx = x0 + xx,
            gy = y0 + yy;
          const ddx = gx - cxp,
            ddy = gy - cyp;
          const dist = Math.sqrt(ddx * ddx + ddy * ddy);
          if (dist >= Rpx) continue;

          let sxp = gx,
            syp = gy;
          if (dist >= flatR) {
            const t = (dist - flatR) / ring;
            const f = 1 - t * t * Kk;
            sxp = cxp + ddx * f;
            syp = cyp + ddy * f;
          } else {
            // 중심부는 살짝 확대 (0.94 배로 축소 매핑 → 소스 좌표를 안쪽에서 읽어옴 → 확대되어 보임)
            const zoom = 1 - 0.08 * strength;
            sxp = cxp + ddx * zoom;
            syp = cyp + ddy * zoom;
          }
          const isx = ((sxp + 0.5) | 0) - x0;
          const isy = ((syp + 0.5) | 0) - y0;
          if (isx < 0 || isx >= bw || isy < 0 || isy >= bh) continue;
          const si = (isy * bw + isx) * 4;
          const di = (yy * bw + xx) * 4;
          d[di] = s[si];
          d[di + 1] = s[si + 1];
          d[di + 2] = s[si + 2];
          d[di + 3] = 255;
        }
      }
      ctx.putImageData(out, x0, y0);
    }

    // 렌즈 뒤 소프트 그림자 — 보일듯 말듯 은은하게
    function drawLensShadow(cxp, cyp, Rpx, strength) {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-over';
      const offY = 12 * DPR;
      const shadowR = Rpx * 1.5;
      const grad = ctx.createRadialGradient(
        cxp,
        cyp + offY,
        Rpx * 0.6,
        cxp,
        cyp + offY,
        shadowR,
      );
      // 은은한 그림자: 강도를 크게 낮춤
      grad.addColorStop(0, `rgba(20,22,28,${0.09 * strength})`);
      grad.addColorStop(0.5, `rgba(20,22,28,${0.03 * strength})`);
      grad.addColorStop(1, 'rgba(20,22,28,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cxp, cyp + offY, shadowR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 렌즈 표면 하이라이트만 (테두리 stroke 없이 자연스럽게)
    function drawLensRim(cxp, cyp, Rpx, strength) {
      ctx.save();
      // 좌상단 반사 하이라이트 — 유리 질감만 남기고 outline 은 제거
      const grad = ctx.createRadialGradient(
        cxp - Rpx * 0.35,
        cyp - Rpx * 0.35,
        0,
        cxp - Rpx * 0.35,
        cyp - Rpx * 0.35,
        Rpx * 0.9,
      );
      grad.addColorStop(0, `rgba(255,255,255,${0.28 * strength})`);
      grad.addColorStop(0.4, `rgba(255,255,255,${0.05 * strength})`);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cxp, cyp, Rpx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function frame() {
      if (cancelled) return;
      ctx.clearRect(0, 0, overlay.width, overlay.height);
      if (lensStrength > 0.02) {
        const cxp = lensX * DPR;
        const cyp = lensY * DPR;
        const Rpx = lensRadiusPx * DPR;
        // 1) 렌즈 안쪽: 배럴 왜곡된 픽셀 (putImageData 로 렌즈 반경 밖은 투명)
        applyLens(cxp, cyp, Rpx, lensStrength);
        // 2) 그림자: 뒷쪽(투명 영역)만 채움 → 렌즈 뒤에 소프트 그림자
        drawLensShadow(cxp, cyp, Rpx, lensStrength);
        // 3) 림 하이라이트: 렌즈 위에 얹음
        drawLensRim(cxp, cyp, Rpx, lensStrength);
      }
      raf = requestAnimationFrame(frame);
    }

    // 초기(등장) 위치: orbit 모드면 시작 각도 위치, 아니면 첫 웨이포인트
    function initialSvgPos() {
      if (config.motionMode === 'orbit') {
        const oc = config.orbitCenter ?? { x: 100, y: 288 };
        const oR = config.orbitRadius ?? 90;
        const a = ((config.orbitStartAngle ?? 135) * Math.PI) / 180;
        return { x: oc.x + oR * Math.cos(a), y: oc.y + oR * Math.sin(a) };
      }
      return waypoints[0];
    }

    async function boot() {
      await renderSvgToCanvas();
      hideSourceSvg();
      const p0 = svgPtToScreen(initialSvgPos());
      lensX = p0.x;
      lensY = p0.y;
      lensRadiusPx = R;
      raf = requestAnimationFrame(frame);
    }

    function svgPtToScreen(pt) {
      return toScreen(pt.x, pt.y);
    }

    async function playLens() {
      cancelled = false;
      while (!cancelled) {
        // 1) 등장 (fade-in strength, 렌즈는 첫 위치)
        const p0 = svgPtToScreen(initialSvgPos());
        lensX = p0.x;
        lensY = p0.y;
        lensRadiusPx = R;
        const inDur = config.fadeInDuration ?? 260;
        const t0 = performance.now();
        await new Promise((resolve) => {
          function fadeIn(now) {
            if (cancelled) return resolve();
            const t = Math.min(1, (now - t0) / inDur);
            lensStrength = easeInOutCubic(t);
            if (t < 1) requestAnimationFrame(fadeIn);
            else resolve();
          }
          requestAnimationFrame(fadeIn);
        });
        if (cancelled) return;

        // 2) 스캔: 세 가지 모드 지원
        //    'orbit'      → 원형 궤도, 하나의 ease-in-out 으로 전체 sweep (부드럽게 감·가속)
        //    'search'     → 각 segment 를 ease-in-out 으로, 각 웨이포인트에서 hold
        //    'continuous' → 경로 전체 균일 속도, ease-in-out 한 번
        if (config.motionMode === 'orbit') {
          const oc = config.orbitCenter ?? { x: 100, y: 288 };
          const oR = config.orbitRadius ?? 90;
          const a0 = ((config.orbitStartAngle ?? 135) * Math.PI) / 180;
          const a1 = ((config.orbitEndAngle ?? 495) * Math.PI) / 180;
          const tScan = performance.now();
          await new Promise((resolve) => {
            function orbit(now) {
              if (cancelled) return resolve();
              const t = Math.min(1, (now - tScan) / scanDur);
              const e = easeInOutCubic(t);
              const ang = a0 + (a1 - a0) * e;
              const sx = oc.x + oR * Math.cos(ang);
              const sy = oc.y + oR * Math.sin(ang);
              const s = svgPtToScreen({ x: sx, y: sy });
              lensX = s.x;
              lensY = s.y;
              if (t < 1) requestAnimationFrame(orbit);
              else resolve();
            }
            requestAnimationFrame(orbit);
          });
        } else if (config.motionMode === 'search') {
          const segDur = config.segmentDuration ?? 500;
          for (let i = 0; i < waypoints.length; i++) {
            if (cancelled) return;
            const cur = waypoints[i];
            const next = waypoints[(i + 1) % waypoints.length];
            const from = svgPtToScreen(cur);
            const to = svgPtToScreen(next);
            const holdMs = cur.hold ?? 0;
            if (holdMs > 0) {
              lensX = from.x;
              lensY = from.y;
              await new Promise((r) => setTimeout(r, holdMs));
              if (cancelled) return;
            }
            const tSeg = performance.now();
            await new Promise((resolve) => {
              function seg(now) {
                if (cancelled) return resolve();
                const t = Math.min(1, (now - tSeg) / segDur);
                const e = easeInOutCubic(t);
                lensX = from.x + (to.x - from.x) * e;
                lensY = from.y + (to.y - from.y) * e;
                if (t < 1) requestAnimationFrame(seg);
                else resolve();
              }
              requestAnimationFrame(seg);
            });
          }
        } else {
          const tScan = performance.now();
          await new Promise((resolve) => {
            function scan(now) {
              if (cancelled) return resolve();
              const t = Math.min(1, (now - tScan) / scanDur);
              const e = easeInOutCubic(t);
              const pt = samplePath(e);
              const s = svgPtToScreen(pt);
              lensX = s.x;
              lensY = s.y;
              if (t < 1) requestAnimationFrame(scan);
              else resolve();
            }
            requestAnimationFrame(scan);
          });
        }
        if (cancelled) return;

        // 3) 확장: 텍스트 블록 중심으로 이동하며 반경 증가 (ease-out-quart 로 부드럽게)
        if (growTo) {
          const fromX = lensX,
            fromY = lensY,
            fromR = lensRadiusPx;
          const toScreenPt = svgPtToScreen(growTo);
          const tGrow = performance.now();
          await new Promise((resolve) => {
            function grow(now) {
              if (cancelled) return resolve();
              const t = Math.min(1, (now - tGrow) / growDur);
              const e = easeOutQuart(t);
              lensX = fromX + (toScreenPt.x - fromX) * e;
              lensY = fromY + (toScreenPt.y - fromY) * e;
              lensRadiusPx = fromR + (growTo.radius - fromR) * e;
              if (t < 1) requestAnimationFrame(grow);
              else resolve();
            }
            requestAnimationFrame(grow);
          });
          if (cancelled) return;
        }

        // 4) hold end
        await new Promise((r) => setTimeout(r, holdEnd));
        if (cancelled) return;

        // 5) fade-out 후 다음 사이클 시작
        const tOut = performance.now();
        const outDur = 300;
        await new Promise((resolve) => {
          function fadeOut(now) {
            if (cancelled) return resolve();
            const t = Math.min(1, (now - tOut) / outDur);
            lensStrength = 1 - easeInOutCubic(t);
            if (t < 1) requestAnimationFrame(fadeOut);
            else resolve();
          }
          requestAnimationFrame(fadeOut);
        });
      }
    }

    function resetLens() {
      cancelled = true;
      if (raf) cancelAnimationFrame(raf);
      lensStrength = 0;
      ctx.clearRect(0, 0, overlay.width, overlay.height);
    }

    (async () => {
      await boot();
      playLens();
    })();

    if (reduce) {
      lensStrength = 1;
      const p0 = toScreen(waypoints[1]?.x ?? waypoints[0].x, waypoints[1]?.y ?? waypoints[0].y);
      lensX = p0.x;
      lensY = p0.y;
      return { play: () => {}, reset: () => {} };
    }

    return {
      play: () => {
        resetLens();
        setTimeout(async () => {
          await boot();
          playLens();
        }, 60);
      },
      reset: resetLens,
    };
  }

  // Point 모드: 카운터 +N 카운트업 + 게이지 rect width 확장 + 부가 뱃지
  if (config.mode === 'point') {
    // 카운터 텍스트 path 찾기 (y≈562, w≈56)
    const counterPath = Array.from(svg.querySelectorAll('path')).find((p) => {
      try {
        const b = p.getBBox();
        return b.y > 555 && b.y < 575 && b.width > 40 && b.width < 90 && b.height > 10 && b.height < 22;
      } catch {
        return false;
      }
    });
    // 게이지 채워진 rect(opacity=1, y=594, width < 345)
    const gaugeFill = Array.from(svg.querySelectorAll('rect')).find((r) => {
      try {
        const b = r.getBBox();
        const op = parseFloat(r.getAttribute('opacity') || '1');
        return b.y === 594 && b.height === 4 && b.width < 340 && op >= 0.9;
      } catch {
        return false;
      }
    });
    // "다음 등급까지 남은 포인트 …P" path (x≈206, y≈611, w≈160, color #636363)
    const remainingPath = Array.from(svg.querySelectorAll('path')).find((p) => {
      try {
        const b = p.getBBox();
        const fill = (p.getAttribute('fill') || '').toLowerCase();
        return b.y > 605 && b.y < 620 && b.x > 180 && b.width > 100 && (fill === '#636363' || fill.startsWith('#6'));
      } catch {
        return false;
      }
    });

    if (!counterPath || !gaugeFill) {
      // fallback: return no-op controller
      return { play: () => {}, reset: () => {} };
    }

    const startValue = config.startValue ?? 0;
    const endValue = config.endValue ?? startValue;
    const endWidth = config.gaugeEndWidth ?? gaugeFill.getBBox().width;
    const startWidth = endWidth * (startValue / (endValue || 1));

    // 원본 카운터 path 숨김, HTML 카운터 오버레이
    const cbbox = counterPath.getBBox();
    const cRect = svgToScreenRect(svg, cbbox);
    counterPath.setAttribute('data-motion-hidden', 'point');
    counterPath.style.opacity = '0';

    const counterEl = document.createElement('span');
    counterEl.className = 'chart-counter point-counter';
    counterEl.textContent = startValue.toLocaleString() + 'P';
    counterEl.style.position = 'absolute';
    counterEl.style.left = cRect.left + 'px';
    counterEl.style.top = cRect.top + 'px';
    counterEl.style.height = cRect.height + 'px';
    counterEl.style.lineHeight = cRect.height + 'px';
    counterEl.style.fontSize = cRect.height * 1.15 + 'px';
    counterEl.style.color = 'black';
    counterEl.style.fontFamily = "'eyes Sans', -apple-system, sans-serif";
    counterEl.style.fontWeight = '600';
    counterEl.style.letterSpacing = '-0.02em';
    counterEl.style.whiteSpace = 'nowrap';
    counterEl.dataset.motionState = 'initial';
    container.appendChild(counterEl);

    // "다음 등급까지 남은 포인트 X,XXXP" 오버레이
    let remEl = null;
    let remCfg = null;
    if (config.remaining && remainingPath) {
      remCfg = config.remaining;
      const rbbox = remainingPath.getBBox();
      const rRect = svgToScreenRect(svg, rbbox);
      remainingPath.setAttribute('data-motion-hidden', 'point');
      remainingPath.style.opacity = '0';

      remEl = document.createElement('span');
      remEl.className = 'point-remaining';
      remEl.textContent = (remCfg.prefix ?? '') + remCfg.startValue.toLocaleString() + (remCfg.suffix ?? '');
      remEl.style.position = 'absolute';
      // 원본이 오른쪽 정렬 형태이므로 right anchor 계산: 컨테이너 폭 - (rRect.left + rRect.width)
      remEl.style.right = Math.max(0, container.clientWidth - (rRect.left + rRect.width)) + 'px';
      remEl.style.top = rRect.top + 'px';
      remEl.style.height = rRect.height + 'px';
      remEl.style.lineHeight = rRect.height + 'px';
      remEl.style.fontSize = rRect.height * 1.2 + 'px';
      remEl.style.color = remCfg.color ?? '#636363';
      remEl.style.fontFamily = "'eyes Sans', -apple-system, sans-serif";
      remEl.style.fontWeight = '500';
      remEl.style.letterSpacing = '-0.02em';
      remEl.style.whiteSpace = 'nowrap';
      remEl.dataset.motionState = 'initial';
      container.appendChild(remEl);
    }

    // +30P 뱃지: 카운터 우측에 절대 위치
    let badgeEl = null;
    if (config.badge) {
      badgeEl = document.createElement('span');
      badgeEl.className = 'point-badge';
      badgeEl.textContent = config.badge.text ?? `+${endValue - startValue}P`;
      badgeEl.style.position = 'absolute';
      badgeEl.style.left = cRect.left + cRect.width * 1.4 + 'px';
      badgeEl.style.top = cRect.top - 4 + 'px';
      badgeEl.style.fontSize = cRect.height * 0.85 + 'px';
      badgeEl.style.fontFamily = "'eyes Sans', -apple-system, sans-serif";
      badgeEl.style.fontWeight = '700';
      badgeEl.style.color = '#111';
      badgeEl.style.background = '#f3f3f5';
      badgeEl.style.padding = '3px 8px';
      badgeEl.style.borderRadius = '999px';
      badgeEl.style.opacity = '0';
      badgeEl.style.transform = 'translateY(6px) scale(0.85)';
      badgeEl.style.willChange = 'transform, opacity';
      badgeEl.style.pointerEvents = 'none';
      container.appendChild(badgeEl);
    }

    // 게이지 초기 width 설정
    gaugeFill.setAttribute('width', String(startWidth));

    if (reduce) {
      counterEl.textContent = endValue.toLocaleString() + 'P';
      counterEl.dataset.motionState = 'settled';
      gaugeFill.setAttribute('width', String(endWidth));
      if (badgeEl) {
        badgeEl.style.opacity = '1';
        badgeEl.style.transform = 'translateY(0) scale(1)';
      }
      if (remEl && remCfg) {
        remEl.textContent = (remCfg.prefix ?? '') + remCfg.endValue.toLocaleString() + (remCfg.suffix ?? '');
      }
      return { play: () => {}, reset: () => {} };
    }

    const dur = config.duration ?? 1200;
    const badgeDelay = config.badge?.delay ?? 150;
    const badgeDur = config.badge?.duration ?? 1400;

    function playPoint() {
      counterEl.textContent = startValue.toLocaleString() + 'P';
      counterEl.dataset.motionState = 'entering';
      gaugeFill.setAttribute('width', String(startWidth));
      if (badgeEl) {
        badgeEl.style.opacity = '0';
        badgeEl.style.transform = 'translateY(6px) scale(0.85)';
      }
      if (remEl && remCfg) {
        remEl.textContent = (remCfg.prefix ?? '') + remCfg.startValue.toLocaleString() + (remCfg.suffix ?? '');
      }

      const t0 = performance.now();
      function frame(now) {
        const t = Math.min(1, (now - t0) / dur);
        const e = easeOutExpo(t);
        const v = startValue + (endValue - startValue) * e;
        counterEl.textContent = Math.round(v).toLocaleString() + 'P';
        const w = startWidth + (endWidth - startWidth) * e;
        gaugeFill.setAttribute('width', String(w));
        if (remEl && remCfg) {
          const rv = remCfg.startValue + (remCfg.endValue - remCfg.startValue) * e;
          remEl.textContent = (remCfg.prefix ?? '') + Math.round(rv).toLocaleString() + (remCfg.suffix ?? '');
        }
        if (t < 1) requestAnimationFrame(frame);
        else {
          counterEl.textContent = endValue.toLocaleString() + 'P';
          gaugeFill.setAttribute('width', String(endWidth));
          counterEl.dataset.motionState = 'settled';
          if (remEl && remCfg) {
            remEl.textContent = (remCfg.prefix ?? '') + remCfg.endValue.toLocaleString() + (remCfg.suffix ?? '');
          }
        }
      }
      requestAnimationFrame(frame);

      if (badgeEl) {
        // pop-in: scale/translate + fade, hold, then float up + fade out
        const b0 = performance.now();
        function badgeFrame(now) {
          const elapsed = now - b0 - badgeDelay;
          if (elapsed < 0) {
            requestAnimationFrame(badgeFrame);
            return;
          }
          const inDur = 280;
          const holdEnd = badgeDur - 320;
          const outDur = 320;
          if (elapsed < inDur) {
            const p = elapsed / inDur;
            const eb = 1 - Math.pow(1 - p, 3);
            badgeEl.style.opacity = String(eb);
            badgeEl.style.transform = `translateY(${6 * (1 - eb)}px) scale(${0.85 + 0.15 * eb})`;
            requestAnimationFrame(badgeFrame);
          } else if (elapsed < holdEnd) {
            badgeEl.style.opacity = '1';
            badgeEl.style.transform = 'translateY(0) scale(1)';
            requestAnimationFrame(badgeFrame);
          } else if (elapsed < badgeDur) {
            const p = (elapsed - holdEnd) / outDur;
            const eb = p;
            badgeEl.style.opacity = String(1 - eb);
            badgeEl.style.transform = `translateY(${-8 * eb}px) scale(1)`;
            requestAnimationFrame(badgeFrame);
          } else {
            badgeEl.style.opacity = '0';
          }
        }
        requestAnimationFrame(badgeFrame);
      }
    }

    function resetPoint() {
      counterEl.textContent = startValue.toLocaleString() + 'P';
      counterEl.dataset.motionState = 'initial';
      gaugeFill.setAttribute('width', String(startWidth));
      if (badgeEl) {
        badgeEl.style.opacity = '0';
        badgeEl.style.transform = 'translateY(6px) scale(0.85)';
      }
      if (remEl && remCfg) {
        remEl.textContent = (remCfg.prefix ?? '') + remCfg.startValue.toLocaleString() + (remCfg.suffix ?? '');
      }
    }

    playPoint();
    return { play: playPoint, reset: resetPoint };
  }

  // Scramble 모드: 랜덤 문자에서 실제 텍스트로 해독. 각 행은 위→아래로 슬라이드
  if (config.mode === 'scramble' && Array.isArray(config.rowTexts)) {
    const POOL = '가나다라마바사아자차카타파하강한도설의성원영수시운재정품라이';
    const DIGIT = '0123456789';
    const SYMBOL = '→년월달러ABC';
    const allPool = POOL + DIGIT + SYMBOL;
    const randChar = () => allPool[Math.floor(Math.random() * allPool.length)];
    const riseDelta = config.riseDelta ?? -30;
    const riseDur = config.riseDur ?? 500;
    const scrambleRate = config.scrambleRate ?? 45;
    const charLockMs = config.charLockMs ?? 40;

    found.forEach((item) => {
      const rowIdx = item.clusterIndex;
      const colIdx = item.indexInCluster;
      const text = config.rowTexts?.[rowIdx]?.[colIdx];
      if (typeof text !== 'string') return;
      const rect = svgToScreenRect(svg, item.bbox);
      item.path.setAttribute('data-motion-hidden', 'scramble');
      item.path.style.opacity = '0';

      const el = document.createElement('span');
      el.className = 'chart-counter scramble';
      el.textContent = '';
      el.style.position = 'absolute';
      el.style.left = rect.left + 'px';
      el.style.top = rect.top + 'px';
      el.style.fontSize = rect.height * 1.15 + 'px';
      el.style.lineHeight = rect.height * 1.15 + 'px';
      el.style.color = 'black';
      el.style.fontFamily = "'eyes Sans', -apple-system, sans-serif";
      el.style.fontWeight = '500';
      el.style.whiteSpace = 'nowrap';
      el.style.letterSpacing = '-0.02em';
      el.style.opacity = '0';
      el.style.transform = `translateY(${riseDelta}px)`;
      el.style.willChange = 'transform, opacity';
      el.dataset.motionState = 'initial';
      container.appendChild(el);

      const startDelay = rowIdx * (config.rowDelay ?? 180) + colIdx * (config.intraRowStagger ?? 0);
      scramblers.push({ el, text, startDelay, rowIdx, colIdx });
    });

    if (reduce) {
      scramblers.forEach(({ el, text }) => {
        el.textContent = text;
        el.style.opacity = '1';
        el.style.transform = 'translateY(0)';
        el.dataset.motionState = 'settled';
      });
      return { play: () => {}, reset: () => {} };
    }

    function playScramble() {
      scramblers.forEach(({ el, text, startDelay }) => {
        el.textContent = '';
        el.style.opacity = '0';
        el.style.transform = `translateY(${riseDelta}px)`;
        el.dataset.motionState = 'entering';
        const t0 = performance.now();
        let lastScrambleAt = 0;
        function frame(now) {
          const elapsed = now - t0 - startDelay;
          if (elapsed < 0) {
            requestAnimationFrame(frame);
            return;
          }
          // rise + fade
          const p = Math.min(1, elapsed / riseDur);
          const e = easeOutExpo(p);
          el.style.transform = `translateY(${riseDelta * (1 - e)}px)`;
          el.style.opacity = String(e);

          // scramble → 왼쪽부터 순차 lock
          const lockedCount = Math.min(text.length, Math.floor(elapsed / charLockMs));
          const scrambleDone = lockedCount >= text.length && p >= 1;
          if (scrambleDone) {
            el.textContent = text;
            el.dataset.motionState = 'settled';
            return;
          }
          if (now - lastScrambleAt >= scrambleRate) {
            lastScrambleAt = now;
            let s = text.slice(0, lockedCount);
            for (let k = lockedCount; k < text.length; k++) {
              const ch = text[k];
              // 공백은 공백으로 두고, 그 외는 랜덤
              s += ch === ' ' ? ' ' : randChar();
            }
            el.textContent = s;
          }
          requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      });
    }

    function resetScramble() {
      scramblers.forEach(({ el }) => {
        el.textContent = '';
        el.style.opacity = '0';
        el.style.transform = `translateY(${riseDelta}px)`;
        el.dataset.motionState = 'initial';
      });
    }

    playScramble();
    return { play: playScramble, reset: resetScramble };
  }

  // Typewriter 모드: 각 셀 path 를 숨기고 HTML span 오버레이 → 한 글자씩 append
  if (config.mode === 'typewriter' && Array.isArray(config.rowTexts)) {
    found.forEach((item) => {
      const rowIdx = item.clusterIndex;
      const colIdx = item.indexInCluster;
      const text = config.rowTexts?.[rowIdx]?.[colIdx];
      if (typeof text !== 'string') return;
      const rect = svgToScreenRect(svg, item.bbox);
      item.path.setAttribute('data-motion-hidden', 'typewriter');
      item.path.style.opacity = '0';

      const el = document.createElement('span');
      el.className = 'chart-counter typewriter';
      el.textContent = '';
      el.style.position = 'absolute';
      el.style.left = rect.left + 'px';
      el.style.top = rect.top + 'px';
      el.style.fontSize = rect.height * 1.15 + 'px';
      el.style.lineHeight = rect.height * 1.15 + 'px';
      el.style.color = 'black';
      el.style.fontFamily = "'eyes Sans', -apple-system, sans-serif";
      el.style.fontWeight = '500';
      el.style.whiteSpace = 'nowrap';
      el.style.letterSpacing = '-0.02em';
      el.dataset.motionState = 'initial';
      container.appendChild(el);

      const startDelay = rowIdx * (config.rowDelay ?? 500) + colIdx * (config.intraRowStagger ?? 80);
      typers.push({ el, text, startDelay });
    });

    if (reduce) {
      typers.forEach(({ el, text }) => {
        el.textContent = text;
        el.dataset.motionState = 'settled';
      });
      return { play: () => {}, reset: () => {} };
    }

    const charMs = config.charMs ?? 45;

    function playType() {
      typers.forEach(({ el, text, startDelay }) => {
        el.textContent = '';
        el.dataset.motionState = 'entering';
        const t0 = performance.now();
        function frame(now) {
          const elapsed = now - t0 - startDelay;
          if (elapsed < 0) {
            requestAnimationFrame(frame);
            return;
          }
          const shown = Math.min(text.length, Math.floor(elapsed / charMs));
          el.textContent = text.slice(0, shown);
          if (shown < text.length) requestAnimationFrame(frame);
          else el.dataset.motionState = 'settled';
        }
        requestAnimationFrame(frame);
      });
    }

    function resetType() {
      typers.forEach(({ el }) => {
        el.textContent = '';
        el.dataset.motionState = 'initial';
      });
    }

    playType();
    return { play: playType, reset: resetType };
  }

  // path 슬라이드 모드
  const groupDelay = config.groupDelay ?? 350; // 다크 계열 후 → 라이트 계열 시작까지 딜레이
  const rowDelay = config.rowDelay ?? 250; // rowMode 시 행 간 딜레이
  const intraRowStagger = config.intraRowStagger ?? 40;

  // 슬라이드 후보(=cfg 없는 것)만 골라 딜레이 부여
  const slideCandidates = [];
  found.forEach((item, i) => {
    const cfg = (config.numbers && config.numbers[i]) || null;
    if (!cfg) slideCandidates.push({ item, i });
  });
  const slideDelayById = new Map();
  if (config.rowMode) {
    // 행 단위 순차: 행 인덱스 * rowDelay + 행 내부 컬럼 순 * intraRowStagger
    slideCandidates.forEach(({ item, i }) => {
      const d = item.clusterIndex * rowDelay + item.indexInCluster * intraRowStagger;
      slideDelayById.set(i, d);
    });
  } else {
    const darks = slideCandidates.filter(({ item }) => parseFloat(item.path.getAttribute('opacity') || '1') >= 0.5);
    const lights = slideCandidates.filter(({ item }) => parseFloat(item.path.getAttribute('opacity') || '1') < 0.5);
    darks.forEach(({ i }, k) => slideDelayById.set(i, k * config.stagger));
    lights.forEach(({ i }, k) => slideDelayById.set(i, groupDelay + k * config.stagger));
  }

  found.forEach((item, i) => {
    const cfg = (config.numbers && config.numbers[i]) || null;
    const rect = svgToScreenRect(svg, item.bbox);
    const startDelta = axisScreenY - rect.top;

    if (!cfg) {
      // 값 미제공 → 원본 path 자체를 slide-up. 원본 opacity 보존.
      const origOpacity = parseFloat(item.path.getAttribute('opacity') || '1');
      item.path.setAttribute('data-motion-hidden', 'slide');
      item.path.setAttribute('data-orig-opacity', String(origOpacity));
      item.path.style.transformBox = 'fill-box';
      item.path.style.transformOrigin = 'center';
      item.path.style.transform = `translateY(${Math.max(0, startDelta)}px)`;
      item.path.style.opacity = '0';
      item.path.style.willChange = 'transform,opacity';
      slidePaths.push({
        path: item.path,
        startDelta,
        origOpacity,
        delay: slideDelayById.get(i) ?? i * config.stagger,
      });
      return;
    }

    // 원본 path 숨김 + HTML 카운터 오버레이
    item.path.setAttribute('data-motion-hidden', 'counter');
    item.path.style.opacity = '0';

    const el = document.createElement('span');
    el.className = 'chart-counter';
    el.textContent = formatValue(0, cfg);
    el.style.position = 'absolute';
    el.style.left = rect.left + 'px';
    el.style.top = rect.top + 'px';
    el.style.height = rect.height + 'px';
    el.style.lineHeight = rect.height + 'px';
    el.style.fontSize = rect.height * 1.05 + 'px';
    el.style.color = 'black';
    el.style.opacity = String(cfg.opacity ?? 1);
    el.style.fontFamily = "'eyes Sans', -apple-system, sans-serif";
    el.style.fontWeight = cfg.weight ?? '500';
    el.style.fontVariantNumeric = 'tabular-nums';
    el.style.whiteSpace = 'nowrap';
    el.style.letterSpacing = '-0.02em';
    el.style.transform = `translateY(${Math.max(0, startDelta)}px)`;
    el.style.willChange = 'transform';
    el.dataset.motionState = 'initial';

    container.appendChild(el);
    counters.push({ el, cfg, startDelta, delay: i * config.stagger });
  });

  // reduced-motion: 즉시 최종
  if (reduce) {
    counters.forEach(({ el, cfg }) => {
      el.style.transform = 'translateY(0)';
      el.textContent = formatValue(cfg.value, cfg);
      el.dataset.motionState = 'settled';
    });
    slidePaths.forEach(({ path, origOpacity }) => {
      path.style.transform = 'translateY(0)';
      path.style.opacity = String(origOpacity);
    });
    return { play: () => {}, reset: () => {} };
  }

  const dur = config.duration || 1200;

  function play() {
    slidePaths.forEach(({ path, startDelta, origOpacity, delay }) => {
      const t0 = performance.now();
      function frame(now) {
        const t = Math.min(1, (now - t0 - delay) / dur);
        if (t < 0) {
          requestAnimationFrame(frame);
          return;
        }
        const e = easeOutExpo(t);
        path.style.transform = `translateY(${Math.max(0, startDelta) * (1 - e)}px)`;
        path.style.opacity = String(origOpacity * e);
        if (t < 1) requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });

    counters.forEach(({ el, cfg, delay }) => {
      el.style.transform = `translateY(${Math.max(0, el._startDelta ?? (axisScreenY - parseFloat(el.style.top)))}px)`;
      el.textContent = formatValue(0, cfg);
      el.dataset.motionState = 'entering';
      const t0 = performance.now();
      function frame(now) {
        const t = Math.min(1, (now - t0 - delay) / dur);
        if (t < 0) {
          requestAnimationFrame(frame);
          return;
        }
        const e = easeOutExpo(t);
        const startDelta = Math.max(0, axisScreenY - parseFloat(el.style.top));
        el.style.transform = `translateY(${startDelta * (1 - e)}px)`;
        el.textContent = formatValue(cfg.value * e, cfg);
        if (t < 1) requestAnimationFrame(frame);
        else {
          el.textContent = formatValue(cfg.value, cfg);
          el.dataset.motionState = 'settled';
        }
      }
      requestAnimationFrame(frame);
    });
  }

  function reset() {
    counters.forEach(({ el, cfg, startDelta }) => {
      el.style.transition = 'none';
      el.style.transform = `translateY(${Math.max(0, startDelta)}px)`;
      el.textContent = formatValue(0, cfg);
      el.dataset.motionState = 'initial';
    });
  }

  play();
  return { play, reset };
}

