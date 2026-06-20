"use server";

import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth";
import { saveSchedule, type ScheduleConfig } from "@/lib/schedule";

export type ScheduleActionResult =
  | { ok: true; schedule: ScheduleConfig }
  | { ok: false; error: string };

/** 수집 스케줄 저장 — 세션 검증 후 단일 설정 행을 갱신한다 (헌법 제6조). */
export async function saveScheduleAction(
  input: ScheduleConfig,
): Promise<ScheduleActionResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, error: "로그인이 필요합니다." };
  try {
    const schedule = await saveSchedule(input);
    revalidatePath("/history");
    revalidatePath("/data");
    return { ok: true, schedule };
  } catch (e) {
    console.error(
      JSON.stringify({
        event: "schedule_save_error",
        userId: user.id,
        error: e instanceof Error ? e.message : String(e),
      }),
    );
    return { ok: false, error: "스케줄 저장 중 오류가 발생했습니다." };
  }
}
