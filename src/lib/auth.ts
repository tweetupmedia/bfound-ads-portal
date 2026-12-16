import { createHash, randomBytes, randomUUID, scrypt as _scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { one, query } from "./db";

const scrypt = promisify(_scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
const COOKIE = "befound_session";
const SESSION_DAYS = 30;

export interface User {
  id: string;
  email: string;
  name: string;
  is_agency: boolean;
}

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(pw, salt, 64);
  return `scrypt$${salt.toString("hex")}$${key.toString("hex")}`;
}

async function verifyPassword(pw: string, stored: string): Promise<boolean> {
  const [, saltHex, keyHex] = stored.split("$");
  if (!saltHex || !keyHex) return false;
  const key = await scrypt(pw, Buffer.from(saltHex, "hex"), 64);
  return timingSafeEqual(key, Buffer.from(keyHex, "hex"));
}

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

/** Team members allowed in (TEAM_EMAILS, or the older AGENCY_EMAILS name). Empty = anyone with an account. */
export const teamEmails = () =>
  (process.env.TEAM_EMAILS ?? process.env.AGENCY_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

export function isAgencyEmail(email: string): boolean {
  return (process.env.TEAM_EMAILS ?? process.env.AGENCY_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
    .includes(email.toLowerCase());
}

export async function createUser(email: string, name: string, password: string): Promise<User> {
  const id = randomUUID();
  const rows = await query<User>(
    `INSERT INTO bf_users (id, email, name, password_hash, is_agency) VALUES ($1, lower($2), $3, $4, $5)
     RETURNING id, email, name, is_agency`,
    [id, email.trim(), name.trim(), await hashPassword(password), true],
  );
  return rows[0];
}

export async function findUserByEmail(email: string) {
  return one<User & { password_hash: string }>(
    `SELECT id, email, name, is_agency, password_hash FROM bf_users WHERE email = lower($1)`,
    [email.trim()],
  );
}

export async function checkLogin(email: string, password: string): Promise<User | null> {
  const u = await findUserByEmail(email);
  if (!u || !(await verifyPassword(password, u.password_hash))) return null;
  return { id: u.id, email: u.email, name: u.name, is_agency: u.is_agency };
}

/** Call from a Server Action or Route Handler. */
export async function startSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 86400_000);
  await query(`INSERT INTO bf_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)`, [
    sha(token),
    userId,
    expires.toISOString(),
  ]);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production" && !process.env.INSECURE_COOKIES,
    sameSite: "lax",
    path: "/",
    expires,
  });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await query(`DELETE FROM bf_sessions WHERE token_hash = $1`, [sha(token)]);
  jar.delete(COOKIE);
}

export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const u = await one<User & { agency_email?: boolean }>(
    `SELECT u.id, u.email, u.name, u.is_agency FROM bf_sessions s JOIN bf_users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [sha(token)],
  );
  if (!u) return null;
  // Internal tool: access follows TEAM_EMAILS, so removing an email there locks that person out.
  const team = teamEmails();
  if (team.length && !team.includes(u.email.toLowerCase())) return null;
  return { ...u, is_agency: true };
}

export async function requireUser(): Promise<User> {
  const u = await currentUser();
  if (!u) redirect("/login");
  return u;
}
