"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import {
  verifyPassword,
  signSession,
  SESSION_COOKIE,
  SESSION_TTL_SEC,
} from "@/lib/auth-core";

export interface LoginState {
  error?: string;
}

/** 로그인 — 이메일+비밀번호 검증 후 세션 쿠키 설정 */
export async function loginAction(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const nextRaw = String(formData.get("next") ?? "/");
  const next = nextRaw.startsWith("/") ? nextRaw : "/";

  if (!email || !password) {
    return { error: "이메일과 비밀번호를 모두 입력해주세요." };
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !verifyPassword(password, user.passwordHash)) {
    // 개발자 로그(구조화)는 민감정보 제외 — 비밀번호 미기록 (헌법 제14조)
    console.warn(
      JSON.stringify({
        event: "login_failed",
        email,
        at: new Date().toISOString(),
      }),
    );
    return { error: "이메일 또는 비밀번호가 올바르지 않습니다." };
  }

  const token = signSession({ id: user.id, email: user.email, name: user.name });
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production", // HTTPS 전송 강제 (운영)
    path: "/",
    maxAge: SESSION_TTL_SEC, // 토큰 내부 만료(exp)와 동일
  });

  redirect(next);
}

/** 로그아웃 — 세션 쿠키 삭제 */
export async function logoutAction(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  redirect("/");
}
