import type { Metadata } from "next";
import "../../designs/design-tokens.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "밀가루지수 예측 시스템",
  description:
    "원맥 국제시세·환율 선행지표로 밀가루 물가지수를 통계 발표 이전에 예측하는 사내 분석 대시보드",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
