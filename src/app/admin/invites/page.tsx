"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { useApp } from "@/components/AppProvider";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Field, inputClass, selectClass } from "@/components/ui/Field";

interface InviteRow {
  id: string;
  role: string;
  email: string | null;
  phone: string | null;
  expiresAt: string;
  usedAt: string | null;
  revokedAt: string | null;
  member: { fullName: string } | null;
}

interface UserRow {
  id: string;
  name: string;
  email: string;
  role: string;
  banned: boolean | null;
  twoFactorEnabled: boolean | null;
  linkedMemberId: string | null;
}

export default function AdminInvitesPage() {
  const { user: currentUser } = useApp();
  const [invites, setInvites] = useState<InviteRow[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [members, setMembers] = useState<Array<{ id: string; fullName: string }>>([]);
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<UserRow | null>(null);

  const [contact, setContact] = useState("");
  const [role, setRole] = useState<"VIEWER" | "EDITOR" | "ADMIN">("VIEWER");
  const [memberId, setMemberId] = useState("");
  const [createdUrl, setCreatedUrl] = useState<string | null>(null);
  const [requireApproval, setRequireApproval] = useState(true);
  const [inviteLifetimeDays, setInviteLifetimeDays] = useState(3);
  const [stewardContact, setStewardContact] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const [invRes, setRes] = await Promise.all([
      fetch("/api/admin/invites"),
      fetch("/api/settings"),
    ]);
    if (invRes.ok) {
      const d = await invRes.json();
      setInvites(d.invites || []);
      setUsers(d.users || []);
      setMembers(d.members || []);
    }
    if (setRes.ok) {
      const sd = await setRes.json();
      setRequireApproval(Boolean(sd.settings?.requireApproval));
      setInviteLifetimeDays(sd.settings?.inviteLifetimeDays ?? 3);
      setStewardContact(sd.settings?.stewardContact || "");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    setCreatedUrl(null);
    const trimmed = contact.trim();
    const isEmail = trimmed.includes("@");

    const res = await fetch("/api/admin/invites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        role,
        email: isEmail ? trimmed : null,
        phone: !isEmail && trimmed ? trimmed : null,
        memberId: memberId || null,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || "Could not create invite.");
      return;
    }
    setCreatedUrl(data.inviteUrl);
    setContact("");
    setMemberId("");
    load();
  };

  const handleRevoke = async (id: string) => {
    await fetch(`/api/admin/invites?id=${id}`, { method: "DELETE" });
    setMsg("Invite revoked.");
    load();
  };

  const handleUserUpdate = async (userId: string, body: Record<string, unknown>) => {
    setErr("");
    const res = await fetch(`/api/admin/users/${userId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) setErr(data.error || "Could not update user.");
    else {
      setMsg("Account updated.");
      load();
    }
  };

  const handleDeleteUser = async (target: UserRow) => {
    setErr("");
    setMsg("");
    const res = await fetch(`/api/admin/users/${target.id}`, {
      method: "DELETE",
    });
    const data = await res.json();
    setConfirmDeleteUser(null);
    if (!res.ok) {
      setErr(data.error || "Could not delete account.");
      return;
    }
    setMsg(`${target.name}'s account was deleted and can no longer log in.`);
    load();
  };

  const handleSaveSettings = async () => {
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        requireApproval,
        inviteLifetimeDays,
        stewardContact: stewardContact.trim() || null,
      }),
    });
    if (res.ok) setMsg("Family settings saved.");
  };

  return (
    <AdminShell>
      <div className="space-y-10">
        <div>
          <h1 className="font-serif text-[30px] font-semibold leading-9 text-ink">
            Invites and roles
          </h1>
          <p className="mt-1 text-[15px] text-muted">
            Public sign-up is turned off. Create single-use links to invite relatives safely.
          </p>
        </div>

        {msg && <p role="status" className="rounded-[6px] bg-forest-soft px-4 py-3 text-[15px] text-forest">{msg}</p>}
        {err && <p role="alert" className="rounded-[6px] bg-error-soft px-4 py-3 text-[15px] text-error">{err}</p>}

        {/* Invite form matching Page 25 mockup */}
        <section className="space-y-4">
          <h2 className="font-serif text-[22px] font-semibold text-ink">Invite a relative</h2>
          <form onSubmit={handleCreateInvite} className="grid gap-3 sm:grid-cols-[1.5fr_140px_1fr_auto] sm:items-end">
            <Field label="Email or phone" htmlFor="inv-contact">
              <input
                id="inv-contact"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="Where to send the link"
                className={inputClass}
              />
            </Field>
            <Field label="Role" htmlFor="inv-role">
              <select id="inv-role" value={role} onChange={(e) => setRole(e.target.value as typeof role)} className={selectClass}>
                <option value="VIEWER">Viewer</option>
                <option value="EDITOR">Editor</option>
                <option value="ADMIN">Admin (Steward)</option>
              </select>
            </Field>
            <Field label="Tree profile (optional)" htmlFor="inv-member">
              <select id="inv-member" value={memberId} onChange={(e) => setMemberId(e.target.value)} className={selectClass}>
                <option value="">Not linked yet</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>{m.fullName}</option>
                ))}
              </select>
            </Field>
            <Button type="submit">Create invite link</Button>
          </form>
          <p className="text-[14px] text-muted tabular-nums">
            Works once and expires after {inviteLifetimeDays} days.
          </p>

          {createdUrl && (
            <div className="rounded-[6px] bg-forest-soft p-4 space-y-2">
              <p className="text-[14px] font-semibold text-forest">
                Share this link once (it is not stored in plain text and will not be shown again):
              </p>
              <div className="flex flex-wrap gap-2">
                <input readOnly value={createdUrl} className={`${inputClass} flex-1 font-mono text-[13px]`} />
                <Button
                  variant="quiet"
                  onClick={() => navigator.clipboard.writeText(createdUrl)}
                >
                  Copy link
                </Button>
              </div>
            </div>
          )}
        </section>

        {/* Active & past invites */}
        {invites.length > 0 && (
          <section className="space-y-3">
            <h2 className="font-serif text-[22px] font-semibold text-ink">Invitation links</h2>
            <ul className="divide-y divide-border-soft rounded-[6px] bg-linen px-4">
              {invites.map((inv) => {
                const status = inv.revokedAt
                  ? "Revoked"
                  : inv.usedAt
                    ? "Used"
                    : new Date(inv.expiresAt) < new Date()
                      ? "Expired"
                      : "Active";
                return (
                  <li key={inv.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-[14px]">
                    <div>
                      <span className="font-semibold text-ink">{inv.email || inv.phone || "Open invite"}</span>
                      <span className="text-muted"> · {inv.role} · {status}</span>
                    </div>
                    {status === "Active" && (
                      <button
                        type="button"
                        onClick={() => handleRevoke(inv.id)}
                        className="font-semibold text-error hover:underline cursor-pointer"
                      >
                        Revoke
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {/* Fam accounts & Admin delegation */}
        <section className="space-y-3 border-t border-border-soft pt-8">
          <div>
            <h2 className="font-serif text-[22px] font-semibold text-ink">Accounts, roles & admin delegation</h2>
            <p className="mt-1 text-[14px] text-muted">
              Promote any trusted relative to <strong>Admin (Steward)</strong> so they can help manage invites, approvals, and backups.
            </p>
          </div>
          <div className="space-y-2.5">
            {users.map((u) => (
              <div key={u.id} className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-border-soft/70 bg-linen px-4 py-3">
                <div>
                  <p className="font-semibold text-ink">
                    {u.name}{" "}
                    {u.role === "ADMIN" && (
                      <span className="ml-1.5 rounded-[4px] bg-forest-soft px-2 py-0.5 text-[12px] font-semibold text-forest">
                        Admin
                      </span>
                    )}
                    {u.banned && <span className="ml-1.5 text-error text-[13px]">(suspended)</span>}
                  </p>
                  <p className="text-[13px] text-muted">
                    {u.email} · 2FA: {u.twoFactorEnabled ? "On" : "Off"}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label={`Role for ${u.name}`}
                    value={u.role}
                    onChange={(e) => handleUserUpdate(u.id, { role: e.target.value })}
                    className={`${selectClass} w-40`}
                  >
                    <option value="VIEWER">Viewer</option>
                    <option value="EDITOR">Editor</option>
                    <option value="ADMIN">Admin (Steward)</option>
                  </select>
                  {u.role !== "ADMIN" && (
                    <Button
                      variant="quiet"
                      onClick={() => handleUserUpdate(u.id, { role: "ADMIN" })}
                    >
                      Delegate Admin
                    </Button>
                  )}
                  {u.id !== currentUser?.id && (
                    <>
                      <Button
                        variant="quiet"
                        onClick={() => handleUserUpdate(u.id, { banned: !u.banned })}
                      >
                        {u.banned ? "Restore" : "Suspend"}
                      </Button>
                      <Button
                        variant="destructive"
                        onClick={() => setConfirmDeleteUser(u)}
                      >
                        Delete
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Approval switch & family settings */}
        <section className="space-y-4 rounded-[6px] bg-linen p-6">
          <h2 className="font-serif text-[22px] font-semibold text-ink">Stewardship rules</h2>
          <label className="flex min-h-[44px] items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={requireApproval}
              onChange={(e) => setRequireApproval(e.target.checked)}
              className="h-5 w-5 accent-forest"
            />
            <span className="text-[15px] text-ink">Require steward review before editor changes appear on the tree</span>
          </label>
          <div className="grid gap-4 sm:grid-cols-2 max-w-lg">
            <Field label="Invite lifetime (days)" htmlFor="st-days">
              <input
                id="st-days"
                type="number"
                min={1}
                max={30}
                value={inviteLifetimeDays}
                onChange={(e) => setInviteLifetimeDays(Number(e.target.value))}
                className={`${inputClass} tabular-nums`}
              />
            </Field>
            <Field label="Steward phone or email for Help" htmlFor="st-contact">
              <input
                id="st-contact"
                value={stewardContact}
                onChange={(e) => setStewardContact(e.target.value)}
                placeholder="Shown inside Help"
                className={inputClass}
              />
            </Field>
          </div>
          <Button variant="quiet" onClick={handleSaveSettings}>Save rules</Button>
        </section>
      </div>

      <Dialog
        open={Boolean(confirmDeleteUser)}
        onClose={() => setConfirmDeleteUser(null)}
        title={confirmDeleteUser ? `Delete ${confirmDeleteUser.name}'s account?` : "Delete account"}
      >
        {confirmDeleteUser && (
          <div className="space-y-5">
            <p className="text-[16px] leading-relaxed text-muted">
              This will immediately sign out <strong>{confirmDeleteUser.name}</strong> ({confirmDeleteUser.email}),
              erase their password, and prevent them from logging in again.
            </p>
            <div className="flex justify-end gap-3">
              <Button variant="quiet" onClick={() => setConfirmDeleteUser(null)}>
                Cancel
              </Button>
              <Button variant="destructive" onClick={() => void handleDeleteUser(confirmDeleteUser)}>
                Delete account
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </AdminShell>
  );
}
