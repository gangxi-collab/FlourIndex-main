"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { logoutAction } from "@/app/actions/auth";
import type { SessionUser } from "@/lib/types";

interface NavItem {
  href: string;
  label: string;
  icon: string;
}
const NAV: Array<{ section: string; items: NavItem[] }> = [
  {
    section: "분석",
    items: [
      { href: "/", label: "대시보드", icon: "dashboard" },
      { href: "/forecast", label: "예측 상세", icon: "forecast" },
      { href: "/backtest", label: "백테스트", icon: "backtest" },
    ],
  },
  {
    section: "데이터",
    items: [
      { href: "/data", label: "데이터 수집", icon: "data" },
      { href: "/history", label: "수집 관리", icon: "refresh" },
    ],
  },
  {
    section: "도움말",
    items: [{ href: "/guide", label: "사용 설명서", icon: "info" }],
  },
];

const TITLES: Record<string, [string, string]> = {
  "/": ["대시보드", "밀가루 물가지수 예측 현황"],
  "/forecast": ["예측 상세", "트랙·시나리오·신뢰구간 분해"],
  "/backtest": ["백테스트", "실측 데이터 모델 검증"],
  "/data": ["데이터 수집", "소스 상태 및 엑셀 업로드"],
  "/history": ["수집 관리", "스케줄 · 이력 · 오류 재수집"],
  "/guide": ["사용 설명서", "방법론 · 화면 읽는 법 · 활용 가이드"],
};

const ALL_ITEMS = NAV.flatMap((s) => s.items);

export function AppShell({
  user,
  foot,
  baseMonth,
  children,
}: {
  user: SessionUser | null;
  foot?: { nextRun: string; lastRun: string };
  baseMonth?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [title, sub] = TITLES[pathname] ?? ["밀가루지수 예측", ""];

  return (
    <div className="fi-app">
      <aside className="fi-side">
        <div className="fi-brand">
          <span className="fi-brand-mark">
            <Icon name="chart" />
          </span>
          <span>
            <span className="fi-brand-name">밀가루지수 예측</span>
            <br />
            <span className="fi-brand-sub">원가전략 · 데이터분석</span>
          </span>
        </div>
        <nav aria-label="주요 메뉴">
          {NAV.map((group) => (
            <div key={group.section}>
              <div className="fi-nav-sec">{group.section}</div>
              {group.items.map((item) => {
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`fi-nav-item${active ? " active" : ""}`}
                    aria-current={active ? "page" : undefined}
                  >
                    <Icon name={item.icon} />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="fi-side-foot">
          다음 수집: <strong>{foot?.nextRun ?? "—"}</strong>
          <br />
          마지막 실행: {foot?.lastRun ?? "이력 없음"}
        </div>
        {/* 계정 — 사이드바 최하단 (데스크톱). 모바일은 사이드바가 숨겨져 상단바에 표시 */}
        <div className="fi-side-account">
          {user ? (
            <>
              <div className="fi-side-account-user">
                <span className="fi-avatar" aria-hidden="true">
                  {user.name.slice(0, 1)}
                </span>
                <span className="fi-side-account-name">
                  <strong>{user.name}</strong>님
                </span>
              </div>
              <form action={logoutAction}>
                <button type="submit" className="fi-btn" aria-label="로그아웃">
                  <Icon name="logout" />
                  로그아웃
                </button>
              </form>
            </>
          ) : (
            <Link href="/login" className="fi-btn fi-btn-primary">
              <Icon name="lock" />
              로그인
            </Link>
          )}
        </div>
      </aside>

      <div className="fi-main">
        <header className="fi-topbar">
          <div>
            <div className="fi-topbar-title">{title}</div>
            {sub ? <div className="fi-topbar-sub">{sub}</div> : null}
          </div>
          <div className="fi-topbar-right">
            <div className="fi-topbar-meta fi-topbar-datemeta">
              기준월 <strong>{baseMonth ?? "—"}</strong>
              <br />
              모델 v1.0
            </div>
            {/* 계정 — 모바일 전용(사이드바가 숨겨질 때만 노출). 데스크톱은 사이드바 하단 */}
            <div className="fi-topbar-account">
              {user ? (
                <>
                  <span className="fi-topbar-meta">
                    <strong>{user.name}</strong>님
                  </span>
                  <form action={logoutAction}>
                    {/* 모바일은 아이콘만 (아바타 제거, 컴팩트 버튼) */}
                    <button
                      type="submit"
                      className="fi-btn fi-btn-icon"
                      aria-label="로그아웃"
                      title="로그아웃"
                    >
                      <Icon name="logout" />
                    </button>
                  </form>
                </>
              ) : (
                <Link href="/login" className="fi-btn fi-btn-primary">
                  <Icon name="lock" />
                  로그인
                </Link>
              )}
            </div>
          </div>
        </header>

        <main id="main" className="fi-content">
          {children}
        </main>
      </div>

      <nav className="fi-mobile-tabs" aria-label="모바일 메뉴">
        {ALL_ITEMS.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`fi-mobile-tab${active ? " active" : ""}`}
              aria-current={active ? "page" : undefined}
            >
              <Icon name={item.icon} />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
