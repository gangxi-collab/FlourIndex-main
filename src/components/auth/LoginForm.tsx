"use client";

import { useActionState } from "react";
import { loginAction, type LoginState } from "@/app/actions/auth";
import { Icon } from "@/components/ui/Icon";

export function LoginForm({ next }: { next: string }) {
  const [state, formAction, pending] = useActionState<LoginState, FormData>(
    loginAction,
    {},
  );

  return (
    <form action={formAction}>
      <input type="hidden" name="next" value={next} />

      {state.error ? (
        <div className="fi-alert fi-alert-danger" role="alert" style={{ marginBottom: "var(--space-4)" }}>
          <Icon name="warn" />
          <div>{state.error}</div>
        </div>
      ) : null}

      <div className="fi-field">
        <label className="fi-label" htmlFor="email">
          이메일<span className="req" aria-hidden="true">*</span>
        </label>
        <input
          className="fi-input"
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          placeholder="이메일 입력"
          required
        />
      </div>

      <div className="fi-field">
        <label className="fi-label" htmlFor="password">
          비밀번호<span className="req" aria-hidden="true">*</span>
        </label>
        <input
          className="fi-input"
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder="비밀번호 입력"
          required
        />
      </div>

      <button
        type="submit"
        className="fi-btn fi-btn-primary fi-btn-lg"
        disabled={pending}
        style={{ marginTop: "var(--space-2)" }}
      >
        {pending ? "로그인 중…" : "로그인"}
      </button>
    </form>
  );
}
