import { getSeries } from "@/lib/series";
import { ForecastView } from "@/components/views/ForecastView";

export default async function ForecastPage() {
  const series = await getSeries();
  return <ForecastView series={series} />;
}
