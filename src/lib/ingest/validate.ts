// 검증 게이트 — 자동·엑셀 구분 없이 적재 전 동일하게 적용한다 (설계서 §07).
// 형식·중복은 차단(ok=false), 과거 분포 ±3σ 이탈은 이상치로 플래그(경고)한다. 통과분만 저장소에 들어간다.
// 순수 모듈 — Prisma 비의존.
import type { Observation } from "./types";

export interface ValidationResult {
  ok: boolean;
  issues: string[];
  nRows: number;
  /** ±3σ 이탈로 플래그된 관측월 */
  flagged: string[];
}

const mean = (xs: number[]): number =>
  xs.reduce((a, b) => a + b, 0) / (xs.length || 1);

const pstdev = (xs: number[]): number => {
  if (xs.length === 0) return 0;
  const mu = mean(xs);
  return Math.sqrt(mean(xs.map((x) => (x - mu) ** 2)));
};

/**
 * @param obs     수집된 관측치
 * @param history 같은 시리즈의 과거 값(분포 기준). 6개 이상일 때만 ±3σ 기준으로 사용.
 */
export function validateObservations(
  obs: Observation[],
  history: number[] = [],
): ValidationResult {
  if (obs.length === 0) {
    return { ok: false, issues: ["수집 데이터 없음"], nRows: 0, flagged: [] };
  }
  const issues: string[] = [];

  // 형식 검사 (obsDate "YYYY-MM", 값 유한)
  const badFormat = obs.filter(
    (o) => !/^\d{4}-\d{2}$/.test(o.obsDate) || !Number.isFinite(o.value),
  );
  if (badFormat.length) issues.push(`형식 오류 ${badFormat.length}건`);

  // 중복 (같은 obsDate)
  const seen = new Set<string>();
  let duplicate = 0;
  for (const o of obs) {
    if (seen.has(o.obsDate)) duplicate++;
    seen.add(o.obsDate);
  }
  if (duplicate) issues.push(`중복 ${duplicate}건`);

  // ±3σ 이상치 (과거 분포 우선, 없으면 수집분 자체 분포)
  const base = history.length >= 6 ? history : obs.map((o) => o.value);
  const mu = mean(base);
  const sd = pstdev(base) || 1e-9;
  const flagged = obs
    .filter((o) => Math.abs(o.value - mu) > 3 * sd)
    .map((o) => o.obsDate);
  if (flagged.length) issues.push(`이상치 ${flagged.length}건(±3σ)`);

  // 형식·중복은 차단, 이상치는 경고(통과 허용)
  return {
    ok: badFormat.length === 0 && duplicate === 0,
    issues,
    nRows: obs.length,
    flagged,
  };
}
