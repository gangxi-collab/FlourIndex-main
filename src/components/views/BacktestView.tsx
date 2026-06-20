"use client";

import { useState } from "react";
import { buildModel, DEFAULT_WEIGHTS } from "@/lib/forecast";
import { LineChart, type ChartPoint } from "@/components/charts/LineChart";
import { WeightControls } from "@/components/ui/WeightControls";
import { Icon } from "@/components/ui/Icon";
import type { SeriesData, Weights } from "@/lib/types";

export function BacktestView({ series }: { series: SeriesData }) {
  const [weights, setWeights] = useState<Weights>(DEFAULT_WEIGHTS);
  const [asym, setAsym] = useState(true);

  const model = buildModel(series);
  const N = series.flourIndex.length;
  const result = model.backtest(weights, asym);
  const { beat, asymmetryRatio, gates, gatesPass, horizonMape, drift } = result;

  const actual: ChartPoint[] = series.flourIndex.map((y, i) => ({ xi: i, y }));
  const pred: ChartPoint[] = [];
  for (let i = 0; i < N; i++)
    pred.push({ xi: i, y: i >= 3 ? Number(model.ensemble(i, weights, asym).toFixed(1)) : null });
  const xLabels = series.months.map((m, i) => (i % 3 === 0 ? m : null));

  // 실데이터 범위·테스트 길이 (하드코딩 제거 — 데이터에서 산출)
  const yr = (m: string | undefined) => (m ? `20${m.slice(0, 2)}` : "");
  const rangeLabel =
    N > 0 ? `${yr(series.months[0])}–${yr(series.months[N - 1])}` : "전체 기간";
  const testMonths = N - model.trainEnd;

  return (
    <>
      <div className="fi-page-intro">
        <h1 className="fi-page-h">백테스트 · 검증</h1>
        <p className="fi-page-d">
          실측 {rangeLabel}로 모델을 돌려 벤치마크 대비 성능을 확인합니다
        </p>
      </div>

      <section className="fi-card" style={{ marginBottom: "var(--space-4)" }} aria-label="모델 설정">
        <WeightControls
          weights={weights}
          asymmetric={asym}
          onWeights={setWeights}
          onAsymmetric={setAsym}
          idPrefix="b"
        />
      </section>

      <div className="fi-grid fi-g4" style={{ marginBottom: "var(--space-4)" }}>
        <div className="fi-kpi">
          <div className="fi-kpi-label">앙상블 MAPE</div>
          <div className="fi-kpi-value">
            {result.ensembleMape.toFixed(2)}
            <span className="fi-kpi-unit">%</span>
          </div>
          <div className="fi-kpi-delta fi-flat">테스트 {testMonths}개월</div>
        </div>
        <div className="fi-kpi">
          <div className="fi-kpi-label">최우수 벤치마크</div>
          <div className="fi-kpi-value">
            {result.bestBenchmark.toFixed(2)}
            <span className="fi-kpi-unit">%</span>
          </div>
          <div className="fi-kpi-delta fi-flat">{result.bestBenchmarkName}</div>
        </div>
        <div className="fi-kpi">
          <div className="fi-kpi-label">판정</div>
          <div
            className="fi-kpi-value"
            style={{ color: beat ? "var(--color-success)" : "var(--color-danger)" }}
          >
            {beat ? "통과" : "미달"}
          </div>
          <div className="fi-kpi-delta fi-flat">
            {beat
              ? `${(result.bestBenchmark - result.ensembleMape).toFixed(2)}%p 우수`
              : `${(result.ensembleMape - result.bestBenchmark).toFixed(2)}%p 뒤짐`}
          </div>
        </div>
        <div className="fi-kpi">
          <div className="fi-kpi-label">G4 비대칭비율</div>
          <div
            className="fi-kpi-value"
            style={{ color: asymmetryRatio < 1.6 ? "var(--color-success)" : "var(--color-danger)" }}
          >
            {asymmetryRatio.toFixed(2)}
          </div>
          <div className="fi-kpi-delta fi-flat">하락/상승 (목표&lt;1.6)</div>
        </div>
      </div>

      <section className="fi-card" aria-label="예측 vs 실제 차트">
        <div className="fi-card-head">
          <div className="fi-card-title">예측 vs 실제</div>
          <span className="fi-badge fi-badge-neutral">2020=100</span>
        </div>
        <LineChart
          label="앙상블 예측과 실측 밀가루지수 비교 차트"
          width={760}
          height={280}
          xCount={N}
          xLabels={xLabels}
          vlines={[{ xi: model.trainEnd, label: "← 학습 | 테스트 →" }]}
          series={[
            { data: actual, color: "var(--color-gray-900)", width: 2 },
            { data: pred, color: "var(--color-primary-600)", dash: "5 4", width: 2 },
          ]}
        />
        <div className="fi-legend">
          <span className="fi-legend-item">
            <span className="fi-legend-sw" style={{ background: "var(--color-gray-900)" }} />
            실측
          </span>
          <span className="fi-legend-item">
            <span className="fi-legend-dash" style={{ borderColor: "var(--color-primary-600)" }} />
            앙상블 예측
          </span>
        </div>
        <p className="fi-hint" style={{ marginTop: "var(--space-2)" }}>
          세로 점선 왼쪽이 <strong>학습 구간</strong>, 오른쪽이 모델이 보지 않은{" "}
          <strong>테스트 구간</strong>입니다. 벤치마크 판정은 테스트 구간 성능으로만 매깁니다.
        </p>
      </section>

      <section className="fi-card" style={{ marginTop: "var(--space-4)" }} aria-label="벤치마크 게이트">
        <div className="fi-card-title" style={{ marginBottom: "var(--space-2-5)" }}>
          벤치마크 게이트{" "}
          <span className="fi-hint" style={{ fontWeight: "var(--font-normal)" }}>
            — 앙상블이 모두 이겨야 운영 투입
          </span>
        </div>
        <div className="fi-table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">모델</th>
                <th scope="col">설명</th>
                <th scope="col" className="fi-r">
                  MAPE
                </th>
                <th scope="col" className="fi-c">
                  판정
                </th>
              </tr>
            </thead>
            <tbody>
              {result.rows.map((r) => {
                const verdict = r.isSelf
                  ? beat
                    ? { cls: "fi-badge-success", text: "기준" }
                    : { cls: "fi-badge-danger", text: "기준" }
                  : result.ensembleMape < r.mape
                    ? { cls: "fi-badge-success", text: "우세" }
                    : { cls: "fi-badge-danger", text: "열세" };
                return (
                  <tr key={r.name}>
                    <td style={r.isSelf ? { fontWeight: "var(--font-bold)" } : undefined}>{r.name}</td>
                    <td className="fi-td-muted">{r.desc}</td>
                    <td className="fi-r" style={r.isSelf ? { fontWeight: "var(--font-bold)" } : undefined}>
                      {r.mape.toFixed(2)}%
                    </td>
                    <td className="fi-c">
                      <span className={`fi-badge ${verdict.cls}`}>{verdict.text}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div
          className={`fi-alert ${beat ? "fi-alert-success" : "fi-alert-warning"}`}
          role={beat ? undefined : "alert"}
          style={{ marginTop: "var(--space-3)" }}
        >
          <Icon name={beat ? "check" : "warn"} />
          <div>
            {beat ? (
              <>
                <div className="fi-alert-title">운영 투입 가능</div>
                현재 설정에서 모든 벤치마크를 이겼습니다.
              </>
            ) : (
              <>
                <div className="fi-alert-title">밀가루 가격의 강한 끈적임</div>
                Naive가 강력합니다. 트랙 C를 60~70%로 올려보세요 — 진짜 가치는 상승/하락
                전환점에서 드러납니다.
              </>
            )}
          </div>
        </div>
      </section>

      {/* ── 5게이트 검증 (G1~G5) ── */}
      <section className="fi-card" style={{ marginTop: "var(--space-4)" }} aria-label="5게이트 검증">
        <div className="fi-card-head">
          <div className="fi-card-title">5게이트 검증 (G1~G5)</div>
          <span className={`fi-badge ${gatesPass ? "fi-badge-success" : "fi-badge-warning"}`}>
            {gatesPass ? "전체 통과" : "일부 실패 → Random Walk fallback 권고"}
          </span>
        </div>
        <div className="fi-table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">게이트</th>
                <th scope="col">검증 항목</th>
                <th scope="col">측정</th>
                <th scope="col" className="fi-c">판정</th>
              </tr>
            </thead>
            <tbody>
              {gates.map((g) => (
                <tr key={g.id}>
                  <td className="fi-mono" style={{ fontWeight: "var(--font-bold)" }}>{g.id}</td>
                  <td>{g.name}</td>
                  <td className="fi-td-muted">{g.detail}</td>
                  <td className="fi-c">
                    <span className={`fi-badge ${g.pass ? "fi-badge-success" : "fi-badge-danger"}`}>
                      {g.pass ? "통과" : "실패"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* ── 시점별 워크포워드 MAPE (G2 근거) ── */}
      <section className="fi-card" style={{ marginTop: "var(--space-4)" }} aria-label="시점별 MAPE">
        <div className="fi-card-title" style={{ marginBottom: "var(--space-2-5)" }}>
          시점별 정확도 (워크포워드 MAPE)
        </div>
        <div className="fi-grid fi-g3">
          {horizonMape.map((h) => (
            <div className="fi-kpi" key={h.h}>
              <div className="fi-kpi-label">h+{h.h} 예측</div>
              <div
                className="fi-kpi-value"
                style={{ color: h.pass ? "var(--color-success)" : "var(--color-danger)" }}
              >
                {h.mape.toFixed(2)}
                <span className="fi-kpi-unit">%</span>
              </div>
              <div className="fi-kpi-delta fi-flat">목표 &lt; {h.threshold}%</div>
            </div>
          ))}
        </div>
      </section>

      {/* ── DriftMonitor — 예측 vs 실제 ── */}
      <section className="fi-card" style={{ marginTop: "var(--space-4)" }} aria-label="DriftMonitor">
        <div className="fi-card-head">
          <div className="fi-card-title">DriftMonitor · 예측 vs 실제 (최근)</div>
          <span className="fi-badge fi-badge-neutral">임계 ±1.0%</span>
        </div>
        <div className="fi-table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">월</th>
                <th scope="col" className="fi-r">예측</th>
                <th scope="col" className="fi-r">실제</th>
                <th scope="col" className="fi-r">오차율</th>
                <th scope="col" className="fi-c">상태</th>
              </tr>
            </thead>
            <tbody>
              {drift.map((d) => (
                <tr key={d.month}>
                  <td className="fi-mono">{d.month}</td>
                  <td className="fi-r">{d.predicted.toFixed(1)}</td>
                  <td className="fi-r">{d.actual.toFixed(1)}</td>
                  <td className="fi-r" style={{ color: d.breach ? "var(--color-danger)" : undefined }}>
                    {d.errPct > 0 ? "+" : ""}{d.errPct.toFixed(2)}%
                  </td>
                  <td className="fi-c">
                    <span className={`fi-badge ${d.breach ? "fi-badge-danger" : "fi-badge-success"}`}>
                      {d.breach ? "임계초과" : "정상"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="fi-hint" style={{ marginTop: "var(--space-2)" }}>
          예측이 실제 발표값과 임계(±1.0%)를 넘게 벌어지면 표시됩니다 — 연속 초과 시 가중치 재추정 신호.
        </p>
      </section>
    </>
  );
}
