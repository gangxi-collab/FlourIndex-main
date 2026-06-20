// ECOS(한국은행) 어댑터 — PPI 밀가루 품목지수 · 원/달러 환율.
// 인증키를 URL 경로에 삽입하고, 응답의 TIME·DATA_VALUE 를 표준 Observation 으로 변환한다 (설계서 §05).
import type { Observation } from "../types";
import { IngestError } from "../types";
import { ecosTimeToIso } from "../period";
import { httpJson, type HttpFn } from "../http";

const BASE = "https://ecos.bok.or.kr/api/StatisticSearch";

export interface EcosConfig {
  apiKey: string;
  seriesId: string;
  /** 통계표 코드 — 운영 전 ECOS 통계코드검색에서 확정 (설계서 고지) */
  statCode: string;
  /** 1차 항목 코드 */
  itemCode: string;
  /** 2차 항목 코드 (예: 환율 731Y004 의 평균/말일 구분) — 있으면 URL 에 추가 */
  itemCode2?: string;
  /** 주기: M(월) | D(일) */
  cycle?: "M" | "D";
  unit?: string;
}

interface EcosRow {
  TIME?: string;
  DATA_VALUE?: string;
  UNIT_NAME?: string;
}

/** ECOS 어댑터 — (start, end: YYYYMM) → Observation[] */
export function ecosAdapter(cfg: EcosConfig, http: HttpFn = fetch) {
  return async function fetchEcos(
    start: string,
    end: string,
  ): Promise<Observation[]> {
    if (!cfg.apiKey) throw new IngestError("ECOS_API_KEY 미설정 — 자동연결 불가");
    if (!cfg.statCode || cfg.statCode.startsWith("*")) {
      throw new IngestError("ECOS 통계코드 미확정");
    }
    const cycle = cfg.cycle ?? "M";
    const item2 = cfg.itemCode2 ? `/${cfg.itemCode2}` : "";
    const url =
      `${BASE}/${cfg.apiKey}/json/kr/1/1000/` +
      `${cfg.statCode}/${cycle}/${start}/${end}/${cfg.itemCode}${item2}`;

    const data = (await httpJson(url, 20_000, http)) as Record<string, unknown>;
    // ECOS 오류는 RESULT 객체로 반환된다
    if (data && typeof data === "object" && "RESULT" in data) {
      const r = data.RESULT as { MESSAGE?: string };
      throw new IngestError(`ECOS 오류: ${r.MESSAGE ?? "알 수 없음"}`);
    }
    const search = data.StatisticSearch as { row?: EcosRow[] } | undefined;
    const rows = search?.row;
    if (!Array.isArray(rows)) throw new IngestError("ECOS 응답 형식 오류");

    return rows
      .filter((r) => r.TIME && r.DATA_VALUE != null && r.DATA_VALUE !== "")
      .map((r) => ({
        seriesId: cfg.seriesId,
        obsDate: ecosTimeToIso(String(r.TIME)),
        value: Number(r.DATA_VALUE),
        source: "ECOS" as const,
        unit: r.UNIT_NAME ?? cfg.unit ?? "",
        raw: r,
      }));
  };
}
