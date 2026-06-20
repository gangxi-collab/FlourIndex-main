// 엑셀 폴백 — 자동연결 실패·인증키 부재 시에도 시스템이 멈추지 않도록 하는 공통 폴백 (설계 원칙: Dual Path).
// 서버의 폴백 디렉터리(data/fallback/<seriesId>.xlsx|csv)에서 표준 양식을 읽어 동일한 Observation 으로 변환한다.
// 서버 전용 — node:fs·xlsx 동적 import (클라이언트 번들에 포함되지 않음).
import type { Observation } from "../types";
import { rowsToObservations } from "../upload";

/** 폴백 파일에서 시리즈 데이터를 읽는다. 파일이 없으면 빈 배열 (안전 복구, 헌법 제13조). */
export async function excelFallback(seriesId: string): Promise<Observation[]> {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const dir =
    process.env.INGEST_FALLBACK_DIR ??
    path.join(process.cwd(), "data", "fallback");

  const file = [`${seriesId}.xlsx`, `${seriesId}.csv`]
    .map((f) => path.join(dir, f))
    .find((p) => fs.existsSync(p));
  if (!file) return [];

  const XLSX = await import("xlsx");
  const wb = XLSX.readFile(file);
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<(string | number | null)[]>(ws, {
    header: 1,
    defval: null,
  });
  return rowsToObservations(seriesId, rows);
}
