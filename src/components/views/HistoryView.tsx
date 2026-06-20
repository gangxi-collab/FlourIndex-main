"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { saveScheduleAction } from "@/app/actions/schedule";
import { retryRunAction } from "@/app/actions/ingest";
import type { ScheduleConfig } from "@/lib/schedule";

export interface RunSeries {
  seriesId: string;
  label: string;
  ok: boolean;
  rows: number;
  source: string;
  error: string | null;
}
export interface RunView {
  id: string;
  trigger: string;
  ok: boolean;
  startedAt: string;
  series: RunSeries[];
}

const TRIGGER_LABEL: Record<string, string> = {
  manual: "수동",
  schedule: "자동",
  retry: "재수집",
  upload: "업로드",
};
const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
const HOURS = Array.from({ length: 24 }, (_, h) => h); // 0~23
const MINUTES = [0, 10, 20, 30, 40, 50]; // 10분 단위
const pad2 = (n: number) => String(n).padStart(2, "0");
/** 분을 10분 단위로 스냅 (콤보박스 옵션과 일치 보장) */
const snap10 = (m: number) => Math.min(50, Math.max(0, Math.round(m / 10) * 10));

export function HistoryView({
  isLoggedIn,
  schedule,
  scheduleDesc,
  nextRun,
  cron,
  runs,
}: {
  isLoggedIn: boolean;
  schedule: ScheduleConfig;
  scheduleDesc: string;
  nextRun: string;
  cron: string;
  runs: RunView[];
}) {
  const [form, setForm] = useState<ScheduleConfig>(() => ({
    ...schedule,
    minute: snap10(schedule.minute),
  }));
  const [saving, startSave] = useTransition();
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  const [retrying, startRetry] = useTransition();
  const [retryId, setRetryId] = useState<string | null>(null);
  const [retryMsg, setRetryMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const set = <K extends keyof ScheduleConfig>(k: K, v: ScheduleConfig[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  function handleSave() {
    setSaveMsg(null);
    startSave(async () => {
      const res = await saveScheduleAction(form);
      setSaveMsg(res.ok ? "스케줄을 저장했습니다." : res.error);
    });
  }

  function handleRetry(runId: string) {
    setRetryMsg(null);
    setRetryId(runId);
    startRetry(async () => {
      const res = await retryRunAction(runId);
      if (res.ok) {
        const okN = res.summary.series.filter((s) => s.ok).length;
        setRetryMsg({
          kind: "ok",
          text: `재수집 완료 — ${okN}/${res.summary.series.length} 성공`,
        });
      } else {
        setRetryMsg({ kind: "err", text: res.error });
      }
      setRetryId(null);
    });
  }

  function toggle(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <>
      <div className="fi-page-intro">
        <h1 className="fi-page-h">수집 관리</h1>
        <p className="fi-page-d">자동 수집 스케줄 지정 · 수집 이력 · 오류 재수집</p>
      </div>

      {/* ── 스케줄 설정 ── */}
      <div className="fi-sub-h">수집 스케줄</div>
      <div className="fi-grid fi-g2" style={{ marginBottom: "var(--space-4)" }}>
        <div className="fi-card">
          <div className="fi-card-eyebrow">자동 수집 주기</div>
          {!isLoggedIn ? (
            <div className="fi-alert fi-alert-info" role="status" style={{ marginTop: "var(--space-2)" }}>
              <Icon name="lock" />
              <div>
                스케줄 변경은 로그인이 필요합니다.{" "}
                <Link href="/login?next=/history" style={{ color: "var(--color-primary-600)", fontWeight: "var(--font-semibold)" }}>
                  로그인하기 →
                </Link>
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)", marginTop: "var(--space-2)" }}>
              <label style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", fontWeight: "var(--font-semibold)" }}>
                <input
                  type="checkbox"
                  checked={form.enabled}
                  onChange={(e) => set("enabled", e.target.checked)}
                />
                자동 수집 활성화
              </label>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(132px, 1fr))",
                  gap: "var(--space-3)",
                  alignItems: "end",
                }}
              >
                <label style={fieldStyle}>
                  주기
                  <select className="fi-input" value={form.frequency} onChange={(e) => set("frequency", e.target.value as ScheduleConfig["frequency"])}>
                    <option value="daily">매일</option>
                    <option value="weekly">매주</option>
                    <option value="monthly">매월</option>
                  </select>
                </label>

                {form.frequency === "weekly" && (
                  <label style={fieldStyle}>
                    요일
                    <select className="fi-input" value={form.dayOfWeek} onChange={(e) => set("dayOfWeek", Number(e.target.value))}>
                      {WEEKDAYS.map((w, i) => (
                        <option key={i} value={i}>{w}요일</option>
                      ))}
                    </select>
                  </label>
                )}
                {form.frequency === "monthly" && (
                  <label style={fieldStyle}>
                    일 (1–28)
                    <input className="fi-input" type="number" min={1} max={28} value={form.dayOfMonth} onChange={(e) => set("dayOfMonth", Number(e.target.value))} />
                  </label>
                )}

                <label style={fieldStyle}>
                  시
                  <select className="fi-input" value={form.hour} onChange={(e) => set("hour", Number(e.target.value))}>
                    {HOURS.map((h) => (
                      <option key={h} value={h}>{pad2(h)}시</option>
                    ))}
                  </select>
                </label>
                <label style={fieldStyle}>
                  분
                  <select className="fi-input" value={form.minute} onChange={(e) => set("minute", Number(e.target.value))}>
                    {MINUTES.map((m) => (
                      <option key={m} value={m}>{pad2(m)}분</option>
                    ))}
                  </select>
                </label>
                <label style={fieldStyle}>
                  수집 범위(개월)
                  <input className="fi-input" type="number" min={1} max={120} value={form.lookbackMonths} onChange={(e) => set("lookbackMonths", Number(e.target.value))} />
                </label>
              </div>

              <div>
                <button className="fi-btn fi-btn-primary" onClick={handleSave} disabled={saving}>
                  <Icon name="check" />
                  {saving ? "저장 중…" : "스케줄 저장"}
                </button>
                {saveMsg && (
                  <span className="fi-hint" style={{ marginLeft: "var(--space-2)", color: "var(--color-success)" }}>
                    {saveMsg}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="fi-card">
          <div className="fi-card-eyebrow">현재 설정</div>
          <div className="fi-kpi-value" style={{ fontSize: "var(--text-xl)", marginTop: "var(--space-1-5)" }}>
            {schedule.enabled ? scheduleDesc : "자동 수집 꺼짐"}
          </div>
          <div className="fi-hint" style={{ marginTop: "var(--space-2)" }}>
            다음 예정: <strong>{schedule.enabled ? nextRun : "—"}</strong>
            <br />
            수집 범위: 최근 <strong>{schedule.lookbackMonths}</strong>개월
          </div>
          <div style={{ marginTop: "var(--space-3)" }}>
            <div className="fi-card-eyebrow">외부 스케줄러 등록 (cron · KST)</div>
            <code style={codeStyle}>{cron}</code>
            <div className="fi-hint" style={{ marginTop: "var(--space-1-5)" }}>
              시스템 cron(TZ=Asia/Seoul) 또는 Vercel Cron 에 위 시각으로 등록하고{" "}
              <code style={inlineCode}>/api/cron/ingest</code> 를 호출하세요. (헤더{" "}
              <code style={inlineCode}>Authorization: Bearer $CRON_SECRET</code>)
            </div>
          </div>
        </div>
      </div>

      {/* ── 수집 이력 ── */}
      <div className="fi-row-flex">
        <div className="fi-sub-h" style={{ margin: 0 }}>수집 이력</div>
        <span className="fi-hint">최근 {runs.length}건</span>
      </div>

      {retryMsg && (
        <div
          className={`fi-alert ${retryMsg.kind === "ok" ? "fi-alert-success" : "fi-alert-danger"}`}
          role="status"
          style={{ marginBottom: "var(--space-3)" }}
        >
          <Icon name={retryMsg.kind === "ok" ? "check" : "warn"} />
          <div>{retryMsg.text}</div>
        </div>
      )}

      {runs.length === 0 ? (
        <div className="fi-card fi-td-muted">아직 수집 이력이 없습니다.</div>
      ) : (
        <div className="fi-table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">실행 시각</th>
                <th scope="col" className="fi-c">유형</th>
                <th scope="col" className="fi-c">결과</th>
                <th scope="col">시리즈</th>
                <th scope="col" className="fi-c">동작</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((r) => {
                const okN = r.series.filter((s) => s.ok).length;
                const failN = r.series.filter((s) => !s.ok).length;
                const retryable = r.series.some((s) => !s.ok && s.source !== "EXCEL");
                const isOpen = expanded.has(r.id);
                return (
                  <RunRow
                    key={r.id}
                    run={r}
                    okN={okN}
                    failN={failN}
                    retryable={retryable && isLoggedIn}
                    isOpen={isOpen}
                    onToggle={() => toggle(r.id)}
                    onRetry={() => handleRetry(r.id)}
                    busy={retrying && retryId === r.id}
                  />
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function RunRow({
  run,
  okN,
  failN,
  retryable,
  isOpen,
  onToggle,
  onRetry,
  busy,
}: {
  run: RunView;
  okN: number;
  failN: number;
  retryable: boolean;
  isOpen: boolean;
  onToggle: () => void;
  onRetry: () => void;
  busy: boolean;
}) {
  return (
    <>
      <tr style={{ cursor: "pointer" }} onClick={onToggle}>
        <td className="fi-mono">{run.startedAt}</td>
        <td className="fi-c">
          <span className="fi-badge fi-badge-neutral">{TRIGGER_LABEL[run.trigger] ?? run.trigger}</span>
        </td>
        <td className="fi-c">
          <span className={`fi-badge ${run.ok ? "fi-badge-success" : "fi-badge-danger"}`}>
            {run.ok ? "정상" : "실패"}
          </span>
        </td>
        <td className="fi-td-muted">
          성공 {okN}
          {failN > 0 && <span style={{ color: "var(--color-danger)" }}> · 실패 {failN}</span>}
          <span className="fi-hint"> · {isOpen ? "접기" : "상세"}</span>
        </td>
        <td className="fi-c" onClick={(e) => e.stopPropagation()}>
          {retryable ? (
            <button className="fi-btn" onClick={onRetry} disabled={busy}>
              <Icon name="refresh" />
              {busy ? "재수집 중…" : "재수집"}
            </button>
          ) : (
            <span className="fi-hint">—</span>
          )}
        </td>
      </tr>
      {isOpen && (
        <tr>
          <td colSpan={5} style={{ background: "var(--color-gray-50)", padding: 0 }}>
            <div style={{ padding: "var(--space-3) var(--space-4)" }}>
              {run.series.length === 0 ? (
                <span className="fi-td-muted">상세 정보 없음</span>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-1-5)" }}>
                  {run.series.map((s) => (
                    <div key={s.seriesId} style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", fontSize: "var(--text-sm)" }}>
                      <span className={`fi-dot ${s.ok ? "fi-dot-success" : "fi-dot-danger"}`} />
                      <strong style={{ minWidth: "140px" }}>{s.label}</strong>
                      <span className="fi-badge fi-badge-info">{s.source}</span>
                      <span className="fi-mono">{s.rows}행</span>
                      {s.error && <span style={{ color: "var(--color-danger)" }}>{s.error}</span>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

const fieldStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "var(--space-1)",
  fontSize: "var(--text-sm)",
  fontWeight: "var(--font-semibold)",
};
const codeStyle: React.CSSProperties = {
  display: "inline-block",
  marginTop: "var(--space-1-5)",
  padding: "var(--space-1-5) var(--space-2-5)",
  background: "var(--color-gray-100)",
  borderRadius: "var(--radius-sm)",
  fontFamily: "var(--font-mono, monospace)",
  fontSize: "var(--text-sm)",
};
const inlineCode: React.CSSProperties = {
  background: "var(--color-gray-100)",
  padding: "1px 5px",
  borderRadius: "var(--radius-sm)",
  fontSize: "var(--text-xs)",
};
