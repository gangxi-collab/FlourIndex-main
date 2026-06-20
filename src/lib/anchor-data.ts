// 앵커 시계열 (2022~2024 월별, 36개월) — UI 프로토타입의 실측 앵커와 동일.
// DB 시드의 단일 원천(Single Source of Truth)이며, 모델 단위 검증의 기준이 된다.
// 순수 모듈 — React·Node·DOM 비의존 (헌법 제3조).

import type { SeriesData } from "./types";

/** [연, 월] 36개 (2022-01 ~ 2024-12) */
const MONTHS: Array<[number, number]> = (() => {
  const out: Array<[number, number]> = [];
  for (const y of [2022, 2023, 2024]) {
    for (let m = 1; m <= 12; m++) out.push([y, m]);
  }
  return out;
})();

const monthLabel = (i: number): string =>
  `${String(MONTHS[i][0]).slice(2)}.${String(MONTHS[i][1]).padStart(2, "0")}`;

const indexOfMonth = (y: number, m: number): number =>
  MONTHS.findIndex((d) => d[0] === y && d[1] === m);

/** "YYYY-M" 키 객체 → {월인덱스: 값} */
function toIndexMap(anchors: Record<string, number>): Record<number, number> {
  const out: Record<number, number> = {};
  for (const key in anchors) {
    const [y, mo] = key.split("-").map(Number);
    out[indexOfMonth(y, mo)] = anchors[key];
  }
  return out;
}

/** 앵커 포인트 사이를 선형 보간하여 36개월 전 구간을 채운다. */
function interpolate(map: Record<number, number>): number[] {
  const keys = Object.keys(map)
    .map(Number)
    .sort((a, b) => a - b);
  const out: number[] = [];
  const first = keys[0];
  const last = keys[keys.length - 1];
  for (let i = 0; i < MONTHS.length; i++) {
    if (i <= first) {
      out.push(map[first]);
      continue;
    }
    if (i >= last) {
      out.push(map[last]);
      continue;
    }
    if (map[i] !== undefined) {
      out.push(map[i]);
      continue;
    }
    const lo = keys.filter((x) => x < i).pop() as number;
    const hi = keys.filter((x) => x > i)[0];
    out.push(
      Number((map[lo] + ((map[hi] - map[lo]) * (i - lo)) / (hi - lo)).toFixed(1)),
    );
  }
  return out;
}

// 실측 앵커 포인트 (프로토타입과 동일)
const WHEAT_ANCHORS: Record<string, number> = {
  "2022-1": 284, "2022-5": 419, "2022-9": 440, "2022-11": 298, "2022-12": 293,
  "2023-2": 440, "2023-6": 340, "2023-12": 300, "2024-6": 320, "2024-12": 310,
};
const IMPORT_ANCHORS: Record<string, number> = {
  "2022-1": 330, "2022-6": 408, "2022-9": 496, "2022-12": 470, "2023-2": 449,
  "2023-6": 430, "2023-12": 400, "2024-6": 390, "2024-12": 380,
};
const FX_ANCHORS: Record<string, number> = {
  "2022-1": 1195, "2022-6": 1270, "2022-9": 1395, "2022-10": 1425, "2022-12": 1320,
  "2023-1": 1245, "2023-5": 1330, "2023-11": 1300, "2024-8": 1340, "2024-11": 1380, "2024-12": 1430,
};
const FLOUR_ANCHORS: Record<string, number> = {
  "2022-6": 137.1, "2022-9": 154.1, "2022-12": 143.0, "2023-3": 148.0,
  "2023-9": 150.0, "2023-12": 149.0, "2024-6": 147.0, "2024-12": 145.0,
};

/** 36개월 앵커 SeriesData를 생성한다. */
export function buildAnchorSeries(): SeriesData {
  return {
    months: MONTHS.map((_, i) => monthLabel(i)),
    flourIndex: interpolate(toIndexMap(FLOUR_ANCHORS)),
    wheatImportCnf: interpolate(toIndexMap(IMPORT_ANCHORS)),
    fxKrwUsd: interpolate(toIndexMap(FX_ANCHORS)),
  };
}

/** 시드용: 시리즈ID → "YYYY-MM" → 값 (DB Observation 적재용) */
export function anchorObservations(): Array<{
  seriesId: string;
  obsDate: string;
  value: number;
}> {
  const series = buildAnchorSeries();
  const rows: Array<{ seriesId: string; obsDate: string; value: number }> = [];
  MONTHS.forEach(([y, m], i) => {
    const obsDate = `${y}-${String(m).padStart(2, "0")}`;
    rows.push({ seriesId: "flour_index", obsDate, value: series.flourIndex[i] });
    rows.push({ seriesId: "wheat_import_cnf", obsDate, value: series.wheatImportCnf[i] });
    rows.push({ seriesId: "fx_krw_usd", obsDate, value: series.fxKrwUsd[i] });
  });
  return rows;
}
