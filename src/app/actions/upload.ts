"use server";

import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  rowsToObservations,
  isUploadableSeries,
  type UploadCell,
} from "@/lib/ingest/upload";
import { validateObservations } from "@/lib/ingest/validate";
import { loadHistory, storeObservations } from "@/lib/ingest/store";

export type UploadResult =
  | {
      ok: true;
      seriesId: string;
      rows: number;
      inserted: number;
      updated: number;
      unchanged: number;
      firstMonth: string;
      lastMonth: string;
      issues: string[];
    }
  | { ok: false; error: string };

/**
 * 엑셀 업로드 적재 — 한곳 업로드에서 선택한 대상 시리즈로 파싱된 행을 적재한다.
 * 세션 검증(제6조) + 표준 변환 + 검증 게이트 + 계보 기록.
 */
export async function uploadSeriesAction(
  seriesId: string,
  rows: UploadCell[][],
): Promise<UploadResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "로그인이 필요합니다." };
  if (!isUploadableSeries(seriesId)) {
    return { ok: false, error: "지원하지 않는 대상 시리즈입니다." };
  }

  try {
    const obs = rowsToObservations(seriesId, rows);
    if (obs.length === 0) {
      return {
        ok: false,
        error: "유효한 데이터가 없습니다. 'date' 컬럼과 값 컬럼을 확인하세요.",
      };
    }

    const history = await loadHistory(seriesId);
    const vr = validateObservations(obs, history);
    if (!vr.ok) {
      return { ok: false, error: `검증 실패: ${vr.issues.join(", ")}` };
    }

    // 업로드도 수집과 동일하게 run 계보를 남긴다
    const run = await prisma.ingestionRun.create({
      data: { trigger: "manual", summary: "" },
    });
    const res = await storeObservations(run.id, obs);
    await prisma.ingestionRun.update({
      where: { id: run.id },
      data: {
        finishedAt: new Date(),
        ok: true,
        summary: JSON.stringify([
          { seriesId, source: "EXCEL", rows: res.written, ...res },
        ]),
      },
    });

    console.info(
      JSON.stringify({
        event: "excel_upload_ok",
        userId: user.id,
        seriesId,
        runId: run.id,
        rows: res.written,
        inserted: res.inserted,
        updated: res.updated,
      }),
    );

    revalidatePath("/data");
    revalidatePath("/");
    revalidatePath("/forecast");

    return {
      ok: true,
      seriesId,
      rows: res.written,
      inserted: res.inserted,
      updated: res.updated,
      unchanged: res.unchanged,
      firstMonth: obs[0].obsDate,
      lastMonth: obs[obs.length - 1].obsDate,
      issues: vr.issues,
    };
  } catch (e) {
    console.error(
      JSON.stringify({
        event: "excel_upload_error",
        userId: user.id,
        seriesId,
        error: e instanceof Error ? e.message : String(e),
      }),
    );
    return { ok: false, error: "업로드 적재 중 오류가 발생했습니다." };
  }
}
