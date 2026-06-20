// 인증 게이트 — 세션 쿠키가 없으면 로그인 화면으로 보낸다 (헌법 제6조).
// 엣지 런타임이라 node:crypto 의존 auth-core를 import할 수 없어 쿠키 "존재"만 검사한다.
// 서명·만료 검증은 (shell)/layout.tsx의 getSessionUser가 담당(2중 게이트).
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// auth-core.ts의 SESSION_COOKIE와 동일 (import 불가로 상수 동기화)
const SESSION_COOKIE = "fi_session";

export function middleware(req: NextRequest) {
  if (req.cookies.get(SESSION_COOKIE)?.value) {
    return NextResponse.next();
  }
  const loginUrl = new URL("/login", req.url);
  const next = req.nextUrl.pathname + req.nextUrl.search;
  if (next && next !== "/") loginUrl.searchParams.set("next", next);
  return NextResponse.redirect(loginUrl);
}

// 로그인 화면·API(cron은 자체 CRON_SECRET 인증)·정적 자산은 게이트 제외
export const config = {
  matcher: ["/((?!login|api|_next/static|_next/image|favicon.ico).*)"],
};
