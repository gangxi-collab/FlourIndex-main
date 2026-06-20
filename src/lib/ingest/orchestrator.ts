// 수집 오케스트레이터 — 등록된 잡을 순회한다. 각 잡은 자동수집을 시도하고 실패 시 폴백으로 전환하며,
// 검증 후 통과분만 적재한다. required=false(선물·운임)는 실패해도 전체 run 을 중단하지 않는다 (설계서 §09).
import { prisma } from "../db";
import type { HttpFn } from "./http";
import type {
  IngestionSummary,
  Observation,
  SeriesStatus,
} from "./types";
import { lookbackPeriod, kstNowIso } from "./period";
import { buildJobs, type Job } from "./jobs";
import { excelFallback } from "./adapters/excel-fallback";
import { validateObservations } from "./validate";
import { loadHistory, storeObservations } from "./store";

export interface RunOptions {
  trigger?: "manual" | "schedule" | "retry";
  /** false 면 DB 적재 없이 시뮬레이션 (검증까지만) */
  persist?: boolean;
  lookbackMonths?: number;
  /** 특정 시리즈만 수집 (재수집 시 실패분만 재시도) */
  seriesIds?: string[];
  jobs?: Job[];
  http?: HttpFn;
}

/** 구조화 로그 (헌법 제14조) — 요청 식별자(runId)·맥락 포함, 민감정보 제외 */
function logEvent(event: string, ctx: Record<string, unknown>): void {
  console.info(JSON.stringify({ event, at: kstNowIso(), ...ctx }));
}

/** 한 시리즈 수집: 자동 → (실패 시) 폴백 → 검증 → (persist 면) 적재 */
async function runJob(
  runId: string,
  job: Job,
  period: { start: string; end: string },
  persist: boolean,
): Promise<SeriesStatus> {
  const st: SeriesStatus = {
    seriesId: job.seriesId,
    label: job.label,
    source: "-",
    required: job.required,
    usedFallback: false,
    ok: false,
    rows: 0,
    inserted: 0,
    updated: 0,
    unchanged: 0,
    issues: [],
    error: null,
  };

  try {
    let obs: Observation[];
    try {
      obs = await job.primary(period.start, period.end);
      st.source = job.source;
    } catch (primaryErr) {
      // ① 자동 실패 → ② 엑셀 폴백 (동일 스키마)
      obs = await excelFallback(job.seriesId);
      st.usedFallback = true;
      st.source = "EXCEL";
      if (obs.length === 0) throw primaryErr; // 폴백도 비면 원래 오류를 보고
    }

    const history = persist ? await loadHistory(job.seriesId) : [];
    const vr = validateObservations(obs, history);
    st.rows = vr.nRows;
    st.issues = vr.issues;
    if (!vr.ok) throw new Error(`검증 실패: ${vr.issues.join(", ")}`);

    if (persist) {
      const res = await storeObservations(runId, obs);
      st.rows = res.written;
      st.inserted = res.inserted;
      st.updated = res.updated;
      st.unchanged = res.unchanged;
    }
    st.ok = true;
    logEvent("ingest_series_ok", {
      runId,
      seriesId: job.seriesId,
      source: st.source,
      usedFallback: st.usedFallback,
      rows: st.rows,
      inserted: st.inserted,
      updated: st.updated,
      unchanged: st.unchanged,
      issues: st.issues,
    });
  } catch (e) {
    st.error = e instanceof Error ? e.message : String(e);
    logEvent("ingest_series_fail", {
      runId,
      seriesId: job.seriesId,
      required: job.required,
      error: st.error,
    });
  }
  return st;
}

/** 주 1회(또는 수동) 실행 — 잡 순회 → 자동/폴백 → 검증 → 통과분 적재 */
export async function runIngestion(
  opts: RunOptions = {},
): Promise<IngestionSummary> {
  const trigger = opts.trigger ?? "manual";
  const persist = opts.persist ?? true;
  const lookbackMonths =
    opts.lookbackMonths ?? Number(process.env.INGEST_LOOKBACK_MONTHS ?? 24);
  const http = opts.http ?? fetch;
  let jobs = opts.jobs ?? buildJobs(process.env, http);
  if (opts.seriesIds && opts.seriesIds.length > 0) {
    const want = new Set(opts.seriesIds);
    jobs = jobs.filter((j) => want.has(j.seriesId));
  }
  const period = lookbackPeriod(lookbackMonths);
  const startedAt = kstNowIso();

  // 계보 run 생성 (persist 일 때만 DB 기록)
  let runId = `local-${startedAt}`;
  if (persist) {
    const run = await prisma.ingestionRun.create({
      data: { trigger, summary: "" },
    });
    runId = run.id;
  }
  logEvent("ingest_run_start", { runId, trigger, period, lookbackMonths, persist });

  const series: SeriesStatus[] = [];
  for (const job of jobs) {
    series.push(await runJob(runId, job, period, persist));
  }

  // 필수 시리즈가 모두 성공해야 run 성공
  const ok = series.filter((s) => s.required).every((s) => s.ok);
  const finishedAt = kstNowIso();
  const summary: IngestionSummary = {
    runId,
    trigger,
    startedAt,
    finishedAt,
    ok,
    lookbackMonths,
    period,
    series,
    dryRun: !persist,
  };

  if (persist) {
    await prisma.ingestionRun.update({
      where: { id: runId },
      data: { finishedAt: new Date(), ok, summary: JSON.stringify(series) },
    });
  }
  logEvent("ingest_run_done", {
    runId,
    ok,
    okSeries: series.filter((s) => s.ok).length,
    totalSeries: series.length,
  });
  return summary;
}
