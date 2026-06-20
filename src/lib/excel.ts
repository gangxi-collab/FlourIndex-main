// 엑셀/CSV 업로드 검증 — 순수 함수 (파싱 결과 행렬을 받아 품질 검사).
// 결측·중복·필수컬럼을 검사한다. 프로토타입 vp() 로직 포팅.

export type CellValue = string | number | null;

export interface ExcelValidation {
  ok: boolean;
  issues: string[];
  rowCount: number;
  headers: string[];
  preview: CellValue[][];
}

/** rows[0]=헤더, rows[1..]=본문. date 컬럼·숫자 컬럼·결측·중복 검사 */
export function validateRows(rows: CellValue[][]): ExcelValidation {
  if (rows.length < 2) {
    return { ok: false, issues: ["데이터 없음"], rowCount: 0, headers: [], preview: [] };
  }
  const headers = rows[0].map((x) => String(x ?? "").trim().toLowerCase());
  const body = rows.slice(1);
  const issues: string[] = [];

  const dateIdx = headers.indexOf("date");
  if (dateIdx < 0) issues.push("'date' 컬럼 없음");

  const numCols = headers
    .map((_, i) => i)
    .filter((i) => i !== dateIdx && body.some((r) => typeof r[i] === "number"));
  if (numCols.length === 0) issues.push("숫자 컬럼 없음");

  let missing = 0;
  let duplicate = 0;
  const seen = new Set<string>();
  for (const r of body) {
    const d = dateIdx >= 0 ? r[dateIdx] : null;
    if (d == null || d === "") {
      missing++;
    } else {
      if (seen.has(String(d))) duplicate++;
      seen.add(String(d));
    }
    for (const ci of numCols) {
      if (r[ci] == null) missing++;
    }
  }
  if (missing) issues.push(`결측 ${missing}건`);
  if (duplicate) issues.push(`중복 ${duplicate}건`);

  return {
    ok: issues.length === 0,
    issues,
    rowCount: body.length,
    headers,
    preview: body.slice(0, 10),
  };
}
