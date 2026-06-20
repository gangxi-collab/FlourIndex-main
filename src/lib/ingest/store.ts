// 적재 + 계보(lineage) — 검증 통과분만 시계열 저장소(Observation)에 upsert 하고,
// "이 숫자가 언제 어디서 들어왔고 무엇을 덮어썼는가"를 IngestionAudit 에 남긴다 (설계서 §08, 헌법 제14조).
import { prisma } from "../db";
import type { Observation } from "./types";

/** 같은 시리즈의 과거 값(검증 ±3σ 기준용) */
export async function loadHistory(seriesId: string): Promise<number[]> {
  const rows = await prisma.observation.findMany({
    where: { seriesId },
    orderBy: { obsDate: "asc" },
    select: { value: true },
  });
  return rows.map((r) => r.value);
}

/** 적재 결과 — 전체/신규/갱신(값 변동)/동일(값 동일) */
export interface StoreResult {
  written: number;
  inserted: number;
  updated: number;
  unchanged: number;
}

/** 관측치를 적재하고 각 건의 계보를 audit 에 기록한다. */
export async function storeObservations(
  runId: string,
  obs: Observation[],
): Promise<StoreResult> {
  let inserted = 0;
  let updated = 0;
  let unchanged = 0;
  for (const o of obs) {
    const prev = await prisma.observation.findUnique({
      where: { seriesId_obsDate: { seriesId: o.seriesId, obsDate: o.obsDate } },
      select: { value: true },
    });
    await prisma.observation.upsert({
      where: { seriesId_obsDate: { seriesId: o.seriesId, obsDate: o.obsDate } },
      create: {
        seriesId: o.seriesId,
        obsDate: o.obsDate,
        value: o.value,
        source: o.source,
      },
      update: { value: o.value, source: o.source },
    });
    await prisma.ingestionAudit.create({
      data: {
        runId,
        seriesId: o.seriesId,
        obsDate: o.obsDate,
        value: o.value,
        prevValue: prev?.value ?? null,
        source: o.source,
        unit: o.unit,
      },
    });
    if (prev == null) inserted++;
    else if (prev.value !== o.value) updated++;
    else unchanged++;
  }
  return { written: obs.length, inserted, updated, unchanged };
}
