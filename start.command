#!/bin/bash
# 밀가루지수 — macOS 실행 스크립트 (start.bat의 Mac 버전)
# Finder에서 더블클릭하거나 터미널에서 ./start.command 로 실행
cd "$(dirname "$0")" || exit 1

echo "[밀가루지수] 의존성 확인 중..."
if [ ! -d node_modules ]; then
  npm install || exit 1
fi

echo "[밀가루지수] DB 준비 중 (Prisma generate + migrate deploy + seed)..."
npm run setup || { echo "DB 준비 실패 — .env 의 DATABASE_URL / DIRECT_URL 을 확인하세요."; exit 1; }

echo "[밀가루지수] 개발 서버를 시작합니다 — http://localhost:3000"
npm run dev
