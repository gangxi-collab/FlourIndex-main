# 밀가루지수 예측 시스템 (FlourIndex)

원맥 국제시세·환율 등 선행지표로 밀가루 물가지수를 공식 통계 발표 이전에 선제 예측하는 사내 분석 대시보드입니다. (트랙 A 원가 · 트랙 B 선행지표 · 트랙 C 관성의 분업 앙상블 + 비대칭 보정)

## 기술 스택

- **Framework**: Next.js 15 (App Router) · TypeScript (Strict)
- **DB**: NeonDB (PostgreSQL) · **ORM**: Prisma
- **인증**: 세션 쿠키(HMAC 서명) + scrypt 비밀번호 해시
- **스타일**: Vanilla CSS + 디자인 토큰 (정부 디자인 가이드 KRDS 준수)

## 화면

- `/` 대시보드(예측 현황) · `/forecast` 예측 상세 · `/backtest` 백테스트 · `/data` 데이터 수집 · `/login` 로그인
- 비로그인 열람 허용, 데이터 수집·업로드 등 변경 액션 시점에만 로그인 요구

## 로컬 실행 방법

```bash
# 1) 의존성 설치
npm install

# 2) 환경변수 설정 — .env.example을 복사해 값 채우기
cp .env.example .env      # Windows PowerShell: Copy-Item .env.example .env
#   → .env 의 각 값을 채운다 (아래 "환경변수" 표 참고)

# 3) DB 준비 (Prisma 클라이언트 생성 + 마이그레이션 적용 + 시드)
npm run setup

# 4) 개발 서버 실행
npm run dev               # http://localhost:3000
```

> Windows에서는 `start.bat`을 실행하면 3)~4)가 자동으로 수행됩니다.

데모 계정: `analyst@flourindex.app` / `flour1234`

## 환경변수

`.env`에만 보관하며 절대 커밋하지 않습니다(`.gitignore`로 격리). 실제 값은 `.env.example`을 복사해 채웁니다.

| 변수 | 용도 | 출처 |
|------|------|------|
| `DATABASE_URL` | 런타임 쿼리 (풀러 연결) | Neon 콘솔 → Connection Details → **Pooled connection** (`-pooler` 호스트) |
| `DIRECT_URL` | Prisma 마이그레이션 (직결) | Neon 콘솔 → **Direct connection** |
| `SESSION_SECRET` | 세션 쿠키 HMAC 서명 키 | 무작위 32바이트+ 문자열 (`openssl rand -hex 32`) |

## 주요 스크립트

| 명령 | 설명 |
|------|------|
| `npm run dev` | 개발 서버 |
| `npm run build` | 프로덕션 빌드 (`prisma generate && next build`) |
| `npm run setup` | Prisma generate + migrate deploy + seed |
| `npm run db:seed` | 시드 데이터 적재 |

## 배포 (Vercel)

- Vercel 프로젝트 환경변수에 `DATABASE_URL`·`DIRECT_URL`·`SESSION_SECRET` 등록
- `postinstall`/`build`에서 `prisma generate`가 자동 수행됨
- 마이그레이션은 Neon에 사전 적용(`npm run db:migrate`) 후 배포

## 문서

- 개발 헌법: [constitution.md](constitution.md)
- 계획·설계·분석: `docs/`
- DB 결정 기록: [docs/adr/ADR-002-database-neondb.md](docs/adr/ADR-002-database-neondb.md)
