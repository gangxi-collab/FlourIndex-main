import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { LoginForm } from "@/components/auth/LoginForm";
import { Icon } from "@/components/ui/Icon";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const params = await searchParams;
  const next = params.next && params.next.startsWith("/") ? params.next : "/";

  const user = await getSessionUser();
  if (user) redirect(next);

  return (
    <main className="fi-auth-wrap">
      <div className="fi-auth-card">
        <div className="fi-auth-logo">
          <span className="fi-brand-mark">
            <Icon name="chart" />
          </span>
          <h1 className="fi-auth-title">밀가루지수 예측 시스템</h1>
          <p className="fi-auth-desc">원가전략 · 데이터분석</p>
        </div>

        <div className="fi-alert fi-alert-info" style={{ marginBottom: "var(--space-6)" }}>
          <Icon name="info" />
          <div>
            사내 계정으로 로그인하세요. 데모 계정 <strong>analyst@flourindex.app</strong> /{" "}
            <strong>flour1234</strong>. (사내 SSO 연동은 추후 제공)
          </div>
        </div>

        <LoginForm next={next} />

        <div className="fi-auth-links">
          <span>아이디 찾기</span>
          <span className="fi-auth-sep" aria-hidden="true">|</span>
          <span>비밀번호 찾기</span>
          <span className="fi-auth-sep" aria-hidden="true">|</span>
          <span>회원가입</span>
        </div>
      </div>
    </main>
  );
}
