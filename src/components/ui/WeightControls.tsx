"use client";

import type { Weights } from "@/lib/types";

const TRACKS: Array<{ key: keyof Weights; label: string; badge: "a" | "b" | "c" }> = [
  { key: "trackA", label: "트랙 A · 원가", badge: "a" },
  { key: "trackB", label: "트랙 B · 선행", badge: "b" },
  { key: "trackC", label: "트랙 C · 관성", badge: "c" },
];

export function WeightControls({
  weights,
  asymmetric,
  onWeights,
  onAsymmetric,
  idPrefix,
}: {
  weights: Weights;
  asymmetric: boolean;
  onWeights: (w: Weights) => void;
  onAsymmetric: (b: boolean) => void;
  idPrefix: string;
}) {
  return (
    <>
      <div className="fi-row-flex">
        <div>
          <div className="fi-card-eyebrow">가중치 조정</div>
          <div className="fi-hint">바꾸면 앙상블·차트가 즉시 갱신됩니다</div>
        </div>
        <label className="fi-toggle">
          <input
            type="checkbox"
            checked={asymmetric}
            onChange={(e) => onAsymmetric(e.target.checked)}
          />
          <span className="fi-hint">비대칭 보정 (하방경직성)</span>
        </label>
      </div>
      <div className="fi-grid fi-g3" style={{ marginTop: "var(--space-1-5)" }}>
        {TRACKS.map((t) => {
          const id = `${idPrefix}-${t.badge}`;
          return (
            <div key={t.key}>
              <div className="fi-slider-label">
                <label htmlFor={id}>
                  {t.label}{" "}
                  <span className={`fi-badge fi-badge-${t.badge}`}>{t.badge.toUpperCase()}</span>
                </label>
                <span className="fi-sval">{weights[t.key]}%</span>
              </div>
              <input
                id={id}
                className="fi-range"
                type="range"
                min={0}
                max={100}
                value={weights[t.key]}
                aria-label={`${t.label} 가중치 퍼센트`}
                onChange={(e) => onWeights({ ...weights, [t.key]: Number(e.target.value) })}
              />
            </div>
          );
        })}
      </div>
    </>
  );
}
