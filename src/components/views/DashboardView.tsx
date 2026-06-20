// 대시보드 — 예측 현황(서버 컴포넌트, 기본 가중치로 산출). 헌법 제15조: 메인 화면.
import { buildModel, DEFAULT_WEIGHTS, computeDrivers, detectFlags } from "@/lib/forecast";
import { baseMonthLabel } from "@/lib/series";
import { horizonLabel } from "@/lib/sources";
import { LineChart, type ChartPoint } from "@/components/charts/LineChart";
import { Icon } from "@/components/ui/Icon";
import { AiAnalysisCard } from "@/components/views/AiAnalysisCard";
import type { SeriesData, SourceStatus } from "@/lib/types";
const TRACK_COLOR: Record<string, string> = {
  a: "var(--color-track-a)",
  b: "var(--color-track-b)",
  c: "var(--color-track-c)",
};

// 주요 동인·급변동 플래그 산출은 도메인 계층(forecast.ts: computeDrivers·detectFlags)로 이동 (헌법 제3조).

export function DashboardView({
  series,
  sources,
  midasFx = 0,
  midasAsOf = null,
}: {
  series: SeriesData;
  sources: SourceStatus[];
  /** 경량 MIDAS: 일별환율 당월 변화율(월간 미반영분). 0이면 월간만 사용 */
  midasFx?: number;
  /** MIDAS 일별환율 최신 일자 (표시용) */
  midasAsOf?: string | null;
}) {
  const model = buildModel(series);
  const fut = model.forecastFuture(DEFAULT_WEIGHTS, true, midasFx);
  const N = series.flourIndex.length;
  const cur = series.flourIndex[N - 1];
  const next = fut.find((f) => f.h === 1)?.base ?? cur;
  const n3 = fut.find((f) => f.h === 3)?.base ?? cur;
  const d1 = ((next - cur) / cur) * 100;
  const d3 = ((n3 - cur) / cur) * 100;

  // 데이터 신선도 — 실제 소스 상태(DB), 페이지에서 병렬 조회해 전달
  const totalSrc = sources.length;
  const okN = sources.filter((s) => s.status === "ok").length;

  // 주요 동인 — 실데이터 기반
  const drivers = computeDrivers(series, DEFAULT_WEIGHTS);

  // 급변동 플래그 — 원맥 CNF·환율·원가 다종 탐지(실데이터)
  const flags = detectFlags(series);

  // 통합 판정기(Reconciler) — 트랙 A vs B 괴리 모드
  const rec = model.reconcile(DEFAULT_WEIGHTS, true);
  const RECON_BADGE: Record<string, string> = {
    AGREE: "fi-badge-success",
    NEAR: "fi-badge-info",
    DIVERGE: "fi-badge-warning",
    CONFLICT: "fi-badge-danger",
  };

  const dcls = (v: number) => (v > 0.1 ? "fi-up" : v < -0.1 ? "fi-down" : "fi-flat");
  const darr = (v: number) => (v > 0.1 ? "▲" : v < -0.1 ? "▼" : "–");

  // 차트 데이터: 최근 12개월 실측 + 향후 5개월 시나리오
  const histStart = N - 12;
  const actual: ChartPoint[] = [];
  for (let i = histStart; i < N; i++) actual.push({ xi: i - histStart, y: series.flourIndex[i] });
  const baseLine: ChartPoint[] = [{ xi: 11, y: cur }];
  const bullLine: ChartPoint[] = [{ xi: 11, y: cur }];
  const bearLine: ChartPoint[] = [{ xi: 11, y: cur }];
  const band: ChartPoint[] = [{ xi: 11, y: cur, y2: cur }];
  fut
    .filter((f) => f.h >= 1)
    .forEach((f) => {
      const xi = 11 + f.h;
      baseLine.push({ xi, y: f.base });
      bullLine.push({ xi, y: f.bull });
      bearLine.push({ xi, y: f.bear });
      band.push({ xi, y: f.bull, y2: f.bear });
    });
  const xLabels: (string | null)[] = [];
  for (let i = 0; i < 12; i++) xLabels.push(series.months[histStart + i]);
  for (let h = 1; h <= 5; h++) xLabels.push(`+${h}`);

  return (
    <>
      <div className="fi-page-intro">
        <h1 className="fi-page-h">예측 현황</h1>
        <p className="fi-page-d">
          기준월 {baseMonthLabel(series.months)} · 앙상블 (A {DEFAULT_WEIGHTS.trackA}% / B {DEFAULT_WEIGHTS.trackB}% / C{" "}
          {DEFAULT_WEIGHTS.trackC}%) · 비대칭 ON · horizon별 가중
        </p>
        <div style={{ marginTop: "var(--space-2)", display: "flex", alignItems: "center", gap: "var(--space-2)", flexWrap: "wrap" }}>
          <span className={`fi-badge ${RECON_BADGE[rec.mode]}`}>통합판정 {rec.mode}</span>
          <span className="fi-hint">z={rec.z} · {rec.note}</span>
          {midasAsOf && (
            <span className="fi-badge fi-badge-info">
              MIDAS 일별환율 반영 {midasFx >= 0 ? "+" : ""}
              {(midasFx * 100).toFixed(1)}% ({midasAsOf})
            </span>
          )}
        </div>
      </div>

      <div className="fi-grid fi-g4" style={{ marginBottom: "var(--space-4)" }}>
        <div className="fi-kpi">
          <div className="fi-kpi-label">현재 밀가루지수</div>
          <div className="fi-kpi-value">{cur.toFixed(1)}</div>
          <div className="fi-kpi-delta fi-flat">2020 = 100 기준</div>
        </div>
        <div className="fi-kpi">
          <div className="fi-kpi-label">익월 예측 (h+1)</div>
          <div className="fi-kpi-value">{next.toFixed(1)}</div>
          <div className={`fi-kpi-delta ${dcls(d1)}`}>
            {darr(d1)} {Math.abs(d1).toFixed(2)}% vs 현재
          </div>
        </div>
        <div className="fi-kpi">
          <div className="fi-kpi-label">3개월 예측 (h+3)</div>
          <div className="fi-kpi-value">{n3.toFixed(1)}</div>
          <div className={`fi-kpi-delta ${dcls(d3)}`}>
            {darr(d3)} {Math.abs(d3).toFixed(2)}% vs 현재
          </div>
        </div>
        <div className="fi-kpi">
          <div className="fi-kpi-label">데이터 신선도</div>
          <div className="fi-kpi-value">
            {okN}
            <span className="fi-kpi-unit">/{totalSrc} 정상</span>
          </div>
          <div className="fi-kpi-delta fi-flat">{totalSrc - okN}건 점검·수동</div>
        </div>
      </div>

      <div className="fi-grid fi-g-2-1">
        <section className="fi-card" aria-label="예측 경로 차트">
          <div className="fi-card-head">
            <div>
              <div className="fi-card-eyebrow">예측 경로</div>
              <div className="fi-card-title">밀가루지수 · 최근 12개월 + 향후 5개월</div>
            </div>
            <span className="fi-badge fi-badge-info">3 시나리오 · 95% CI</span>
          </div>
          <LineChart
            label="밀가루지수 최근 12개월 실측과 향후 5개월 기준·상방·하방 시나리오 경로"
            width={760}
            height={280}
            xCount={17}
            xLabels={xLabels}
            vlines={[{ xi: 11, label: "현재" }]}
            series={[
              { data: band, fill: "var(--color-info-light)" },
              { data: bullLine, color: "var(--color-danger)", dash: "4 3", width: 1.5 },
              { data: bearLine, color: "var(--color-track-b)", dash: "4 3", width: 1.5 },
              { data: actual, color: "var(--color-gray-900)", width: 2 },
              { data: baseLine, color: "var(--color-primary-600)", width: 2.5, dots: true },
            ]}
          />
          <div className="fi-legend">
            <span className="fi-legend-item">
              <span className="fi-legend-sw" style={{ background: "var(--color-gray-900)" }} />
              실측
            </span>
            <span className="fi-legend-item">
              <span className="fi-legend-sw" style={{ background: "var(--color-primary-600)" }} />
              기준(Base)
            </span>
            <span className="fi-legend-item">
              <span className="fi-legend-dash" style={{ borderColor: "var(--color-danger)" }} />
              상방(Bull)
            </span>
            <span className="fi-legend-item">
              <span className="fi-legend-dash" style={{ borderColor: "var(--color-track-b)" }} />
              하방(Bear)
            </span>
            <span className="fi-legend-item">
              <span className="fi-legend-sw" style={{ background: "var(--color-info-light)" }} />
              95% 신뢰구간(Conformal)
            </span>
          </div>
        </section>

        <section className="fi-card" aria-label="주요 동인">
          <div className="fi-card-eyebrow">주요 동인 (Driver)</div>
          <div className="fi-card-title" style={{ marginBottom: "var(--space-3)" }}>
            이번 예측을 만든 요인
          </div>
          {drivers.map((d) => (
            <div key={d.name} style={{ marginBottom: "var(--space-2-5)" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  fontSize: "var(--text-sm)",
                  marginBottom: "var(--space-1)",
                }}
              >
                <span>{d.name}</span>
                <span className="fi-tabular" style={{ fontWeight: "var(--font-semibold)" }}>
                  {d.pct}%
                </span>
              </div>
              <div className="fi-progress">
                <div
                  className="fi-progress-bar"
                  style={{ width: `${d.pct}%`, background: TRACK_COLOR[d.track] }}
                />
              </div>
            </div>
          ))}
          {flags.length > 0 ? (
            <div style={{ marginTop: "var(--space-4)" }}>
              <div className="fi-card-eyebrow" style={{ marginBottom: "var(--space-2)" }}>
                급변동 플래그 {flags.length}건
              </div>
              {flags.map((fl) => (
                <div
                  key={fl.name}
                  className={`fi-alert ${fl.severity === "danger" ? "fi-alert-danger" : "fi-alert-warning"}`}
                  role="alert"
                  style={{ marginBottom: "var(--space-2)" }}
                >
                  <Icon name="warn" />
                  <div>
                    <div className="fi-alert-title">{fl.name}</div>
                    {fl.note} — 3~4개월 후 출고가 영향. h+3 모니터링 권장.
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="fi-alert fi-alert-info" role="status" style={{ marginTop: "var(--space-4)" }}>
              <Icon name="info" />
              <div>
                <div className="fi-alert-title">입력 지표 안정</div>
                원맥 CNF·환율·원가 모두 전월 대비 임계 미만 — 급변동 플래그 0건.
              </div>
            </div>
          )}
        </section>
      </div>

      <section className="fi-card" style={{ marginTop: "var(--space-4)" }} aria-label="시나리오 예측표">
        <div className="fi-card-head">
          <div className="fi-card-title">시나리오 예측표</div>
          <span className="fi-badge fi-badge-neutral">단위: 지수(2020=100)</span>
        </div>
        <div className="fi-table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">구간</th>
                <th scope="col">설명</th>
                <th scope="col" className="fi-r">
                  하방(Bear)
                </th>
                <th scope="col" className="fi-r">
                  기준(Base)
                </th>
                <th scope="col" className="fi-r">
                  상방(Bull)
                </th>
              </tr>
            </thead>
            <tbody>
              {fut.map((f) => (
                <tr key={f.h}>
                  <td className="fi-mono">{f.h <= 0 ? `h ${f.h}` : `h +${f.h}`}</td>
                  <td className="fi-td-muted">{horizonLabel(f.h)}</td>
                  <td className="fi-r">{f.bear.toFixed(1)}</td>
                  <td className="fi-r" style={{ fontWeight: "var(--font-semibold)" }}>
                    {f.base.toFixed(1)}
                  </td>
                  <td className="fi-r">{f.bull.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <AiAnalysisCard />
    </>
  );
}
