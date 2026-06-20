> 지침: 모든 내용은 반드시 한글로 작성합니다 (헌법 제0조).

# ADR-002 — 운영 데이터베이스로 NeonDB(PostgreSQL) 채택

- **상태**: 채택 (Accepted)
- **일자**: 2026-06-19
- **관련 조항**: 헌법 제18조(로컬 SQLite → 배포 전 DB 결정), 제12조(결정의 기록), 제11조(보안), 제4조(인프라 교체 가능성)

## 맥락 (Context)

밀가루지수 예측 시스템은 헌법 제18조에 따라 로컬 개발을 **SQLite**로 시작했다(ADR-001 참조). 이제 사용자 요청으로 운영 데이터베이스를 **NeonDB(서버리스 PostgreSQL)**로 확정한다. Prisma ORM 추상화(제4조) 덕분에 비즈니스 로직 변경 없이 DB 벤더만 교체할 수 있다.

## 결정 (Decision)

- DB 벤더: **NeonDB (PostgreSQL)**, 리전 `ap-southeast-1`.
- Prisma `datasource` provider: `sqlite` → `postgresql`.
- 연결 분리:
  - `DATABASE_URL` — **풀러(pooled)** 엔드포인트(`-pooler`). 애플리케이션 런타임 쿼리용(서버리스 연결 수 절약).
  - `DIRECT_URL` — **직결(non-pooled)** 엔드포인트. Prisma 마이그레이션용(`directUrl`).
- 기존 모델 2종(`User`, `Observation`)을 **타입 변경 없이 그대로 이관**. SQLite ↔ PostgreSQL 간 미세 조정 불필요(cuid `String`, `Int @default(autoincrement())`→serial, `Float`→double precision, `DateTime @default(now())`→timestamptz 모두 Prisma가 자동 매핑).
- 첫 마이그레이션 `20260619071827_init` 생성·적용. 시드(분석가 계정 1, 관측치 108건) 적재.

## 보안 (제11조)

- 자격증명은 `.env`에만 보관하며 `.gitignore`로 격리(`.env`, `.env*.local`). 소스·빌드 산출물에 하드코딩 0건(전수 Grep 확인).
- `.env.example`에는 플레이스홀더만 둔다.
- ⚠️ 본 비밀번호는 도입 과정에서 채팅에 평문 노출되었으므로 **Neon 콘솔에서 비밀번호 교체(rotate) 권장**.

## 결과 (Consequences)

- 장점: 운영 환경과 동일한 PostgreSQL로 개발·검증, 서버리스 자동 스케일, 풀러로 연결 누수 방지.
- 단점/주의: 로컬 개발에도 네트워크 연결 필요. 오프라인 개발이 필요하면 `.env`의 `DATABASE_URL`만 `file:./dev.db`로, provider를 `sqlite`로 임시 전환(별도 브랜치 권장).
- 데이터 접근은 전부 Prisma 클라이언트(`src/lib/db.ts` 싱글톤) 경유, 서버 전용(서버 컴포넌트·서버 액션). 클라이언트 컴포넌트 import 금지 유지.

## 대안 (Alternatives)

- Supabase(PostgreSQL): 동등 후보였으나 사용자가 NeonDB 자격증명을 제공해 Neon 채택.
- SQLite 유지: 운영 부적합(동시성·배포 환경), 제18조에 따라 배포 전 교체 대상.
