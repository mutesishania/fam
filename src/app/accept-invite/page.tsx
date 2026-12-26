"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { Button, LinkButton } from "@/components/ui/Button";
import { Field, inputClass } from "@/components/ui/Field";
import { useApp } from "@/components/AppProvider";
import { BrandMark } from "@/components/AppShell";

function AcceptInviteContent() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token") || "";
  const { familyTitle } = useApp();

  const [checking, setChecking] = useState(true);
  const [invite, setInvite] = useState<{
    valid: boolean;
    reason?: string;
    role?: string;
    email?: string | null;
    linkedMemberName?: string | null;
  } | null>(null);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token) {
      setInvite({ valid: false, reason: "This invitation link is missing its token." });
      setChecking(false);
      return;
    }
    fetch(`/api/invites/preview?token=${encodeURIComponent(token)}`)
      .then((r) => r.json())
      .then((data) => {
        setInvite(data);
        if (data.email) setEmail(data.email);
        if (data.linkedMemberName) setName(data.linkedMemberName);
      })
      .catch(() => setInvite({ valid: false, reason: "Could not check this invitation link." }))
      .finally(() => setChecking(false));
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (password.length < 10) {
      setError("Please choose a password of at least 10 characters.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/invites/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, name: name.trim(), email: email.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not create your account.");
        return;
      }
      await authClient.signIn.email({ email: email.trim(), password });
      router.push("/");
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-5 py-12">
      <div className="animate-page-enter w-full max-w-[440px]">
        <div className="mb-8 text-center">
          <div className="mb-3 flex justify-center">
            <BrandMark />
          </div>
          <p className="font-serif text-[32px] font-semibold leading-tight text-[#F5C542] drop-shadow-[0_2px_4px_rgba(0,0,0,0.75)] sm:text-[36px]">
            {familyTitle}
          </p>
        </div>

        <div className="surface-card p-7 sm:p-8">
          {checking ? (
            <p className="text-[15px] text-muted">Checking your invitation...</p>
          ) : !invite?.valid ? (
            <div className="space-y-4">
              <h1 className="font-serif text-[26px] font-semibold leading-8 text-ink">
                Invitation unavailable
              </h1>
              <p className="text-[16px] leading-relaxed text-muted">{invite?.reason}</p>
              <LinkButton href="/sign-in" variant="quiet">
                Go to sign in
              </LinkButton>
            </div>
          ) : (
            <>
              <h1 className="font-serif text-[26px] font-semibold leading-8 text-ink">
                Welcome to the fam archive
              </h1>
              <p className="mt-2 text-[15px] text-muted">
                You are invited as{" "}
                <span className="font-semibold text-ink">
                  {invite.role === "ADMIN"
                    ? "a fam steward"
                    : invite.role === "EDITOR"
                      ? "an editor"
                      : "a fam viewer"}
                </span>
                .
              </p>

              <form onSubmit={handleSubmit} className="mt-6 space-y-5">
                <Field label="Your name" htmlFor="inv-name">
                  <input
                    id="inv-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className={inputClass}
                  />
                </Field>

                <Field
                  label="Email address"
                  htmlFor="inv-email"
                  help={invite.email ? "Locked to the email this invite was sent to." : undefined}
                >
                  <input
                    id="inv-email"
                    type="email"
                    required
                    readOnly={Boolean(invite.email)}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={inputClass}
                  />
                </Field>

                <Field
                  label="Choose a password"
                  htmlFor="inv-password"
                  help="At least 10 characters. A short phrase you remember works best."
                >
                  <div className="relative">
                    <input
                      id="inv-password"
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={10}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className={`${inputClass} pr-12`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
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
                  {busy ? "Setting up account..." : "Create my account"}
                </Button>
              </form>
            </>
          )}
        </div>

        <p className="mt-5 text-center text-[14px] text-muted">
          Already have an account?{" "}
          <Link href="/sign-in" className="font-semibold text-forest hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function AcceptInvitePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
      <AcceptInviteContent />
    </Suspense>
  );
}
