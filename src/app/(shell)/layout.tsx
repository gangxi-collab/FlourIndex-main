import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getSchedule, describeSchedule } from "@/lib/schedule";
import { getBaseMonth } from "@/lib/series";
import { AppShell } from "@/components/shell/AppShell";

// 세션·DB를 요청 시점에 읽으므로 동적 렌더 (빌드 시 정적화 회피)
export const dynamic = "force-dynamic";

/** 사이드바 푸터용 — 다음 수집 예정 + 마지막 실행 요약 (KST) */
async function loadFoot(): Promise<{ nextRun: string; lastRun: string }> {
  try {
    // 스케줄·마지막 실행을 병렬 조회 (서로 독립 → 순차 왕복 제거)
    const [schedule, run] = await Promise.all([
      getSchedule(),
      prisma.ingestionRun.findFirst({ orderBy: { startedAt: "desc" } }),
    ]);
    const nextRun = schedule.enabled ? describeSchedule(schedule) : "자동 꺼짐";
    let lastRun = "이력 없음";
    if (run) {
      const at = new Intl.DateTimeFormat("ko-KR", {
        timeZone: "Asia/Seoul",
        month: "numeric",
        day: "numeric",
      }).format(run.startedAt);
      lastRun = `${run.ok ? "정상" : "실패"} · ${at}`;
    }
    return { nextRun, lastRun };
  } catch {
    return { nextRun: "—", lastRun: "이력 없음" };
  }
}

export default async function ShellLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSessionUser();
  // 인증 필수 — 세션이 없거나 만료/위조면 로그인 화면으로 (헌법 제6조)
  if (!user) redirect("/login");

  // 사이드바 푸터·상단 기준월을 병렬 조회 (서로 독립)
  const [foot, baseMonth] = await Promise.all([loadFoot(), getBaseMonth()]);
  return (
    <AppShell user={user} foot={foot} baseMonth={baseMonth}>
      {children}
    </AppShell>
  );
}
