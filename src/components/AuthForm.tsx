"use client";

import { useActionState } from "react";
import Link from "next/link";
import type { FormState } from "@/app/auth-actions";

const input =
  "w-full rounded-lg border border-line bg-white px-3 py-2.5 text-ink outline-none focus:border-ink focus:ring-2 focus:ring-black/10";

export default function AuthForm({
  mode,
  action,
}: {
  mode: "login" | "signup";
  action: (s: FormState, f: FormData) => Promise<FormState>;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} className="space-y-4">
      {mode === "signup" && (
        <>
          <label className="block text-sm font-medium">
            Your name
            <input name="name" defaultValue={state?.values?.name} required className={`${input} mt-1`} autoComplete="name" />
          </label>
          <label className="block text-sm font-medium">
            Company name
            <input name="company" defaultValue={state?.values?.company} className={`${input} mt-1`} autoComplete="organization" />
          </label>
          <label className="block text-sm font-medium">
            Company website
            <input name="website" defaultValue={state?.values?.website} className={`${input} mt-1`} placeholder="example.com" />
          </label>
        </>
      )}
      <label className="block text-sm font-medium">
        Email
        <input name="email" defaultValue={state?.values?.email} type="email" required className={`${input} mt-1`} autoComplete="email" />
      </label>
      <label className="block text-sm font-medium">
        Password
        <input
          name="password"
          type="password"
          required
          minLength={mode === "signup" ? 10 : undefined}
          className={`${input} mt-1`}
          autoComplete={mode === "signup" ? "new-password" : "current-password"}
        />
      </label>
      {state?.error && <p className="text-sm font-medium text-red-600">{state.error}</p>}
      <button
        disabled={pending}
        className="w-full rounded-full bg-ink py-3 font-semibold text-white hover:bg-black disabled:opacity-60"
      >
        {pending ? "Please wait..." : mode === "login" ? "Log in" : "Create account"}
      </button>
      <p className="text-center text-sm text-muted">
        {mode === "login" ? (
          <>
            New to befound? <Link href="/signup" className="font-medium text-ink underline">Create an account</Link>
          </>
        ) : (
          <>
            Already have an account? <Link href="/login" className="font-medium text-ink underline">Log in</Link>
          </>
        )}
      </p>
    </form>
  );
}
