import { getSeries } from "@/lib/series";
import { BacktestView } from "@/components/views/BacktestView";

export default async function BacktestPage() {
  const series = await getSeries();
  return <BacktestView series={series} />;
}
