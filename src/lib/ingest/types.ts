// 외부 데이터 연결 — 공통 모델 (보편 언어, 헌법 제2조).
// 출처가 ECOS든 KOSIS든 관세청이든 엑셀이든, 모든 데이터는 이 Observation 하나로 통일된다.
// 이 단일 모델 덕분에 검증·저장·예측 계층이 출처를 신경 쓰지 않는다 (설계서 §04).

/** 데이터 출처 식별자 */
export type IngestSource = "ECOS" | "KOSIS" | "CUSTOMS" | "EXCEL";

/** 모든 어댑터의 공통 출력 — 표준 시계열 한 점 */
export interface Observation {
  /** 정규 시리즈 ID (DB Observation.seriesId 와 동일 체계) */
  seriesId: string;
  /** 관측 월 "YYYY-MM" (KST 기준) */
  obsDate: string;
  /** 관측값 */
  value: number;
  /** 수집 출처 */
  source: IngestSource;
  /** 단위 라벨 (예: "USD/ton", "원") */
  unit: string;
  /** 출처 원본 행 (계보 추적·디버깅용) */
  raw?: unknown;
}

/** 외부 연결 계층 공통 예외 — 자동수집 실패를 폴백 트리거로 식별한다 */
export class IngestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "IngestError";
  }
}

/** 수집 잡 한 건의 결과 상태 (오케스트레이터 → UI) */
export interface SeriesStatus {
  seriesId: string;
  label: string;
  /** 실제 데이터를 적재한 출처 */
  source: IngestSource | "-";
  /** 필수 시리즈 여부 — false(선물·운임)는 실패해도 전체 run 을 중단하지 않는다 */
  required: boolean;
  /** 자동연결 실패로 엑셀 폴백을 사용했는가 */
  usedFallback: boolean;
  ok: boolean;
  rows: number;
  /** 적재 시 신규 건수 (DB persist 시에만 의미) */
  inserted: number;
  /** 값이 실제로 바뀐 갱신 건수 */
  updated: number;
  /** 이전값과 동일했던 건수 */
  unchanged: number;
  /** 검증 경고/이슈 목록 */
  issues: string[];
  /** 치명 오류 메시지 (있을 때) */
  error: string | null;
}

/** 수집 1회 실행 요약 (계보 run 단위) */
export interface IngestionSummary {
  runId: string;
  trigger: "manual" | "schedule" | "retry";
  /** KST ISO 문자열 */
  startedAt: string;
  finishedAt: string;
  /** 필수 시리즈가 모두 성공했는가 */
  ok: boolean;
  lookbackMonths: number;
  period: { start: string; end: string };
  series: SeriesStatus[];
  /** DB 적재 없이 시뮬레이션만 수행했는가 */
  dryRun: boolean;
}
