"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Camera, Volume2 } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Avatar } from "@/components/ui/Avatar";
import { Button, LinkButton } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { formatPartialDate } from "@/lib/dates";
import { preparePhotoForUpload } from "@/lib/client-image";

interface BriefPerson {
  id: string;
  fullName: string;
  birthYear: number | null;
  branchName: string;
  portraitId: string | null;
  parentKind?: string | null;
  unionKind?: string | null;
  startYear?: number | null;
  isHalf?: boolean;
}

interface MemberProfileResponse {
  member: {
    id: string;
    fullName: string;
    sex: string;
    branchId: string;
    branchName: string;
    generation: number;
    birthYear: number | null;
    birthMonth: number | null;
    birthDay: number | null;
    birthQualifier: "EXACT" | "ABOUT" | "BEFORE" | "AFTER" | "UNKNOWN";
    deathYear: number | null;
    deathMonth: number | null;
    deathDay: number | null;
    deathQualifier: "EXACT" | "ABOUT" | "BEFORE" | "AFTER" | "UNKNOWN";
    isDeceased: boolean;
    originPlace: string | null;
    currentPlace: string | null;
    bio: string | null;
    hideChildPhoto: boolean;
    version: number;
    portraitId: string | null;
    names: Array<{ id: string; type: string; value: string }>;
    events: Array<{
      id: string;
      title: string;
      description: string | null;
      year: number | null;
      place: string | null;
    }>;
    citations: Array<{
      id: string;
      field: string | null;
      confidence: string;
      source: { title: string; informant: string | null; recordedAt: string | null; notes: string | null };
    }>;
  };
  relationships: {
    parents: BriefPerson[];
    partners: BriefPerson[];
    siblings: BriefPerson[];
    children: BriefPerson[];
  };
  photos: Array<{ id: string; caption: string | null; isPortrait: boolean; albumTitle: string | null }>;
  recordings: Array<{ id: string; caption: string | null; durationSec: number | null; consentNote: string | null }>;
  revisions: Array<{ id: string; action: string; actorName: string; createdAt: string }>;
  permissions: {
    canEditDirect: boolean;
    canSuggest: boolean;
    canDelete: boolean;
    isCloseOrDirect: boolean;
  };
}

export default function MemberProfilePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user, locale, t } = useApp();

  const [data, setData] = useState<MemberProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deletedUndoId, setDeletedUndoId] = useState<string | null>(null);
  const [showRevisions, setShowRevisions] = useState(false);
  const [notice, setNotice] = useState("");
  const [uploadingPortrait, setUploadingPortrait] = useState(false);

  const handleQuickPortraitUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPortrait(true);
    try {
      const prepared = await preparePhotoForUpload(file);
      const fd = new FormData();
      fd.append("file", prepared);
      fd.append("kind", "PHOTO");
      fd.append("memberId", id);
      fd.append("isPortrait", "true");
      const res = await fetch("/api/media/upload", { method: "POST", body: fd });
      if (res.ok) {
        setNotice("Profile photo updated.");
        await load();
      }
    } finally {
      setUploadingPortrait(false);
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/members/${id}`);
    if (res.status === 300) {
      const d = await res.json();
      if (d.mergedIntoId) {
        router.replace(`/members/${d.mergedIntoId}`);
        return;
      }
    }
    if (!res.ok) {
      setError("This person could not be found.");
      setLoading(false);
      return;
    }
    setData(await res.json());
    setLoading(false);
  }, [id, router]);

  useEffect(() => {
    load();
  }, [load]);

  const handleDelete = async () => {
    const res = await fetch(`/api/members/${id}`, { method: "DELETE" });
    if (res.ok) {
      setConfirmDelete(false);
      setDeletedUndoId(id);
    }
  };

  const handleUndoDelete = async () => {
    if (!deletedUndoId) return;
    const res = await fetch(`/api/members/${deletedUndoId}/restore`, { method: "POST" });
    if (res.ok) {
      setDeletedUndoId(null);
      load();
    }
  };

  const handleRestoreRevision = async (revId: string) => {
    const res = await fetch(`/api/revisions/${revId}/restore`, { method: "POST" });
    if (res.ok) {
      setNotice("Previous version restored.");
      load();
    }
  };

  const handleDownloadMemberPhotos = async () => {
    const res = await fetch("/api/media/download", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ memberId: id }),
    });
    if (res.ok) {
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "person-photos.zip";
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  if (loading) {
    return (
      <div className="grid gap-10 md:grid-cols-[280px_1fr]">
        <div className="aspect-[4/5] rounded-[6px] bg-linen" />
        <div className="space-y-4">
          <div className="h-10 w-64 max-w-full rounded-[6px] bg-linen" />
          <div className="h-5 w-80 max-w-full rounded-[6px] bg-linen" />
          <div className="h-32 w-full rounded-[6px] bg-linen" />
        </div>
      </div>
    );
  }

  if (deletedUndoId) {
    return (
      <div className="mx-auto max-w-[540px] rounded-[6px] bg-linen p-8 text-center">
        <h1 className="font-serif text-[26px] font-semibold text-ink">Record archived</h1>
        <p className="mt-2 text-[15px] text-muted">
          Nothing is permanently lost. You can undo this right now or restore it later.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Button onClick={handleUndoDelete}>{t.common.undo}</Button>
          <LinkButton href="/members" variant="quiet">
            Back to directory
          </LinkButton>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="py-12 text-center">
        <p className="font-serif text-[24px] text-ink">{error || "Not found"}</p>
        <div className="mt-5">
          <LinkButton href="/members" variant="quiet">
            Back to directory
          </LinkButton>
        </div>
      </div>
    );
  }

  const { member, relationships, photos, recordings, revisions, permissions } = data;
  const born = formatPartialDate(
    {
      year: member.birthYear,
      month: member.birthMonth,
      day: member.birthDay,
      qualifier: member.birthQualifier,
    },
    locale
  );
  const died = member.isDeceased
    ? formatPartialDate(
        {
          year: member.deathYear,
          month: member.deathMonth,
          day: member.deathDay,
          qualifier: member.deathQualifier,
        },
        locale
      )
    : "";

  const metaParts = [
    born ? `${t.common.born} ${born}` : null,
    died ? `${t.common.died} ${died}` : null,
    member.originPlace || member.currentPlace,
    member.branchName,
    `${t.common.generation} ${member.generation}`,
  ].filter(Boolean);

  const renderLinks = (list: BriefPerson[], showUnion = false) => {
    if (list.length === 0) return <span className="text-muted">Not recorded yet</span>;
    return (
      <div className="flex flex-wrap gap-2">
        {list.map((p) => {
          const suffix =
            showUnion && p.startYear
              ? ` (${p.unionKind && p.unionKind !== "UNKNOWN" ? `${p.unionKind.toLowerCase()}, ` : ""}${p.startYear})`
              : p.isHalf
                ? " (half)"
                : p.parentKind && p.parentKind !== "BIOLOGICAL" && p.parentKind !== "UNKNOWN"
                  ? ` (${p.parentKind.toLowerCase()})`
                  : "";
          return (
            <Link
              key={`${p.id}-${p.parentKind || p.unionKind || ""}`}
              href={`/members/${p.id}`}
              className="inline-flex items-center rounded-[6px] border border-border-soft/80 bg-linen/70 px-3 py-1.5 text-[15px] font-semibold text-forest transition-all duration-150 hover:border-forest/50 hover:bg-linen"
            >
              {p.fullName}
              {suffix && <span className="ml-1 font-normal text-muted">{suffix}</span>}
            </Link>
          );
        })}
      </div>
    );
  };

  return (
    <div className="surface-card space-y-10 p-5 sm:p-8">
      {notice && (
        <div role="status" className="rounded-[6px] bg-forest-soft px-4 py-3 text-[15px] text-forest">
          {notice}
        </div>
      )}

      {/* Main two-column layout matching Page 23 mockup */}
      <div className="grid gap-10 md:grid-cols-[290px_1fr]">
        {/* Left column: 4:5 portrait + quick photo upload + voice recordings */}
        <aside className="space-y-5">
          <Avatar
            name={member.fullName}
            portraitId={member.portraitId}
            size="portrait"
            className="mx-auto md:mx-0"
          />

          {(user?.role === "ADMIN" || user?.role === "EDITOR") && (
            <div>
              <label
                htmlFor="quick-portrait-upload"
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-[6px] border border-border-soft bg-linen px-3.5 py-2 text-[14px] font-semibold text-forest transition-colors hover:bg-linen-deep cursor-pointer"
              >
                <Camera className="h-4 w-4" />
                <span>
                  {uploadingPortrait
                    ? "Uploading photo..."
                    : member.portraitId
                      ? "Change profile photo"
                      : "Add profile photo"}
                </span>
              </label>
              <input
                id="quick-portrait-upload"
                type="file"
                accept="image/*"
                disabled={uploadingPortrait}
                onChange={handleQuickPortraitUpload}
                className="sr-only"
              />
            </div>
          )}

          {member.hideChildPhoto && (
            <p className="text-[14px] text-muted">
              A child’s photo and exact birth date are kept private until guardian consent is recorded.
            </p>
          )}

          {recordings.length > 0 && (
            <div className="space-y-3 pt-2">
              <h2 className="font-serif text-[19px] font-semibold text-ink">Voice recordings</h2>
              {recordings.map((rec) => (
                <div key={rec.id} className="rounded-[6px] bg-linen p-3.5 space-y-2">
                  <div className="flex items-center gap-2 text-[14px] font-semibold text-ink">
                    <Volume2 className="h-4 w-4 text-forest shrink-0" />
                    <span>{rec.caption || "Family story recording"}</span>
                  </div>
                  <audio controls preload="none" src={`/api/media/${rec.id}`} className="w-full h-9" />
                  {rec.consentNote && (
                    <p className="text-[13px] text-muted">Consent: {rec.consentNote}</p>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-col gap-2 text-[14px]">
            <Link
              href={`/tree?focus=${member.id}`}
              className="inline-flex min-h-[40px] items-center rounded-[6px] border border-transparent bg-linen px-3.5 py-2 font-semibold text-forest transition-all duration-150 hover:border-border-soft hover:bg-linen-deep"
            >
              Show in the lineage tree
            </Link>
            <Link
              href={
                user?.linkedMemberId
                  ? `/related?a=${user.linkedMemberId}&b=${member.id}`
                  : `/related?b=${member.id}`
              }
              className="inline-flex min-h-[40px] items-center rounded-[6px] border border-transparent bg-linen px-3.5 py-2 font-semibold text-forest transition-all duration-150 hover:border-border-soft hover:bg-linen-deep"
            >
              How are we related?
            </Link>
          </div>
        </aside>

        {/* Right column: Name, story, family, milestones */}
        <div className="space-y-10 min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 className="font-serif text-[32px] font-semibold leading-10 text-ink sm:text-[40px] sm:leading-[48px]">
                {member.fullName}
              </h1>
              <p className="mt-2 text-[15px] leading-6 text-muted tabular-nums">
                {metaParts.join(" · ")}
              </p>
              {member.names.length > 0 && (
                <p className="mt-1.5 text-[14px] text-muted">
                  Also known as:{" "}
                  {member.names.map((n) => n.value).join(", ")}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {(permissions.canEditDirect || permissions.canSuggest) && (
                <>
                  {permissions.canEditDirect ? (
                    <LinkButton href={`/members/${member.id}/edit`} variant="primary">
                      Edit profile
                    </LinkButton>
                  ) : (
                    <LinkButton href={`/members/${member.id}/edit`} variant="quiet">
                      Suggest a correction
                    </LinkButton>
                  )}
                </>
              )}
              {permissions.canDelete && (
                <Button variant="quiet" onClick={() => setConfirmDelete(true)}>
                  Archive
                </Button>
              )}
            </div>
          </div>

          {/* Life story */}
          {member.bio && (
            <section className="space-y-2.5">
              <h2 className="font-serif text-[24px] font-semibold leading-8 text-ink">Life story</h2>
              <p className="max-w-[66ch] whitespace-pre-line text-[16px] leading-[1.7] text-ink">
                {member.bio}
              </p>
              {member.citations.length === 1 && (
                <p className="text-[14px] text-muted">
                  Source:{" "}
                  {member.citations[0].source.informant
                    ? `told by ${member.citations[0].source.informant}`
                    : member.citations[0].source.title}{" "}
                  ({member.citations[0].confidence.toLowerCase()})
                </p>
              )}
            </section>
          )}

          {/* Multiple or disputed accounts shown side by side */}
          {member.citations.length > 1 && (
            <section className="space-y-3">
              <h2 className="font-serif text-[20px] font-semibold text-ink">
                Elders’ accounts and sources
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {member.citations.map((c) => (
                  <div key={c.id} className="rounded-[6px] bg-linen p-4 space-y-1">
                    <p className="text-[14px] font-semibold text-ink">
                      {c.source.informant ? `Told by ${c.source.informant}` : c.source.title}
                    </p>
                    <p className="text-[13px] text-muted">
                      Confidence: {c.confidence.toLowerCase()}
                      {c.field ? ` · ${c.field}` : ""}
                    </p>
                    {c.source.notes && (
                      <p className="pt-1 text-[14px] text-ink">{c.source.notes}</p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Fam links */}
          <section className="space-y-4">
            <h2 className="font-serif text-[24px] font-semibold leading-8 text-ink">Fam</h2>
            <dl className="grid gap-3.5 text-[16px]">
              <div className="grid gap-1 sm:grid-cols-[120px_1fr]">
                <dt className="text-[15px] text-muted">Partner</dt>
                <dd>{renderLinks(relationships.partners, true)}</dd>
              </div>
              <div className="grid gap-1 sm:grid-cols-[120px_1fr]">
                <dt className="text-[15px] text-muted">Parents</dt>
                <dd>{renderLinks(relationships.parents)}</dd>
              </div>
              <div className="grid gap-1 sm:grid-cols-[120px_1fr]">
                <dt className="text-[15px] text-muted">Siblings</dt>
                <dd>{renderLinks(relationships.siblings)}</dd>
              </div>
              <div className="grid gap-1 sm:grid-cols-[120px_1fr]">
                <dt className="text-[15px] text-muted">Children</dt>
                <dd>{renderLinks(relationships.children)}</dd>
              </div>
            </dl>
          </section>

          {/* Milestones */}
          {member.events.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-serif text-[24px] font-semibold leading-8 text-ink">Milestones</h2>
              <ul className="space-y-2.5">
                {member.events.map((ev) => (
                  <li key={ev.id} className="text-[16px] leading-relaxed">
                    {ev.year && (
                      <span className="mr-2.5 font-semibold text-clay tabular-nums">{ev.year}</span>
                    )}
                    <span className="font-semibold text-ink">{ev.title}</span>
                    {ev.place && <span className="text-muted"> · {ev.place}</span>}
                    {ev.description && (
                      <p className="mt-0.5 max-w-[64ch] text-[15px] text-muted">{ev.description}</p>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Photos */}
          {photos.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-4">
                <h2 className="font-serif text-[24px] font-semibold leading-8 text-ink">Photos</h2>
                {(user?.role === "ADMIN" || user?.role === "EDITOR") && (
                  <Button variant="quiet" onClick={handleDownloadMemberPhotos}>
                    Download all photos (ZIP)
                  </Button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {photos.map((p) => (
                  <Link
                    key={p.id}
                    href={`/photos?photo=${p.id}`}
                    className="group block overflow-hidden rounded-[6px] border border-border-soft/70 bg-linen transition-colors duration-150 hover:border-forest/50"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/api/media/${p.id}?size=480`}
                      alt={p.caption || member.fullName}
                      className="aspect-square w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                    />
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Quiet Revision History for Editors & Stewards */}
          {revisions.length > 0 && (
            <section className="border-t border-border-soft pt-5">
              <button
                type="button"
                onClick={() => setShowRevisions((v) => !v)}
                className="text-[15px] font-semibold text-muted hover:text-ink cursor-pointer"
              >
                {showRevisions ? "Hide history" : `Change history (${revisions.length})`}
              </button>
              {showRevisions && (
                <ul className="mt-4 space-y-2.5 text-[14px]">
                  {revisions.map((rev) => (
                    <li
                      key={rev.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] bg-linen px-4 py-2.5"
                    >
                      <span>
                        <span className="font-semibold text-ink">{rev.action}</span> by{" "}
                        {rev.actorName} ·{" "}
                        <span className="tabular-nums text-muted">
                          {new Date(rev.createdAt).toLocaleDateString()}
                        </span>
                      </span>
                      {user?.role === "ADMIN" && rev.action === "UPDATE" && (
                        <button
                          type="button"
                          onClick={() => handleRestoreRevision(rev.id)}
                          className="font-semibold text-forest hover:underline cursor-pointer"
                        >
                          Restore previous
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      </div>

      {/* Archive confirmation */}
      <Dialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title={`Archive ${member.fullName}?`}
      >
        <p className="text-[16px] leading-relaxed text-muted">
          This hides {member.fullName} from the family tree and directory. Their history is kept and
          you can undo this at any time.
        </p>
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="quiet" onClick={() => setConfirmDelete(false)}>
            {t.common.cancel}
          </Button>
          <Button variant="destructive" onClick={handleDelete}>
            Archive person
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
