"use server";

import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { runIngestion } from "@/lib/ingest";
import type { IngestionSummary, SeriesStatus } from "@/lib/ingest";

export type IngestionActionResult =
  | { ok: true; summary: IngestionSummary }
  | { ok: false; error: string };

function revalidateData() {
  revalidatePath("/data");
  revalidatePath("/history");
  revalidatePath("/");
  revalidatePath("/forecast");
}

/** 수동 수집 실행 — 세션 검증 후 외부 연결 오케스트레이터를 호출한다 (헌법 제6조: 세션 검증). */
export async function runIngestionAction(): Promise<IngestionActionResult> {
  const user = await getSessionUser();
  if (!user) {
    return { ok: false, error: "로그인이 필요합니다." };
  }
  try {
    const summary = await runIngestion({ trigger: "manual", persist: true });
    revalidateData();
    return { ok: true, summary };
  } catch (e) {
    console.error(
      JSON.stringify({
        event: "ingest_action_error",
        userId: user.id,
        error: e instanceof Error ? e.message : String(e),
      }),
    );
    return { ok: false, error: "수집 실행 중 오류가 발생했습니다." };
  }
}

/**
 * 재수집 — 과거 run 에서 실패한 시리즈만 다시 수집한다 (전체 실패면 전체 재시도).
 * 자동 API 없는 시리즈(CBOT·BDI 등)는 재시도 대상에서 제외(엑셀 업로드 안내).
 */
export async function retryRunAction(
  runId: string,
): Promise<IngestionActionResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "로그인이 필요합니다." };
  try {
    const run = await prisma.ingestionRun.findUnique({ where: { id: runId } });
    if (!run) return { ok: false, error: "해당 수집 이력을 찾을 수 없습니다." };

    let failed: string[] = [];
    try {
      const series = JSON.parse(run.summary) as SeriesStatus[];
      // 자동수집 가능(=필수이거나 자동 API 보유) 한 실패분만 재시도
      failed = series
        .filter((s) => !s.ok && s.source !== "EXCEL")
        .map((s) => s.seriesId);
    } catch {
      failed = [];
    }

    if (failed.length === 0) {
      return {
        ok: false,
        error:
          "자동 재수집할 실패 항목이 없습니다. (엑셀 전용 항목은 업로드로 처리하세요)",
      };
    }

    const summary = await runIngestion({
      trigger: "retry",
      persist: true,
      seriesIds: failed,
    });
    revalidateData();
    return { ok: true, summary };
  } catch (e) {
    console.error(
      JSON.stringify({
        event: "ingest_retry_error",
        userId: user.id,
        runId,
        error: e instanceof Error ? e.message : String(e),
      }),
    );
    return { ok: false, error: "재수집 중 오류가 발생했습니다." };
  }
}
