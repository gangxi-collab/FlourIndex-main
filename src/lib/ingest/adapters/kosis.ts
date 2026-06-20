// KOSIS(통계청) 어댑터 — 밀가루 CPI(보조 종속변수).
// 구조는 ECOS 와 동일: apiKey·orgId·tblId·itmId·objL1 파라미터, PRD_DE·DT 파싱 (설계서 §05).
import type { Observation } from "../types";
import { IngestError } from "../types";
import { ecosTimeToIso } from "../period";
import { httpJson, type HttpFn } from "../http";

const BASE = "https://kosis.kr/openapi/Param/statisticsParameterData.do";

export interface KosisConfig {
  apiKey: string;
  seriesId: string;
  orgId: string; // 101 = 통계청
  /** 통계표 ID — 운영 전 KOSIS 통계목록조회 API로 확정 */
  tblId: string;
  itmId: string;
  objL1: string;
  unit?: string;
}

interface KosisRow {
  PRD_DE?: string; // "YYYYMM"
  DT?: string; // 값
  UNIT_NM?: string;
}

/** KOSIS 어댑터 — (start, end: YYYYMM) → Observation[] */
export function kosisAdapter(cfg: KosisConfig, http: HttpFn = fetch) {
  return async function fetchKosis(
    start: string,
    end: string,
  ): Promise<Observation[]> {
    if (!cfg.apiKey) throw new IngestError("KOSIS_API_KEY 미설정 — 자동연결 불가");
    if (!cfg.tblId || cfg.tblId.startsWith("*")) {
      throw new IngestError("KOSIS 통계표 ID 미확정");
    }
    if (!cfg.objL1 || cfg.objL1.startsWith("?") || !cfg.itmId || cfg.itmId.startsWith("?")) {
      throw new IngestError("KOSIS 항목/분류 코드 미확정 — 운영 전 확정 필요");
    }
    const q = new URLSearchParams({
      method: "getList",
      apiKey: cfg.apiKey,
      orgId: cfg.orgId,
      tblId: cfg.tblId,
      itmId: cfg.itmId,
      objL1: cfg.objL1,
      prdSe: "M",
      startPrdDe: start,
      endPrdDe: end,
      format: "json",
      jsonVD: "Y",
    });
    const url = `${BASE}?${q.toString()}`;

    const data = await httpJson(url, 20_000, http);
    // KOSIS 오류는 {err, errMsg} 객체로 반환된다
    if (data && typeof data === "object" && !Array.isArray(data) && "err" in data) {
      const e = data as { errMsg?: string };
      throw new IngestError(`KOSIS 오류: ${e.errMsg ?? "알 수 없음"}`);
    }
    if (!Array.isArray(data)) throw new IngestError("KOSIS 응답 형식 오류");

    return (data as KosisRow[])
      .filter((r) => r.PRD_DE && r.DT != null && r.DT !== "")
      .map((r) => ({
        seriesId: cfg.seriesId,
        obsDate: ecosTimeToIso(String(r.PRD_DE)),
        value: Number(r.DT),
        source: "KOSIS" as const,
        unit: r.UNIT_NM ?? cfg.unit ?? "",
        raw: r,
      }));
  };
}
