import type { Metadata } from "next";
import Link from "next/link";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: "Register your bakery" };

export default function SignupPage() {
  return (
    <div className="rounded-2xl border border-line bg-surface p-6 sm:p-8">
      <h1 className="text-2xl font-semibold tracking-tight">Register your bakery</h1>
      <p className="mt-1 text-muted">Takes about two minutes. You can add your menu and QR code right after.</p>
      <SignupForm appUrl={process.env.APP_URL ?? ""} />
      <p className="mt-6 text-center text-sm text-muted">
        Already registered?{" "}
        <Link href="/login" className="font-medium text-brand hover:underline">
          Log in
        </Link>
      </p>
    </div>
  );
}
