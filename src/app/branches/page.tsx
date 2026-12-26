"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useApp } from "@/components/AppProvider";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field, inputClass, textareaClass } from "@/components/ui/Field";

interface BranchItem {
  id: string;
  name: string;
  foundingYear: number | null;
  originLocation: string | null;
  history: string | null;
  _count: { members: number };
  members: Array<{
    id: string;
    fullName: string;
    birthYear: number | null;
    media: Array<{ id: string }>;
  }>;
}

function BranchesContent() {
  const sp = useSearchParams();
  const { user, t } = useApp();
  const [branches, setBranches] = useState<BranchItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [dialogOpen, setDialogOpen] = useState(sp.get("create") === "1");
  const [editing, setEditing] = useState<BranchItem | null>(null);
  const [name, setName] = useState("");
  const [foundingYear, setFoundingYear] = useState("");
  const [originLocation, setOriginLocation] = useState("");
  const [history, setHistory] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/branches");
    if (res.ok) {
      const data = await res.json();
      const list = data.branches || [];
      setBranches(list);
      setSelectedId((cur) => (list.some((b: BranchItem) => b.id === cur) ? cur : list[0]?.id ?? null));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setFoundingYear("");
    setOriginLocation("");
    setHistory("");
    setError("");
    setDialogOpen(true);
  };

  const openEdit = (b: BranchItem) => {
    setEditing(b);
    setName(b.name);
    setFoundingYear(b.foundingYear ? String(b.foundingYear) : "");
    setOriginLocation(b.originLocation || "");
    setHistory(b.history || "");
    setError("");
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const url = editing ? `/api/branches/${editing.id}` : "/api/branches";
    const method = editing ? "PATCH" : "POST";
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: name.trim(),
        foundingYear: foundingYear ? Number(foundingYear) : null,
        originLocation: originLocation.trim() || null,
        history: history.trim() || null,
      }),
    });
    const data = await res.json();
    setBusy(false);
    if (!res.ok) {
      setError(data.error || "Could not save branch.");
      return;
    }
    setDialogOpen(false);
    await load();
    if (data.branch?.id) setSelectedId(data.branch.id);
  };

  const handleArchive = async (b: BranchItem) => {
    const res = await fetch(`/api/branches/${b.id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Could not archive branch.");
      return;
    }
    load();
  };

  const selected = branches.find((b) => b.id === selectedId) || null;
  const canCreate = user?.role === "ADMIN" || (user?.role === "EDITOR" && branches.length === 0);

  return (
    <div className="surface-card space-y-6 p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-serif text-[30px] font-semibold leading-9 text-ink sm:text-[40px] sm:leading-[48px]">
          {t.nav.branches}
        </h1>
        {canCreate && <Button onClick={openCreate}>Create a branch</Button>}
      </div>

      {error && (
        <p role="alert" className="rounded-[6px] bg-error-soft px-4 py-3 text-[14px] text-error">
          {error}
        </p>
      )}

      {loading ? (
        <div className="h-48 rounded-[6px] bg-linen" />
      ) : branches.length === 0 ? (
        <EmptyState
          title="No branches yet"
          description="Branches represent the households and lines that grew from your roots."
          action={canCreate ? <Button onClick={openCreate}>Create the first branch</Button> : undefined}
        />
      ) : (
        <div className="grid gap-8 lg:grid-cols-[320px_1fr]">
          <aside className="h-fit rounded-[6px] border border-white-chocolate-border bg-white-chocolate p-3 lg:sticky lg:top-[92px]">
            <ul className="space-y-1.5">
              {branches.map((b) => {
                const active = b.id === selectedId;
                return (
                  <li key={b.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(b.id)}
                      className={`w-full rounded-[6px] border px-4 py-3.5 text-left transition-all duration-150 cursor-pointer ${
                        active
                          ? "border-forest bg-forest text-[#FAF8F5]"
                          : "border-transparent bg-transparent text-ink hover:border-white-chocolate-border hover:bg-white-chocolate-hover"
                      }`}
                    >
                      <p className="font-serif text-[18px] font-semibold">{b.name}</p>
                      <p
                        className={`mt-0.5 text-[14px] tabular-nums ${
                          active ? "text-[#FAF8F5]/85" : "text-muted"
                        }`}
                      >
                        {b._count.members} {b._count.members === 1 ? "person" : "people"}
                        {b.foundingYear ? ` · Since ${b.foundingYear}` : ""}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          </aside>

          {selected && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="font-serif text-[28px] font-semibold leading-9 text-ink">
                    {selected.name}
                  </h2>
                  <p className="mt-1 text-[15px] text-muted tabular-nums">
                    {[
                      selected.foundingYear ? `Founded ${selected.foundingYear}` : null,
                      selected.originLocation,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "Family branch"}
                  </p>
                </div>

                {user?.role === "ADMIN" && (
                  <div className="flex gap-2">
                    <Button variant="quiet" onClick={() => openEdit(selected)}>
                      Edit
                    </Button>
                    {selected._count.members === 0 && (
                      <Button variant="quiet" onClick={() => handleArchive(selected)}>
                        Remove
                      </Button>
                    )}
                  </div>
                )}
              </div>

              {selected.history && (
                <p className="max-w-[66ch] whitespace-pre-line text-[16px] leading-relaxed text-ink">
                  {selected.history}
                </p>
              )}

              <div>
                <h3 className="font-serif text-[20px] font-semibold text-ink">
                  People in this branch ({selected.members.length})
                </h3>
                {selected.members.length === 0 ? (
                  <p className="mt-3 text-[15px] text-muted">No one has been added to this branch yet.</p>
                ) : (
                  <ul className="mt-4 divide-y divide-border-soft/70">
                    {selected.members.map((m) => (
                      <li key={m.id}>
                        <Link
                          href={`/members/${m.id}`}
                          className="group flex items-center gap-3.5 rounded-[6px] px-2.5 py-3 -mx-2.5 transition-colors duration-150 hover:bg-linen/80"
                        >
                          <Avatar name={m.fullName} portraitId={m.media[0]?.id ?? null} size="sm" />
                          <div>
                            <p className="font-serif text-[17px] font-semibold text-ink transition-colors group-hover:text-forest">
                              {m.fullName}
                            </p>
                            {m.birthYear && (
                              <p className="text-[13px] text-muted tabular-nums">Born {m.birthYear}</p>
                            )}
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={editing ? `Edit ${editing.name}` : "Create a branch"}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Field
            label="Branch name"
            htmlFor="br-name"
            help='Name of the household or fam line — for example, "Main fam line", "Kigali household", or an elder’s line.'
          >
            <input
              id="br-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              placeholder="e.g. Main fam line"
              className={inputClass}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Founding year (optional)" htmlFor="br-year">
              <input id="br-year" type="number" value={foundingYear} onChange={(e) => setFoundingYear(e.target.value)} className={`${inputClass} tabular-nums`} />
            </Field>
            <Field label="Origin place (optional)" htmlFor="br-place">
              <input id="br-place" value={originLocation} onChange={(e) => setOriginLocation(e.target.value)} className={inputClass} />
            </Field>
          </div>
          <Field label="Branch story (optional)" htmlFor="br-history">
            <textarea id="br-history" rows={4} value={history} onChange={(e) => setHistory(e.target.value)} className={textareaClass} />
          </Field>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="quiet" onClick={() => setDialogOpen(false)}>
              {t.common.cancel}
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Saving..." : t.common.save}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

export default function BranchesPage() {
  return (
    <React.Suspense fallback={<div className="h-48 rounded-[6px] bg-linen" />}>
      <BranchesContent />
    </React.Suspense>
  );
}
