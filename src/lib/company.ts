// The portal is an internal tool for one company's own ads. Everything lives in a single
// workspace, created on first use. Its name comes from COMPANY_NAME (editable in Settings).
import { one, query } from "./db";
import { createWorkspace, type Workspace } from "./crm";
import { normalizeUrl } from "./intake";

export const companyName = () => process.env.COMPANY_NAME?.trim() || "befound";

export async function getCompanyWorkspace(): Promise<Workspace> {
  const site = process.env.COMPANY_WEBSITE?.trim();
  const ws = await one<Workspace>(`SELECT * FROM bf_workspaces ORDER BY created_at ASC LIMIT 1`);
  if (ws) {
    // Keep the name and website in step with the settings in Vercel.
    const name = process.env.COMPANY_NAME?.trim() || ws.name;
    const website = site ? normalizeUrl(site) : ws.website;
    if (name !== ws.name || website !== ws.website) {
      await query(`UPDATE bf_workspaces SET name = $1, website = $2 WHERE id = $3`, [name, website, ws.id]);
      return { ...ws, name, website };
    }
    return ws;
  }
  return createWorkspace(companyName(), site ? normalizeUrl(site) : null, null);
}
