// 수집 잡 레지스트리 — 정규 시리즈마다 1차 어댑터 + 엑셀 폴백 쌍을 등록한다 (설계서 §09).
// 통계코드·인증키는 모두 환경변수로 주입한다 — 코드에 비밀을 넣지 않는다 (헌법 제11조).
// seriesId 는 DB Observation.seriesId 체계와 일치시켜 예측 엔진(series.ts)이 바로 소비한다.
import type { Observation, IngestSource } from "./types";
import { IngestError } from "./types";
import type { HttpFn } from "./http";
import { ecosAdapter } from "./adapters/ecos";
import { customsAdapter } from "./adapters/customs";

export interface Job {
  seriesId: string;
  label: string;
  source: IngestSource;
  /** 필수 시리즈 여부 — false 는 실패해도 전체 run 을 중단하지 않는다 */
  required: boolean;
  /** 1차 자동수집 (실패 시 오케스트레이터가 엑셀 폴백으로 전환) */
  primary: (start: string, end: string) => Promise<Observation[]>;
}

type Env = Record<string, string | undefined>;

/** 자동 API가 없는 시리즈(CBOT 선물·BDI 운임)는 항상 폴백으로 흐르도록 1차에서 예외를 던진다 */
const excelOnly = (): never => {
  throw new IngestError("공식 자동 API 없음 — 엑셀 폴백 사용");
};

/** 환경변수로부터 수집 잡 목록을 구성한다 */
export function buildJobs(env: Env = process.env, http: HttpFn = fetch): Job[] {
  const ecosKey = env.ECOS_API_KEY ?? "";
  const customsKey = env.CUSTOMS_SERVICE_KEY ?? "";

  return [
    {
      seriesId: "flour_index",
      label: "PPI 밀가루 지수",
      source: "ECOS",
      required: true,
      primary: ecosAdapter(
        {
          apiKey: ecosKey,
          seriesId: "flour_index",
          statCode: env.ECOS_STAT_FLOUR_PPI ?? "*",
          itemCode: env.ECOS_ITEM_FLOUR_PPI ?? "?",
          cycle: "M",
          unit: "2020=100",
        },
        http,
      ),
    },
    {
      seriesId: "fx_krw_usd",
      label: "원/달러 환율",
      source: "ECOS",
      required: true,
      primary: ecosAdapter(
        {
          apiKey: ecosKey,
          seriesId: "fx_krw_usd",
          statCode: env.ECOS_STAT_FX ?? "*",
          itemCode: env.ECOS_ITEM_FX ?? "?",
          itemCode2: env.ECOS_ITEM_FX2 || undefined, // 평균자료(0000100)
          cycle: "M",
          unit: "원",
        },
        http,
      ),
    },
    {
      seriesId: "wheat_import_cnf",
      label: "원맥 CNF 도입단가",
      source: "CUSTOMS",
      required: true,
      primary: customsAdapter(
        {
          serviceKey: customsKey,
          seriesId: "wheat_import_cnf",
          hsCode: env.CUSTOMS_HS_WHEAT ?? "1001",
        },
        http,
      ),
    },
    {
      // 소비자물가 밀가루 — KOSIS 대신 ECOS(901Y009) 사용. 동일한 통계청 CPI를
      // 한국은행 ECOS가 미러링하며, ECOS 항목조회로 코드가 확정돼 연결이 안정적이다.
      seriesId: "flour_cpi",
      label: "밀가루 CPI",
      source: "ECOS",
      required: false,
      primary: ecosAdapter(
        {
          apiKey: ecosKey,
          seriesId: "flour_cpi",
          statCode: env.ECOS_STAT_FLOUR_CPI ?? "901Y009",
          itemCode: env.ECOS_ITEM_FLOUR_CPI ?? "A01108",
          cycle: "M",
          unit: "2020=100",
        },
        http,
      ),
    },
    {
      // 국제 소맥가격 — ECOS 국제상품가격(902Y003/030102, 달러/톤). CBOT 선물의 무료 대용 선행지표.
      seriesId: "wheat_fut",
      label: "국제 소맥가격",
      source: "ECOS",
      required: false,
      primary: ecosAdapter(
        {
          apiKey: ecosKey,
          seriesId: "wheat_fut",
          statCode: env.ECOS_STAT_COMMODITY ?? "902Y003",
          itemCode: env.ECOS_ITEM_WHEAT_FUT ?? "030102",
          cycle: "M",
          unit: "달러/톤",
        },
        http,
      ),
    },
    {
      // 국제유가(두바이) — ECOS 국제상품가격(902Y003/010102, 달러/배럴). VECM 시스템·Driver 변수.
      seriesId: "oil",
      label: "국제유가(두바이)",
      source: "ECOS",
      required: false,
      primary: ecosAdapter(
        {
          apiKey: ecosKey,
          seriesId: "oil",
          statCode: env.ECOS_STAT_COMMODITY ?? "902Y003",
          itemCode: env.ECOS_ITEM_OIL ?? "010102",
          cycle: "M",
          unit: "달러/배럴",
        },
        http,
      ),
    },
    {
      seriesId: "bdi",
      label: "BDI 해상운임",
      source: "EXCEL",
      required: false,
      primary: excelOnly,
    },
  ];
}
