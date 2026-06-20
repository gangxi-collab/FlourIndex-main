import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  getSchedule,
  computeNextRun,
  describeSchedule,
  cronExpression,
  formatKstLabel,
} from "@/lib/schedule";
import { UPLOADABLE_SERIES } from "@/lib/ingest/upload";
import { HistoryView, type RunView, type RunSeries } from "@/components/views/HistoryView";

const LABEL = new Map(UPLOADABLE_SERIES.map((s) => [s.seriesId, s.label]));

/** run.summary(JSON) 를 표시용 시리즈 배열로 정규화 (수집·재수집·업로드 형식 차이 흡수) */
function normalizeSeries(summary: string): RunSeries[] {
  let raw: unknown;
  try {
    raw = JSON.parse(summary);
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];
  return raw.map((r) => {
    const s = r as Record<string, unknown>;
    const seriesId = String(s.seriesId ?? "");
    const rows = Number(s.rows ?? 0);
    return {
      seriesId,
      label: LABEL.get(seriesId) ?? seriesId,
      ok: typeof s.ok === "boolean" ? s.ok : rows > 0,
      rows,
      source: String(s.source ?? "-"),
      error: s.error ? String(s.error) : null,
    };
  });
}

export default async function HistoryPage() {
  const user = await getSessionUser();
  const schedule = await getSchedule();
  const rows = await prisma.ingestionRun.findMany({
    orderBy: { startedAt: "desc" },
    take: 50,
  });

  const runs: RunView[] = rows.map((r) => ({
    id: r.id,
    trigger: r.trigger,
    ok: r.ok,
    startedAt: formatKstLabel(r.startedAt),
    series: normalizeSeries(r.summary),
  }));

  const next = computeNextRun(schedule);

  return (
    <HistoryView
      isLoggedIn={!!user}
      schedule={schedule}
      scheduleDesc={describeSchedule(schedule)}
      nextRun={formatKstLabel(next)}
      cron={cronExpression(schedule)}
      runs={runs}
    />
  );
}
