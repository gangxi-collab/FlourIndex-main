"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { EXCEL_TEMPLATES } from "@/lib/sources";
import { validateRows, type CellValue, type ExcelValidation } from "@/lib/excel";
import { runIngestionAction } from "@/app/actions/ingest";
import { uploadSeriesAction, type UploadResult } from "@/app/actions/upload";
import { UPLOADABLE_SERIES } from "@/lib/ingest/upload";
import { Icon } from "@/components/ui/Icon";
import type { SourceStatus } from "@/lib/types";
import type { IngestionSummary } from "@/lib/ingest";

const STATUS_MAP: Record<
  SourceStatus["status"],
  { dot: string; text: string; badge: string }
> = {
  ok: { dot: "fi-dot-success", text: "정상", badge: "fi-badge-success" },
  warn: { dot: "fi-dot-warning", text: "점검", badge: "fi-badge-warning" },
  excel: { dot: "fi-dot-muted", text: "엑셀", badge: "fi-badge-neutral" },
  err: { dot: "fi-dot-danger", text: "오류", badge: "fi-badge-danger" },
};

function SourceTable({ kind, sources }: { kind: "ext" | "int"; sources: SourceStatus[] }) {
  const rows = sources.filter((s) => s.kind === kind);
  return (
    <div className="fi-table-wrap">
      <table>
        <thead>
          <tr>
            <th scope="col">데이터</th>
            <th scope="col">출처</th>
            <th scope="col">용도</th>
            <th scope="col" className="fi-c">연결</th>
            <th scope="col" className="fi-r">행</th>
            <th scope="col" className="fi-r">최신</th>
            <th scope="col" className="fi-c">상태</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => {
            const st = STATUS_MAP[s.status];
            return (
              <tr key={s.id}>
                <td>
                  <span style={{ display: "flex", alignItems: "center", gap: "var(--space-2)" }}>
                    <span className={`fi-dot ${st.dot}`} />
                    <strong>{s.name}</strong>
                  </span>
                </td>
                <td>
                  <span className={`fi-badge ${kind === "ext" ? "fi-badge-info" : "fi-badge-c"}`}>
                    {s.src}
                  </span>
                </td>
                <td className="fi-td-muted">{s.role}</td>
                <td className="fi-c">
                  <span className={`fi-badge ${s.auto ? "fi-badge-success" : "fi-badge-neutral"}`}>
                    {s.auto ? "자동" : "수동"}
                  </span>
                </td>
                <td className="fi-r fi-mono">{s.rows}</td>
                <td className="fi-r fi-mono">{s.last}</td>
                <td className="fi-c">
                  <span className={`fi-badge ${st.badge}`}>{st.text}</span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function DataView({
  isLoggedIn,
  sources,
  lastRun,
}: {
  isLoggedIn: boolean;
  sources: SourceStatus[];
  lastRun: { date: string; time: string; ok: boolean } | null;
}) {
  const [dragOver, setDragOver] = useState(false);
  const [status, setStatus] = useState<{ kind: "idle" | "reading" | "done" | "error"; msg: string }>({
    kind: "idle",
    msg: "",
  });
  const [validation, setValidation] = useState<ExcelValidation | null>(null);
  const [fileName, setFileName] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  // 한곳 업로드 — 대상 시리즈 선택 + 적재
  const [targetSeries, setTargetSeries] = useState(UPLOADABLE_SERIES[0].seriesId);
  const [uploadRows, setUploadRows] = useState<CellValue[][]>([]);
  const [uploadResult, setUploadResult] = useState<UploadResult | null>(null);
  const [uploadingFile, startUpload] = useTransition();

  const [ingesting, startIngest] = useTransition();
  const [summary, setSummary] = useState<IngestionSummary | null>(null);
  const [ingestError, setIngestError] = useState<string | null>(null);

  const okN = sources.filter((s) => s.status === "ok").length;
  const autoExtN = sources.filter((s) => s.kind === "ext" && s.auto).length;

  function handleIngest() {
    setIngestError(null);
    startIngest(async () => {
      const res = await runIngestionAction();
      if (res.ok) {
        setSummary(res.summary);
      } else {
        setIngestError(res.error);
        setSummary(null);
      }
    });
  }

  async function downloadTemplate(key: string) {
    const t = EXCEL_TEMPLATES.find((x) => x.key === key);
    if (!t) return;
    const XLSX = await import("xlsx");
    const ws = XLSX.utils.aoa_to_sheet([t.columns, ...t.sample]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "data");
    XLSX.writeFile(wb, `template_${t.key}.xlsx`);
  }

  async function handleFile(file: File) {
    setFileName(file.name);
    setStatus({ kind: "reading", msg: "읽는 중…" });
    try {
      const XLSX = await import("xlsx");
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const raw = XLSX.utils.sheet_to_json<CellValue[]>(ws, { header: 1, defval: null });
      const rows = raw.filter((r) => Array.isArray(r) && r.some((c) => c != null && c !== ""));
      const result = validateRows(rows);
      setValidation(result);
      setUploadRows(rows);
      setUploadResult(null);
      setStatus({
        kind: result.ok ? "done" : "error",
        msg: result.ok
          ? `검증 통과 · ${result.rowCount}행`
          : `${result.issues.length}개 문제 발견`,
      });
    } catch {
      setValidation(null);
      setUploadRows([]);
      setStatus({ kind: "error", msg: "파일을 읽을 수 없습니다. 양식을 확인해주세요." });
    }
  }

  function handleUpload() {
    if (!validation?.ok || uploadRows.length === 0) return;
    setUploadResult(null);
    startUpload(async () => {
      setUploadResult(await uploadSeriesAction(targetSeries, uploadRows));
    });
  }

  return (
    <>
      <div className="fi-page-intro">
        <h1 className="fi-page-h">데이터 수집</h1>
        <p className="fi-page-d">소스별 연결 상태와 엑셀 업로드 · 주 1회 자동 실행</p>
      </div>

      <div className="fi-grid fi-g4" style={{ marginBottom: "var(--space-4)" }}>
        <div className="fi-kpi">
          <div className="fi-kpi-label">연결 소스</div>
          <div className="fi-kpi-value">
            {sources.length}
            <span className="fi-kpi-unit">종</span>
          </div>
          <div className="fi-kpi-delta fi-flat">
            외부 {sources.filter((s) => s.kind === "ext").length} · 내부{" "}
            {sources.filter((s) => s.kind === "int").length}
          </div>
        </div>
        <div className="fi-kpi">
          <div className="fi-kpi-label">정상 상태</div>
          <div className="fi-kpi-value">
            {okN}
            <span className="fi-kpi-unit">/{sources.length}</span>
          </div>
          <div className="fi-kpi-delta fi-flat">자동연결 {autoExtN}종</div>
        </div>
        <div className="fi-kpi">
          <div className="fi-kpi-label">마지막 수집</div>
          <div className="fi-kpi-value">
            {lastRun ? lastRun.date : "—"}
            {lastRun && (
              <span className="fi-kpi-unit">{lastRun.time}</span>
            )}
          </div>
          <div className="fi-kpi-delta fi-flat">
            {lastRun ? (lastRun.ok ? "필수 전체 성공" : "일부 실패") : "수집 이력 없음"}
          </div>
        </div>
        <div className="fi-kpi">
          <div className="fi-kpi-label">수집 방식</div>
          <div className="fi-kpi-value" style={{ fontSize: "var(--text-xl)" }}>
            수동·주1회
          </div>
          <div className="fi-kpi-delta fi-flat">지금 수집 / 스케줄</div>
        </div>
      </div>

      {!isLoggedIn && (
        <div className="fi-alert fi-alert-info" role="status" style={{ marginBottom: "var(--space-4)" }}>
          <Icon name="lock" />
          <div>
            <div className="fi-alert-title">로그인 후 이용</div>
            데이터 수집 실행과 엑셀 업로드는 로그인이 필요합니다. 자료 열람은 그대로 가능합니다.{" "}
            <Link href="/login?next=/data" style={{ color: "var(--color-primary-600)", fontWeight: "var(--font-semibold)" }}>
              로그인하기 →
            </Link>
          </div>
        </div>
      )}

      <div className="fi-row-flex">
        <div className="fi-sub-h" style={{ margin: 0 }}>
          소스 상태
        </div>
        {isLoggedIn && (
          <button className="fi-btn" onClick={handleIngest} disabled={ingesting}>
            <Icon name="refresh" />
            {ingesting ? "수집 중…" : "지금 수집"}
          </button>
        )}
      </div>

      {ingestError && (
        <div className="fi-alert fi-alert-danger" role="alert" style={{ marginBottom: "var(--space-3)" }}>
          <Icon name="lock" />
          <div>{ingestError}</div>
        </div>
      )}

      {summary && (
        <div className="fi-card" style={{ marginBottom: "var(--space-4)" }}>
          <div className="fi-row-flex" style={{ marginTop: 0 }}>
            <div className="fi-card-eyebrow" style={{ margin: 0 }}>
              수집 결과 · run {summary.runId.slice(0, 8)}
            </div>
            <span className={`fi-badge ${summary.ok ? "fi-badge-success" : "fi-badge-warning"}`}>
              {summary.ok ? "필수 전체 성공" : "일부 실패"}
            </span>
          </div>
          <div className="fi-hint" style={{ marginBottom: "var(--space-2)" }}>
            기간 {summary.period.start}~{summary.period.end} · {summary.finishedAt.slice(0, 16).replace("T", " ")}
          </div>
          <div className="fi-table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">시리즈</th>
                  <th scope="col">출처</th>
                  <th scope="col" className="fi-r">행</th>
                  <th scope="col" className="fi-c">결과</th>
                  <th scope="col">비고</th>
                </tr>
              </thead>
              <tbody>
                {summary.series.map((s) => (
                  <tr key={s.seriesId}>
                    <td>
                      <strong>{s.label}</strong>
                      {!s.required && (
                        <span className="fi-badge fi-badge-neutral" style={{ marginLeft: "var(--space-2)" }}>
                          선택
                        </span>
                      )}
                    </td>
                    <td>
                      <span className="fi-badge fi-badge-info">{s.source}</span>
                      {s.usedFallback && (
                        <span className="fi-badge fi-badge-warning" style={{ marginLeft: "var(--space-1-5)" }}>
                          폴백
                        </span>
                      )}
                    </td>
                    <td className="fi-r fi-mono">{s.rows}</td>
                    <td className="fi-c">
                      <span className={`fi-badge ${s.ok ? "fi-badge-success" : "fi-badge-danger"}`}>
                        {s.ok ? "적재" : "실패"}
                      </span>
                    </td>
                    <td className="fi-td-muted" style={{ fontSize: "var(--text-sm)" }}>
                      {s.error
                        ? s.error
                        : s.ok
                          ? `신규 ${s.inserted} · 갱신 ${s.updated} · 동일 ${s.unchanged}${s.issues.length ? " · " + s.issues.join(" · ") : ""}`
                          : s.issues.length
                            ? s.issues.join(" · ")
                            : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="fi-sub-h">
        외부 자료 <span className="fi-badge fi-badge-info">External</span>
      </div>
      <SourceTable kind="ext" sources={sources} />

      <div className="fi-sub-h">
        내부 자료 <span className="fi-badge fi-badge-c">Internal</span>
        <span className="fi-hint" style={{ fontWeight: "var(--font-normal)" }}>
          {" "}— 자동 연동 불가 · 수동 엑셀 업로드 전용
        </span>
      </div>
      <SourceTable kind="int" sources={sources} />

      <div className="fi-sub-h">
        엑셀 양식 <span className="fi-hint" style={{ fontWeight: "var(--font-normal)" }}>— 표준 양식 다운로드</span>
      </div>
      <div className="fi-grid fi-g2">
        <div className="fi-card">
          <div className="fi-card-eyebrow">표준 양식</div>
          <div className="fi-card-title" style={{ marginBottom: "var(--space-2-5)" }}>
            양식 다운로드
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
            {EXCEL_TEMPLATES.map((t) => (
              <button key={t.key} className="fi-btn" onClick={() => downloadTemplate(t.key)}>
                <Icon name="download" />
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {isLoggedIn ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2-5)" }}>
            <label
              style={{
                fontSize: "var(--text-sm)",
                fontWeight: "var(--font-semibold)",
                display: "flex",
                flexDirection: "column",
                gap: "var(--space-1-5)",
              }}
            >
              업로드 대상 시리즈
              <select
                className="fi-input"
                value={targetSeries}
                onChange={(e) => setTargetSeries(e.target.value)}
              >
                <optgroup label="외부 자료">
                  {UPLOADABLE_SERIES.filter((s) => s.kind === "ext").map((s) => (
                    <option key={s.seriesId} value={s.seriesId}>
                      {s.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="내부 자료 (수동 전용)">
                  {UPLOADABLE_SERIES.filter((s) => s.kind === "int").map((s) => (
                    <option key={s.seriesId} value={s.seriesId}>
                      {s.label}
                    </option>
                  ))}
                </optgroup>
              </select>
            </label>
            <div
              className={`fi-drop${dragOver ? " drag" : ""}`}
              role="button"
            tabIndex={0}
            aria-label="엑셀 파일 업로드 — 클릭하거나 파일을 끌어다 놓으세요"
            onClick={() => inputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                inputRef.current?.click();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (e.dataTransfer.files.length) handleFile(e.dataTransfer.files[0]);
            }}
          >
            <Icon name="upload" />
            <div style={{ fontSize: "var(--text-sm)", fontWeight: "var(--font-semibold)", marginTop: "var(--space-1-5)" }}>
              엑셀 업로드
            </div>
            <div className="fi-hint">클릭 또는 드래그 · .xlsx / .csv</div>
            {status.kind !== "idle" && (
              <div
                role={status.kind === "error" ? "alert" : "status"}
                style={{
                  fontSize: "var(--text-sm)",
                  marginTop: "var(--space-2)",
                  fontWeight: "var(--font-medium)",
                  color:
                    status.kind === "error"
                      ? "var(--color-danger)"
                      : status.kind === "done"
                        ? "var(--color-success)"
                        : "var(--color-gray-500)",
                }}
              >
                {status.kind === "done" ? "✓ " : status.kind === "error" ? "⚠ " : ""}
                {status.msg}
              </div>
            )}
            <input
              ref={inputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              style={{ display: "none" }}
              onChange={(e) => {
                if (e.target.files?.length) handleFile(e.target.files[0]);
              }}
            />
            </div>
            <button
              className="fi-btn fi-btn-primary"
              onClick={handleUpload}
              disabled={!validation?.ok || uploadingFile}
              style={{ justifyContent: "center" }}
            >
              <Icon name="upload" />
              {uploadingFile
                ? "적재 중…"
                : `${UPLOADABLE_SERIES.find((s) => s.seriesId === targetSeries)?.label}(으)로 적재`}
            </button>
          </div>
        ) : (
          <div className="fi-drop" aria-disabled="true" style={{ opacity: 0.6, cursor: "not-allowed" }}>
            <Icon name="lock" />
            <div style={{ fontSize: "var(--text-sm)", fontWeight: "var(--font-semibold)", marginTop: "var(--space-1-5)" }}>
              업로드는 로그인 필요
            </div>
            <Link href="/login?next=/data" className="fi-hint" style={{ color: "var(--color-primary-600)" }}>
              로그인하기 →
            </Link>
          </div>
        )}
      </div>

      {uploadResult && (
        <div
          className={`fi-alert ${uploadResult.ok ? "fi-alert-success" : "fi-alert-danger"}`}
          role="status"
          style={{ marginTop: "var(--space-3)" }}
        >
          <Icon name={uploadResult.ok ? "check" : "lock"} />
          <div>
            {uploadResult.ok ? (
              <>
                <span className="fi-alert-title">
                  {UPLOADABLE_SERIES.find((s) => s.seriesId === uploadResult.seriesId)?.label} 적재 완료
                </span>
                {uploadResult.firstMonth}~{uploadResult.lastMonth} · {uploadResult.rows}행 (신규{" "}
                {uploadResult.inserted} · 갱신 {uploadResult.updated} · 동일 {uploadResult.unchanged})
                {uploadResult.issues.length > 0 && ` · ${uploadResult.issues.join(" · ")}`}
              </>
            ) : (
              uploadResult.error
            )}
          </div>
        </div>
      )}

      {validation && (
        <div style={{ marginTop: "var(--space-3)" }}>
          <div style={{ fontSize: "var(--text-sm)", marginBottom: "var(--space-1-5)" }}>
            <strong>{fileName}</strong> · {validation.rowCount}행{" "}
            <span className={`fi-badge ${validation.ok ? "fi-badge-success" : "fi-badge-danger"}`}>
              {validation.ok ? "통과" : "실패"}
            </span>
            {validation.issues.length > 0 && (
              <span style={{ color: "var(--color-danger)", marginLeft: "var(--space-2)" }}>
                {validation.issues.join(" · ")}
              </span>
            )}
          </div>
          <div className="fi-table-wrap" style={{ maxHeight: "240px" }}>
            <table>
              <thead>
                <tr>
                  {validation.headers.map((h, i) => (
                    <th key={i} scope="col">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {validation.preview.map((r, ri) => (
                  <tr key={ri}>
                    {validation.headers.map((_, ci) => (
                      <td key={ci} className={typeof r[ci] === "number" ? "fi-r" : ""}>
                        {r[ci] == null || r[ci] === "" ? (
                          <span className="fi-td-muted">∅</span>
                        ) : (
                          String(r[ci])
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
