// DB 시드 — 분석가 계정 + 앵커 시계열(2022~2024). `tsx prisma/seed.ts`로 실행.
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/auth-core";
import { anchorObservations } from "../src/lib/anchor-data";

const prisma = new PrismaClient();

async function main() {
  // 1) 분석가 시드 계정
  const email = "analyst@flourindex.app";
  await prisma.user.upsert({
    where: { email },
    update: {},
    create: {
      email,
      name: "정원가",
      passwordHash: hashPassword("flour1234"),
    },
  });

  // 2) 앵커 관측치 — 최초 부트스트랩 전용.
  //    실데이터(수집 적재)가 이미 있으면 절대 덮어쓰지 않는다. setup 재실행 시
  //    시드가 실데이터를 시드값으로 되돌리는 사고를 방지한다 (계보 무결성).
  const existing = await prisma.observation.count();
  if (existing === 0) {
    const rows = anchorObservations();
    await prisma.observation.createMany({
      data: rows.map((r) => ({ ...r, source: "SEED" })),
      skipDuplicates: true,
    });
    console.log(`✅ 시드 완료 — 계정 1, 관측치 ${rows.length}건 (초기 부트스트랩)`);
  } else {
    console.log(
      `ℹ️ 관측치 ${existing}건 존재 — 실데이터 보존을 위해 시드 스킵 (계정만 보장)`,
    );
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
