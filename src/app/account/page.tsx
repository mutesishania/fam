"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import QRCode from "qrcode";
import { authClient } from "@/lib/auth-client";
import { useApp } from "@/components/AppProvider";
import { Button } from "@/components/ui/Button";
import { Field, inputClass, selectClass } from "@/components/ui/Field";
import type { Locale } from "@/lib/i18n/messages";

const OFFLINE_PREF_KEY = "lineage_offline_enabled";

async function clearOfflineStorage() {
  try {
    localStorage.removeItem("lineage_add_member_draft_v1");
    localStorage.removeItem(OFFLINE_PREF_KEY);
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith("lineage-offline")).map((k) => caches.delete(k)));
    }
    if ("serviceWorker" in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      for (const r of regs) {
        r.active?.postMessage({ type: "CLEAR_OFFLINE_CACHE" });
        await r.unregister();
      }
    }
  } catch {
    // ignore cleanup failures
  }
}

export default function AccountPage() {
  const router = useRouter();
  const { user, locale, biggerText, setLocale, setBiggerText, t } = useApp();

  const [passwordFor2FA, setPasswordFor2FA] = useState("");
  const [totpQr, setTotpQr] = useState<string | null>(null);
  const [totpUri, setTotpUri] = useState<string | null>(null);
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [verifyCode, setVerifyCode] = useState("");
  const [twoFaEnabled, setTwoFaEnabled] = useState(user?.twoFactorEnabled ?? false);
  const [offlineEnabled, setOfflineEnabled] = useState(false);
  const [offlineBusy, setOfflineBusy] = useState(false);

  const [curPassword, setCurPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    try {
      setOfflineEnabled(localStorage.getItem(OFFLINE_PREF_KEY) === "true");
    } catch {
      // ignore
    }
  }, []);

  const handleToggleOffline = async (checked: boolean) => {
    setOfflineBusy(true);
    setMsg("");
    setErr("");
    try {
      if (!checked) {
        await clearOfflineStorage();
        setOfflineEnabled(false);
        setMsg("Offline copy cleared from this device.");
        return;
      }
      if (!("serviceWorker" in navigator)) {
        setErr("Offline reading is not supported by this browser.");
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      localStorage.setItem(OFFLINE_PREF_KEY, "true");
      setOfflineEnabled(true);
      const urls = ["/", "/tree", "/members", "/branches", "/related", "/photos", "/api/home", "/api/members?limit=24&offset=0", "/api/branches", "/api/tree"];
      reg.active?.postMessage({ type: "WARM_OFFLINE_CACHE", urls });
      setMsg("Offline reading is on. Key family pages are cached on this device and will be cleared when you sign out.");
    } catch {
      setErr("Could not enable offline reading.");
    } finally {
      setOfflineBusy(false);
    }
  };

  const handleSignOut = async () => {
    await clearOfflineStorage();
    await authClient.signOut();
    router.push("/sign-in");
    router.refresh();
  };

  const handleStart2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    const res = await authClient.twoFactor.enable({ password: passwordFor2FA });
    if (res.error || !res.data || !("totpURI" in res.data)) {
      setErr(res.error?.message || "Could not start two-step setup. Check your password.");
      return;
    }
    setTotpUri(res.data.totpURI);
    setBackupCodes(res.data.backupCodes || []);
    const qr = await QRCode.toDataURL(res.data.totpURI);
    setTotpQr(qr);
  };

  const handleConfirm2FA = async () => {
    setErr("");
    const res = await authClient.twoFactor.verifyTotp({ code: verifyCode.trim() });
    if (res.error) {
      setErr(res.error.message || "Code did not match.");
      return;
    }
    setTwoFaEnabled(true);
    setTotpQr(null);
    setPasswordFor2FA("");
    setVerifyCode("");
    setMsg("Two-step sign-in is now turned on for your account.");
  };

  const handleDisable2FA = async () => {
    setErr("");
    const res = await authClient.twoFactor.disable({ password: passwordFor2FA });
    if (res.error) {
      setErr(res.error.message || "Check your password to turn off two-step sign-in.");
      return;
    }
    setTwoFaEnabled(false);
    setPasswordFor2FA("");
    setMsg("Two-step sign-in has been turned off.");
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    if (newPassword.length < 10) {
      setErr("New password must be at least 10 characters.");
      return;
    }
    const res = await authClient.changePassword({
      currentPassword: curPassword,
      newPassword,
    });
    if (res.error) {
      setErr(res.error.message || "Could not change password.");
      return;
    }
    setCurPassword("");
    setNewPassword("");
    setMsg("Your password has been updated.");
  };

  return (
    <div className="mx-auto max-w-[720px] space-y-6">
      <div className="surface-card flex flex-wrap items-center justify-between gap-4 p-6">
        <div>
          <h1 className="font-serif text-[30px] font-semibold leading-9 text-ink sm:text-[40px]">
            {t.nav.account}
          </h1>
          {user && (
            <p className="mt-1 text-[15px] text-muted">
              {user.name} · {user.email} ·{" "}
              <span className="font-semibold text-ink">
                {user.role === "ADMIN" ? "Family steward" : user.role === "EDITOR" ? "Editor" : "Viewer"}
              </span>
            </p>
          )}
        </div>
        <Button variant="quiet" onClick={handleSignOut}>
          {t.common.signOut}
        </Button>
      </div>

      {msg && (
        <p role="status" className="rounded-[6px] bg-forest-soft px-4 py-3 text-[15px] text-forest">
          {msg}
        </p>
      )}
      {err && (
        <p role="alert" className="rounded-[6px] bg-error-soft px-4 py-3 text-[15px] text-error">
          {err}
        </p>
      )}

      {user?.linkedMemberId && (
        <div className="rounded-[6px] bg-linen p-5 flex flex-wrap items-center justify-between gap-4">
          <p className="text-[15px] text-ink">Your account is linked to your profile in the fam tree.</p>
          <Link href={`/members/${user.linkedMemberId}`} className="font-semibold text-forest hover:underline whitespace-nowrap">
            Open my profile
          </Link>
        </div>
      )}

      {/* Reading preferences */}
      <section className="space-y-5 rounded-[6px] bg-linen p-6">
        <h2 className="font-serif text-[22px] font-semibold text-ink">Reading preferences</h2>

        <Field label="Language" htmlFor="pref-lang">
          <select
            id="pref-lang"
            value={locale}
            onChange={(e) => setLocale(e.target.value as Locale)}
            className={`${selectClass} max-w-xs`}
          >
            <option value="en">English</option>
            <option value="rw">Kinyarwanda</option>
            <option value="fr">Français</option>
          </select>
        </Field>

        <label className="flex min-h-[44px] items-center gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={biggerText}
            onChange={(e) => setBiggerText(e.target.checked)}
            className="h-5 w-5 accent-forest"
          />
          <span className="text-[16px] text-ink">Bigger text for easier reading</span>
        </label>

        <label className="flex min-h-[44px] items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            disabled={offlineBusy}
            checked={offlineEnabled}
            onChange={(e) => handleToggleOffline(e.target.checked)}
            className="mt-1 h-5 w-5 accent-forest"
          />
          <span>
            <span className="block text-[16px] text-ink">Keep a reading copy offline on this device</span>
            <span className="block text-[13px] text-muted">
              Only caches family pages when you turn this on, and clears everything when you sign out.
            </span>
          </span>
        </label>
      </section>

      {/* Password change */}
      <section className="space-y-4 rounded-[6px] bg-linen p-6">
        <h2 className="font-serif text-[22px] font-semibold text-ink">Change password</h2>
        <form onSubmit={handleChangePassword} className="space-y-4 max-w-md">
          <Field label="Current password" htmlFor="pw-cur">
            <input id="pw-cur" type="password" required value={curPassword} onChange={(e) => setCurPassword(e.target.value)} className={inputClass} />
          </Field>
          <Field label="New password" htmlFor="pw-new" help="At least 10 characters.">
            <input id="pw-new" type="password" required minLength={10} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className={inputClass} />
          </Field>
          <Button type="submit" variant="quiet">Update password</Button>
        </form>
      </section>

      {/* Two-step sign-in */}
      <section className="space-y-4 rounded-[6px] bg-linen p-6">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-serif text-[22px] font-semibold text-ink">Two-step sign-in</h2>
          <span className={`text-[14px] font-semibold ${twoFaEnabled ? "text-forest" : "text-caution"}`}>
            {twoFaEnabled ? "Enabled" : "Not enabled"}
          </span>
        </div>
        <p className="text-[15px] text-muted">
          Recommended for everyone and especially important for family stewards.
        </p>

        {twoFaEnabled ? (
          <div className="space-y-3 max-w-sm">
            <Field label="Confirm password to disable" htmlFor="tfa-dis">
              <input id="tfa-dis" type="password" value={passwordFor2FA} onChange={(e) => setPasswordFor2FA(e.target.value)} className={inputClass} />
            </Field>
            <Button variant="quiet" onClick={handleDisable2FA}>Turn off two-step sign-in</Button>
          </div>
        ) : totpQr ? (
          <div className="space-y-4">
            <p className="text-[15px] text-ink">
              Scan this code with your authenticator app, then enter the 6-digit code below.
            </p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={totpQr} alt="Two-factor QR code" className="h-44 w-44 rounded-[6px] bg-white p-2" />
            {totpUri && (
              <p className="break-all text-[12px] text-muted">{totpUri}</p>
            )}
            {backupCodes.length > 0 && (
              <div className="rounded-[6px] bg-canvas p-4">
                <p className="text-[14px] font-semibold text-ink">Save these recovery codes somewhere safe:</p>
                <div className="mt-2 grid grid-cols-2 gap-1.5 font-mono text-[13px] text-ink">
                  {backupCodes.map((c) => <span key={c}>{c}</span>)}
                </div>
              </div>
            )}
            <div className="flex flex-wrap items-end gap-3">
              <Field label="6-digit code" htmlFor="tfa-code">
                <input id="tfa-code" value={verifyCode} onChange={(e) => setVerifyCode(e.target.value)} className={`${inputClass} w-40 tabular-nums`} />
              </Field>
              <Button onClick={handleConfirm2FA}>Confirm and enable</Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleStart2FA} className="space-y-3 max-w-sm">
            <Field label="Confirm password to begin" htmlFor="tfa-pw">
              <input id="tfa-pw" type="password" required value={passwordFor2FA} onChange={(e) => setPasswordFor2FA(e.target.value)} className={inputClass} />
            </Field>
            <Button type="submit" variant="quiet">Set up two-step sign-in</Button>
          </form>
        )}
      </section>

      {/* Bilingual privacy notice */}
      <section id="privacy" className="surface-card space-y-3 p-6">
        <h2 className="font-serif text-[22px] font-semibold text-ink">Privacy notice · Amabwiriza y’ibanga</h2>
        <div className="max-w-[66ch] space-y-3 text-[15px] leading-relaxed text-muted">
          <p>
            This is a private fam archive. No page is public or indexed by search engines. Photos
            have location details stripped when uploaded, and living children under 16 have their
            exact birth date and photos hidden from view-only accounts until guardian consent is recorded.
          </p>
          <p>
            Iyi ni inyandiko yihariye y’umuryango. Nta makuru ashyirwa ku karubanda. Abana bari munsi
            y’imyaka 16 barindwa amakuru yabo n’amafoto kugeza umubyeyi cyangwa ubareberera abyemeye.
          </p>
          <p>
            You may ask a fam steward at any time to view, correct, export, or remove information
            about yourself.
          </p>
        </div>
      </section>
    </div>
  );
}
