// 외부 연결 계층 스모크 테스트 — 가짜 HTTP 로 어댑터 변환·폴백·검증을 선검증한다 (헌법 제8조).
// 실행: npm run test:ingest  (네트워크·DB 미접속, 순수 로직만 검사)
import { ecosAdapter } from "./adapters/ecos";
import { customsAdapter } from "./adapters/customs";
import { validateObservations } from "./validate";
import { runIngestion } from "./orchestrator";
import { buildJobs } from "./jobs";
import type { HttpFn } from "./http";

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean) {
  if (cond) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    console.error(`  ✗ ${name}`);
  }
}

/** 응답 본문을 주는 가짜 fetch */
function fakeHttp(body: string, contentType = "application/json"): HttpFn {
  return async () =>
    new Response(body, { status: 200, headers: { "content-type": contentType } });
}

async function main() {
  console.log("[smoke] ECOS 어댑터 — TIME·DATA_VALUE → 표준 변환");
  const ecos = ecosAdapter(
    { apiKey: "KEY", seriesId: "flour_index", statCode: "901Y009", itemCode: "X" },
    fakeHttp(
      JSON.stringify({
        StatisticSearch: {
          row: [
            { TIME: "202411", DATA_VALUE: "145.2", UNIT_NAME: "2020=100" },
            { TIME: "202412", DATA_VALUE: "145.8", UNIT_NAME: "2020=100" },
          ],
        },
      }),
    ),
  );
  const eRows = await ecos("202411", "202412");
  check("ECOS 2행 파싱", eRows.length === 2);
  check("ECOS obsDate 변환 202412→2024-12", eRows[1].obsDate === "2024-12");
  check("ECOS value 숫자화", eRows[0].value === 145.2 && eRows[0].source === "ECOS");

  console.log("[smoke] 관세청 어댑터 — 합계행 제외 + impDlr×1000/impWgt = CNF(USD/ton)");
  const customs = customsAdapter(
    { serviceKey: "KEY", seriesId: "wheat_import_cnf" },
    fakeHttp(
      "<response><header><resultCode>00</resultCode></header><body><items>" +
        "<item><hsCode>1001990000</hsCode><impDlr>20000</impDlr><impWgt>50000</impWgt></item>" +
        // 합계행(hsCode '-') — 제외되지 않으면 단가가 왜곡된다
        "<item><hsCode>-</hsCode><impDlr>999999</impDlr><impWgt>1</impWgt></item>" +
        "</items></body></response>",
      "application/xml",
    ),
  );
  const cRows = await customs("202412", "202412");
  // 숫자 HS행만: (20000 USD * 1000) / 50000 kg = 400 USD/ton
  check("관세청 합계행 제외 + CNF = 400", cRows.length === 1 && cRows[0].value === 400);
  check("관세청 단위 USD/ton", cRows[0].unit === "USD/ton");

  console.log("[smoke] 검증 게이트 — 중복·이상치");
  const dup = validateObservations([
    { seriesId: "x", obsDate: "2024-01", value: 100, source: "ECOS", unit: "" },
    { seriesId: "x", obsDate: "2024-01", value: 101, source: "ECOS", unit: "" },
  ]);
  check("중복 차단(ok=false)", dup.ok === false && dup.issues.some((i) => i.includes("중복")));

  console.log("[smoke] 오케스트레이터 — 인증키 없음 → 폴백 시도 → dryRun");
  // 키 없음 + 폴백 파일 없음 → 모든 시리즈 실패하되 run 은 중단되지 않아야 함
  const jobs = buildJobs({}, fakeHttp("{}"));
  const summary = await runIngestion({ persist: false, jobs, http: fakeHttp("{}") });
  check("dryRun 요약 반환", summary.dryRun === true && summary.series.length === jobs.length);
  check("필수 실패 시 ok=false (run 은 완주)", summary.ok === false);

  console.log(`\n[smoke] 결과: ${passed} 통과 / ${failed} 실패`);
  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error("[smoke] 예외:", e);
  process.exit(1);
});
