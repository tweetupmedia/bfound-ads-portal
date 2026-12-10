"use server";

import { redirect } from "next/navigation";
import { checkLogin, createUser, endSession, findUserByEmail, startSession } from "@/lib/auth";
import { createWorkspace } from "@/lib/crm";
import { normalizeUrl } from "@/lib/intake";

export type FormState = { error?: string; values?: Record<string, string> } | undefined;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function signupAction(_: FormState, form: FormData): Promise<FormState> {
  const name = str(form, "name");
  const email = str(form, "email");
  const password = String(form.get("password") ?? "");
  const company = str(form, "company");
  const website = str(form, "website");
  const values = { name, email, company, website };
  if (!name || !email || !password) return { error: "Fill in your name, email and password.", values };
  if (!EMAIL_RE.test(email)) return { error: "Enter a valid email.", values };
  if (password.length < 10) return { error: "Use a password of at least 10 characters.", values };
  if (await findUserByEmail(email)) return { error: "An account with this email already exists. Log in instead.", values };
  const user = await createUser(email, name, password);
  if (company) await createWorkspace(company, website ? normalizeUrl(website) : null, user.id);
  await startSession(user.id);
  redirect("/app");
}

export async function loginAction(_: FormState, form: FormData): Promise<FormState> {
  const values = { email: str(form, "email") };
  const user = await checkLogin(values.email, String(form.get("password") ?? ""));
  if (!user) return { error: "Email or password is incorrect.", values };
  await startSession(user.id);
  const next = str(form, "next");
  redirect(next.startsWith("/app") ? next : "/app");
}

export async function logoutAction() {
  await endSession();
  redirect("/login");
}
