import type { Metadata } from "next";
import AuthForm from "@/components/AuthForm";
import { loginAction } from "@/app/auth-actions";

export const metadata: Metadata = { title: "Log in | befound ads" };

export default function LoginPage() {
  return (
    <div className="mx-auto max-w-sm px-6 py-16">
      <h1 className="text-3xl font-bold lowercase tracking-tight">log in.</h1>
      <p className="mb-8 mt-1 text-muted">Your leads, campaigns and plans in one place.</p>
      <AuthForm mode="login" action={loginAction} />
    </div>
  );
}
