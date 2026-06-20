// 시계열 리포지토리 — DB(Observation)에서 SeriesData를 조립한다.
// DB가 비었거나 접근 불가하면 앵커 시계열로 폴백해 화면이 항상 렌더된다.
import { prisma } from "./db";
import { buildAnchorSeries } from "./anchor-data";
import type { SeriesData } from "./types";

export async function getSeries(): Promise<SeriesData> {
  try {
    const rows = await prisma.observation.findMany({
      orderBy: { obsDate: "asc" },
    });
    if (rows.length === 0) return buildAnchorSeries();

    const dates = [...new Set(rows.map((r) => r.obsDate))].sort();
    const byDate: Record<string, Record<string, number>> = {};
    for (const r of rows) {
      (byDate[r.obsDate] ??= {})[r.seriesId] = r.value;
    }

    const has = (id: string) => rows.some((r) => r.seriesId === id);
    return {
      months: dates.map((d) => `${d.slice(2, 4)}.${d.slice(5, 7)}`),
      flourIndex: dates.map((d) => byDate[d]?.flour_index ?? 0),
      wheatImportCnf: dates.map((d) => byDate[d]?.wheat_import_cnf ?? 0),
      fxKrwUsd: dates.map((d) => byDate[d]?.fx_krw_usd ?? 0),
      // 적재된 경우에만 포함 (없으면 undefined → 모델이 안전하게 폴백)
      wheatIntl: has("wheat_fut") ? dates.map((d) => byDate[d]?.wheat_fut ?? 0) : undefined,
      oil: has("oil") ? dates.map((d) => byDate[d]?.oil ?? 0) : undefined,
    };
  } catch {
    // DB 미준비 시에도 탐색 가능하도록 앵커로 폴백 (헌법 제13조: 안전 복구)
    return buildAnchorSeries();
  }
}

/** "YY.MM" 라벨 → 표시용 "YYYY-MM" (예: "26.05" → "2026-05") */
export function baseMonthLabel(months: string[]): string {
  const last = months[months.length - 1];
  if (!last) return "—";
  const [yy, mm] = last.split(".");
  return yy && mm ? `20${yy}-${mm}` : last;
}

/** 최신 관측월 "YYYY-MM" — 상단 기준월 표시용. 데이터 없으면 앵커 최신월으로 폴백. */
export async function getBaseMonth(): Promise<string> {
  try {
    const latest = await prisma.observation.findFirst({
      orderBy: { obsDate: "desc" },
    });
    if (latest?.obsDate) return latest.obsDate.slice(0, 7);
  } catch {
    // 폴백으로 진행
  }
  return baseMonthLabel(buildAnchorSeries().months);
}
