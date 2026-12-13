import CRM from "@/components/CRM";
import SignIn from "@/components/SignIn";
import { accessReady, resolveViewer } from "@/lib/access";
import { loadWorkspace } from "@/lib/workspace";
import { cookies } from "next/headers";
export const dynamic = "force-dynamic";
export default async function HomePage() {
  const memberId = await resolveViewer(await cookies());
  if (memberId === null) return <SignIn ready={accessReady()} />;
  return <CRM initial={await loadWorkspace(memberId)} />;
}
