// 경량 MIDAS — Nowcast(h=0) 보강용 일별 환율 신호 (스키마 변경 없음).
// ECOS 일별 대원화환율(731Y001/D/0000001)을 실시간 조회해, 최근일에 더 큰 가중을 둔
// 혼합주기(일간→월간) 추정으로 "월간 발표 전에 이미 움직인 환율"을 포착한다 (방법론 05장).
// 일별 선물(CBOT)은 무료 일간이 없어 환율만 반영하는 경량판.

const BASE = "https://ecos.bok.or.kr/api/StatisticSearch";

export interface MidasFxSignal {
  /** 최근 일별환율(가중) 대비 직전 월간환율의 변화율 (소수, 예 +0.012 = +1.2%) */
  fxChangePct: number;
  /** 최신 일자 (YYYY-MM-DD) */
  asOf: string;
  /** 사용한 일별 관측 수 */
  days: number;
}

function yyyymmdd(d: Date): string {
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * 일별 환율 MIDAS 신호 — 최근 ~60일 일별환율을 최근일 가중평균해 직전 월간환율과 비교.
 * @param lastMonthlyFx 직전 확정 월간 원/달러(매매기준율)
 * @returns 신호 또는 null(키 없음·조회 실패 → Nowcast가 월간만으로 폴백)
 */
export async function getMidasFxSignal(
  lastMonthlyFx: number,
): Promise<MidasFxSignal | null> {
  const key = process.env.ECOS_API_KEY;
  if (!key || !lastMonthlyFx) return null;

  const now = new Date();
  const start = new Date(now.getTime() - 60 * 24 * 3600 * 1000);
  const url =
    `${BASE}/${key}/json/kr/1/100/731Y001/D/` +
    `${yyyymmdd(start)}/${yyyymmdd(now)}/0000001`;

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    const res = await fetch(url, { signal: ctrl.signal, cache: "no-store" });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as Record<string, unknown>;
    if ("RESULT" in data) return null; // ECOS 오류(데이터 없음 등)
    const rows = (data.StatisticSearch as { row?: Array<{ TIME?: string; DATA_VALUE?: string }> })?.row;
    if (!Array.isArray(rows) || rows.length === 0) return null;

    // 시간순 정렬 후 최근일 가중(지수감쇠 0.9 — 최근일이 가장 무겁다)
    const pts = rows
      .filter((r) => r.TIME && r.DATA_VALUE)
      .map((r) => ({ t: String(r.TIME), v: Number(r.DATA_VALUE) }))
      .filter((p) => Number.isFinite(p.v))
      .sort((a, b) => a.t.localeCompare(b.t));
    if (pts.length === 0) return null;

    const decay = 0.9;
    let wsum = 0;
    let acc = 0;
    for (let i = 0; i < pts.length; i++) {
      const age = pts.length - 1 - i; // 0 = 최신
      const w = decay ** age;
      acc += w * pts[i].v;
      wsum += w;
    }
    const midasFx = acc / wsum;
    const fxChangePct = (midasFx - lastMonthlyFx) / lastMonthlyFx;
    const last = pts[pts.length - 1].t;
    return {
      fxChangePct,
      asOf: `${last.slice(0, 4)}-${last.slice(4, 6)}-${last.slice(6, 8)}`,
      days: pts.length,
    };
  } catch {
    return null; // 네트워크/파싱 실패 시 폴백
  }
}
