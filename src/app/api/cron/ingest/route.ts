// 외부 스케줄러(시스템 cron · Vercel Cron 등)가 호출하는 수집 트리거.
// 인앱 스케줄 설정의 주기/시각에 맞춰 외부 cron 을 등록하고, 이 엔드포인트를 그 시각에 호출한다.
// 보안: CRON_SECRET 으로 인증 (헌법 제6조·제11조). 세션이 아닌 머신 호출이므로 토큰 기반.
import { NextRequest, NextResponse } from "next/server";
import { runIngestion } from "@/lib/ingest";
import { getSchedule } from "@/lib/schedule";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handle(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json(
      { ok: false, error: "CRON_SECRET 미설정 — .env 에 설정하세요." },
      { status: 503 },
    );
  }
  const url = new URL(req.url);
  const provided =
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ??
    url.searchParams.get("secret") ??
    "";
  if (provided !== secret) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const force = url.searchParams.get("force") === "1";
  const schedule = await getSchedule();
  if (!schedule.enabled && !force) {
    return NextResponse.json({
      ok: true,
      skipped: true,
      reason: "스케줄 비활성 (force=1 로 강제 실행 가능)",
    });
  }

  const summary = await runIngestion({
    trigger: "schedule",
    persist: true,
    lookbackMonths: schedule.lookbackMonths,
  });
  return NextResponse.json({
    ok: summary.ok,
    runId: summary.runId,
    period: summary.period,
    series: summary.series.map((s) => ({
      seriesId: s.seriesId,
      ok: s.ok,
      rows: s.rows,
      error: s.error,
    })),
  });
}

export const GET = handle;
export const POST = handle;
