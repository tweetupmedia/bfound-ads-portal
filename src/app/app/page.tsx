import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getCompanyWorkspace } from "@/lib/company";

// One company, one workspace: go straight to it.
export default async function AppHome() {
  await requireUser();
  const ws = await getCompanyWorkspace();
  redirect(`/app/${ws.id}/leads`);
}
