// 데이터 수집 화면용 정적 데이터 — 소스 상태, 주요 동인, 엑셀 양식.
import type { SourceStatus, DriverRow } from "./types";

/** 9개 데이터 소스 (외부 6 · 내부 3) */
export const SOURCES: SourceStatus[] = [
  { id: "flour_ppi", name: "PPI 밀가루 지수", kind: "ext", src: "ECOS", auto: true, status: "ok", rows: 36, last: "2024-12", role: "종속변수" },
  { id: "fx_usdkrw", name: "원/달러 환율", kind: "ext", src: "ECOS", auto: true, status: "ok", rows: 36, last: "2024-12", role: "트랙 A·B" },
  { id: "flour_cpi", name: "밀가루 CPI", kind: "ext", src: "KOSIS", auto: true, status: "ok", rows: 36, last: "2024-12", role: "보조 종속" },
  { id: "wheat_cnf", name: "원맥 CNF 도입단가", kind: "ext", src: "관세청", auto: true, status: "warn", rows: 35, last: "2024-11", role: "트랙 A" },
  { id: "wheat_fut", name: "CBOT 소맥선물", kind: "ext", src: "벤더/엑셀", auto: false, status: "excel", rows: 36, last: "2024-12", role: "트랙 B" },
  { id: "bdi", name: "BDI 해상운임", kind: "ext", src: "엑셀", auto: false, status: "excel", rows: 34, last: "2024-10", role: "트랙 B" },
  { id: "self_price", name: "자사 출고단가", kind: "int", src: "ERP", auto: true, status: "ok", rows: 36, last: "2024-12", role: "운영 목표" },
  { id: "stock_days", name: "원맥 재고일수", kind: "int", src: "SCM", auto: true, status: "ok", rows: 12, last: "2024-Q4", role: "트랙 A 시차" },
  { id: "margin", name: "가공마진율", kind: "int", src: "회계", auto: false, status: "excel", rows: 12, last: "2024-Q4", role: "트랙 A prior" },
];

/** 주요 동인(Driver) Top 5 — 이번 예측 기여도 */
export const DRIVERS: DriverRow[] = [
  { name: "원맥 CNF 도입단가", pct: 38, track: "a" },
  { name: "원/달러 환율", pct: 27, track: "a" },
  { name: "CBOT 소맥선물", pct: 19, track: "b" },
  { name: "가격 관성(sticky)", pct: 11, track: "c" },
  { name: "해상운임(BDI)", pct: 5, track: "b" },
];

/** 엑셀 표준 양식 정의 (다운로드용) */
export interface ExcelTemplate {
  key: string;
  label: string;
  columns: string[];
  sample: (string | number)[][];
}

export const EXCEL_TEMPLATES: ExcelTemplate[] = [
  // 외부 (ECOS/관세청 자동수집 폴백 · BDI·제분협회는 엑셀이 주 경로)
  { key: "flour_index", label: "밀가루지수", columns: ["date", "value"], sample: [["2024-01", 146.2], ["2024-02", 146.0]] },
  { key: "wheat_import_cnf", label: "원맥단가", columns: ["date", "cnf_usd_ton", "qty_ton"], sample: [["2024-01", 385, 52000]] },
  { key: "fx_krw_usd", label: "환율", columns: ["date", "value"], sample: [["2024-01", 1330]] },
  { key: "wheat_fut", label: "국제 소맥가격", columns: ["date", "value"], sample: [["2024-01", 315]] },
  { key: "oil", label: "국제유가(두바이)", columns: ["date", "value"], sample: [["2024-01", 78.5], ["2024-02", 80.1]] },
  { key: "bdi", label: "해상운임(BDI)", columns: ["date", "value"], sample: [["2024-01", 1450]] },
  { key: "mill_price", label: "제분협회 평균 출고가", columns: ["date", "price_krw_ton"], sample: [["2024-01", 940000], ["2024-02", 942000]] },
  // 내부 (자동 연동 불가 — 전적으로 수동 엑셀 업로드)
  { key: "self_price", label: "자사 출고단가", columns: ["date", "price_krw_ton"], sample: [["2024-01", 920000], ["2024-02", 922000]] },
  { key: "stock_days", label: "원맥 재고일수", columns: ["date", "stock_days"], sample: [["2024-01", 47], ["2024-02", 45]] },
  { key: "margin", label: "가공마진율", columns: ["date", "margin_rate"], sample: [["2024-01", 12.5], ["2024-02", 12.3]] },
];

/** h 시점 설명 라벨 */
export function horizonLabel(h: number): string {
  if (h === -1) return "사전산출(확정원가)";
  if (h === 0) return "현재월 Nowcast";
  return `${h}개월 후 전망`;
}
