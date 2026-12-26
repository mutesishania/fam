"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Mail } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/Button";
import { Field, inputClass } from "@/components/ui/Field";
import { useApp } from "@/components/AppProvider";
import { BrandMark, WhatsAppIcon } from "@/components/AppShell";

function SignInForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextUrl = searchParams.get("next") || "/";
  const { familyTitle } = useApp();

  const [step, setStep] = useState<"credentials" | "2fa">(
    searchParams.get("step") === "2fa" ? "2fa" : "credentials"
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState("");
  const [useBackup, setUseBackup] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await authClient.signIn.email({ email: email.trim(), password });
      if (res.error) {
        setError(res.error.message || "Email or password did not match.");
        return;
      }
      const data = res.data as { twoFactorRedirect?: boolean } | null;
      if (data?.twoFactorRedirect) {
        setStep("2fa");
        return;
      }
      router.push(nextUrl.startsWith("/") ? nextUrl : "/");
      router.refresh();
    } catch {
      setError("Could not sign in right now. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyTwoFactor = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = useBackup
        ? await authClient.twoFactor.verifyBackupCode({ code: code.trim() })
        : await authClient.twoFactor.verifyTotp({ code: code.trim() });
      if (res.error) {
        setError(res.error.message || "That verification code was not valid.");
        return;
      }
      router.push(nextUrl.startsWith("/") ? nextUrl : "/");
      router.refresh();
    } catch {
      setError("Verification failed. Please check the code and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-5 py-12">
      <div className="animate-page-enter w-full max-w-[420px]">
        <div className="mb-8 text-center">
          <div className="mb-3 flex justify-center">
            <BrandMark />
          </div>
          <p className="font-serif text-[32px] font-semibold leading-tight text-[#F5C542] drop-shadow-[0_2px_4px_rgba(0,0,0,0.75)] sm:text-[36px]">
            {familyTitle}
          </p>
          <p className="mt-2.5 text-[17px] font-medium text-[#FCE38A] drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)] sm:text-[18px]">
            A private fam archive. Sign in with your invitation account.
          </p>
        </div>

        <div className="surface-card p-7 sm:p-8">
          <h1 className="font-serif text-[26px] font-semibold leading-8 text-ink">
            {step === "2fa" ? "Two-step check" : "Sign in"}
          </h1>

          {step === "credentials" ? (
            <form onSubmit={handleSignIn} className="mt-6 space-y-5">
              <Field label="Email address" htmlFor="signin-email">
                <input
                  id="signin-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={inputClass}
                  placeholder="you@example.com"
                />
              </Field>
              <Field label="Password" htmlFor="signin-password">
                <div className="relative">
                  <input
                    id="signin-password"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={`${inputClass} pr-12`}
                    placeholder="Enter your password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    title={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-[6px] text-muted transition-colors hover:bg-linen hover:text-ink cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </Field>

              {error && (
                <p role="alert" className="rounded-[6px] bg-error-soft px-3.5 py-2.5 text-[14px] text-error">
                  {error}
                </p>
              )}

              <Button type="submit" disabled={busy} className="w-full">
                {busy ? "Signing in..." : "Sign in"}
              </Button>
            </form>
          ) : (
            <form onSubmit={handleVerifyTwoFactor} className="mt-6 space-y-5">
              <p className="text-[15px] text-muted">
                {useBackup
                  ? "Enter one of your saved recovery codes."
                  : "Enter the 6-digit code from your authenticator app."}
              </p>
              <Field label={useBackup ? "Backup code" : "Verification code"} htmlFor="totp-code">
                <input
                  id="totp-code"
                  type="text"
                  required
                  autoComplete="one-time-code"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className={`${inputClass} tabular-nums`}
                  placeholder={useBackup ? "Backup code" : "123456"}
                />
              </Field>

              {error && (
                <p role="alert" className="rounded-[6px] bg-error-soft px-3.5 py-2.5 text-[14px] text-error">
                  {error}
                </p>
              )}

              <Button type="submit" disabled={busy} className="w-full">
                {busy ? "Checking..." : "Continue"}
              </Button>

              <button
                type="button"
                onClick={() => {
                  setUseBackup((v) => !v);
                  setCode("");
                  setError("");
                }}
                className="w-full py-2 text-[14px] font-semibold text-forest hover:underline cursor-pointer"
              >
                {useBackup ? "Use authenticator code instead" : "Use a recovery code"}
              </button>
            </form>
          )}
        </div>

        <div className="mt-6 space-y-3 text-center text-[14px]">
          <p className="font-medium text-[#FCE38A] drop-shadow-[0_1px_3px_rgba(0,0,0,0.75)]">
            No public sign-up. Ask a fam steward for an invitation link if you need access.
          </p>
          <div className="flex items-center justify-center gap-3 pt-1">
            <a
              href="https://wa.me/250790741424"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Contact fam steward on WhatsApp"
              title="WhatsApp"
              className="inline-flex h-11 w-11 items-center justify-center rounded-[6px] border border-border-soft bg-linen text-[#25D366] transition-all duration-150 hover:border-forest/50 hover:bg-linen-deep"
            >
              <WhatsAppIcon className="h-5 w-5" />
            </a>
            <a
              href="mailto:shaniamutesi01@gmail.com"
              aria-label="Contact fam steward by Email"
              title="Email"
              className="inline-flex h-11 w-11 items-center justify-center rounded-[6px] border border-border-soft bg-linen text-forest transition-all duration-150 hover:border-forest/50 hover:bg-linen-deep"
            >
              <Mail className="h-5 w-5" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function SignInPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
      <SignInForm />
    </Suspense>
  );
}
