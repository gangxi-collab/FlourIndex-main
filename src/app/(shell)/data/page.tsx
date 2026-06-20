import { getSessionUser } from "@/lib/auth";
import { getSourceStatusView } from "@/lib/source-status";
import { DataView } from "@/components/views/DataView";

export default async function DataPage() {
  const user = await getSessionUser();
  const { sources, lastRun } = await getSourceStatusView();
  return <DataView isLoggedIn={!!user} sources={sources} lastRun={lastRun} />;
}
