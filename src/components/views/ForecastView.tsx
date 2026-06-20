"use client";

import { useState } from "react";
import { buildModel, DEFAULT_WEIGHTS } from "@/lib/forecast";
import { LineChart, type ChartPoint, type ChartSeries } from "@/components/charts/LineChart";
import { WeightControls } from "@/components/ui/WeightControls";
import { Icon } from "@/components/ui/Icon";
import type { SeriesData, Weights } from "@/lib/types";

type TrackKey = "ensemble" | "a" | "b" | "c";

export function ForecastView({ series }: { series: SeriesData }) {
  const [weights, setWeights] = useState<Weights>(DEFAULT_WEIGHTS);
  const [asym, setAsym] = useState(true);
  // 그래프 아래 카드 클릭 → 해당 트랙(또는 앙상블) 선을 강조한다. 기본: 앙상블
  const [selected, setSelected] = useState<TrackKey>("ensemble");

  const model = buildModel(series);
  const N = series.flourIndex.length;
  const mk = (fn: (i: number) => number): ChartPoint[] => {
    const d: ChartPoint[] = [];
    for (let i = 0; i < N; i++) d.push({ xi: i, y: i >= 3 ? Number(fn(i).toFixed(1)) : null });
    return d;
  };
  const actual: ChartPoint[] = series.flourIndex.map((y, i) => ({ xi: i, y }));
  const xLabels = series.months.map((m, i) => (i % 3 === 0 ? m : null));
  const mape = model.trackMape(weights, asym);
  const longTerm = model.forecastLongTerm(weights, asym);

  // 강조 표현: 선택된 선은 진하게(실선·굵게), 나머지는 흐리게. 트랙마다 선 패턴도 구분.
  const TRACK_DASH: Record<"a" | "b" | "c", string> = {
    a: "1 4", // 점선
    b: "6 3", // 파선
    c: "7 3 2 3", // 일점쇄선
  };
  const trackSeries = (
    key: "a" | "b" | "c",
    fn: (i: number) => number,
    color: string,
  ): ChartSeries & { sel: boolean } => {
    const on = selected === key;
    return {
      data: mk(fn),
      color,
      dash: on ? undefined : TRACK_DASH[key],
      width: on ? 2.6 : 1.3,
      opacity: on ? 1 : 0.28,
      sel: on,
    };
  };

  const ensembleOn = selected === "ensemble";
  const built: Array<ChartSeries & { sel: boolean }> = [
    trackSeries("a", (i) => model.trackA(i), "var(--color-track-a)"),
    trackSeries("b", (i) => model.trackB(i, asym), "var(--color-track-b)"),
    trackSeries("c", (i) => model.trackC(i), "var(--color-track-c)"),
    { data: actual, color: "var(--color-gray-900)", width: 2, opacity: 1, sel: false },
    {
      data: mk((i) => model.ensemble(i, weights, asym)),
      color: "var(--color-primary-600)",
      width: ensembleOn ? 2.8 : 1.6,
      opacity: ensembleOn ? 1 : 0.32,
      sel: ensembleOn,
    },
  ];
  // 선택된 선을 맨 위에 그리도록 정렬 (강조)
  const chartSeries: ChartSeries[] = built
    .slice()
    .sort((x, y) => Number(x.sel) - Number(y.sel))
    .map(({ sel: _sel, ...s }) => s);

  const trackKpi = (key: TrackKey, name: string, color: string, value: number) => {
    const on = selected === key;
    return (
      <button
        type="button"
        className="fi-kpi"
        aria-pressed={on}
        onClick={() => setSelected(key)}
        style={{
          textAlign: "left",
          cursor: "pointer",
          font: "inherit",
          borderColor: on ? color : undefined,
          boxShadow: on ? `inset 0 0 0 1.5px ${color}` : undefined,
        }}
      >
        <div className="fi-kpi-label" style={{ display: "flex", alignItems: "center" }}>
          <span className="fi-dot" style={{ background: color }} />
          {name}
          {on && (
            <span className="fi-badge fi-badge-info" style={{ marginLeft: "auto" }}>
              강조 중
            </span>
          )}
        </div>
        <div className="fi-kpi-value">
          {value.toFixed(2)}
          <span className="fi-kpi-unit">% MAPE</span>
        </div>
        <div className="fi-kpi-delta fi-flat">테스트 구간 평균오차</div>
      </button>
    );
  };

  return (
    <>
      <div className="fi-page-intro">
        <h1 className="fi-page-h">예측 상세</h1>
        <p className="fi-page-d">트랙별 기여와 시나리오·신뢰구간을 분해해서 봅니다</p>
      </div>

      <section className="fi-card" style={{ marginBottom: "var(--space-4)" }} aria-label="가중치 조정">
        <WeightControls
          weights={weights}
          asymmetric={asym}
          onWeights={setWeights}
          onAsymmetric={setAsym}
          idPrefix="f"
        />
      </section>

      <section className="fi-card" aria-label="트랙별 예측 차트">
        <div className="fi-card-head">
          <div className="fi-card-title">트랙별 예측 vs 실측</div>
        </div>
        <LineChart
          label="트랙 A·B·C와 앙상블 예측을 실측과 비교한 차트"
          width={760}
          height={300}
          xCount={N}
          xLabels={xLabels}
          vlines={[{ xi: model.trainEnd, label: "← 학습 | 테스트 →" }]}
          series={chartSeries}
        />
        <div className="fi-legend">
          <span className="fi-legend-item">
            <span className="fi-legend-sw" style={{ background: "var(--color-gray-900)" }} />
            실측
          </span>
          <span className="fi-legend-item">
            <span className="fi-legend-sw" style={{ background: "var(--color-primary-600)" }} />
            앙상블
          </span>
          <span className="fi-legend-item">
            <span className="fi-legend-dash" style={{ borderColor: "var(--color-track-a)" }} />
            트랙 A (원가)
          </span>
          <span className="fi-legend-item">
            <span className="fi-legend-dash" style={{ borderColor: "var(--color-track-b)" }} />
            트랙 B (선행)
          </span>
          <span className="fi-legend-item">
            <span className="fi-legend-dash" style={{ borderColor: "var(--color-track-c)" }} />
            트랙 C (관성)
          </span>
        </div>
      </section>

      <div className="fi-row-flex" style={{ marginTop: "var(--space-4)" }}>
        <div className="fi-sub-h" style={{ margin: 0 }}>
          트랙별 정확도 (테스트 구간 MAPE)
        </div>
        <span className="fi-hint">카드를 클릭하면 해당 선을 그래프에서 강조합니다</span>
      </div>
      <div className="fi-grid fi-g4">
        {trackKpi("ensemble", "앙상블", "var(--color-primary-600)", mape.ensemble)}
        {trackKpi("a", "트랙 A · 원가", "var(--color-track-a)", mape.trackA)}
        {trackKpi("b", "트랙 B · 선행", "var(--color-track-b)", mape.trackB)}
        {trackKpi("c", "트랙 C · 관성", "var(--color-track-c)", mape.trackC)}
      </div>

      <div className="fi-alert fi-alert-info" style={{ marginTop: "var(--space-4)" }}>
        <Icon name="info" />
        <div>
          <div className="fi-alert-title">읽는 법</div>
          세로 점선 왼쪽이 <strong>학습 구간</strong>, 오른쪽이 모델이 보지 않은{" "}
          <strong>테스트 구간</strong>입니다. 수치는 테스트 구간의 트랙별 MAPE(평균절대백분율오차)로,
          낮을수록 정확합니다. 가까운 시점은 트랙 A(원가), 변동 구간은 트랙 B, 평탄 구간은 트랙 C가
          유리하며, 앙상블은 이를 가중 결합합니다.
        </div>
      </div>

      {/* ── 장기예측 (h+6~+18, 참고용) ── */}
      <section className="fi-card" style={{ marginTop: "var(--space-4)" }} aria-label="장기 예측">
        <div className="fi-card-head">
          <div>
            <div className="fi-card-eyebrow">장기 예측 (h+6 ~ +18)</div>
            <div className="fi-card-title">선물커브 외삽 0.6 + CAGR 추세 0.4</div>
          </div>
          <span className="fi-badge fi-badge-warning">참고용</span>
        </div>
        <div className="fi-table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">시점</th>
                <th scope="col" className="fi-r">예측</th>
                <th scope="col" className="fi-r">선물커브</th>
                <th scope="col" className="fi-r">CAGR</th>
              </tr>
            </thead>
            <tbody>
              {longTerm.map((r) => (
                <tr key={r.h}>
                  <td className="fi-mono">h +{r.h}</td>
                  <td className="fi-r" style={{ fontWeight: "var(--font-semibold)" }}>{r.value.toFixed(1)}</td>
                  <td className="fi-r fi-td-muted">{r.futures.toFixed(1)}</td>
                  <td className="fi-r fi-td-muted">{r.cagr.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="fi-hint" style={{ marginTop: "var(--space-2)" }}>
          6개월 이후는 선물 신호가 약해져 정확도가 낮습니다(MAPE 4~12% 목표). 의사결정은 h+5 이내를 권장합니다.
        </p>
      </section>
    </>
  );
}
