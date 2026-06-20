// 수집 기간 계산 — 모든 시각은 대한민국 표준시(Asia/Seoul) 기준 (헌법 제0조의2).
// 순수 모듈 — DOM·Prisma 비의존.

const KST = "Asia/Seoul";

export interface YearMonth {
  y: number;
  m: number; // 1~12
}

/** 현재(또는 주어진 시각)의 KST 연·월 */
export function kstYearMonth(d: Date = new Date()): YearMonth {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: KST,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(d);
  const y = Number(parts.find((p) => p.type === "year")?.value);
  const m = Number(parts.find((p) => p.type === "month")?.value);
  return { y, m };
}

/** 현재 KST 시각의 ISO 문자열 (오프셋 +09:00 포함) */
export function kstNowIso(d: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: KST,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}:${get("second")}+09:00`;
}

/** n개월 전의 연·월 */
export function monthsAgo(n: number, from: YearMonth = kstYearMonth()): YearMonth {
  const idx = from.y * 12 + (from.m - 1) - n;
  return { y: Math.floor(idx / 12), m: (idx % 12) + 1 };
}

/** YYYYMM (ECOS·관세청 기간 인자) */
export const toYyyymm = (p: YearMonth): string =>
  `${p.y}${String(p.m).padStart(2, "0")}`;

/** YYYY-MM (표준 obsDate) */
export const toIsoMonth = (p: YearMonth): string =>
  `${p.y}-${String(p.m).padStart(2, "0")}`;

/** ECOS TIME "202412" → 표준 "2024-12" */
export const ecosTimeToIso = (t: string): string =>
  `${t.slice(0, 4)}-${t.slice(4, 6)}`;

/** 룩백 개월 수로부터 [start, end] YYYYMM 기간 산출 (현재월 포함) */
export function lookbackPeriod(months: number): { start: string; end: string } {
  const end = kstYearMonth();
  const start = monthsAgo(Math.max(0, months - 1), end);
  return { start: toYyyymm(start), end: toYyyymm(end) };
}

/** startYm~endYm(YYYYMM, 포함) 사이 월별 YYYYMM 배열 */
export function monthRange(startYm: string, endYm: string): string[] {
  const s = { y: Number(startYm.slice(0, 4)), m: Number(startYm.slice(4, 6)) };
  const e = { y: Number(endYm.slice(0, 4)), m: Number(endYm.slice(4, 6)) };
  const out: string[] = [];
  let idx = s.y * 12 + (s.m - 1);
  const endIdx = e.y * 12 + (e.m - 1);
  for (; idx <= endIdx; idx++) {
    out.push(toYyyymm({ y: Math.floor(idx / 12), m: (idx % 12) + 1 }));
  }
  return out;
}
