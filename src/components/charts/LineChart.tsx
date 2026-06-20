// SVG 라인/밴드 차트 — 순수 프레젠테이션. 색상은 디자인 토큰 문자열로 주입.
import type { JSX } from "react";

export interface ChartPoint {
  xi: number;
  y: number | null;
  y2?: number;
}
export interface ChartSeries {
  data: ChartPoint[];
  color?: string;
  dash?: string;
  width?: number;
  dots?: boolean;
  /** 선 투명도 (강조/비강조 표현, 기본 1) */
  opacity?: number;
  /** 밴드 채우기 색 (지정 시 data의 y=상단, y2=하단으로 영역 생성) */
  fill?: string;
}
export interface VLine {
  xi: number;
  label?: string;
}

interface LineChartProps {
  width?: number;
  height?: number;
  xCount: number;
  xLabels?: (string | null)[];
  series: ChartSeries[];
  vlines?: VLine[];
  min?: number;
  max?: number;
  /** 접근성: 차트 설명 */
  label: string;
}

export function LineChart({
  width = 760,
  height = 300,
  xCount,
  xLabels = [],
  series,
  vlines = [],
  min,
  max,
  label,
}: LineChartProps) {
  const W = width;
  const H = height;
  const pl = 44;
  const pr = 14;
  const pt = 14;
  const pb = 34;

  const allY = series
    .flatMap((s) => s.data.map((d) => d.y))
    .filter((v): v is number => v != null);
  const mn = min != null ? min : Math.min(...allY) - 2;
  const mx = max != null ? max : Math.max(...allY) + 2;
  const span = mx - mn || 1;
  const xs = xCount - 1 || 1;
  const X = (i: number) => pl + (W - pl - pr) * (i / xs);
  const Y = (v: number) => pt + (H - pt - pb) * (1 - (v - mn) / span);

  const els: JSX.Element[] = [];
  let key = 0;
  const k = () => `e${key++}`;

  // 가로 그리드 + Y 라벨
  const ticks = 4;
  for (let t = 0; t <= ticks; t++) {
    const v = mn + (span * t) / ticks;
    const yy = Y(v);
    els.push(
      <line key={k()} x1={pl} y1={yy} x2={W - pr} y2={yy} stroke="var(--color-gray-200)" />,
    );
    els.push(
      <text
        key={k()}
        x={pl - 6}
        y={yy + 3}
        textAnchor="end"
        fontSize="9.5"
        fill="var(--color-gray-500)"
      >
        {v.toFixed(0)}
      </text>,
    );
  }

  // 수직 기준선
  for (const v of vlines) {
    const xx = X(v.xi);
    els.push(
      <line
        key={k()}
        x1={xx}
        y1={pt}
        x2={xx}
        y2={H - pb}
        stroke="var(--color-gray-400)"
        strokeDasharray="3 3"
        opacity={0.6}
      />,
    );
    if (v.label) {
      els.push(
        <text key={k()} x={xx + 4} y={pt + 10} fontSize="9" fill="var(--color-gray-500)">
          {v.label}
        </text>,
      );
    }
  }

  // 시리즈 경로
  for (const s of series) {
    if (s.fill) {
      let d = "";
      s.data.forEach((p, i) => {
        d += (i ? " L" : "M") + X(p.xi).toFixed(1) + " " + Y(p.y as number).toFixed(1);
      });
      for (let i = s.data.length - 1; i >= 0; i--) {
        const p = s.data[i];
        d += " L" + X(p.xi).toFixed(1) + " " + Y(p.y2 as number).toFixed(1);
      }
      d += " Z";
      els.push(<path key={k()} d={d} fill={s.fill} opacity={0.5} stroke="none" />);
      continue;
    }
    let d = "";
    let started = false;
    for (const p of s.data) {
      if (p.y == null) {
        started = false;
        continue;
      }
      d += (started ? " L" : " M") + X(p.xi).toFixed(1) + " " + Y(p.y).toFixed(1);
      started = true;
    }
    els.push(
      <path
        key={k()}
        d={d}
        fill="none"
        stroke={s.color}
        strokeWidth={s.width ?? 2}
        strokeDasharray={s.dash}
        opacity={s.opacity ?? 1}
        strokeLinecap="round"
        strokeLinejoin="round"
      />,
    );
    if (s.dots) {
      for (const p of s.data) {
        if (p.y == null) continue;
        els.push(
          <circle
            key={k()}
            cx={X(p.xi).toFixed(1)}
            cy={Y(p.y).toFixed(1)}
            r={3}
            fill={s.color}
          />,
        );
      }
    }
  }

  // X 라벨
  xLabels.forEach((lb, i) => {
    if (lb == null) return;
    els.push(
      <text
        key={k()}
        x={X(i)}
        y={H - pb + 15}
        textAnchor="middle"
        fontSize="9"
        fill="var(--color-gray-500)"
      >
        {lb}
      </text>,
    );
  });

  return (
    <svg
      className="fi-chart"
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={label}
    >
      {els}
    </svg>
  );
}
