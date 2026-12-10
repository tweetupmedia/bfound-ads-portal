import type { Metadata } from "next";
import AuthForm from "@/components/AuthForm";
import { signupAction } from "@/app/auth-actions";

export const metadata: Metadata = { title: "Create account | befound ads" };

export default function SignupPage() {
  return (
    <div className="mx-auto max-w-sm px-6 py-16">
      <h1 className="text-3xl font-bold lowercase tracking-tight">create your account.</h1>
      <p className="mb-8 mt-1 text-muted">Set up your company workspace in a minute.</p>
      <AuthForm mode="signup" action={signupAction} />
    </div>
  );
}
