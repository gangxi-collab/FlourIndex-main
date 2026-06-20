@echo off
cd /d "%~dp0"
echo [밀가루지수] DB 준비 중 (Prisma generate + db push + seed)...
call npm run setup
echo [밀가루지수] 개발 서버를 시작합니다 — http://localhost:3000
cmd /k npm run dev
