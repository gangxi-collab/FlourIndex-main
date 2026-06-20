// 외부 데이터 연결 계층 — 공개 진입점 (배럴).
export type {
  Observation,
  IngestSource,
  SeriesStatus,
  IngestionSummary,
} from "./types";
export { IngestError } from "./types";
export { runIngestion, type RunOptions } from "./orchestrator";
export { buildJobs, type Job } from "./jobs";
export { validateObservations } from "./validate";
export { ecosAdapter } from "./adapters/ecos";
export { kosisAdapter } from "./adapters/kosis";
export { customsAdapter } from "./adapters/customs";
export { excelFallback } from "./adapters/excel-fallback";
