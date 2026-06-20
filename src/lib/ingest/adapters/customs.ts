// 관세청 수출입무역통계 어댑터 — 원맥 CNF 도입단가.
// 관세청은 단가를 직접 주지 않으므로 수입금액 ÷ 수입중량 으로 CNF 단가(USD/톤)를 산출한다.
// 이 값이 트랙 A 원가식의 핵심 입력이다 (설계서 §05). HS 1001(밀·메슬린)은 국제표준 안정 코드.
import type { Observation } from "../types";
import { IngestError } from "../types";
import { monthRange } from "../period";
import { httpText, type HttpFn } from "../http";

// 관세청_수출입무역통계(품목별) — 실측 확정 엔드포인트.
const BASE = "https://apis.data.go.kr/1220000/Itemtrade/getItemtradeList";

export interface CustomsConfig {
  serviceKey: string;
  seriesId: string;
  /** HS 부호 (기본 1001 = 밀·메슬린) */
  hsCode?: string;
}

/** 단순 XML 단일 태그 값 추출 (외부 의존성 없이) */
function tagValue(xml: string, name: string): number {
  const m = xml.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
  if (!m) return 0;
  const n = Number(m[1].replace(/,/g, "").trim());
  return Number.isFinite(n) ? n : 0;
}

/** 문자열 태그 값 추출 */
function tagText(xml: string, name: string): string {
  const m = xml.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
  return m ? m[1].trim() : "";
}

/** <item>…</item> 블록들을 분리 */
function items(xml: string): string[] {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => m[1]);
}

/** 관세청 어댑터 — (start, end: YYYYMM) → Observation[] (월별 CNF 단가) */
export function customsAdapter(cfg: CustomsConfig, http: HttpFn = fetch) {
  const hsCode = cfg.hsCode ?? "1001";
  return async function fetchCustoms(
    start: string,
    end: string,
  ): Promise<Observation[]> {
    if (!cfg.serviceKey) {
      throw new IngestError("CUSTOMS_SERVICE_KEY 미설정 — 자동연결 불가");
    }
    const out: Observation[] = [];
    // 월별로 질의하여 월 시계열을 구성한다 (API는 기간 합계를 반환하므로 1개월 단위 호출)
    for (const ym of monthRange(start, end)) {
      const q = new URLSearchParams({
        serviceKey: cfg.serviceKey,
        strtYymm: ym,
        endYymm: ym,
        hsSgn: hsCode,
      });
      const xml = await httpText(`${BASE}?${q.toString()}`, 20_000, http);
      if (/<resultCode>(?!00)/.test(xml)) {
        const code = xml.match(/<resultMsg>([\s\S]*?)<\/resultMsg>/)?.[1] ?? "오류";
        throw new IngestError(`관세청 오류: ${code.trim()}`);
      }
      // hsSgn 하위 세부 품목이 여러 행이며, 응답에 합계행(hsCode "-")이 포함된다.
      // 합계행을 더하면 2배 중복되므로 HS부호가 숫자인 세부행만 합산한다. (실측 확정)
      // 단위: impDlr=USD, impWgt=kg → CNF(USD/톤) = impDlr × 1000 / impWgt
      let impUsd = 0; // 수입금액 (USD)
      let impKg = 0; // 수입중량 (kg)
      for (const it of items(xml)) {
        if (!/^\d+$/.test(tagText(it, "hsCode"))) continue; // 합계행 제외
        impUsd += tagValue(it, "impDlr");
        impKg += tagValue(it, "impWgt");
      }
      if (impKg > 0) {
        const cnf = (impUsd * 1000) / impKg; // → USD/톤
        out.push({
          seriesId: cfg.seriesId,
          obsDate: `${ym.slice(0, 4)}-${ym.slice(4, 6)}`,
          value: Math.round(cnf * 100) / 100,
          source: "CUSTOMS",
          unit: "USD/ton",
          raw: { ym, impUsd, impKg },
        });
      }
    }
    if (out.length === 0) throw new IngestError("관세청 수집 결과 없음");
    return out;
  };
}
