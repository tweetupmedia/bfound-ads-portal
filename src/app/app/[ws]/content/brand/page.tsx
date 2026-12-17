import Link from "next/link";
import { requireWorkspace } from "@/lib/crm";
import { getBrandKit } from "@/lib/content";
import { BRAND_FIELDS } from "@/lib/content-schema";
import { saveBrandKitAction } from "../../../actions";
import ActionForm from "@/components/ActionForm";
import { Card, Field, inputCls } from "@/components/ui";

export default async function BrandKitPage({ params }: PageProps<"/app/[ws]/content/brand">) {
  const { ws: wsId } = await params;
  const { ws } = await requireWorkspace(wsId);
  const { kit, saved } = await getBrandKit(ws);
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
      <Link href={`/app/${ws.id}/content`} className="text-sm text-muted hover:text-ink">← Content studio</Link>
      <h1 className="mt-2 text-4xl font-bold lowercase tracking-tight">brand kit.</h1>
      <p className="mt-1 text-muted">
        The more specific this is, the less generic every ad and post will be.
        {!saved && ws.intake_id && " We've prefilled it from your campaign brief."}
      </p>
      <Card className="mt-6">
        <ActionForm action={saveBrandKitAction.bind(null, ws.id)} submitLabel="Save brand kit" className="space-y-4">
          {BRAND_FIELDS.map((f) => (
            <Field key={f.id} label={f.label}>
              {f.type === "textarea" ? (
                <textarea name={f.id} rows={3} defaultValue={kit[f.id] ?? ""} placeholder={"placeholder" in f ? f.placeholder : undefined} className={inputCls} />
              ) : (
                <input name={f.id} defaultValue={kit[f.id] ?? ""} placeholder={"placeholder" in f ? f.placeholder : undefined} className={inputCls} />
              )}
            </Field>
          ))}
        </ActionForm>
      </Card>
    </div>
  );
}
