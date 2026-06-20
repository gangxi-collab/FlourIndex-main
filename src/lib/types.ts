// 보편 언어 (헌법 제2조) — 기획·코드·DB가 동일 용어를 사용한다.

/** 모델 입력이 되는 월별 시계열 묶음 */
export interface SeriesData {
  /** "YY.MM" 라벨 (예: "24.12") */
  months: string[];
  /** 밀가루 물가지수 (2020=100) — 예측 타깃 */
  flourIndex: number[];
  /** 원맥 CNF 도입단가 (USD/톤) */
  wheatImportCnf: number[];
  /** 원/달러 환율 (월평균) */
  fxKrwUsd: number[];
  /** 국제 소맥가격 (USD/톤, ECOS 국제상품가격) — 트랙 B 선행지표. 미적재 시 undefined */
  wheatIntl?: number[];
  /** 국제유가 두바이 (USD/배럴, ECOS) — VECM·Driver. 미적재 시 undefined */
  oil?: number[];
}

/** 트랙 가중치 (0~100 정수, 합 100 권장) */
export interface Weights {
  trackA: number;
  trackB: number;
  trackC: number;
}

/** 시나리오 예측 한 행 (h 시점별 하방·기준·상방) */
export interface ForecastRow {
  h: number;
  base: number;
  bull: number;
  bear: number;
}

/** 트랙별 평균절대백분율오차(MAPE, %) */
export interface TrackMape {
  ensemble: number;
  trackA: number;
  trackB: number;
  trackC: number;
}

/** 백테스트 벤치마크 비교 한 행 */
export interface BenchmarkRow {
  name: string;
  desc: string;
  mape: number;
  /** 본 모델(앙상블) 행 여부 */
  isSelf?: boolean;
}

/** 시점(horizon)별 워크포워드 MAPE — G2 게이트 근거 */
export interface HorizonMape {
  h: number;
  mape: number;
  /** 방법론 정확도 목표 임계 (%) */
  threshold: number;
  pass: boolean;
}

/** 5게이트 검증 한 항목 (G1~G5) */
export interface GateResult {
  id: "G1" | "G2" | "G3" | "G4" | "G5";
  name: string;
  detail: string;
  pass: boolean;
}

/** 통합 판정기(Reconciler) 4-Mode */
export type ReconcileMode = "AGREE" | "NEAR" | "DIVERGE" | "CONFLICT";
export interface Reconcile {
  /** 두 트랙 차이를 변동성으로 나눈 표준화 거리 */
  z: number;
  mode: ReconcileMode;
  /** 채택 방식 — blend(가중결합) 또는 trackA(확정원가 우선) */
  adopted: "blend" | "trackA";
  note: string;
}

/** DriftMonitor 한 행 — 예측 vs 실제 PPI */
export interface DriftRow {
  month: string;
  predicted: number;
  actual: number;
  /** 오차율 (%) = (예측-실제)/실제 × 100 */
  errPct: number;
  /** 임계 초과 여부 */
  breach: boolean;
}

/** 장기 예측 한 행 (h+6~+18, 참고용) */
export interface LongTermRow {
  h: number;
  value: number;
  /** 선물커브 외삽 성분 */
  futures: number;
  /** CAGR 추세 연장 성분 */
  cagr: number;
}

/** 백테스트 종합 판정 결과 */
export interface BacktestResult {
  ensembleMape: number;
  bestBenchmark: number;
  bestBenchmarkName: string;
  beat: boolean;
  /** G4: 하락국면 MAPE / 상승국면 MAPE (목표 < 1.6) */
  asymmetryRatio: number;
  rows: BenchmarkRow[];
  /** 시점별 워크포워드 MAPE (h=1·3·5) */
  horizonMape: HorizonMape[];
  /** 5게이트 검증 결과 (G1~G5) */
  gates: GateResult[];
  /** 모든 게이트 통과 여부 (실패 시 Random Walk fallback 권고) */
  gatesPass: boolean;
  /** DriftMonitor — 최근 예측 vs 실제 */
  drift: DriftRow[];
}

/** 주요 동인(Driver) 기여도 */
export interface DriverRow {
  name: string;
  pct: number;
  track: "a" | "b" | "c";
}

/** 급변동 플래그 — 입력 지표의 임계 초과 */
export interface VolatilityFlag {
  /** 지표명 (원맥 CNF · 원/달러 환율 · 원가(CNF×환율)) */
  name: string;
  /** 전월 대비 변화율 (%) */
  changePct: number;
  /** 심각도 — warning(주의) · danger(경보) */
  severity: "warning" | "danger";
  /** 해석 문구 */
  note: string;
}

/** 데이터 수집 소스 상태 */
export interface SourceStatus {
  id: string;
  name: string;
  kind: "ext" | "int";
  src: string;
  auto: boolean;
  status: "ok" | "warn" | "excel" | "err";
  rows: number;
  last: string;
  role: string;
}

/** 세션에 담기는 로그인 사용자 정보 */
export interface SessionUser {
  id: string;
  email: string;
  name: string;
}
