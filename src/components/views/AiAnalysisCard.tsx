"use client";

// AI 분석 카드 — 버튼 클릭 시 서버 액션을 호출해 예측 해설을 받아 표시.
// 디자인 토큰만 사용 (헌법 제16조). 버튼 48px·키보드 접근성 (제19조).

import { useState, useTransition } from "react";
import { Icon } from "@/components/ui/Icon";
import { analyzeForecast, type AnalyzeResult } from "@/app/actions/analyze";

export function AiAnalysisCard() {
  const [result, setResult] = useState<AnalyzeResult | null>(null);
  const [isPending, startTransition] = useTransition();

  const run = () => {
    startTransition(async () => {
      const r = await analyzeForecast();
      setResult(r);
    });
  };

  return (
    <section
      className="fi-card"
      style={{ marginTop: "var(--space-4)" }}
      aria-label="AI 예측 분석"
    >
      <div className="fi-card-head">
        <div>
          <div className="fi-card-eyebrow">AI 분석</div>
          <div className="fi-card-title">예측 수치를 해설로</div>
        </div>
        <span className="fi-badge fi-badge-info">Gemini</span>
      </div>

      <p className="fi-hint" style={{ marginBottom: "var(--space-3)" }}>
        현재 예측 수치·시나리오·동인을 근거로 요약과 리스크, 권고를 생성합니다.
      </p>

      <button
        type="button"
        className="fi-btn fi-btn-primary fi-btn-lg"
        onClick={run}
        disabled={isPending}
        aria-busy={isPending}
      >
        {isPending ? (
          <>
            <span className="fi-spinner" aria-hidden="true" />
            분석 중…
          </>
        ) : (
          <>
            <Icon name="chart" />
            {result ? "다시 분석" : "AI 분석 실행"}
          </>
        )}
      </button>

      {result && !result.ok && (
        <div
          className={`fi-alert ${result.reason === "error" ? "fi-alert-danger" : "fi-alert-warning"}`}
          role="alert"
          style={{ marginTop: "var(--space-4)" }}
        >
          <Icon name="warn" />
          <div>
            <div className="fi-alert-title">
              {result.reason === "no_key"
                ? "API 키 미설정"
                : result.reason === "unauthorized"
                  ? "권한 없음"
                  : "분석 실패"}
            </div>
            {result.message}
          </div>
        </div>
      )}

      {result && result.ok && (
        <div style={{ marginTop: "var(--space-4)" }}>
          <div className="fi-alert fi-alert-info" role="status">
            <Icon name="info" />
            <div>
              <div className="fi-alert-title">요약</div>
              {result.summary}
            </div>
          </div>

          {result.risks.length > 0 && (
            <div style={{ marginTop: "var(--space-4)" }}>
              <div
                className="fi-card-eyebrow"
                style={{ marginBottom: "var(--space-2)" }}
              >
                리스크 요인
              </div>
              <ul
                style={{
                  margin: 0,
                  paddingLeft: "var(--space-5)",
                  fontSize: "var(--text-sm)",
                  lineHeight: "var(--leading-relaxed)",
                  color: "var(--color-gray-700)",
                }}
              >
                {result.risks.map((risk, i) => (
                  <li key={i}>{risk}</li>
                ))}
              </ul>
            </div>
          )}

          <div
            className="fi-alert fi-alert-success"
            role="note"
            style={{ marginTop: "var(--space-4)" }}
          >
            <Icon name="check" />
            <div>
              <div className="fi-alert-title">권고</div>
              {result.recommendation}
            </div>
          </div>

          <div
            className="fi-hint"
            style={{ marginTop: "var(--space-3)" }}
          >
            분석 기준 {result.asOf} · AI 생성 해설은 참고용이며 예측 수치 자체를
            대체하지 않습니다.
          </div>
        </div>
      )}
    </section>
  );
}
