"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Camera, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Field, inputClass, selectClass, textareaClass } from "@/components/ui/Field";
import { PersonSearch, type PersonOption } from "@/components/ui/PersonSearch";
import { preparePhotoForUpload } from "@/lib/client-image";

interface BranchOpt {
  id: string;
  name: string;
}

export default function EditMemberPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [branches, setBranches] = useState<BranchOpt[]>([]);
  const [people, setPeople] = useState<PersonOption[]>([]);
  const [version, setVersion] = useState(1);
  const [canEditDirect, setCanEditDirect] = useState(false);

  const [fullName, setFullName] = useState("");
  const [sex, setSex] = useState("UNKNOWN");
  const [branchId, setBranchId] = useState("");
  const [birthYear, setBirthYear] = useState("");
  const [isDeceased, setIsDeceased] = useState(false);
  const [originPlace, setOriginPlace] = useState("");
  const [bio, setBio] = useState("");
  const [names, setNames] = useState<Array<{ type: string; value: string }>>([]);
  const [note, setNote] = useState("");

  // Relationship add controls (Partner first!)
  const [relType, setRelType] = useState<"SPOUSE" | "PARENT" | "CHILD">("SPOUSE");
  const [relTargetId, setRelTargetId] = useState("");
  const [relKind, setRelKind] = useState("CUSTOMARY");
  const [existingRels, setExistingRels] = useState<{
    parents: Array<{ relationshipId: string; fullName: string }>;
    partners: Array<{ relationshipId: string; fullName: string }>;
    children: Array<{ relationshipId: string; fullName: string }>;
  }>({ parents: [], partners: [], children: [] });

  // Voice recording upload
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioCaption, setAudioCaption] = useState("");

  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [mRes, bRes, allRes] = await Promise.all([
      fetch(`/api/members/${id}`),
      fetch("/api/branches"),
      fetch("/api/members?limit=200"),
    ]);
    if (!mRes.ok) {
      setError("Could not load this person.");
      setLoading(false);
      return;
    }
    const mData = await mRes.json();
    const bData = await bRes.json();
    const allData = await allRes.json();

    const m = mData.member;
    setFullName(m.fullName);
    setSex(m.sex);
    setBranchId(m.branchId);
    setBirthYear(m.birthYear ? String(m.birthYear) : "");
    setIsDeceased(m.isDeceased);
    setOriginPlace(m.originPlace || m.currentPlace || "");
    setBio(m.bio || "");
    setVersion(m.version);
    setNames(m.names.map((n: { type: string; value: string }) => ({ type: n.type, value: n.value })));
    setCanEditDirect(mData.permissions.canEditDirect);
    setExistingRels({
      parents: mData.relationships.parents,
      partners: mData.relationships.partners,
      children: mData.relationships.children,
    });
    setBranches(bData.branches || []);
    setPeople(allData.items || []);
    setLoading(false);
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMsg("");
    try {
      const res = await fetch(`/api/members/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          sex,
          branchId,
          birthYear: birthYear ? Number(birthYear) : null,
          birthQualifier: birthYear ? "ABOUT" : "UNKNOWN",
          isDeceased,
          originPlace: originPlace.trim() || null,
          bio: bio.trim() || null,
          version,
          names: names.filter((n) => n.value.trim()),
          note: note.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not save changes.");
        return;
      }
      if (data.pendingReview) {
        setMsg(data.message || "Saved for steward review.");
      } else {
        router.push(`/members/${id}`);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleAddRel = async () => {
    if (!relTargetId) return;
    setError("");
    setMsg("");
    const body =
      relType === "PARENT"
        ? { type: "PARENT_CHILD", fromMemberId: relTargetId, toMemberId: id, parentKind: relKind }
        : relType === "CHILD"
          ? { type: "PARENT_CHILD", fromMemberId: id, toMemberId: relTargetId, parentKind: relKind }
          : {
              type: "SPOUSE",
              fromMemberId: id,
              toMemberId: relTargetId,
              unionKind: relKind,
            };
    const res = await fetch("/api/relationships", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Could not link relative.");
      return;
    }
    setRelTargetId("");
    setMsg("Fam link added.");
    load();
  };

  const handleRemoveRel = async (relationshipId: string) => {
    const res = await fetch(`/api/relationships?id=${relationshipId}`, { method: "DELETE" });
    if (res.ok) {
      setMsg("Fam link removed.");
      load();
    }
  };

  const handlePortraitUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const prepared = await preparePhotoForUpload(file);
    const fd = new FormData();
    fd.append("file", prepared);
    fd.append("kind", "PHOTO");
    fd.append("memberId", id);
    fd.append("isPortrait", "true");
    const res = await fetch("/api/media/upload", { method: "POST", body: fd });
    if (res.ok) {
      setMsg("Profile photo updated.");
      load();
    } else {
      const d = await res.json();
      setError(d.error || "Could not upload profile photo.");
    }
  };

  const handleUploadAudio = async () => {
    if (!audioFile) return;
    const fd = new FormData();
    fd.append("file", audioFile);
    fd.append("kind", "AUDIO");
    fd.append("memberId", id);
    fd.append("caption", audioCaption.trim() || "Voice recording");
    fd.append("consentNote", "Consent noted by uploader");
    const res = await fetch("/api/media/upload", { method: "POST", body: fd });
    if (res.ok) {
      setAudioFile(null);
      setAudioCaption("");
      setMsg("Voice recording saved.");
    } else {
      const d = await res.json();
      setError(d.error || "Could not upload recording.");
    }
  };

  if (loading) return <div className="h-48 rounded-[6px] bg-linen" />;

  return (
    <div className="surface-card mx-auto max-w-[760px] space-y-10 p-5 sm:p-8">
      <div>
        <Link href={`/members/${id}`} className="text-[14px] font-semibold text-forest hover:underline">
          Back to profile
        </Link>
        <h1 className="mt-1 font-serif text-[30px] font-semibold leading-9 text-ink">
          {canEditDirect ? `Edit ${fullName}` : `Suggest a correction for ${fullName}`}
        </h1>
      </div>

      {msg && (
        <div role="status" className="rounded-[6px] bg-forest-soft px-4 py-3 text-[15px] text-forest">
          {msg}
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-[6px] bg-error-soft px-4 py-3 text-[15px] text-error">
          {error}
        </div>
      )}

      {/* Profile Photo right at the top */}
      <section className="rounded-[6px] border border-border-soft/80 bg-linen p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-[20px] font-semibold text-ink">Profile photo</h2>
          <p className="text-[14px] text-muted">Helps fam members recognize each other easily.</p>
        </div>
        <label
          htmlFor="ed-portrait"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[6px] border border-border-soft bg-canvas px-4 py-2 text-[14px] font-semibold text-forest hover:bg-linen-deep cursor-pointer"
        >
          <Camera className="h-4 w-4" />
          <span>Upload profile photo</span>
        </label>
        <input id="ed-portrait" type="file" accept="image/*" onChange={handlePortraitUpload} className="sr-only" />
      </section>

      {/* Main profile details */}
      <form onSubmit={handleSave} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Display name (Required)" htmlFor="ed-name">
            <input id="ed-name" value={fullName} onChange={(e) => setFullName(e.target.value)} className={inputClass} required />
          </Field>
          <Field label="Branch (Required)" htmlFor="ed-branch">
            <select id="ed-branch" value={branchId} onChange={(e) => setBranchId(e.target.value)} className={selectClass}>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Living or ancestor" htmlFor="ed-status">
            <select
              id="ed-status"
              value={isDeceased ? "ancestor" : "living"}
              onChange={(e) => setIsDeceased(e.target.value === "ancestor")}
              className={selectClass}
            >
              <option value="living">Living relative</option>
              <option value="ancestor">Ancestor (passed away)</option>
            </select>
          </Field>
          <Field label="Sex (Optional)" htmlFor="ed-sex">
            <select id="ed-sex" value={sex} onChange={(e) => setSex(e.target.value)} className={selectClass}>
              <option value="UNKNOWN">Not specified</option>
              <option value="FEMALE">Female</option>
              <option value="MALE">Male</option>
            </select>
          </Field>
          <Field label="Birth year (Optional)" htmlFor="ed-byear">
            <input id="ed-byear" type="number" value={birthYear} onChange={(e) => setBirthYear(e.target.value)} placeholder="Optional" className={`${inputClass} tabular-nums`} />
          </Field>
        </div>

        <Field label="Home / place (Optional)" htmlFor="ed-origin">
          <input id="ed-origin" value={originPlace} onChange={(e) => setOriginPlace(e.target.value)} placeholder="e.g. Kigali, Nyanza" className={inputClass} />
        </Field>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[15px] font-semibold text-ink">Other names (Optional)</span>
            <button
              type="button"
              onClick={() => setNames((p) => [...p, { type: "OTHER", value: "" }])}
              className="inline-flex items-center gap-1 text-[14px] font-semibold text-forest hover:underline cursor-pointer"
            >
              <Plus className="h-4 w-4" /> Add name
            </button>
          </div>
          {names.map((n, idx) => (
            <div key={idx} className="grid grid-cols-[150px_1fr_44px] gap-2">
              <select
                value={n.type}
                onChange={(e) => setNames((p) => p.map((x, i) => (i === idx ? { ...x, type: e.target.value } : x)))}
                className={selectClass}
              >
                <option value="KINYARWANDA">Kinyarwanda</option>
                <option value="GIVEN">Given</option>
                <option value="BAPTISMAL">Baptismal</option>
                <option value="MAIDEN">Maiden</option>
                <option value="NICKNAME">Nickname</option>
                <option value="OTHER">Other</option>
              </select>
              <input
                value={n.value}
                onChange={(e) => setNames((p) => p.map((x, i) => (i === idx ? { ...x, value: e.target.value } : x)))}
                className={inputClass}
              />
              <button
                type="button"
                onClick={() => setNames((p) => p.filter((_, i) => i !== idx))}
                aria-label="Remove name"
                className="flex h-[44px] w-[44px] items-center justify-center rounded-[6px] bg-linen text-muted hover:text-error cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>

        <Field label="Life story or memory (Optional)" htmlFor="ed-bio">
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
                className="rounded-[6px] bg-linen px-3 py-1.5 text-[13px] font-semibold text-forest hover:bg-linen-deep cursor-pointer"
              >
                + {prompt.replace(": ", "")}
              </button>
            ))}
          </div>
          <textarea id="ed-bio" rows={4} value={bio} onChange={(e) => setBio(e.target.value)} className={textareaClass} />
        </Field>

        {!canEditDirect && (
          <Field label="Note for the fam steward (Optional)" htmlFor="ed-note">
            <input id="ed-note" value={note} onChange={(e) => setNote(e.target.value)} className={inputClass} placeholder="Why this change should be made" />
          </Field>
        )}

        <Button type="submit" disabled={busy}>
          {busy ? "Saving..." : canEditDirect ? "Save changes" : "Send for review"}
        </Button>
      </form>

      {/* Fam connections */}
      <section className="space-y-5 border-t border-border-soft pt-8">
        <h2 className="font-serif text-[22px] font-semibold text-ink">Fam connections (Partner, parents & children)</h2>

        <div className="space-y-2 text-[15px]">
          {[
            ...existingRels.partners.map((p) => ({ ...p, role: "Partner" })),
            ...existingRels.parents.map((p) => ({ ...p, role: "Parent" })),
            ...existingRels.children.map((p) => ({ ...p, role: "Child" })),
          ].map((r) => (
            <div key={r.relationshipId} className="flex items-center justify-between rounded-[6px] bg-linen px-4 py-2.5">
              <span>
                <span className="text-muted">{r.role}: </span>
                <span className="font-semibold text-ink">{r.fullName}</span>
              </span>
              <button
                type="button"
                onClick={() => handleRemoveRel(r.relationshipId)}
                className="text-[14px] font-semibold text-error hover:underline cursor-pointer"
              >
                Remove
              </button>
            </div>
          ))}
        </div>

        <div className="space-y-3 rounded-[6px] bg-linen p-4">
          <p className="font-semibold text-ink">Link a relative</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <select
              value={relType}
              onChange={(e) => {
                const v = e.target.value as "SPOUSE" | "PARENT" | "CHILD";
                setRelType(v);
                setRelKind(v === "SPOUSE" ? "CUSTOMARY" : "BIOLOGICAL");
              }}
              className={selectClass}
            >
              <option value="SPOUSE">Add partner / spouse</option>
              <option value="PARENT">Add parent</option>
              <option value="CHILD">Add child</option>
            </select>
            <select value={relKind} onChange={(e) => setRelKind(e.target.value)} className={selectClass}>
              {relType === "SPOUSE" ? (
                <>
                  <option value="CUSTOMARY">Customary</option>
                  <option value="CIVIL">Civil</option>
                  <option value="RELIGIOUS">Religious</option>
                  <option value="PARTNERSHIP">Partnership</option>
                  <option value="UNKNOWN">Not specified</option>
                </>
              ) : (
                <>
                  <option value="BIOLOGICAL">Biological</option>
                  <option value="ADOPTIVE">Adoptive</option>
                  <option value="STEP">Step</option>
                  <option value="FOSTER">Foster</option>
                  <option value="GUARDIAN">Guardian</option>
                  <option value="UNKNOWN">Not specified</option>
                </>
              )}
            </select>
          </div>
          <PersonSearch options={people} value={relTargetId} onChange={setRelTargetId} excludeIds={[id]} />
          <Button variant="quiet" onClick={handleAddRel}>
            Link relative
          </Button>
        </div>
      </section>

      {/* Voice recording upload */}
      <section className="space-y-3 border-t border-border-soft pt-8">
        <h2 className="font-serif text-[22px] font-semibold text-ink">Voice recording (Optional)</h2>
        <input placeholder="Title of recording" value={audioCaption} onChange={(e) => setAudioCaption(e.target.value)} className={inputClass} />
        <input
          type="file"
          accept="audio/*"
          onChange={(e) => setAudioFile(e.target.files?.[0] || null)}
          className="block w-full text-[15px] text-muted file:mr-4 file:min-h-[44px] file:rounded-[6px] file:border-0 file:bg-linen file:px-4 file:py-2 file:font-semibold file:text-ink hover:file:bg-linen-deep cursor-pointer"
        />
        {audioFile && (
          <Button variant="quiet" onClick={handleUploadAudio}>
            Upload recording
          </Button>
        )}
      </section>
    </div>
  );
}
