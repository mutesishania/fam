"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, Download, Trash2 } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Avatar } from "@/components/ui/Avatar";
import { Button, LinkButton } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { inputClass, selectClass } from "@/components/ui/Field";
import { PersonSearch, type PersonOption } from "@/components/ui/PersonSearch";

interface PhotoItem {
  id: string;
  caption: string | null;
  isPortrait: boolean;
  approved: boolean;
  album: { id: string; title: string; year: number | null; place: string | null } | null;
  tags: Array<{ id: string; fullName: string }>;
}

interface PeopleCard {
  id: string;
  fullName: string;
  birthYear: number | null;
  branchName: string;
  portraitId: string | null;
}

interface AlbumOption {
  id: string;
  title: string;
  year: number | null;
  _count: { media: number };
}

function PhotosContent() {
  const searchParams = useSearchParams();
  const initialPhotoId = searchParams.get("photo");
  const { user, t } = useApp();
  const [tab, setTab] = useState<"photos" | "people" | "untagged">("photos");
  const [q, setQ] = useState("");
  const [albumId, setAlbumId] = useState("");
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [people, setPeople] = useState<PeopleCard[]>([]);
  const [allPeople, setAllPeople] = useState<PersonOption[]>([]);
  const [albums, setAlbums] = useState<AlbumOption[]>([]);
  const [untaggedCount, setUntaggedCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activePhoto, setActivePhoto] = useState<PhotoItem | null>(null);
  const [openedInitial, setOpenedInitial] = useState(false);
  const [tagTarget, setTagTarget] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [photoNotice, setPhotoNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const sp = new URLSearchParams();
    sp.set("tab", tab);
    if (q.trim()) sp.set("q", q.trim());
    if (albumId) sp.set("albumId", albumId);

    const res = await fetch(`/api/media?${sp.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setAlbums(data.albums || []);
      if (tab === "people") setPeople(data.people || []);
      else {
        const loadedPhotos: PhotoItem[] = data.photos || [];
        setPhotos(loadedPhotos);
        setAllPeople(data.allPeople || []);
        if (typeof data.untaggedCount === "number") setUntaggedCount(data.untaggedCount);
        setActivePhoto((cur) => {
          if (cur) return loadedPhotos.find((p) => p.id === cur.id) || null;
          if (initialPhotoId && !openedInitial) {
            const match = loadedPhotos.find((p) => p.id === initialPhotoId) || null;
            if (match) setOpenedInitial(true);
            return match;
          }
          return null;
        });
      }
    }
    setLoading(false);
  }, [tab, q, albumId, initialPhotoId, openedInitial]);

  useEffect(() => {
    const timer = setTimeout(load, 150);
    return () => clearTimeout(timer);
  }, [load]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleDownloadSelected = async (ids: string[], albumFilter?: string) => {
    if (ids.length === 0 && !albumFilter) return;
    setDownloading(true);
    try {
      const res = await fetch("/api/media/download", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(albumFilter ? { albumId: albumFilter } : { mediaIds: ids }),
      });
      if (res.ok) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = albumFilter ? "family-album.zip" : "family-photos.zip";
        a.click();
        URL.revokeObjectURL(url);
      }
    } finally {
      setDownloading(false);
    }
  };

  const handleTag = async (memberId: string) => {
    if (!activePhoto || !memberId) return;
    const res = await fetch(`/api/media/${activePhoto.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ addTagMemberId: memberId }),
    });
    if (res.ok) {
      setTagTarget("");
      load();
    }
  };

  const handleUntag = async (memberId: string) => {
    if (!activePhoto) return;
    const res = await fetch(`/api/media/${activePhoto.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ removeTagMemberId: memberId }),
    });
    if (res.ok) load();
  };

  const handleSetPortrait = async (memberId: string) => {
    if (!activePhoto) return;
    const res = await fetch(`/api/media/${activePhoto.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ setPortraitForMemberId: memberId }),
    });
    if (res.ok) load();
  };

  const handleDeleteSelected = async () => {
    if (selectedIds.length === 0) return;
    setDeleting(true);
    setPhotoNotice("");
    try {
      const res = await fetch("/api/media/delete-batch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mediaIds: selectedIds }),
      });
      const data = await res.json().catch(() => ({}));
      setConfirmDeleteOpen(false);
      if (res.ok) {
        setSelectedIds([]);
        setPhotoNotice(`Deleted ${data.deletedCount} selected photo(s).`);
        await load();
      } else {
        setPhotoNotice(data.error || "Could not delete selected photos.");
      }
    } catch {
      setConfirmDeleteOpen(false);
      setPhotoNotice("Network error while deleting selected photos.");
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteSingle = async (photoId: string) => {
    setDeleting(true);
    try {
      const res = await fetch(`/api/media/${photoId}`, { method: "DELETE" });
      if (res.ok) {
        setActivePhoto(null);
        setSelectedIds((prev) => prev.filter((x) => x !== photoId));
        setPhotoNotice("Photo removed.");
        await load();
      } else {
        const d = await res.json().catch(() => ({}));
        setPhotoNotice(d.error || "Could not remove photo.");
      }
    } catch {
      setPhotoNotice("Network error while removing photo.");
    } finally {
      setDeleting(false);
    }
  };

  const canUpload = user?.role === "ADMIN" || user?.role === "EDITOR";

  return (
    <div className="surface-card space-y-6 p-5 sm:p-7">
      {photoNotice && (
        <div role="status" className="rounded-[6px] bg-forest-soft px-4 py-3 text-[15px] text-forest">
          {photoNotice}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-serif text-[30px] font-semibold leading-9 text-ink sm:text-[40px] sm:leading-[48px]">
          {t.photos.title}
        </h1>
        <div className="flex flex-wrap gap-2.5">
          {canUpload && albumId && (
            <Button
              variant="quiet"
              disabled={downloading}
              onClick={() => handleDownloadSelected([], albumId)}
            >
              <Download className="h-4 w-4" />
              Download album ZIP
            </Button>
          )}
          {selectedIds.length > 0 && (
            <>
              <Button
                variant="quiet"
                disabled={downloading}
                onClick={() => handleDownloadSelected(selectedIds)}
              >
                <Download className="h-4 w-4" />
                {downloading ? "Preparing..." : `${t.photos.downloadSelected} (${selectedIds.length})`}
              </Button>
              {canUpload && (
                <Button
                  variant="destructive"
                  disabled={deleting}
                  onClick={() => setConfirmDeleteOpen(true)}
                >
                  <Trash2 className="h-4 w-4" />
                  Delete selected ({selectedIds.length})
                </Button>
              )}
            </>
          )}
          {canUpload && (
            <LinkButton href="/upload" variant="primary">
              {t.photos.addPhotos}
            </LinkButton>
          )}
        </div>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border-soft pb-3">
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {(["photos", "people", "untagged"] as const).map((key) => {
            const label =
              key === "photos"
                ? t.photos.allPhotosTab
                : key === "people"
                  ? t.photos.peopleTab
                  : untaggedCount > 0
                    ? `${t.photos.whoIsThisTab} (${untaggedCount})`
                    : t.photos.whoIsThisTab;
            const active = tab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`relative pb-2.5 text-[15px] transition-colors duration-150 cursor-pointer after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[2px] after:bg-forest after:transition-transform after:duration-200 after:origin-left ${
                  active
                    ? "font-semibold text-ink after:scale-x-100"
                    : "text-muted hover:text-ink after:scale-x-0 hover:after:scale-x-100"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap gap-2.5 w-full sm:w-auto">
          <input
            type="search"
            placeholder={t.photos.searchPlaceholder}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className={`${inputClass} sm:w-64`}
          />
          {tab !== "people" && albums.length > 0 && (
            <select
              value={albumId}
              onChange={(e) => setAlbumId(e.target.value)}
              className={`${selectClass} sm:w-44`}
            >
              <option value="">All events</option>
              {albums.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title} {a.year ? `(${a.year})` : ""}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="aspect-square rounded-[6px] bg-linen" />
          ))}
        </div>
      ) : tab === "people" ? (
        people.length === 0 ? (
          <EmptyState
            title="No people yet"
            description="Every relative you add to the family tree appears here with their portrait."
          />
        ) : (
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
            {people.map((p) => (
              <Link key={p.id} href={`/members/${p.id}`} className="surface-tile group block overflow-hidden p-2">
                {p.portraitId ? (
                  <div className="aspect-square overflow-hidden rounded-[8px] bg-linen">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/api/media/${p.portraitId}?size=480`}
                      alt={p.fullName}
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                    />
                  </div>
                ) : (
                  <div className="flex aspect-square flex-col items-center justify-center rounded-[8px] bg-linen p-4 text-center">
                    <Avatar name={p.fullName} size="lg" />
                    <span className="mt-3 text-[14px] font-semibold text-forest">
                      {t.photos.addPhotoPrompt}
                    </span>
                  </div>
                )}
                <div className="px-1 pb-1 pt-2.5">
                  <p className="font-serif text-[17px] font-semibold text-ink truncate">
                    {p.fullName}
                  </p>
                  <p className="text-[13px] text-muted tabular-nums truncate">
                    {[p.birthYear, p.branchName].filter(Boolean).join(" · ")}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )
      ) : photos.length === 0 ? (
        <EmptyState
          title={tab === "untagged" ? "Every photo is named" : t.photos.emptyTitle}
          description={
            tab === "untagged"
              ? "There are no unnamed photos waiting for help right now."
              : t.photos.emptyBody
          }
          action={canUpload && tab !== "untagged" ? <LinkButton href="/upload">{t.photos.addPhotos}</LinkButton> : undefined}
        />
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {photos.map((photo) => {
            const isChecked = selectedIds.includes(photo.id);
            return (
              <div key={photo.id} className="surface-tile group overflow-hidden p-2">
                <div className="relative overflow-hidden rounded-[8px] border border-border-soft/70 bg-linen">
                  <button
                    type="button"
                    onClick={() => setActivePhoto(photo)}
                    className="block w-full overflow-hidden cursor-pointer"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/api/media/${photo.id}?size=480`}
                      alt={photo.caption || photo.album?.title || "Family photo"}
                      loading="lazy"
                      className="aspect-square w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                    />
                  </button>
                  <button
                    type="button"
                    aria-label="Select photo"
                    onClick={() => toggleSelect(photo.id)}
                    className={`absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-[6px] transition-all duration-150 cursor-pointer ${
                      isChecked
                        ? "bg-forest text-[#FAF8F5]"
                        : "bg-canvas/95 text-ink opacity-85 hover:opacity-100 hover:bg-canvas"
                    }`}
                  >
                    {isChecked ? <Check className="h-4 w-4" /> : <span className="h-3.5 w-3.5 rounded-[3px] border border-outline" />}
                  </button>
                </div>

                <div className="px-1 pb-1 pt-2.5">
                  <p className="text-[14px] font-semibold text-ink truncate">
                    {photo.tags.length > 0
                      ? photo.tags.map((tag) => tag.fullName).join(", ")
                      : photo.caption || "Who is this?"}
                  </p>
                  <p className="text-[13px] text-muted tabular-nums truncate">
                    {[photo.album?.title, photo.album?.year].filter(Boolean).join(" · ") ||
                      (!photo.approved ? "Waiting for review" : "Family photo")}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Lightbox & tagging dialog */}
      <Dialog
        open={Boolean(activePhoto)}
        onClose={() => setActivePhoto(null)}
        title={activePhoto?.album?.title || "Family photo"}
        maxWidth="max-w-[780px]"
      >
        {activePhoto && (
          <div className="space-y-5">
            <div className="overflow-hidden rounded-[6px] bg-linen">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/media/${activePhoto.id}?size=1200`}
                alt={activePhoto.caption || "Family photo"}
                className="max-h-[55vh] w-full object-contain"
              />
            </div>

            {activePhoto.caption && (
              <p className="text-[16px] text-ink">{activePhoto.caption}</p>
            )}

            <div className="space-y-3">
              <p className="text-[15px] font-semibold text-ink">People in this photo</p>
              {activePhoto.tags.length === 0 ? (
                <p className="text-[14px] text-muted">Nobody tagged yet. Help name who appears here.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {activePhoto.tags.map((tag) => (
                    <div
                      key={tag.id}
                      className="inline-flex items-center gap-2 rounded-[6px] bg-linen px-3 py-1.5 text-[14px]"
                    >
                      <Link href={`/members/${tag.id}`} className="font-semibold text-forest hover:underline">
                        {tag.fullName}
                      </Link>
                      {canUpload && (
                        <button
                          type="button"
                          onClick={() => handleSetPortrait(tag.id)}
                          className="text-[12px] text-muted hover:text-ink cursor-pointer"
                          title="Use as portrait"
                        >
                          Portrait
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleUntag(tag.id)}
                        className="text-muted hover:text-error cursor-pointer"
                        aria-label={`Remove ${tag.fullName}`}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="max-w-sm pt-1">
                <PersonSearch
                  options={allPeople}
                  value={tagTarget}
                  onChange={(mid) => {
                    setTagTarget(mid);
                    if (mid) handleTag(mid);
                  }}
                  excludeIds={activePhoto.tags.map((x) => x.id)}
                  placeholder="Tag someone in this photo"
                />
              </div>
            </div>

            <div className="flex flex-wrap justify-between gap-3 pt-2">
              {canUpload ? (
                <Button
                  variant="destructive"
                  disabled={deleting}
                  onClick={() => void handleDeleteSingle(activePhoto.id)}
                >
                  <Trash2 className="h-4 w-4" /> {deleting ? "Removing..." : "Delete photo"}
                </Button>
              ) : (
                <span />
              )}
              <div className="flex gap-3">
                <Button
                  variant="quiet"
                  onClick={() => handleDownloadSelected([activePhoto.id])}
                >
                  <Download className="h-4 w-4" /> {t.common.download}
                </Button>
                <Button onClick={() => setActivePhoto(null)}>{t.common.close}</Button>
              </div>
            </div>
          </div>
        )}
      </Dialog>

      <Dialog
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        title={`Delete ${selectedIds.length} selected photo(s)?`}
      >
        <div className="space-y-5">
          <p className="text-[16px] leading-relaxed text-muted">
            These selected photos will be removed from the fam gallery.
          </p>
          <div className="flex justify-end gap-3">
            <Button variant="quiet" onClick={() => setConfirmDeleteOpen(false)}>
              {t.common.cancel}
            </Button>
            <Button variant="destructive" disabled={deleting} onClick={() => void handleDeleteSelected()}>
              {deleting ? "Deleting..." : "Delete selected"}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

export default function PhotosPage() {
  return (
    <React.Suspense fallback={<div className="h-64 rounded-[6px] bg-linen" />}>
      <PhotosContent />
    </React.Suspense>
  );
}
