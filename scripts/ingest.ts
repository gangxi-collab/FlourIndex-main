// 수집 CLI — 주 1회(또는 수동) 외부 데이터 자동수집을 실행한다 (설계서 §09).
// 실행: npm run ingest                  (기본 룩백, .env 인증키 사용)
//       npm run ingest -- --dry          (적재 없이 수집·검증만)
//       npm run ingest -- --months 78 --replace  (풀 히스토리 백필 + 시드 교체)
// Prisma Client 가 .env 를 자동 로드하므로 별도 dotenv 설정 불필요.
import { runIngestion } from "../src/lib/ingest";
import { prisma } from "../src/lib/db";

/** 교체 대상 정규 시리즈 (자동수집되는 것만) */
const REPLACE_SERIES = ["flour_index", "fx_krw_usd", "wheat_import_cnf"];

function argValue(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  // --dry: DB 적재 없이 수집·검증만 (실연결 확인용)
  const dry = process.argv.includes("--dry");
  const months = Number(argValue("--months"));
  const lookbackMonths = Number.isFinite(months) && months > 0 ? months : undefined;

  // --replace: 적재 전, 대상 시리즈의 기존(시드 포함) 관측치를 모두 삭제 후 실데이터로 교체
  if (!dry && process.argv.includes("--replace")) {
    const del = await prisma.observation.deleteMany({
      where: { seriesId: { in: REPLACE_SERIES } },
    });
    console.log(`[ingest] 기존 관측치 ${del.count}행 삭제 (시드 교체)`);
  }

  const summary = await runIngestion({
    trigger: "schedule",
    persist: !dry,
    lookbackMonths,
  });
  console.log(
    `\n[ingest] run ${summary.runId} · ${summary.ok ? "성공" : "일부 실패"} · ` +
      `${summary.period.start}~${summary.period.end}`,
  );
  for (const s of summary.series) {
    const mark = s.ok ? "✓" : s.required ? "✗" : "○";
    const note = s.error
      ? `— ${s.error}`
      : s.ok && !summary.dryRun
        ? `(신규 ${s.inserted}·갱신 ${s.updated}·동일 ${s.unchanged})`
        : s.issues.length
          ? `— ${s.issues.join(", ")}`
          : "";
    console.log(
      `  ${mark} ${s.label} [${s.source}${s.usedFallback ? "·폴백" : ""}] ` +
        `${s.rows}행 ${note}`,
    );
  }
  // 필수 시리즈 실패 시 비정상 종료 코드 (CI·스케줄러 알림용)
  process.exit(summary.ok ? 0 : 1);
}

main().catch((e) => {
  console.error("[ingest] 치명 오류:", e);
  process.exit(1);
});
