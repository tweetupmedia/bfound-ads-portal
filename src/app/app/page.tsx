import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { listWorkspaces } from "@/lib/crm";
import { createWorkspaceAction, } from "./actions";
import { logoutAction } from "@/app/auth-actions";
import ActionForm from "@/components/ActionForm";
import { Card, Field, inputCls } from "@/components/ui";

export default async function AppHome() {
  const user = await requireUser();
  const workspaces = await listWorkspaces(user);
  if (!user.is_agency && workspaces.length === 1) redirect(`/app/${workspaces[0].id}/leads`);

  return (
    <div className="mx-auto max-w-6xl px-6 py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted">Hi {user.name.split(" ")[0]}{user.is_agency && " · befound team"}</p>
          <h1 className="text-4xl font-bold lowercase tracking-tight">{user.is_agency ? "all clients." : "your workspaces."}</h1>
        </div>
        <form action={logoutAction}>
          <button className="text-sm text-muted hover:text-ink">Log out</button>
        </form>
      </div>

      <div className="mt-8 grid gap-4 md:grid-cols-3">
        {workspaces.map((w) => (
          <Link key={w.id} href={`/app/${w.id}/leads`} className="rounded-2xl border border-line bg-white p-5 hover:border-ink">
            <div className="text-lg font-semibold">{w.name}</div>
            <div className="truncate text-sm text-muted">{w.website ?? "No website"}</div>
            <div className="mt-4 flex gap-4 text-sm">
              <span><b>{w.lead_count}</b> leads</span>
              <span><b>{w.new_count}</b> new</span>
            </div>
          </Link>
        ))}
        {workspaces.length === 0 && <p className="text-muted">No workspaces yet. Create one to start tracking leads.</p>}
      </div>

      <Card className="mt-10 max-w-xl">
        <h2 className="font-semibold">{user.is_agency ? "Add a client workspace" : "Create a workspace"}</h2>
        <ActionForm action={createWorkspaceAction} submitLabel="Create workspace" className="mt-4 space-y-3">
          <Field label="Company name"><input name="name" required className={inputCls} /></Field>
          <Field label="Website"><input name="website" className={inputCls} placeholder="example.com" /></Field>
          {user.is_agency && (
            <Field label="Linked brief ID (optional)">
              <input name="intakeId" className={inputCls} placeholder="From the briefs inbox" />
            </Field>
          )}
        </ActionForm>
      </Card>
    </div>
  );
}
