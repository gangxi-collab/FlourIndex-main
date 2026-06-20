// 인증 코어 — Node crypto만 사용하는 순수 모듈 (next/headers 비의존).
// 시드 스크립트·서버 액션 양쪽에서 안전하게 import 가능.
import {
  scryptSync,
  randomBytes,
  timingSafeEqual,
  createHmac,
} from "node:crypto";
import type { SessionUser } from "./types";

export const SESSION_COOKIE = "fi_session";

/** 세션 유효기간(초) — 토큰 내부 만료(exp)와 쿠키 maxAge에 공통 적용 */
export const SESSION_TTL_SEC = 60 * 60 * 8; // 8시간

/** HMAC 서명 키 — 운영 환경에서는 SESSION_SECRET 미설정을 거부 (헌법 제6조) */
const sessionSecret = (): string => {
  const s = process.env.SESSION_SECRET;
  if (s && s.length > 0) return s;
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "SESSION_SECRET이 설정되지 않았습니다. 운영 환경에서는 필수입니다.",
    );
  }
  return "dev-only-insecure-secret";
};

/** 비밀번호 → "salt:hash" (scrypt, 네이티브 의존 없음) */
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

/** 비밀번호 검증 (타이밍 안전 비교) */
export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const test = scryptSync(password, salt, 64);
  const orig = Buffer.from(hash, "hex");
  return orig.length === test.length && timingSafeEqual(orig, test);
}

/** 토큰 내부에 서명되는 페이로드 (사용자 + 만료시각) */
interface SessionPayload extends SessionUser {
  /** 만료 epoch(초) — 서버측 검증으로 탈취 토큰 무한 재사용 방지 */
  exp: number;
}

/** 세션 토큰 발급 — payload.HMAC(payload). 페이로드에 만료(exp)를 포함한다. */
export function signSession(user: SessionUser, ttlSec = SESSION_TTL_SEC): string {
  const data: SessionPayload = {
    id: user.id,
    email: user.email,
    name: user.name,
    exp: Math.floor(Date.now() / 1000) + ttlSec,
  };
  const payload = Buffer.from(JSON.stringify(data)).toString("base64url");
  const sig = createHmac("sha256", sessionSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

/** 세션 토큰 검증 → 사용자 정보 또는 null (서명·만료 모두 확인) */
export function verifySession(token: string | undefined): SessionUser | null {
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = createHmac("sha256", sessionSecret())
    .update(payload)
    .digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(
      Buffer.from(payload, "base64url").toString(),
    ) as Partial<SessionPayload>;
    // 만료 검증 — exp 누락(구버전 토큰)이거나 지났으면 무효 → 재로그인 유도
    if (typeof data.exp !== "number" || data.exp * 1000 < Date.now()) {
      return null;
    }
    if (!data.id || !data.email || !data.name) return null;
    return { id: data.id, email: data.email, name: data.name };
  } catch {
    return null;
  }
}
