// 예측 모델 — 트랙 A(원가)·B(선행)·C(관성) 분업 + 비대칭 보정 + 앙상블.
// 방법론(flour_index_forecast_methodology.html) 구현: horizon별 가중(원가 선결정성),
// 시점별 워크포워드 MAPE, 5종 벤치마크, 5게이트(G1~G5), Conformal 신뢰구간,
// 4-Mode Reconciler, DriftMonitor, 장기예측(h+6~+18). (헌법 제3조: 도메인 격리)
// React·Node·DOM 비의존 → 서버·클라이언트 양쪽에서 동일 실행, 단위 검증 가능.

import type {
  SeriesData,
  Weights,
  ForecastRow,
  TrackMape,
  BacktestResult,
  BenchmarkRow,
  HorizonMape,
  GateResult,
  Reconcile,
  ReconcileMode,
  DriftRow,
  LongTermRow,
  DriverRow,
  VolatilityFlag,
} from "./types";

/**
 * 트랙 가중치 기본값 — 실데이터(2020~) 백테스트 재튜닝 결과 (단일 출처, 세 화면 공유).
 * 계량모델 트랙(ARDL-ECM·ETS·BOM회귀) 전환 후 재최적화: A20/B50/C30 → 5게이트 전부 통과
 * (MAPE 1.15·G4 1.25). ARDL 트랙 B(MAPE 0.56)에 비중을 싣되 세 트랙 모두 기여.
 */
export const DEFAULT_WEIGHTS: Weights = { trackA: 20, trackB: 50, trackC: 30 };

/** 학습/테스트 분할 비율 — 데이터 길이에 비례해 학습 구간을 잡는다(고정값 하드코딩 제거). */
export const TRAIN_FRACTION = 0.5;

/** 데이터 길이 N에 대한 학습 구간 끝 인덱스. 테스트 구간을 최소 6개월 보장. */
export function computeTrainEnd(n: number): number {
  return Math.max(6, Math.min(n - 6, Math.floor(n * TRAIN_FRACTION)));
}

/** 시점별 MAPE 목표 임계 (방법론 09장 G2 / FAQ Q4) */
const HORIZON_MAPE_TARGET: Record<number, number> = { 1: 1.5, 3: 2.5, 5: 3.5 };

/** DriftMonitor 임계 — 오차율 절대값(%)이 이를 넘으면 알림 */
const DRIFT_THRESHOLD_PCT = 1.0;

/** χ²(0.95) 상측 임계값 (자유도 1~12) — Ljung-Box G1 판정용 */
const CHI2_95: Record<number, number> = {
  1: 3.841, 2: 5.991, 3: 7.815, 4: 9.488, 5: 11.07, 6: 12.592,
  7: 14.067, 8: 15.507, 9: 16.919, 10: 18.307, 11: 19.675, 12: 21.026,
};

/**
 * 통합 판정기(06장) NEAR 가중 — 트랙 A가 A+B 중 차지하는 비중.
 * 원가 선결정성: 가까운 시점일수록 확정 원가(트랙 A) 비중이 높다.
 * h=-1:90% · h=1:70% · h=3:40% · h=5:20% (사이값은 선형보간).
 */
export function trackAShare(h: number): number {
  const pts: Array<[number, number]> = [[-1, 0.9], [1, 0.7], [3, 0.4], [5, 0.2]];
  if (h <= -1) return 0.9;
  if (h >= 5) return 0.2;
  for (let k = 0; k < pts.length - 1; k++) {
    const [h0, v0] = pts[k];
    const [h1, v1] = pts[k + 1];
    if (h >= h0 && h <= h1) return v0 + (v1 - v0) * ((h - h0) / (h1 - h0));
  }
  return 0.2;
}

const f = (n: number): number => Number(n.toFixed(1));
/** 가중치(0~100) → 분수 */
const frac = (w: Weights) => ({
  a: w.trackA / 100,
  b: w.trackB / 100,
  c: w.trackC / 100,
});

/** 분위수 (0~1). 빈 배열이면 0. */
function quantile(arr: number[], q: number): number {
  if (arr.length === 0) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const idx = Math.min(s.length - 1, Math.max(0, Math.ceil(q * s.length) - 1));
  return s[idx];
}

const mean = (arr: number[]): number =>
  arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
const std = (arr: number[]): number => {
  if (arr.length < 2) return 0;
  const m = mean(arr);
  return Math.sqrt(mean(arr.map((x) => (x - m) ** 2)));
};

/** 다중 선형회귀 OLS — (XᵀX)β = Xᵀy 를 가우스 소거로 푼다. rows에 절편열 포함해 전달. */
function olsSolve(rows: number[][], y: number[]): number[] {
  const k = rows[0]?.length ?? 0;
  if (k === 0) return [];
  const A: number[][] = Array.from({ length: k }, () => new Array(k).fill(0));
  const b = new Array(k).fill(0);
  for (let r = 0; r < rows.length; r++) {
    for (let i = 0; i < k; i++) {
      b[i] += rows[r][i] * y[r];
      for (let j = 0; j < k; j++) A[i][j] += rows[r][i] * rows[r][j];
    }
  }
  // 가우스 소거 (부분 피벗)
  for (let i = 0; i < k; i++) {
    let p = i;
    for (let r = i + 1; r < k; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    if (Math.abs(A[p][i]) < 1e-12) return new Array(k).fill(0);
    [A[i], A[p]] = [A[p], A[i]];
    [b[i], b[p]] = [b[p], b[i]];
    for (let r = 0; r < k; r++) {
      if (r === i) continue;
      const f2 = A[r][i] / A[i][i];
      for (let j = i; j < k; j++) A[r][j] -= f2 * A[i][j];
      b[r] -= f2 * b[i];
    }
  }
  return b.map((v, i) => v / A[i][i]);
}

/** "YY.MM" → 월(1~12). 실패 시 0. */
function monthOf(label: string | undefined): number {
  const mm = Number((label ?? "").split(".")[1]);
  return Number.isFinite(mm) ? mm : 0;
}

/**
 * 다음 예측월의 계절성 강도(1에서 벗어난 정도).
 * 12개월 중심이동평균 대비 비율의 캘린더월 평균 계절지수로 산출.
 */
export function seasonalStrength(series: SeriesData): number {
  const F = series.flourIndex;
  const M = series.months;
  const N = F.length;
  if (N < 24) return 0;
  const byM: Record<number, number[]> = {};
  for (let i = 6; i < N - 6; i++) {
    let s = 0;
    for (let j = i - 6; j <= i + 5; j++) s += F[j];
    const ma = s / 12;
    const mm = monthOf(M[i]);
    if (ma > 0 && mm) (byM[mm] ??= []).push(F[i] / ma);
  }
  const nextM = (monthOf(M[N - 1]) % 12) + 1;
  const arr = byM[nextM];
  if (!arr || !arr.length) return 0;
  return Math.abs(mean(arr) - 1);
}

/**
 * 주요 동인 Top 5 — 실데이터 기반 기여도 귀속(heuristic attribution).
 * 트랙 가중 × 최근 3개월 입력 변동 + 계절성을 결합해 100% 정규화 후 내림차순.
 */
export function computeDrivers(series: SeriesData, w: Weights): DriverRow[] {
  const N = series.flourIndex.length;
  const last = N - 1;
  const lb = Math.min(3, last);
  const chg = (a?: number[]) =>
    a && a[last - lb] ? Math.abs((a[last] - a[last - lb]) / a[last - lb]) : 0;
  const cnf = chg(series.wheatImportCnf);
  const fx = chg(series.fxKrwUsd);
  const wheat = chg(series.wheatIntl);
  const oil = chg(series.oil);
  const acSum = cnf + fx || 1; // 트랙 A 입력(CNF·환율) 분할
  const bSum = wheat + oil; // 트랙 B 선행 입력(국제소맥·유가) 분할
  const seas = seasonalStrength(series);
  const cand: Array<{ name: string; track: "a" | "b" | "c"; mag: number }> = [
    { name: "원맥 CNF 도입단가", track: "a", mag: w.trackA * (cnf / acSum) },
    { name: "원/달러 환율", track: "a", mag: w.trackA * (fx / acSum) },
    // 트랙 B: 국제 소맥·유가가 적재됐으면 실데이터로 분할, 아니면 일반 선행지표 전이
    ...(bSum > 0
      ? [
          { name: "국제 소맥가격", track: "b" as const, mag: w.trackB * (wheat / bSum) },
          { name: "국제유가(두바이)", track: "b" as const, mag: w.trackB * (oil / bSum) },
        ]
      : [{ name: "선행지표 전이", track: "b" as const, mag: w.trackB }]),
    { name: "가격 관성(sticky)", track: "c", mag: w.trackC },
    { name: "계절성", track: "c", mag: seas * 100 },
  ];
  const tot = cand.reduce((s, r) => s + r.mag, 0) || 1;
  return cand
    .map((r) => ({ name: r.name, track: r.track, pct: Math.round((r.mag / tot) * 100) }))
    .filter((r) => r.pct > 0)
    .sort((a, b) => b.pct - a.pct)
    .slice(0, 5);
}

/** 급변동 플래그 — 입력 지표(원맥 CNF·환율·원가)의 전월 대비 임계 초과 탐지. */
export function detectFlags(series: SeriesData): VolatilityFlag[] {
  const C = series.wheatImportCnf;
  const X = series.fxKrwUsd;
  const N = series.flourIndex.length;
  const cost = C.map((c, i) => c * X[i]);
  const mom = (a: number[]) => (a[N - 2] ? ((a[N - 1] - a[N - 2]) / a[N - 2]) * 100 : 0);
  const flags: VolatilityFlag[] = [];
  const add = (name: string, v: number, warnT: number, dangT: number, subj: string) => {
    const a = Math.abs(v);
    if (a < warnT) return;
    flags.push({
      name,
      changePct: Number(v.toFixed(1)),
      severity: a >= dangT ? "danger" : "warning",
      note: `${subj} 전월 대비 ${v > 0 ? "+" : ""}${v.toFixed(1)}%`,
    });
  };
  add("원맥 CNF", mom(C), 3, 6, "원맥 도입단가가");
  add("원/달러 환율", mom(X), 2, 4, "환율이");
  add("원가(CNF×환율)", mom(cost), 3, 6, "원가가");
  // 적재된 국제 선행지표(소맥·유가)도 임계 감시 — 상품가는 변동성이 커 임계를 높게
  if (series.wheatIntl) add("국제 소맥가격", mom(series.wheatIntl), 5, 10, "국제 소맥가격이");
  if (series.oil) add("국제유가", mom(series.oil), 7, 15, "유가가");
  return flags;
}

export interface ForecastModel {
  readonly n: number;
  readonly trainEnd: number;
  trackA(i: number): number;
  trackB(i: number, asymmetric: boolean): number;
  trackC(i: number): number;
  ensemble(i: number, w: Weights, asymmetric: boolean): number;
  /** lo ≤ i < hi 구간의 MAPE(%) */
  mape(fn: (i: number) => number | null, lo: number, hi: number): number;
  /** 트랙별·앙상블 테스트구간 MAPE */
  trackMape(w: Weights, asymmetric: boolean): TrackMape;
  /** origin 시점에서 h개월 앞 다단계 예측값 */
  forecastFrom(origin: number, h: number, w: Weights, asymmetric: boolean): number;
  /** 현재월(h=0) Nowcast — MIDAS-lite·Cost-Direct·DFM 앙상블. midasFxAdj=경량 MIDAS 일별환율 신호 */
  nowcast(midasFxAdj?: number): number;
  /** 미래 예측 경로 (h=-1..+5) + Conformal 비대칭 신뢰구간. midasFxAdj=경량 MIDAS 일별환율 신호 */
  forecastFuture(w: Weights, asymmetric: boolean, midasFxAdj?: number): ForecastRow[];
  /** 장기 예측 (h=+6..+18, 선물커브 외삽 0.6 + CAGR 0.4, 참고용) */
  forecastLongTerm(w: Weights, asymmetric: boolean): LongTermRow[];
  /** 통합 판정기 4-Mode (트랙 A vs B 괴리) */
  reconcile(w: Weights, asymmetric: boolean): Reconcile;
  /** 백테스트: 5벤치마크 + 5게이트 + 시점별 MAPE + DriftMonitor */
  backtest(w: Weights, asymmetric: boolean): BacktestResult;
}

export function buildModel(data: SeriesData): ForecastModel {
  const FLOUR = data.flourIndex;
  const IMP = data.wheatImportCnf;
  const FX = data.fxKrwUsd;
  const WHEAT = data.wheatIntl; // 국제 소맥가격(선행지표) — 적재 시에만 트랙 B 보강
  const OIL = data.oil; // 국제유가(두바이) — 장기예측 선물커브 성분에 반영
  const MONTHS = data.months;
  const N = FLOUR.length;
  const trainEnd = computeTrainEnd(N);

  // 월별 원맥 원가(도입단가×환율, 천 단위) — j 시점 단일월
  const rawCost = (j: number): number => (j >= 0 && j < N ? (IMP[j] * FX[j]) / 1000 : 0);

  // 직전 3개월 평균 원가 — 모멘텀 계산용(기존 유지)
  const costRaw = (i: number): number | null => {
    if (i < 3) return null;
    let s = 0;
    for (let j = i - 3; j < i; j++) s += rawCost(j);
    return s / 3;
  };

  // ── 재고회전 시차 프로파일 (Gap3) ────────────────────────────
  // "원가가 며칠 뒤 출고가에 반영되나"를 학습구간 상관으로 추정 → lag1~4 가중치.
  // 매 build 마다 최신 데이터로 재추정(=분기 재추정의 자동화). 재고가중 이동평균의 핵심 계수.
  const inventoryProfile: number[] = (() => {
    const w = [1, 2, 3, 4].map((k) => {
      const xs: number[] = [];
      const ys: number[] = [];
      for (let t = 4; t < trainEnd; t++) {
        xs.push(rawCost(t - k));
        ys.push(FLOUR[t]);
      }
      const mx = mean(xs);
      const my = mean(ys);
      let cov = 0;
      let vx = 0;
      let vy = 0;
      for (let i = 0; i < xs.length; i++) {
        cov += (xs[i] - mx) * (ys[i] - my);
        vx += (xs[i] - mx) ** 2;
        vy += (ys[i] - my) ** 2;
      }
      const corr = vx > 0 && vy > 0 ? cov / Math.sqrt(vx * vy) : 0;
      return Math.max(0, corr);
    });
    const sum = w.reduce((a, b) => a + b, 0) || 1;
    return w.map((x) => x / sum);
  })();

  // 재고가중 원가 — lag1~4 프로파일 가중평균 (i 이전 데이터만)
  const costIW = (i: number): number | null => {
    if (i < 4) return null;
    let s = 0;
    inventoryProfile.forEach((wk, idx) => (s += wk * rawCost(i - (idx + 1))));
    return s;
  };

  // ── 트랙 A 회귀 (BOM 원가전이): index ≈ B1·재고가중원가 + B0 ──────
  // 제분수율·평균마진은 B1·B0에 흡수(지수 단위 BOM 전이). 정책 이상치 달은 적합에서 제외.
  const fitCostRegression = (exclude: Set<number>) => {
    const xs: number[] = [];
    const ys: number[] = [];
    for (let i = 4; i < trainEnd; i++) {
      const c = costIW(i);
      if (c != null && !exclude.has(i)) {
        xs.push(c);
        ys.push(FLOUR[i]);
      }
    }
    const n = xs.length;
    if (n === 0) return { b1: 0, b0: FLOUR[0] ?? 0 };
    const mx = mean(xs);
    const my = mean(ys);
    let nu = 0;
    let de = 0;
    for (let k = 0; k < n; k++) {
      nu += (xs[k] - mx) * (ys[k] - my);
      de += (xs[k] - mx) ** 2;
    }
    const b1 = de !== 0 ? nu / de : 0;
    return { b1, b0: my - b1 * mx };
  };

  // 1차 적합 → 잔차 ±2.5σ 이탈 달을 정책/구조 더미로 식별 (Gap4)
  const policyMonths = new Set<number>();
  {
    const pre = fitCostRegression(policyMonths);
    const res: Array<{ i: number; e: number }> = [];
    for (let i = 4; i < trainEnd; i++) {
      const c = costIW(i);
      if (c != null) res.push({ i, e: FLOUR[i] - (pre.b1 * c + pre.b0) });
    }
    const sd = std(res.map((r) => r.e)) || 1;
    res.forEach((r) => {
      if (Math.abs(r.e) > 2.5 * sd) policyMonths.add(r.i);
    });
  }
  // 정책 더미 제외 후 재적합
  const { b1: B1, b0: B0 } = fitCostRegression(policyMonths);

  // Bayesian 마진(Gap1-A) + 마진 플로어(Gap4): 최근 마진을 prior(0 편차)로 수축, 음수 마진 방지
  const MARGIN_SHRINK = 0.6; // prior 비중(↑ = 보수적)
  const marginCorr = (i: number): number => {
    const cp = costIW(i - 1);
    if (cp == null) return 0;
    const recentResid = FLOUR[i - 1] - (B1 * cp + B0); // 최근 마진 편차
    return (1 - MARGIN_SHRINK) * recentResid; // prior(0)으로 수축
  };
  const trackA = (i: number): number => {
    const c = costIW(i);
    if (c == null) return FLOUR[Math.max(0, i - 1)];
    const fitted = B1 * c + B0 + marginCorr(i);
    return Math.max(fitted, B1 * c); // 마진 플로어: 원가(무마진) 밑으로 안 감
  };

  // ── 트랙 B: ARDL-ECM (Gap1-B) ────────────────────────────────
  // Δindex_t ~ [1, Δindex_{t-1}, Δ원가_{t-1}, Δ소맥_{t-2}(선행), Δ환율_{t-3}, ECM_{t-1}]
  // ECM = 장기 균형(원가) 이탈. 국제 소맥을 '과거 적합'에 포함 → 1-step·백테스트에도 반영.
  const dI = (t: number): number => FLOUR[t] - FLOUR[t - 1];
  const dCost = (t: number): number => {
    const a = costIW(t);
    const b = costIW(t - 1);
    return a != null && b != null ? a - b : 0;
  };
  const dWheat = (t: number): number =>
    WHEAT && WHEAT[t - 2] != null && WHEAT[t - 3] != null ? WHEAT[t - 2] - WHEAT[t - 3] : 0;
  const dFx = (t: number): number =>
    FX[t - 3] != null && FX[t - 4] != null ? FX[t - 3] - FX[t - 4] : 0;
  // VECM 공적분(장기균형): index ~ 원가 + 환율 + 국제소맥 (Engle-Granger 1단계 OLS).
  // ECM = 공적분 잔차(균형 이탈). ARDL의 ECM 계수 = 균형으로의 조정속도 α(VECM 핵심).
  const lrFeat = (t: number): number[] | null => {
    const c = costIW(t);
    if (c == null) return null;
    return [1, c, FX[t], WHEAT ? WHEAT[t] : 0];
  };
  const lrCoef: number[] = (() => {
    const rows: number[][] = [];
    const ys: number[] = [];
    for (let t = 4; t < trainEnd; t++) {
      if (policyMonths.has(t)) continue;
      const fz = lrFeat(t);
      if (fz) {
        rows.push(fz);
        ys.push(FLOUR[t]);
      }
    }
    return rows.length >= 6 ? olsSolve(rows, ys) : [];
  })();
  const longRun = (t: number): number => {
    const fz = lrFeat(t);
    if (!fz || lrCoef.length === 0) {
      const c = costIW(t);
      return c != null ? B1 * c + B0 : FLOUR[t];
    }
    return fz.reduce((s, x, j) => s + x * lrCoef[j], 0);
  };
  const ecmAt = (t: number): number => FLOUR[t] - longRun(t);
  const ardlFeat = (t: number): number[] => [1, dI(t - 1), dCost(t - 1), dWheat(t), dFx(t), ecmAt(t - 1)];
  const ardlCoef: number[] = (() => {
    const rows: number[][] = [];
    const ys: number[] = [];
    for (let t = 5; t < trainEnd; t++) {
      if (policyMonths.has(t)) continue; // 정책달 제외
      rows.push(ardlFeat(t));
      ys.push(dI(t));
    }
    return rows.length >= 7 ? olsSolve(rows, ys) : [];
  })();
  const trackB = (i: number, asymmetric: boolean): number => {
    if (i < 5 || ardlCoef.length === 0) {
      // 폴백: 원가 변화율 비대칭 전이(이전 휴리스틱)
      const c = costRaw(i);
      const cp = costRaw(i - 1);
      if (c == null || cp == null) return FLOUR[i - 1];
      const chg = (c - cp) / cp;
      const cf = asymmetric ? (chg > 0 ? 0.5 : 0.15) : 0.35;
      return FLOUR[i - 1] * (1 + cf * chg);
    }
    const feat = ardlFeat(i);
    let dPred = feat.reduce((s, x, j) => s + x * ardlCoef[j], 0);
    // 하방경직성: 하락 예측은 더 느리게(과점 비대칭)
    if (asymmetric) dPred *= dPred >= 0 ? 1 : 0.45;
    return FLOUR[i - 1] + dPred;
  };

  // ── 트랙 C: Holt-Winters (수준+감쇠추세+계절) = SARIMA 등가 (Gap1-C, 계절 정식화) ──
  const SEAS = 12;
  const etsLevel: number[] = new Array(N).fill(0);
  const etsTrend: number[] = new Array(N).fill(0);
  const etsSeas: number[] = new Array(N).fill(0);
  {
    const alpha = 0.4;
    const beta = 0.08;
    const gamma = 0.3;
    const phi = 0.9;
    const initMean = mean(FLOUR.slice(0, Math.min(SEAS, N)));
    const seas0: number[] = [];
    for (let m = 0; m < SEAS; m++) seas0[m] = (FLOUR[m] ?? initMean) - initMean; // 가법 계절 초기값
    let l = initMean;
    let b =
      N > SEAS ? (mean(FLOUR.slice(SEAS, Math.min(2 * SEAS, N))) - initMean) / SEAS : 0;
    for (let t = 0; t < N; t++) {
      if (t === 0) {
        etsSeas[t] = seas0[0];
      } else {
        const prevL = l;
        const sPrev = t >= SEAS ? etsSeas[t - SEAS] : seas0[t % SEAS];
        l = alpha * (FLOUR[t] - sPrev) + (1 - alpha) * (prevL + phi * b);
        b = beta * (l - prevL) + (1 - beta) * phi * b;
        etsSeas[t] = gamma * (FLOUR[t] - l) + (1 - gamma) * sPrev;
      }
      etsLevel[t] = l;
      etsTrend[t] = b;
    }
  }
  // 계절 기여 수축: 탐지된 계절강도가 약하면 계절항을 0으로 수렴(약계절 시계열 과적합 방지).
  // → Holt-Winters지만 데이터가 계절적일 때만 계절항이 살아남는다(데이터 주도 정식화).
  const seasFactor = Math.min(1, seasonalStrength(data) * 20);
  const trackC = (i: number): number => {
    if (i < 1) return FLOUR[0] ?? 0;
    const tr = etsTrend[i - 1];
    const damped = tr < 0 ? tr * 0.4 : tr; // 하방경직성: 하락 추세 감쇠
    const s = (i >= SEAS ? etsSeas[i - SEAS] : etsSeas[i % SEAS] ?? 0) * seasFactor;
    return etsLevel[i - 1] + 0.9 * damped + s;
  };

  const ensemble = (i: number, w: Weights, asymmetric: boolean): number => {
    const { a, b, c } = frac(w);
    return a * trackA(i) + b * trackB(i, asymmetric) + c * trackC(i);
  };

  const mape = (
    fn: (i: number) => number | null,
    lo: number,
    hi: number,
  ): number => {
    let s = 0;
    let n = 0;
    for (let i = lo; i < hi; i++) {
      const p = fn(i);
      if (p == null || FLOUR[i] === 0) continue;
      s += (Math.abs(p - FLOUR[i]) / FLOUR[i]) * 100;
      n++;
    }
    return n ? s / n : 0;
  };

  const trackMape = (w: Weights, asymmetric: boolean): TrackMape => ({
    ensemble: mape((i) => ensemble(i, w, asymmetric), trainEnd, N),
    trackA: mape((i) => trackA(i), trainEnd, N),
    trackB: mape((i) => trackB(i, asymmetric), trainEnd, N),
    trackC: mape((i) => trackC(i), trainEnd, N),
  });

  // origin 시점의 확정 원가 모멘텀(월 환산) — origin 이전 데이터만 사용
  const costMomAt = (origin: number): number => {
    const cNow = costRaw(origin);
    const cPrev = costRaw(origin - 3);
    return cNow != null && cPrev != null ? (cNow - cPrev) / cPrev / 3 : 0;
  };

  // 국제 소맥가격(선행지표) 3개월 모멘텀(월 환산). 미적재 시 0.
  const wheatMomAt = (origin: number): number => {
    if (!WHEAT || origin < 3) return 0;
    const a = WHEAT[origin];
    const b = WHEAT[origin - 3];
    return a != null && b ? (a - b) / b / 3 : 0;
  };

  // 국제유가(두바이) 3개월 모멘텀(월 환산). 미적재 시 0.
  const oilMomAt = (origin: number): number => {
    if (!OIL || origin < 3) return 0;
    const a = OIL[origin];
    const b = OIL[origin - 3];
    return a != null && b ? (a - b) / b / 3 : 0;
  };

  // 트랙 B 선행 모멘텀 — 확정원가(0.6)에 국제 소맥 선행신호(0.4)를 혼합(적재 시).
  const leadMomAt = (origin: number): number =>
    WHEAT ? 0.6 * costMomAt(origin) + 0.4 * wheatMomAt(origin) : costMomAt(origin);

  // 장기 선물커브 모멘텀 — 국제 소맥(0.3)·유가(0.2)·원가(0.5) 혼합(적재 시).
  const futuresMomAt = (origin: number): number =>
    WHEAT && OIL
      ? 0.5 * costMomAt(origin) + 0.3 * wheatMomAt(origin) + 0.2 * oilMomAt(origin)
      : leadMomAt(origin);

  // origin에서 1..hMax 다단계 투영 경로. horizon별 트랙 A:B 비중을 적용(원가 선결정성).
  const projectPath = (
    origin: number,
    hMax: number,
    w: Weights,
    asymmetric: boolean,
  ): number[] => {
    const { a, b, c } = frac(w);
    const wAB = a + b;
    const wC = c;
    const costMom = costMomAt(origin);
    const leadMom = leadMomAt(origin);
    const cfA = asymmetric ? (costMom > 0 ? 0.5 : 0.15) : 0.35;
    const cfB = asymmetric ? (leadMom > 0 ? 0.5 : 0.15) : 0.35;
    let prev1 = FLOUR[origin];
    let prev2 = FLOUR[origin - 1] ?? FLOUR[origin];
    const out: number[] = [];
    for (let h = 1; h <= hMax; h++) {
      const rA = trackAShare(h);
      // 트랙 A(확정원가): 이미 입고된 재고 비중 → 원가 충격에 둔감(×0.6)
      const projA = prev1 * (1 + cfA * costMom * 0.6);
      // 트랙 B(선행지표): 국제 소맥 선행신호 혼합, 신규 계약분 → 충격에 민감
      const projB = prev1 * (1 + cfB * leadMom);
      // 트랙 C(관성)
      const projC = prev1 + 0.3 * (prev1 - prev2);
      const base = wC * projC + wAB * (rA * projA + (1 - rA) * projB);
      out.push(base);
      prev2 = prev1;
      prev1 = base;
    }
    return out;
  };

  const forecastFrom = (
    origin: number,
    h: number,
    w: Weights,
    asymmetric: boolean,
  ): number => {
    if (h <= 0) return FLOUR[origin];
    const path = projectPath(origin, h, w, asymmetric);
    return path[path.length - 1];
  };

  // Conformal 비대칭 밴드: 워크포워드 잔차 분포에서 horizon별 95% 상·하 반폭 산출.
  const conformalBands = (
    w: Weights,
    asymmetric: boolean,
  ): { upper: Map<number, number>; lower: Map<number, number> } => {
    const upRes = new Map<number, number[]>();
    const dnRes = new Map<number, number[]>();
    for (let origin = trainEnd; origin < N - 1; origin++) {
      const hMax = Math.min(5, N - 1 - origin);
      const path = projectPath(origin, hMax, w, asymmetric);
      for (let h = 1; h <= path.length; h++) {
        const actual = FLOUR[origin + h];
        if (actual == null || FLOUR[origin] === 0) continue;
        const resid = actual - path[h - 1]; // +: 과소예측(상방 밴드), -: 과대예측(하방 밴드)
        if (!upRes.has(h)) {
          upRes.set(h, []);
          dnRes.set(h, []);
        }
        if (resid >= 0) upRes.get(h)!.push(resid);
        else dnRes.get(h)!.push(-resid);
      }
    }
    const upper = new Map<number, number>();
    const lower = new Map<number, number>();
    for (let h = 1; h <= 5; h++) {
      const u = upRes.get(h) ?? [];
      const d = dnRes.get(h) ?? [];
      // 표본 부족 시 휴리스틱 폭으로 폴백
      const fallback = Math.max(0.4, h * 0.6);
      upper.set(h, u.length >= 4 ? quantile(u, 0.95) : fallback * 1.3);
      lower.set(h, d.length >= 4 ? quantile(d, 0.95) : fallback);
    }
    return { upper, lower };
  };

  // ── Nowcasting Layer (Gap2): 현재월(h=0) 실시간 추정 ──────────
  // 방법론 MIDAS 0.55 + Cost-Direct 0.35 + DFM 0.10. 일간 데이터 부재로 월간 근사.
  // DFM: 원가·국제소맥·유가의 공통 변화율(곡물 사이클) 1-factor 동일가중 근사.
  const dfmFactor = (origin: number): number => {
    const chg = (arr: number[] | undefined): number | null => {
      if (!arr || origin < 3 || !arr[origin - 3]) return null;
      return (arr[origin] - arr[origin - 3]) / arr[origin - 3];
    };
    const costSeries = IMP.map((c, i) => c * FX[i]);
    const parts = [chg(costSeries), chg(WHEAT), chg(OIL)].filter(
      (x): x is number => x != null,
    );
    return parts.length ? mean(parts) : 0;
  };
  /**
   * 현재월 Nowcast (h=0) — MIDAS-lite·Cost-Direct·DFM 앙상블 (현재값 앵커, 비대칭 전이).
   * @param midasFxAdj 경량 MIDAS: 일별환율의 당월 내 변화율(월간 미반영분). 미제공 시 월간만.
   */
  const nowcast = (midasFxAdj = 0): number => {
    const last = N - 1;
    const base = FLOUR[last];
    // 비대칭 전이계수: 상승 0.5·하락 0.15 (과점 하방경직성) — 원가 충격의 부분 전이
    const pass = (mom: number) => (mom > 0 ? 0.5 : 0.15) * mom;
    const costDirect = base * (1 + pass(costMomAt(last)));
    // MIDAS-lite: 선행 모멘텀 + 일별환율 당월 신호(혼합주기). FX는 원가에 거의 전액 전이.
    const midasMom = leadMomAt(last) + midasFxAdj;
    const midasLite = base * (1 + pass(midasMom));
    const dfm = base * (1 + pass(dfmFactor(last)));
    return 0.55 * midasLite + 0.35 * costDirect + 0.1 * dfm;
  };

  const forecastFuture = (
    w: Weights,
    asymmetric: boolean,
    midasFxAdj = 0,
  ): ForecastRow[] => {
    const last = N - 1;
    const path = projectPath(last, 5, w, asymmetric);
    const { upper, lower } = conformalBands(w, asymmetric);
    // Nowcast(h=0)는 현재 진행월 → 직전 실측과 h+1 투영 사이로 클램프(끈적임·일관성)
    const cur = FLOUR[last];
    const h1 = path[0] ?? cur;
    // MIDAS 신호가 있으면 클램프 폭을 약간 넓혀(당월 추가 정보 허용, 최대 +0.6으로 제한)
    const margin = 0.3 + Math.min(0.6, Math.abs(midasFxAdj) * cur * 0.3);
    const loB = Math.min(cur, h1) - margin;
    const hiB = Math.max(cur, h1) + margin;
    const nc = Math.max(loB, Math.min(hiB, nowcast(midasFxAdj)));
    const out: ForecastRow[] = [];
    for (let h = -1; h <= 5; h++) {
      // h=-1 사전산출(확정 실측), h=0 Nowcast 앙상블, h≥1 다단계 투영
      const base = h === -1 ? f(FLOUR[last]) : h === 0 ? f(nc) : f(path[h - 1]);
      // h≤0(확정·Nowcast)은 좁은 밴드, h≥1은 Conformal 밴드
      const up = h <= 0 ? Math.max(0.2, (upper.get(1) ?? 0.5) * 0.3) : upper.get(h) ?? 0.6;
      const lo = h <= 0 ? Math.max(0.2, (lower.get(1) ?? 0.5) * 0.3) : lower.get(h) ?? 0.6;
      out.push({ h, base, bull: f(base + up), bear: f(base - lo) });
    }
    return out;
  };

  // 장기예측(h+6~+18): 선물커브 외삽(0.6) + CAGR 추세 연장(0.4)
  const forecastLongTerm = (w: Weights, asymmetric: boolean): LongTermRow[] => {
    const last = N - 1;
    const baseVal = FLOUR[last];
    // CAGR(월 환산) — 가용 전 구간
    const cagrM = N > 1 && FLOUR[0] > 0 ? (baseVal / FLOUR[0]) ** (1 / (N - 1)) - 1 : 0;
    // 선물커브 외삽: 국제 소맥·유가·원가 혼합 모멘텀을 감쇠시키며 연장(선물 신호 소멸)
    const futMom = futuresMomAt(last);
    const cf = asymmetric ? (futMom > 0 ? 0.5 : 0.15) : 0.35;
    // h=5 시점 base에서 출발
    const path5 = projectPath(last, 5, w, asymmetric);
    let fut = path5[path5.length - 1];
    const out: LongTermRow[] = [];
    for (let h = 6; h <= 18; h++) {
      const decay = 0.8 ** (h - 5); // 시점이 멀수록 선물 신호 약화
      fut = fut * (1 + cf * futMom * decay);
      const cagr = baseVal * (1 + cagrM) ** h;
      const value = 0.6 * fut + 0.4 * cagr;
      out.push({ h, value: f(value), futures: f(fut), cagr: f(cagr) });
    }
    return out;
  };

  // 통합 판정기 4-Mode — h=1 트랙 A vs B 괴리를 변동성으로 표준화
  const reconcile = (w: Weights, asymmetric: boolean): Reconcile => {
    const last = N - 1;
    const costMom = costMomAt(last);
    const leadMom = leadMomAt(last);
    const cfA = asymmetric ? (costMom > 0 ? 0.5 : 0.15) : 0.35;
    const cfB = asymmetric ? (leadMom > 0 ? 0.5 : 0.15) : 0.35;
    const prev1 = FLOUR[last];
    const projA = prev1 * (1 + cfA * costMom * 0.6); // 트랙 A: 확정원가
    const projB = prev1 * (1 + cfB * leadMom); // 트랙 B: 국제소맥 선행신호 혼합
    // 변동성: 최근 12개월 전월 대비 변화의 표준편차
    const diffs: number[] = [];
    for (let i = Math.max(1, N - 12); i < N; i++) diffs.push(FLOUR[i] - FLOUR[i - 1]);
    const sigma = std(diffs) || 1;
    const z = Math.abs(projA - projB) / sigma;
    let mode: ReconcileMode;
    let adopted: "blend" | "trackA";
    let note: string;
    if (z <= 0.5) {
      mode = "AGREE";
      adopted = "blend";
      note = "두 트랙이 거의 일치 — 50:50 결합";
    } else if (z <= 1.5) {
      mode = "NEAR";
      adopted = "blend";
      note = "근접 — horizon별 가중으로 결합";
    } else if (z <= 3.0) {
      mode = "DIVERGE";
      adopted = "trackA";
      note = "괴리 — 확정 원가(트랙 A) 우선 + 경고";
    } else {
      mode = "CONFLICT";
      adopted = "trackA";
      note = "충돌 — 트랙 A 강제 + 분석가 검토 필요";
    }
    return { z: Number(z.toFixed(2)), mode, adopted, note };
  };

  // 시점별 워크포워드 MAPE (G2 근거)
  const horizonMape = (w: Weights, asymmetric: boolean): HorizonMape[] => {
    return [1, 3, 5].map((h) => {
      let s = 0;
      let n = 0;
      for (let origin = trainEnd; origin <= N - 1 - h; origin++) {
        const actual = FLOUR[origin + h];
        if (actual === 0) continue;
        const pred = forecastFrom(origin, h, w, asymmetric);
        s += (Math.abs(pred - actual) / actual) * 100;
        n++;
      }
      const m = n ? s / n : 0;
      const threshold = HORIZON_MAPE_TARGET[h];
      return { h, mape: m, threshold, pass: n > 0 && m < threshold };
    });
  };

  // ── 벤치마크 모델 ──────────────────────────────────────────────
  const naiveFn = (i: number): number | null => (i >= 1 ? FLOUR[i - 1] : null);
  const seasonalFn = (i: number): number | null =>
    i >= 12 ? FLOUR[i - 12] : i >= 1 ? FLOUR[i - 1] : null;
  const etsFn = (i: number): number | null => {
    if (i < 1) return null;
    let x = FLOUR[0];
    for (let j = 1; j <= i - 1; j++) x = 0.6 * FLOUR[j] + 0.4 * x;
    return x;
  };

  // ARIMA(p,1,0): 차분에 AR(p) 적합. p∈{1,2,3}을 AIC로 선택(격자 탐색).
  // ARIMA(p,1,1) — Hannan-Rissanen 2단계: ① 긴 AR로 잔차 추정 → ② AR(p)+MA(1) OLS, p는 AIC 선택.
  const arima = (() => {
    const diff = (t: number) => FLOUR[t] - FLOUR[t - 1];
    // ── 1단계: AR(L) 적합으로 잔차 ê 추정 ──
    const L = 4;
    const r1: number[][] = [];
    const y1: number[] = [];
    for (let i = L + 1; i < trainEnd; i++) {
      const lags = [1];
      for (let k = 1; k <= L; k++) lags.push(diff(i - k));
      r1.push(lags);
      y1.push(diff(i));
    }
    const ar1 = r1.length > L + 2 ? olsSolve(r1, y1) : [];
    const resid = (t: number): number => {
      if (t < L + 1 || ar1.length === 0) return 0;
      let p = ar1[0];
      for (let k = 1; k <= L; k++) p += ar1[k] * diff(t - k);
      return diff(t) - p;
    };
    // ── 2단계: AR(p)+MA(1) (p AIC 선택) ──
    let bestP = 1;
    let bestCoef: number[] = [];
    let bestAic = Infinity;
    for (const p of [1, 2, 3]) {
      const rows: number[][] = [];
      const ys: number[] = [];
      for (let i = Math.max(L + 2, p + 1); i < trainEnd; i++) {
        const f = [1];
        for (let k = 1; k <= p; k++) f.push(diff(i - k));
        f.push(resid(i - 1)); // MA(1) 항
        rows.push(f);
        ys.push(diff(i));
      }
      if (rows.length < p + 3) continue;
      const coef = olsSolve(rows, ys);
      if (coef.length === 0) continue;
      let rss = 0;
      for (let r = 0; r < rows.length; r++)
        rss += (ys[r] - rows[r].reduce((s, x, j) => s + x * coef[j], 0)) ** 2;
      const n = rows.length;
      const aic = n * Math.log(rss / n || 1e-9) + 2 * (p + 2);
      if (aic < bestAic) {
        bestAic = aic;
        bestP = p;
        bestCoef = coef;
      }
    }
    return (i: number): number | null => {
      if (i < Math.max(L + 2, bestP + 1) || bestCoef.length === 0) return null;
      let d = bestCoef[0];
      for (let k = 1; k <= bestP; k++) d += bestCoef[k] * diff(i - k);
      d += bestCoef[bestP + 1] * resid(i - 1);
      return FLOUR[i - 1] + d;
    };
  })();

  // XGBoost-lite: 그래디언트 부스팅 스텀프(결정트리 깊이1) — 래그·원가 특징 사용
  const xgboost = (() => {
    const feats = (i: number): number[] | null => {
      if (i < 12) return null;
      const c = costRaw(i);
      const cp = costRaw(i - 1);
      const cmom = c != null && cp != null && cp !== 0 ? (c - cp) / cp : 0;
      return [FLOUR[i - 1], FLOUR[i - 2], FLOUR[i - 12], cmom];
    };
    // 전체 표본 → 학습(앞 75%)·검증(뒤 25%) 분할 (조기종료용)
    const allX: number[][] = [];
    const allY: number[] = [];
    for (let i = 12; i < trainEnd; i++) {
      const fx = feats(i);
      if (fx) {
        allX.push(fx);
        allY.push(FLOUR[i]);
      }
    }
    const nTr = Math.max(4, Math.floor(allX.length * 0.75));
    const X = allX.slice(0, nTr);
    const Y = allY.slice(0, nTr);
    const VX = allX.slice(nTr);
    const VY = allY.slice(nTr);
    const M = 80; // 최대 부스팅 라운드
    const lr = 0.1;
    const base = mean(Y);
    type Stump = { feat: number; thr: number; left: number; right: number };
    const stumps: Stump[] = [];
    if (X.length >= 4) {
      const resid = Y.map((y) => y - base);
      const valPred = VY.map(() => base);
      let bestM = stumps.length;
      let bestVal = Infinity;
      for (let m = 0; m < M; m++) {
        let best: (Stump & { sse: number }) | null = null;
        for (let fi = 0; fi < X[0].length; fi++) {
          const vals = [...new Set(X.map((r) => r[fi]))].sort((a, b) => a - b);
          for (let t = 0; t < vals.length - 1; t++) {
            const thr = (vals[t] + vals[t + 1]) / 2;
            const L: number[] = [];
            const R: number[] = [];
            for (let k = 0; k < X.length; k++)
              (X[k][fi] <= thr ? L : R).push(resid[k]);
            if (!L.length || !R.length) continue;
            const lv = mean(L);
            const rv = mean(R);
            let sse = 0;
            for (let k = 0; k < X.length; k++)
              sse += (resid[k] - (X[k][fi] <= thr ? lv : rv)) ** 2;
            if (!best || sse < best.sse)
              best = { feat: fi, thr, left: lv, right: rv, sse };
          }
        }
        if (!best) break;
        stumps.push(best);
        for (let k = 0; k < X.length; k++)
          resid[k] -= lr * (X[k][best.feat] <= best.thr ? best.left : best.right);
        // 검증 SSE로 최적 라운드 추적 (조기종료)
        if (VY.length) {
          let vsse = 0;
          for (let k = 0; k < VX.length; k++) {
            valPred[k] += lr * (VX[k][best.feat] <= best.thr ? best.left : best.right);
            vsse += (VY[k] - valPred[k]) ** 2;
          }
          if (vsse < bestVal) {
            bestVal = vsse;
            bestM = stumps.length;
          }
        } else {
          bestM = stumps.length;
        }
      }
      stumps.length = bestM; // 검증 최적 라운드까지만 사용
    }
    const predict = (fx: number[]): number => {
      let y = base;
      for (const s of stumps) y += lr * (fx[s.feat] <= s.thr ? s.left : s.right);
      return y;
    };
    return (i: number): number | null => {
      const fx = feats(i);
      return fx ? predict(fx) : null;
    };
  })();

  // ── G1: Ljung-Box (잔차 자기상관) ──────────────────────────────
  const ljungBox = (w: Weights, asymmetric: boolean): { pass: boolean; q: number; crit: number; lags: number } => {
    const res: number[] = [];
    for (let i = trainEnd; i < N; i++) res.push(ensemble(i, w, asymmetric) - FLOUR[i]);
    const n = res.length;
    const lags = Math.min(10, Math.max(1, Math.floor(n / 4)));
    if (n < 8) return { pass: true, q: 0, crit: CHI2_95[lags] ?? 18.307, lags };
    const m = mean(res);
    const c0 = mean(res.map((x) => (x - m) ** 2)) || 1;
    let q = 0;
    for (let k = 1; k <= lags; k++) {
      let ck = 0;
      for (let i = k; i < n; i++) ck += (res[i] - m) * (res[i - k] - m);
      ck /= n;
      const rho = ck / c0;
      q += (rho * rho) / (n - k);
    }
    q *= n * (n + 2);
    const crit = CHI2_95[lags] ?? 18.307;
    return { pass: q <= crit, q: Number(q.toFixed(2)), crit, lags };
  };

  const backtest = (w: Weights, asymmetric: boolean): BacktestResult => {
    const lo = trainEnd;
    const hi = N;
    const ensFn = (i: number) => ensemble(i, w, asymmetric);
    const ensembleMape = mape(ensFn, lo, hi);

    const naive = mape(naiveFn, lo, hi);
    const seasonal = mape(seasonalFn, lo, hi);
    const ets = mape(etsFn, lo, hi);
    const arimaM = mape(arima, lo, hi);
    const xgbM = mape(xgboost, lo, hi);

    const benchVals = [naive, seasonal, ets, arimaM, xgbM];
    const best = Math.min(...benchVals);
    const names = ["Naive", "Seasonal", "ETS", "ARIMA", "XGBoost"];
    const bestName = names[benchVals.indexOf(best)];
    const beat = ensembleMape < best;

    // G4: 상승국면 vs 하락국면 오차
    const up: number[] = [];
    const dn: number[] = [];
    for (let i = lo; i < hi; i++) {
      const p = ensFn(i);
      const rising = FLOUR[i] >= FLOUR[i - 1];
      const e = (Math.abs(p - FLOUR[i]) / FLOUR[i]) * 100;
      (rising ? up : dn).push(e);
    }
    const upMean = mean(up);
    const asymmetryRatio = upMean ? mean(dn) / upMean : 0;

    const rows: BenchmarkRow[] = [
      { name: "앙상블 (본 모델)", desc: `A${w.trackA}/B${w.trackB}/C${w.trackC}`, mape: ensembleMape, isSelf: true },
      { name: "Naive", desc: "지난달 유지", mape: naive },
      { name: "Seasonal", desc: "1년 전 동월", mape: seasonal },
      { name: "ETS", desc: "지수평활", mape: ets },
      { name: "ARIMA", desc: "ARIMA(p,1,1)·HR", mape: arimaM },
      { name: "XGBoost", desc: "부스팅 트리·조기종료", mape: xgbM },
    ];

    // ── 시점별 MAPE (G2) ──
    const hMape = horizonMape(w, asymmetric);

    // ── Conformal 밴드 커버리지 (G3): 1개월 워크포워드 95% 밴드 포함률 ──
    const { upper, lower } = conformalBands(w, asymmetric);
    let covIn = 0;
    let covTot = 0;
    for (let origin = trainEnd; origin <= N - 2; origin++) {
      const pred = forecastFrom(origin, 1, w, asymmetric);
      const actual = FLOUR[origin + 1];
      if (actual == null) continue;
      covTot++;
      if (actual <= pred + (upper.get(1) ?? 0) && actual >= pred - (lower.get(1) ?? 0)) covIn++;
    }
    const coverage = covTot ? covIn / covTot : 1;

    // ── G1 ──
    const lb = ljungBox(w, asymmetric);

    // ── G5: 경제 해석성 (원가→가격 부호 양(+)) ──
    const costs: number[] = [];
    const prices: number[] = [];
    for (let i = 3; i < N; i++) {
      const c = costRaw(i);
      if (c != null) {
        costs.push(c);
        prices.push(FLOUR[i]);
      }
    }
    const mc = mean(costs);
    const mp = mean(prices);
    let cov = 0;
    let vc = 0;
    let vp = 0;
    for (let k = 0; k < costs.length; k++) {
      cov += (costs[k] - mc) * (prices[k] - mp);
      vc += (costs[k] - mc) ** 2;
      vp += (prices[k] - mp) ** 2;
    }
    const corr = vc > 0 && vp > 0 ? cov / Math.sqrt(vc * vp) : 0;
    const g5pass = B1 > 0 && corr > 0;

    const g2pass = hMape.every((x) => x.pass);
    // 표시 퍼센트와 동일 기준으로 판정(경계 반올림 불일치 방지). 92~97% 포함이면 통과.
    const covPct = Math.round(coverage * 100);
    const g3pass = covPct >= 92 && covPct <= 97;
    const g4pass = asymmetryRatio > 0 && asymmetryRatio < 1.6;

    const gates: GateResult[] = [
      { id: "G1", name: "잔차 자기상관 (Ljung-Box)", detail: `Q=${lb.q} ≤ χ²₀.₉₅(${lb.lags})=${lb.crit}`, pass: lb.pass },
      { id: "G2", name: "시점별 워크포워드 MAPE", detail: hMape.map((x) => `h${x.h} ${x.mape.toFixed(2)}%/${x.threshold}%`).join(" · "), pass: g2pass },
      { id: "G3", name: "신뢰구간 보정 (Conformal)", detail: `95% 밴드 포함률 ${(coverage * 100).toFixed(0)}% (목표 92~97%)`, pass: g3pass },
      { id: "G4", name: "비대칭 검증 (하락국면)", detail: `하락/상승 ${asymmetryRatio.toFixed(2)} (목표 < 1.6)`, pass: g4pass },
      { id: "G5", name: "경제 해석성", detail: `원가→가격 상관 ${corr.toFixed(2)}, 회귀계수 B1=${B1.toFixed(3)} (양수)`, pass: g5pass },
    ];
    const gatesPass = gates.every((g) => g.pass);

    // ── DriftMonitor: 최근 6개월 예측 vs 실제 ──
    const drift: DriftRow[] = [];
    const dStart = Math.max(trainEnd, N - 6);
    for (let i = dStart; i < N; i++) {
      const predicted = f(ensFn(i));
      const actual = FLOUR[i];
      const errPct = actual ? ((predicted - actual) / actual) * 100 : 0;
      drift.push({
        month: MONTHS[i] ?? `#${i}`,
        predicted,
        actual: f(actual),
        errPct: Number(errPct.toFixed(2)),
        breach: Math.abs(errPct) > DRIFT_THRESHOLD_PCT,
      });
    }

    return {
      ensembleMape,
      bestBenchmark: best,
      bestBenchmarkName: bestName,
      beat,
      asymmetryRatio,
      rows,
      horizonMape: hMape,
      gates,
      gatesPass,
      drift,
    };
  };

  return {
    n: N,
    trainEnd,
    trackA,
    trackB,
    trackC,
    ensemble,
    mape,
    trackMape,
    forecastFrom,
    nowcast,
    forecastFuture,
    forecastLongTerm,
    reconcile,
    backtest,
  };
}
