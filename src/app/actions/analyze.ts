"use server";

// AI 분석 — 대시보드 예측 수치를 Gemini에 넘겨 사람이 읽을 해설로 변환한다.
// 모델이 예측을 다시 하지 않는다(환각 방지): buildModel이 낸 수치만 근거로 사용.
// 헌법 제3조(도메인 격리)·제6조(세션·보안). 키는 서버 환경변수에만 존재.

import { GoogleGenAI, Type, ApiError } from "@google/genai";
import { getSeries } from "@/lib/series";
import { buildModel } from "@/lib/forecast";
import { DRIVERS, SOURCES } from "@/lib/sources";
import { getSessionUser } from "@/lib/auth";
import type { SeriesData, Weights } from "@/lib/types";

/** 대시보드와 동일한 기본 가중치 (DashboardView와 일치 유지) */
const DEFAULT_WEIGHTS: Weights = { trackA: 15, trackB: 35, trackC: 50 };

// Google AI Studio(Gemini) 모델 — 빠르고 비용 효율적. 필요 시 변경 가능.
const MODEL_ID = "gemini-2.5-flash";

/** AI 분석 결과 (UI 표시용) */
export type AnalyzeResult =
  | {
      ok: true;
      /** 한 문단 핵심 요약 */
      summary: string;
      /** 모니터링이 필요한 리스크 요인 */
      risks: string[];
      /** 실무 권고 한 줄 */
      recommendation: string;
      /** 분석 기준 시각 (Asia/Seoul) */
      asOf: string;
    }
  | { ok: false; reason: "no_key" | "unauthorized" | "error"; message: string };

/** Gemini 구조화 출력 스키마 (responseSchema) */
const OUTPUT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    summary: { type: Type.STRING },
    risks: { type: Type.ARRAY, items: { type: Type.STRING } },
    recommendation: { type: Type.STRING },
  },
  required: ["summary", "risks", "recommendation"],
  propertyOrdering: ["summary", "risks", "recommendation"],
};

/** 현재 예측 상태를 프롬프트용 텍스트로 직렬화 */
function buildContext(series: SeriesData): string {
  const model = buildModel(series);
  const fut = model.forecastFuture(DEFAULT_WEIGHTS, true);
  const N = series.flourIndex.length;
  const cur = series.flourIndex[N - 1];
  const next = fut.find((r) => r.h === 1)?.base ?? cur;
  const n3 = fut.find((r) => r.h === 3)?.base ?? cur;
  const d1 = ((next - cur) / cur) * 100;
  const d3 = ((n3 - cur) / cur) * 100;
  const okN = SOURCES.filter((s) => s.status === "ok").length;
  const stale = SOURCES.filter((s) => s.status !== "ok").map(
    (s) => `${s.name}(${s.status}, 최신 ${s.last})`,
  );

  const scenarioRows = fut
    .filter((r) => r.h >= 1)
    .map((r) => `  +${r.h}개월: 하방 ${r.bear} / 기준 ${r.base} / 상방 ${r.bull}`)
    .join("\n");

  const driverRows = DRIVERS.map((d) => `  ${d.name}: ${d.pct}%`).join("\n");

  return [
    `[밀가루지수 예측 현황] (지수 2020=100, 기준월 ${series.months[N - 1]})`,
    `현재 밀가루지수: ${cur.toFixed(1)}`,
    `익월(h+1) 예측: ${next.toFixed(1)} (현재 대비 ${d1 >= 0 ? "+" : ""}${d1.toFixed(2)}%)`,
    `3개월(h+3) 예측: ${n3.toFixed(1)} (현재 대비 ${d3 >= 0 ? "+" : ""}${d3.toFixed(2)}%)`,
    `앙상블 가중치: A ${DEFAULT_WEIGHTS.trackA}% / B ${DEFAULT_WEIGHTS.trackB}% / C ${DEFAULT_WEIGHTS.trackC}% · 비대칭 보정 ON`,
    ``,
    `[시나리오 경로]`,
    scenarioRows,
    ``,
    `[주요 동인(Driver) 기여도]`,
    driverRows,
    ``,
    `[데이터 신선도] 9개 소스 중 ${okN}개 정상`,
    stale.length ? `점검 필요: ${stale.join(", ")}` : `모든 소스 정상`,
  ].join("\n");
}

const SYSTEM_PROMPT = [
  "당신은 제분업계 가격 예측 대시보드의 분석 어시스턴트입니다.",
  "주어진 예측 수치만을 근거로 한국어 해설을 작성하세요. 새로운 숫자를 만들어내거나 외부 지식으로 수치를 추정하지 마세요.",
  "- summary: 현재 지수와 향후 전망을 2~3문장으로 요약 (방향성·폭 중심).",
  "- risks: 모니터링이 필요한 리스크 요인 2~4개. 각 항목은 한 문장. 동인 기여도·데이터 신선도·시나리오 폭을 근거로.",
  "- recommendation: 실무자가 취할 행동을 한 문장으로.",
  "전문적이되 간결하게. 과장·확정적 단정은 피하고 예측의 불확실성을 존중하세요.",
].join("\n");

/** 대시보드 예측을 AI가 해설 */
export async function analyzeForecast(): Promise<AnalyzeResult> {
  // 헌법 제6조: 인증된 사용자만 (대시보드는 보호 영역)
  const user = await getSessionUser();
  if (!user) {
    return { ok: false, reason: "unauthorized", message: "로그인이 필요합니다." };
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return {
      ok: false,
      reason: "no_key",
      message: "GEMINI_API_KEY가 설정되지 않았습니다. .env에 키를 추가하세요.",
    };
  }

  const series = await getSeries();
  const context = buildContext(series);
  const asOf = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date());

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: MODEL_ID,
      contents: context,
      config: {
        systemInstruction: SYSTEM_PROMPT,
        responseMimeType: "application/json",
        responseSchema: OUTPUT_SCHEMA,
        maxOutputTokens: 2048,
      },
    });

    const text = response.text;
    if (!text) {
      return { ok: false, reason: "error", message: "AI 응답이 비어 있습니다." };
    }
    const parsed = JSON.parse(text) as {
      summary: string;
      risks: string[];
      recommendation: string;
    };

    return {
      ok: true,
      summary: parsed.summary,
      risks: Array.isArray(parsed.risks) ? parsed.risks : [],
      recommendation: parsed.recommendation,
      asOf,
    };
  } catch (err) {
    // 구조화 로그 (민감정보 제외 — 헌법 제14조)
    console.error(
      JSON.stringify({
        event: "ai_analyze_failed",
        message: err instanceof Error ? err.message : String(err),
        at: new Date().toISOString(),
      }),
    );
    let message = "AI 분석 중 오류가 발생했습니다. 잠시 후 다시 시도해주세요.";
    if (err instanceof ApiError) {
      if (err.status === 400 || err.status === 401 || err.status === 403) {
        message = "API 키가 유효하지 않습니다. GEMINI_API_KEY를 확인하세요.";
      } else if (err.status === 429) {
        message = "요청이 많아 일시적으로 제한되었습니다. 잠시 후 다시 시도해주세요.";
      }
    }
    return { ok: false, reason: "error", message };
  }
}
