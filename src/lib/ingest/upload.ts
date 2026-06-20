// 엑셀 업로드 공용 로직 — 표준 양식 행을 표준 Observation 으로 변환한다.
// UI 업로드(서버 액션)와 서버 폴백(excel-fallback)이 동일 규칙을 공유한다 (단일 변환 규칙).
import type { Observation } from "./types";

export type UploadCell = string | number | null;

/** 한곳 업로드에서 선택 가능한 대상 시리즈 (정규 seriesId ↔ 표시명 ↔ 구분) */
export const UPLOADABLE_SERIES: Array<{
  seriesId: string;
  label: string;
  kind: "ext" | "int";
}> = [
  // 외부 — ECOS/관세청 자동수집(엑셀은 폴백). BDI·제분협회는 공식 API 없어 엑셀이 주 경로
  { seriesId: "flour_index", label: "PPI 밀가루 지수", kind: "ext" },
  { seriesId: "fx_krw_usd", label: "원/달러 환율", kind: "ext" },
  { seriesId: "flour_cpi", label: "밀가루 CPI", kind: "ext" },
  { seriesId: "wheat_import_cnf", label: "원맥 CNF 도입단가", kind: "ext" },
  { seriesId: "wheat_fut", label: "국제 소맥가격", kind: "ext" },
  { seriesId: "oil", label: "국제유가(두바이)", kind: "ext" },
  { seriesId: "bdi", label: "BDI 해상운임", kind: "ext" },
  { seriesId: "mill_price", label: "제분협회 평균 출고가", kind: "ext" },
  // 내부 — 자동 연동 불가, 전적으로 수동 엑셀 업로드
  { seriesId: "self_price", label: "자사 출고단가", kind: "int" },
  { seriesId: "stock_days", label: "원맥 재고일수", kind: "int" },
  { seriesId: "margin", label: "가공마진율", kind: "int" },
];

/** 시리즈별 값 컬럼 (표준 양식의 핵심 수치 컬럼). 없으면 value → 첫 숫자 컬럼 순으로 탐색 */
const VALUE_COLUMN: Record<string, string> = {
  wheat_import_cnf: "cnf_usd_ton",
  self_price: "price_krw_ton",
  stock_days: "stock_days",
  margin: "margin_rate",
  mill_price: "price_krw_ton",
};

export function isUploadableSeries(seriesId: string): boolean {
  return UPLOADABLE_SERIES.some((s) => s.seriesId === seriesId);
}

/**
 * date(YYYY-MM 또는 YYYY-MM-DD) + 값 컬럼을 매핑해 Observation[] 으로 변환.
 * 값 컬럼 우선순위: cnf_usd_ton → value → 첫 숫자 컬럼.
 */
export function rowsToObservations(
  seriesId: string,
  rows: UploadCell[][],
): Observation[] {
  if (rows.length < 2) return [];
  const headers = rows[0].map((x) => String(x ?? "").trim().toLowerCase());
  const dateIdx = headers.indexOf("date");
  if (dateIdx < 0) return [];

  const body = rows.slice(1);
  // 시리즈별 지정 값 컬럼 → "value" → 첫 숫자 컬럼 순으로 탐색
  const candidates = [VALUE_COLUMN[seriesId], "value"].filter(Boolean) as string[];
  const prefer = candidates.find((h) => headers.includes(h));
  const valIdx = prefer
    ? headers.indexOf(prefer)
    : headers.findIndex(
        (_, i) => i !== dateIdx && body.some((r) => typeof r[i] === "number"),
      );
  if (valIdx < 0) return [];

  // 같은 월이 여러 행이면 마지막 값으로 합치고(일별 → 월별), 월 오름차순 정렬
  const byMonth = new Map<string, number>();
  for (const r of body) {
    const rawDate = String(r[dateIdx] ?? "").trim();
    const v = Number(r[valIdx]);
    if (!rawDate || !Number.isFinite(v)) continue;
    const obsDate = rawDate.slice(0, 7); // "YYYY-MM"
    if (!/^\d{4}-\d{2}$/.test(obsDate)) continue;
    byMonth.set(obsDate, v);
  }
  return [...byMonth.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([obsDate, value]) => ({
      seriesId,
      obsDate,
      value,
      source: "EXCEL" as const,
      unit: "",
    }));
}
