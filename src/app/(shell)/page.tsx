import { getSeries } from "@/lib/series";
import { getSourceStatusView } from "@/lib/source-status";
import { getMidasFxSignal } from "@/lib/midas";
import { DashboardView } from "@/components/views/DashboardView";

export default async function DashboardPage() {
  // 시계열과 소스 상태를 병렬 조회 (원격 DB 왕복 중첩으로 지연 단축)
  const [series, { sources }] = await Promise.all([
    getSeries(),
    getSourceStatusView(),
  ]);
  // 경량 MIDAS: 일별환율로 Nowcast 보강 (직전 월간환율 대비 당월 변화). 실패 시 null → 월간 폴백.
  const lastFx = series.fxKrwUsd[series.fxKrwUsd.length - 1] ?? 0;
  const midas = await getMidasFxSignal(lastFx);
  return (
    <DashboardView
      series={series}
      sources={sources}
      midasFx={midas?.fxChangePct ?? 0}
      midasAsOf={midas?.asOf ?? null}
    />
  );
}
