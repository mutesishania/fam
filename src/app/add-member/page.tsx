"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Field, inputClass, selectClass, textareaClass } from "@/components/ui/Field";
import { PersonSearch, type PersonOption } from "@/components/ui/PersonSearch";
import { preparePhotoForUpload } from "@/lib/client-image";

interface BranchOpt {
  id: string;
  name: string;
}

const DRAFT_KEY = "lineage_add_member_draft_v2";

export default function AddMemberPage() {
  const router = useRouter();
  const { user, t } = useApp();

  const [branches, setBranches] = useState<BranchOpt[]>([]);
  const [people, setPeople] = useState<PersonOption[]>([]);

  // Section 1: Identity & Photo
  const [fullName, setFullName] = useState("");
  const [branchId, setBranchId] = useState("");
  const [newBranchName, setNewBranchName] = useState("");
  const [showNewBranch, setShowNewBranch] = useState(false);
  const [creatingBranch, setCreatingBranch] = useState(false);
  const [sex, setSex] = useState<"FEMALE" | "MALE" | "UNKNOWN">("UNKNOWN");
  const [isDeceased, setIsDeceased] = useState(false);
  const [otherName, setOtherName] = useState("");
  const [portraitFile, setPortraitFile] = useState<File | null>(null);
  const [portraitPreview, setPortraitPreview] = useState<string | null>(null);

  // Section 2: Partner & Parents
  const [partnerId, setPartnerId] = useState("");
  const [unionKind, setUnionKind] = useState("UNKNOWN");
  const [parentId1, setParentId1] = useState("");
  const [parentId2, setParentId2] = useState("");

  // Section 3: Home & Story (optional)
  const [originPlace, setOriginPlace] = useState("");
  const [birthYear, setBirthYear] = useState("");
  const [bio, setBio] = useState("");

  const [draftSaved, setDraftSaved] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [submittedNotice, setSubmittedNotice] = useState("");

  useEffect(() => {
    Promise.all([
      fetch("/api/branches").then((r) => r.json()),
      fetch("/api/members?limit=200").then((r) => r.json()),
    ]).then(([bData, mData]) => {
      const bList = bData.branches || [];
      setBranches(bList);
      if (bList.length > 0) setBranchId((cur) => cur || bList[0].id);
      setPeople(mData.items || []);
    });

    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const d = JSON.parse(raw);
        if (d.fullName) setFullName(d.fullName);
        if (d.sex) setSex(d.sex);
        if (d.branchId) setBranchId(d.branchId);
        if (d.originPlace) setOriginPlace(d.originPlace);
        if (d.birthYear) setBirthYear(d.birthYear);
        if (d.bio) setBio(d.bio);
      }
    } catch {
      // ignore draft read failure
    }
  }, []);

  useEffect(() => {
    if (!fullName && !originPlace && !bio) return;
    try {
      localStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({ fullName, sex, branchId, originPlace, birthYear, bio })
      );
      setDraftSaved(true);
    } catch {
      // ignore quota failure
    }
  }, [fullName, sex, branchId, originPlace, birthYear, bio]);

  if (user?.role === "VIEWER") {
    return (
      <div className="mx-auto max-w-[520px] py-16 text-center">
        <h1 className="font-serif text-[28px] font-semibold text-ink">View-only account</h1>
        <p className="mt-3 text-[16px] text-muted">
          Ask a fam steward if you would like editor permission to add relatives.
        </p>
      </div>
    );
  }

  const createInlineBranch = async (): Promise<string | null> => {
    const trimmed = newBranchName.trim();
    if (!trimmed) {
      setError('Please enter a branch name, for example "Main fam line".');
      return null;
    }
    setError("");
    setCreatingBranch(true);
    try {
      const res = await fetch("/api/branches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not create branch.");
        return null;
      }
      setBranches((prev) => [...prev, data.branch]);
      setBranchId(data.branch.id);
      setNewBranchName("");
      setShowNewBranch(false);
      return data.branch.id;
    } catch {
      setError("Could not reach the server to create the branch.");
      return null;
    } finally {
      setCreatingBranch(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!fullName.trim()) {
      setError("Please enter a name for this person.");
      return;
    }

    let resolvedBranchId = branchId;
    if (!resolvedBranchId && newBranchName.trim()) {
      const created = await createInlineBranch();
      if (!created) return;
      resolvedBranchId = created;
    }
    if (!resolvedBranchId) {
      setError('Please choose or create a branch (for example, "Main fam line").');
      return;
    }

    setBusy(true);
    try {
      const parentLinks = [
        ...(parentId1 ? [{ parentId: parentId1, parentKind: "BIOLOGICAL" }] : []),
        ...(parentId2 && parentId2 !== parentId1
          ? [{ parentId: parentId2, parentKind: "BIOLOGICAL" }]
          : []),
      ];
      const partnerLinks = partnerId ? [{ partnerId, unionKind }] : [];
      const parsedYear = birthYear.trim() ? Number(birthYear.trim()) : null;

      const res = await fetch("/api/members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          sex,
          branchId: resolvedBranchId,
          birthYear: parsedYear && !Number.isNaN(parsedYear) ? parsedYear : null,
          birthQualifier: parsedYear ? "ABOUT" : "UNKNOWN",
          isDeceased,
          originPlace: originPlace.trim() || null,
          bio: bio.trim() || null,
          names: otherName.trim() ? [{ type: "OTHER", value: otherName.trim() }] : [],
          parentLinks,
          partnerLinks,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not save this person.");
        return;
      }

      localStorage.removeItem(DRAFT_KEY);

      if (data.pendingReview) {
        setSubmittedNotice(data.message || "Sent to a fam steward for review.");
        return;
      }

      if (portraitFile && data.member?.id) {
        const prepared = await preparePhotoForUpload(portraitFile);
        const fd = new FormData();
        fd.append("file", prepared);
        fd.append("kind", "PHOTO");
        fd.append("memberId", data.member.id);
        fd.append("isPortrait", "true");
        await fetch("/api/media/upload", { method: "POST", body: fd });
      }

      router.push(`/members/${data.member.id}`);
    } catch {
      setError("Connection error while saving. Your draft is still safe on this device.");
    } finally {
      setBusy(false);
    }
  };

  if (submittedNotice) {
    return (
      <div className="mx-auto max-w-[540px] rounded-[6px] border border-border-soft bg-linen p-8 text-center">
        <h1 className="font-serif text-[26px] font-semibold text-ink">Thank you for adding to the fam</h1>
        <p className="mt-3 text-[16px] text-muted">{submittedNotice}</p>
        <div className="mt-6 flex justify-center gap-3">
          <Button onClick={() => router.push("/members")}>Go to directory</Button>
          <Button
            variant="quiet"
            onClick={() => {
              setSubmittedNotice("");
              setFullName("");
              setBio("");
              setOtherName("");
              setPortraitFile(null);
              setPortraitPreview(null);
            }}
          >
            Add another person
          </Button>
        </div>
      </div>
    );
  }

  const branchName = branches.find((b) => b.id === branchId)?.name || newBranchName || "Branch";
  const partnerName = people.find((p) => p.id === partnerId)?.fullName || "";

  return (
    <div className="surface-card grid gap-10 p-5 sm:p-8 lg:grid-cols-[1.4fr_1fr] lg:items-start">
      <form onSubmit={handleSave} className="space-y-8">
        <div>
          <h1 className="font-serif text-[30px] font-semibold leading-9 text-ink sm:text-[38px]">
            Add a person
          </h1>
          <p className="mt-1.5 text-[15px] text-muted">
            Only <strong>Name</strong> and <strong>Branch</strong> are required. Everything else is optional so you can add what you know now.
          </p>
        </div>

        {/* Section 1: Identity & Profile Photo */}
        <section className="space-y-5 rounded-[6px] border border-border-soft/80 bg-linen/60 p-5 sm:p-6">
          <h2 className="font-serif text-[20px] font-semibold text-ink">1. Who they are & photo</h2>

          {/* Prominent Profile Photo Picker */}
          <div className="flex flex-wrap items-center gap-4">
            {portraitPreview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={portraitPreview}
                alt="Profile preview"
                className="h-20 w-20 rounded-full border border-border-soft object-cover"
              />
            ) : (
              <Avatar name={fullName || "?"} size="lg" />
            )}
            <div className="space-y-1.5">
              <label
                htmlFor="am-photo"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] border border-border-soft bg-canvas px-4 py-2 text-[14px] font-semibold text-forest transition-colors hover:bg-linen-deep cursor-pointer"
              >
                <Camera className="h-4 w-4" />
                <span>{portraitFile ? "Change profile photo" : "Add profile photo (optional)"}</span>
              </label>
              <input
                id="am-photo"
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  setPortraitFile(f);
                  if (f) setPortraitPreview(URL.createObjectURL(f));
                  else setPortraitPreview(null);
                }}
                className="sr-only"
              />
              <p className="text-[13px] text-muted">Helps relatives recognize each other right away.</p>
            </div>
          </div>

          <Field
            label="Display name (Required)"
            htmlFor="am-name"
            help="Write the name the fam knows them by."
          >
            <input
              id="am-name"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className={inputClass}
              placeholder="e.g. Jean Bosco Mugisha"
            />
          </Field>

          <Field
            label="Branch / household (Required)"
            htmlFor="am-branch"
            help='A household or fam line — for example, "Main fam line", "Kigali household", or an elder’s line.'
          >
            {branches.length > 0 && !showNewBranch ? (
              <div className="space-y-2">
                <select
                  id="am-branch"
                  value={branchId}
                  onChange={(e) => setBranchId(e.target.value)}
                  className={selectClass}
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
                {user?.role === "ADMIN" && (
                  <button
                    type="button"
                    onClick={() => setShowNewBranch(true)}
                    className="text-[14px] font-semibold text-forest hover:underline cursor-pointer"
                  >
                    + Create a new branch
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex gap-2">
                  <input
                    id="am-branch"
                    type="text"
                    value={newBranchName}
                    onChange={(e) => setNewBranchName(e.target.value)}
                    className={inputClass}
                    placeholder="e.g. Main fam line or Kigali household"
                  />
                  <Button
                    variant="quiet"
                    disabled={creatingBranch}
                    onClick={() => void createInlineBranch()}
                  >
                    {creatingBranch ? "Saving..." : "Create"}
                  </Button>
                </div>
                {branches.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowNewBranch(false);
                      setNewBranchName("");
                    }}
                    className="text-[14px] font-semibold text-muted hover:text-ink cursor-pointer"
                  >
                    Choose an existing branch instead
                  </button>
                )}
              </div>
            )}
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Living or ancestor (Optional)" htmlFor="am-status">
              <select
                id="am-status"
                value={isDeceased ? "ancestor" : "living"}
                onChange={(e) => setIsDeceased(e.target.value === "ancestor")}
                className={selectClass}
              >
                <option value="living">Living relative</option>
                <option value="ancestor">Ancestor (passed away)</option>
              </select>
            </Field>

            <Field label="Sex (Optional)" htmlFor="am-sex" help="Used for Kinyarwanda kinship words.">
              <select
                id="am-sex"
                value={sex}
                onChange={(e) => setSex(e.target.value as "FEMALE" | "MALE" | "UNKNOWN")}
                className={selectClass}
              >
                <option value="UNKNOWN">Not specified</option>
                <option value="FEMALE">Female</option>
                <option value="MALE">Male</option>
              </select>
            </Field>
          </div>

          <Field label="Other name or nickname (Optional)" htmlFor="am-other">
            <input
              id="am-other"
              type="text"
              value={otherName}
              onChange={(e) => setOtherName(e.target.value)}
              className={inputClass}
              placeholder="Maiden name, baptismal name, or nickname"
            />
          </Field>
        </section>

        {/* Section 2: Partner & Parents (always visible) */}
        <section className="space-y-4 rounded-[6px] border border-border-soft/80 bg-linen/60 p-5 sm:p-6">
          <div>
            <h2 className="font-serif text-[20px] font-semibold text-ink">2. Partner & parents (Optional)</h2>
            <p className="mt-1 text-[14px] text-muted">
              Link their partner or parents so everyone can see how relatives connect.
            </p>
          </div>

          <Field label="Partner / spouse" htmlFor="am-partner">
            <PersonSearch
              id="am-partner"
              options={people}
              value={partnerId}
              onChange={setPartnerId}
              placeholder="Type a name to link their partner"
            />
          </Field>

          {partnerId && (
            <Field label="Union type (Optional)" htmlFor="am-union">
              <select id="am-union" value={unionKind} onChange={(e) => setUnionKind(e.target.value)} className={selectClass}>
                <option value="UNKNOWN">Not specified</option>
                <option value="CUSTOMARY">Customary</option>
                <option value="CIVIL">Civil</option>
                <option value="RELIGIOUS">Religious</option>
                <option value="PARTNERSHIP">Partnership</option>
              </select>
            </Field>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Parent 1" htmlFor="am-p1">
              <PersonSearch
                id="am-p1"
                options={people}
                value={parentId1}
                onChange={setParentId1}
                placeholder="Search mother or father"
              />
            </Field>
            <Field label="Parent 2" htmlFor="am-p2">
              <PersonSearch
                id="am-p2"
                options={people}
                value={parentId2}
                onChange={setParentId2}
                excludeIds={parentId1 ? [parentId1] : []}
                placeholder="Search second parent"
              />
            </Field>
          </div>
        </section>

        {/* Section 3: Home & Story (Optional) */}
        <section className="space-y-4 rounded-[6px] border border-border-soft/80 bg-linen/60 p-5 sm:p-6">
          <h2 className="font-serif text-[20px] font-semibold text-ink">3. Home & story (Optional)</h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Home / place (Optional)" htmlFor="am-origin">
              <input
                id="am-origin"
                type="text"
                value={originPlace}
                onChange={(e) => setOriginPlace(e.target.value)}
                placeholder="e.g. Kigali, Nyanza, Huye"
                className={inputClass}
              />
            </Field>

            <Field label="Birth year (Optional)" htmlFor="am-byear">
              <input
                id="am-byear"
                type="number"
                value={birthYear}
                onChange={(e) => setBirthYear(e.target.value)}
                placeholder="Leave blank if unknown"
                className={`${inputClass} tabular-nums`}
              />
            </Field>
          </div>

          <Field label="Short life story or memory (Optional)" htmlFor="am-bio">
            <div className="flex flex-wrap gap-2 pb-1">
              {[
                "Where they grew up: ",
                "What they loved doing: ",
                "A memory we cherish: ",
              ].map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() =>
                    setBio((prev) => (prev.trim() ? `${prev.trim()}\n\n${prompt}` : prompt))
                  }
                  className="rounded-[6px] bg-canvas px-3 py-1.5 text-[13px] font-semibold text-forest border border-border-soft hover:bg-linen-deep cursor-pointer"
                >
                  + {prompt.replace(": ", "")}
                </button>
              ))}
            </div>
            <textarea
              id="am-bio"
              rows={4}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className={textareaClass}
              placeholder="Share memories in your fam's own words..."
            />
          </Field>
        </section>

        {error && (
          <p role="alert" className="rounded-[6px] bg-error-soft px-4 py-3 text-[14px] text-error">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={busy || creatingBranch}>
            {busy ? "Saving..." : "Save person"}
          </Button>
          <Button variant="quiet" onClick={() => router.back()}>
            {t.common.cancel}
          </Button>
          {draftSaved && (
            <span className="text-[13px] text-muted">Draft saved on this device</span>
          )}
        </div>
      </form>

      {/* Live Preview on desktop */}
      <aside className="hidden rounded-[6px] border border-border-soft/80 bg-linen p-7 lg:block sticky top-24">
        <p className="text-[13px] text-muted mb-5">Preview</p>
        <div className="flex items-center gap-4">
          {portraitPreview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={portraitPreview}
              alt="Preview"
              className="h-16 w-16 rounded-full border border-border-soft object-cover"
            />
          ) : (
            <Avatar name={fullName || "?"} size="lg" />
          )}
          <div className="min-w-0">
            <p className="font-serif text-[22px] font-semibold text-ink truncate">
              {fullName || "Name"}
            </p>
            <p className="text-[14px] text-muted tabular-nums truncate">
              {[isDeceased ? "Ancestor" : "Living", originPlace || null, branchName]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
        </div>
        {partnerName && (
          <p className="mt-4 text-[14px] text-ink">
            <span className="text-muted">Partner: </span>
            <span className="font-semibold text-forest">{partnerName}</span>
          </p>
        )}
        {bio && (
          <p className="mt-4 line-clamp-5 text-[15px] leading-relaxed text-ink">
            {bio}
          </p>
        )}
      </aside>
    </div>
  );
}
