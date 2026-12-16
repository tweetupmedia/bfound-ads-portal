"use server";

import { redirect } from "next/navigation";
import { checkLogin, createUser, endSession, findUserByEmail, startSession, teamEmails } from "@/lib/auth";
import { one } from "@/lib/db";

export type FormState = { error?: string; values?: Record<string, string> } | undefined;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function signupAction(_: FormState, form: FormData): Promise<FormState> {
  const name = str(form, "name");
  const email = str(form, "email");
  const password = String(form.get("password") ?? "");
  const values = { name, email };
  if (!name || !email || !password) return { error: "Fill in your name, email and password.", values };
  if (!EMAIL_RE.test(email)) return { error: "Enter a valid email.", values };
  if (password.length < 10) return { error: "Use a password of at least 10 characters.", values };
  // Internal tool: only team emails may sign up. With no list set, only the very first account can be created.
  const team = teamEmails();
  if (team.length ? !team.includes(email.toLowerCase()) : await one(`SELECT id FROM bf_users LIMIT 1`))
    return { error: "This email isn't on the team list. Ask an admin to add it to TEAM_EMAILS.", values };
  if (await findUserByEmail(email)) return { error: "An account with this email already exists. Log in instead.", values };
  const user = await createUser(email, name, password);
  await startSession(user.id);
  redirect("/app");
}

export async function loginAction(_: FormState, form: FormData): Promise<FormState> {
  const values = { email: str(form, "email") };
  const user = await checkLogin(values.email, String(form.get("password") ?? ""));
  if (!user) return { error: "Email or password is incorrect.", values };
  const team = teamEmails();
  if (team.length && !team.includes(user.email.toLowerCase())) return { error: "This account no longer has access.", values };
  await startSession(user.id);
  const next = str(form, "next");
  redirect(next.startsWith("/app") ? next : "/app");
}

export async function logoutAction() {
  await endSession();
  redirect("/login");
}
