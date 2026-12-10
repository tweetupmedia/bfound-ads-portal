import { redirect } from "next/navigation";

export default async function WorkspaceIndex({ params }: PageProps<"/app/[ws]">) {
  const { ws } = await params;
  redirect(`/app/${ws}/leads`);
}
