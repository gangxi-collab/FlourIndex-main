// 서버 전용 세션 헬퍼 — 쿠키에서 현재 로그인 사용자를 읽는다.
import { cookies } from "next/headers";
import { SESSION_COOKIE, verifySession } from "./auth-core";
import type { SessionUser } from "./types";

export { SESSION_COOKIE } from "./auth-core";

/** 현재 요청의 세션 사용자 (없으면 null) */
export async function getSessionUser(): Promise<SessionUser | null> {
  const store = await cookies();
  return verifySession(store.get(SESSION_COOKIE)?.value);
}
