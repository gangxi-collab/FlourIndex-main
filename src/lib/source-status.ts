// 소스 상태 — DB 실측으로 외부·내부 자료의 연결 현황(행수·최신월·상태)을 계산한다.
// 하단 "소스 상태" 표가 정적 목업이 아니라 실제 수집/업로드 결과를 반영하도록 한다 (헌법 제9조).
import { prisma } from "./db";
import type { SourceStatus } from "./types";

interface Meta {
  id: string;
  seriesId: string;
  name: string;
  kind: "ext" | "int";
  src: string;
  /** 자동수집 가능 여부. 내부 자료는 자동 연동 불가 → 전부 수동(엑셀) */
  auto: boolean;
  role: string;
}

const META: Meta[] = [
  // 외부 — 자동수집(엑셀은 폴백). CBOT·BDI는 공식 API 없어 수동(엑셀)
  { id: "flour_ppi", seriesId: "flour_index", name: "PPI 밀가루 지수", kind: "ext", src: "ECOS", auto: true, role: "종속변수" },
  { id: "fx_usdkrw", seriesId: "fx_krw_usd", name: "원/달러 환율", kind: "ext", src: "ECOS", auto: true, role: "트랙 A·B" },
  { id: "flour_cpi", seriesId: "flour_cpi", name: "밀가루 CPI", kind: "ext", src: "ECOS", auto: true, role: "보조 종속" },
  { id: "wheat_cnf", seriesId: "wheat_import_cnf", name: "원맥 CNF 도입단가", kind: "ext", src: "관세청", auto: true, role: "트랙 A" },
  { id: "wheat_fut", seriesId: "wheat_fut", name: "국제 소맥가격", kind: "ext", src: "ECOS", auto: true, role: "트랙 B" },
  { id: "oil", seriesId: "oil", name: "국제유가(두바이)", kind: "ext", src: "ECOS", auto: true, role: "VECM·Driver" },
  { id: "bdi", seriesId: "bdi", name: "BDI 해상운임", kind: "ext", src: "엑셀", auto: false, role: "트랙 B" },
  { id: "mill_price", seriesId: "mill_price", name: "제분협회 평균 출고가", kind: "ext", src: "엑셀", auto: false, role: "보조 종속" },
  // 내부 — 자동 연동 불가, 전적으로 수동 엑셀 업로드 (출처는 사내 원천 시스템)
  { id: "self_price", seriesId: "self_price", name: "자사 출고단가", kind: "int", src: "ERP·엑셀", auto: false, role: "운영 목표" },
  { id: "stock_days", seriesId: "stock_days", name: "원맥 재고일수", kind: "int", src: "SCM·엑셀", auto: false, role: "트랙 A 시차" },
  { id: "margin", seriesId: "margin", name: "가공마진율", kind: "int", src: "회계·엑셀", auto: false, role: "트랙 A prior" },
];

/** KST 기준 가독성 날짜·시각 (헌법 제0조의2) */
function formatKst(d: Date): { date: string; time: string } {
  const p = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? "00";
  // 앞자리 0 제거: "06" → "6"
  return { date: `${Number(g("month"))}월 ${Number(g("day"))}일`, time: `${g("hour")}:${g("minute")}` };
}

/** 데이터가 있으면 정상, 없으면 자동=점검 / 수동=엑셀(업로드 대기) */
function statusOf(auto: boolean, rows: number): SourceStatus["status"] {
  if (rows > 0) return "ok";
  return auto ? "warn" : "excel";
}

function toStatus(m: Meta, rows: number, last: string): SourceStatus {
  return {
    id: m.id,
    name: m.name,
    kind: m.kind,
    src: m.src,
    auto: m.auto,
    status: statusOf(m.auto, rows),
    rows,
    last,
    role: m.role,
  };
}

export interface SourceStatusView {
  /** 외부 + 내부 소스 상태 (DB 실측 반영) */
  sources: SourceStatus[];
  /** 마지막 수집/업로드 실행 (없으면 null) */
  lastRun: { date: string; time: string; ok: boolean } | null;
}

export async function getSourceStatusView(): Promise<SourceStatusView> {
  try {
    // 소스별 행수·최신월을 단일 groupBy로 집계 (이전: 소스마다 2쿼리 × 9 = 18 순차 왕복).
    // ingestionRun 조회와 병렬 실행해 원격 DB 왕복을 최소화한다.
    const [grouped, run] = await Promise.all([
      prisma.observation.groupBy({
        by: ["seriesId"],
        _count: true,
        _max: { obsDate: true },
      }),
      prisma.ingestionRun.findFirst({ orderBy: { startedAt: "desc" } }),
    ]);

    const byId = new Map(grouped.map((g) => [g.seriesId, g]));
    const sources = META.map((m) => {
      const g = byId.get(m.seriesId);
      return toStatus(m, g?._count ?? 0, g?._max.obsDate ?? "—");
    });

    const lastRun = run ? { ...formatKst(run.startedAt), ok: run.ok } : null;
    return { sources, lastRun };
  } catch {
    // DB 접근 불가 시에도 화면이 렌더되도록 폴백 (헌법 제13조)
    return { sources: META.map((m) => toStatus(m, 0, "—")), lastRun: null };
  }
}
