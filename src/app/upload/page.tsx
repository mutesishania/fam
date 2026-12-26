"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Link2, UploadCloud } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Button, LinkButton } from "@/components/ui/Button";
import { Field, inputClass, selectClass, textareaClass } from "@/components/ui/Field";
import { preparePhotoForUpload } from "@/lib/client-image";

interface QueueItem {
  id: string;
  file: File;
  status: "pending" | "uploading" | "safe" | "duplicate" | "error";
  mediaId?: string;
  message?: string;
}

export default function UploadPage() {
  const { user } = useApp();
  const [mode, setMode] = useState<"files" | "url">("files");
  const [albumTitle, setAlbumTitle] = useState("");
  const [albumYear, setAlbumYear] = useState("");
  const [albumPlace, setAlbumPlace] = useState("");
  const [visibility, setVisibility] = useState("FAMILY");
  const [items, setItems] = useState<QueueItem[]>([]);
  const [uploading, setUploading] = useState(false);

  // URL import state
  const [urlInput, setUrlInput] = useState("");
  const [urlBusy, setUrlBusy] = useState(false);
  const [urlResult, setUrlResult] = useState<{
    imported: number;
    skipped: number;
    failed: number;
    importedIds: string[];
  } | null>(null);
  const [urlError, setUrlError] = useState("");

  if (user?.role === "VIEWER") {
    return (
      <div className="mx-auto max-w-[520px] py-16 text-center">
        <h1 className="font-serif text-[28px] font-semibold text-ink">View-only account</h1>
        <p className="mt-3 text-[16px] text-muted">
          Ask a fam steward for editor access if you would like to share photos.
        </p>
      </div>
    );
  }

  const resolveAlbumId = async (): Promise<string> => {
    if (!albumTitle.trim()) return "";
    const aRes = await fetch("/api/albums", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: albumTitle.trim(),
        year: albumYear.trim() ? Number(albumYear.trim()) : null,
        place: albumPlace.trim() || null,
      }),
    });
    if (aRes.ok) {
      const aData = await aRes.json();
      return aData.album?.id || "";
    }
    return "";
  };

  const uploadQueue = async (queue: QueueItem[]) => {
    if (queue.length === 0) return;
    setUploading(true);
    const batchId = `batch-${Date.now()}`;
    const resolvedAlbumId = await resolveAlbumId();

    const concurrency = 6;
    let cursor = 0;

    const worker = async () => {
      while (cursor < queue.length) {
        const current = queue[cursor++];
        setItems((prev) =>
          prev.map((x) => (x.id === current.id ? { ...x, status: "uploading", message: undefined } : x))
        );
        try {
          const prepared = await preparePhotoForUpload(current.file);
          const fd = new FormData();
          fd.append("file", prepared);
          fd.append("kind", "PHOTO");
          fd.append("batchId", batchId);
          if (resolvedAlbumId) fd.append("albumId", resolvedAlbumId);
          else if (albumTitle.trim()) fd.append("albumTitle", albumTitle.trim());
          if (albumYear.trim()) fd.append("albumYear", albumYear.trim());
          if (albumPlace.trim()) fd.append("albumPlace", albumPlace.trim());
          fd.append("visibility", visibility);

          const res = await fetch("/api/media/upload", { method: "POST", body: fd });
          const data = await res.json();
          if (!res.ok) {
            setItems((prev) =>
              prev.map((x) =>
                x.id === current.id
                  ? { ...x, status: "error", message: data.error || "Upload failed" }
                  : x
              )
            );
          } else if (data.skippedDuplicate) {
            setItems((prev) =>
              prev.map((x) =>
                x.id === current.id
                  ? { ...x, status: "duplicate", mediaId: data.media?.id }
                  : x
              )
            );
          } else {
            setItems((prev) =>
              prev.map((x) =>
                x.id === current.id
                  ? { ...x, status: "safe", mediaId: data.media?.id }
                  : x
              )
            );
          }
        } catch (err) {
          setItems((prev) =>
            prev.map((x) =>
              x.id === current.id
                ? {
                    ...x,
                    status: "error",
                    message: err instanceof Error ? err.message : "Connection dropped — try again",
                  }
                : x
            )
          );
        }
      }
    };

    await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, () => worker()));
    setUploading(false);
  };

  const addFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const next: QueueItem[] = Array.from(files).map((f) => ({
      id: `${f.name}-${f.size}-${f.lastModified}-${Math.random()}`,
      file: f,
      status: "pending",
    }));
    setItems((prev) => [...prev, ...next]);
    // Start uploading immediately in real time
    void uploadQueue(next);
  };

  const retryFailed = () => {
    const failed = items.filter((i) => i.status === "error" || i.status === "pending");
    void uploadQueue(failed);
  };

  const handleImportUrls = async (e: React.FormEvent) => {
    e.preventDefault();
    setUrlError("");
    setUrlResult(null);
    const urls = urlInput
      .split(/[\n,\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (urls.length === 0) {
      setUrlError("Paste one or more photo links or a webpage URL.");
      return;
    }
    setUrlBusy(true);
    try {
      const res = await fetch("/api/media/import-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          urls,
          albumTitle: albumTitle.trim() || undefined,
          albumYear: albumYear.trim() ? Number(albumYear.trim()) : null,
          albumPlace: albumPlace.trim() || null,
          visibility,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setUrlError(data.error || "Could not import photos from those links.");
        return;
      }
      setUrlResult(data);
      setUrlInput("");
    } catch {
      setUrlError("Network error while importing from URL.");
    } finally {
      setUrlBusy(false);
    }
  };

  const safeItems = items.filter((i) => i.status === "safe" || i.status === "duplicate");
  const safeCount = safeItems.length;
  const dupCount = items.filter((i) => i.status === "duplicate").length;
  const errCount = items.filter((i) => i.status === "error").length;

  return (
    <div className="surface-card mx-auto max-w-[760px] space-y-8 p-5 sm:p-8">
      <div>
        <Link href="/photos" className="text-[14px] font-semibold text-forest hover:underline">
          Back to all photos
        </Link>
        <h1 className="mt-1 font-serif text-[30px] font-semibold leading-9 text-ink sm:text-[40px] sm:leading-[48px]">
          Add photos
        </h1>
        <p className="mt-2 max-w-[60ch] text-[16px] text-muted">
          Upload 50+ photos at once from your phone (including iPhone HEIC) or import directly from
          web links. Uploads start automatically in real time.
        </p>
      </div>

      {/* Mode Switch */}
      <div className="flex flex-wrap gap-2">
        <Button
          variant={mode === "files" ? "primary" : "quiet"}
          onClick={() => setMode("files")}
        >
          <UploadCloud className="h-4 w-4" />
          <span>From phone / computer</span>
        </Button>
        <Button
          variant={mode === "url" ? "primary" : "quiet"}
          onClick={() => setMode("url")}
        >
          <Link2 className="h-4 w-4" />
          <span>Import from URL(s)</span>
        </Button>
      </div>

      {/* Name the whole batch once */}
      <div className="grid gap-4 rounded-[6px] border border-border-soft/70 bg-linen p-5 sm:grid-cols-2 sm:p-6">
        <Field label="Event or album name (optional)" htmlFor="up-album" className="sm:col-span-2">
          <input
            id="up-album"
            value={albumTitle}
            onChange={(e) => setAlbumTitle(e.target.value)}
            placeholder="For example: Fam reunion"
            className={inputClass}
          />
        </Field>
        <Field label="Year (optional)" htmlFor="up-year">
          <input
            id="up-year"
            type="number"
            value={albumYear}
            onChange={(e) => setAlbumYear(e.target.value)}
            placeholder="2026"
            className={`${inputClass} tabular-nums`}
          />
        </Field>
        <Field label="Place (optional)" htmlFor="up-place">
          <input
            id="up-place"
            value={albumPlace}
            onChange={(e) => setAlbumPlace(e.target.value)}
            placeholder="Kigali, Huye..."
            className={inputClass}
          />
        </Field>
        <Field label="Who can see these photos?" htmlFor="up-vis" className="sm:col-span-2">
          <select id="up-vis" value={visibility} onChange={(e) => setVisibility(e.target.value)} className={selectClass}>
            <option value="FAMILY">All fam</option>
            <option value="EDITORS">Editors and stewards</option>
            <option value="STEWARDS">Stewards only</option>
          </select>
        </Field>
      </div>

      {mode === "files" ? (
        <>
          <label className="flex cursor-pointer flex-col items-center justify-center gap-3 rounded-[6px] border-2 border-dashed border-outline bg-canvas/90 px-6 py-12 text-center hover:bg-linen transition-colors">
            <UploadCloud className="h-9 w-9 text-forest" />
            <span className="font-serif text-[20px] font-semibold text-ink">
              Choose 1 or 50+ photos from your phone or computer
            </span>
            <span className="text-[14px] text-muted">
              JPEG, PNG, WebP or iPhone HEIC · Converts & uploads automatically
            </span>
            <input
              type="file"
              multiple
              accept="image/*,.heic,.heif"
              onChange={(e) => {
                addFiles(e.target.files);
                e.target.value = "";
              }}
              className="sr-only"
            />
          </label>

          {items.length > 0 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-[6px] border border-border-soft/70 bg-linen px-5 py-4">
                <div className="tabular-nums">
                  <p className="text-[16px] font-semibold text-ink">
                    {safeCount} of {items.length} photos are safe
                    {uploading ? " · Uploading..." : ""}
                  </p>
                  {dupCount > 0 && (
                    <p className="text-[14px] text-muted">{dupCount} already saved and skipped.</p>
                  )}
                  {errCount > 0 && (
                    <p className="text-[14px] text-error">{errCount} need another try.</p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2.5">
                  {errCount > 0 && !uploading && (
                    <Button onClick={retryFailed}>Retry failed</Button>
                  )}
                  {safeCount > 0 && (
                    <LinkButton href="/photos" variant={safeCount === items.length ? "primary" : "quiet"}>
                      Open all photos
                    </LinkButton>
                  )}
                </div>
              </div>

              <div className="h-2.5 w-full overflow-hidden rounded-[6px] bg-linen-deep">
                <div
                  className="h-full bg-forest transition-all duration-200"
                  style={{ width: `${Math.round((safeCount / items.length) * 100)}%` }}
                />
              </div>

              {/* Live real-time thumbnail grid as photos land */}
              {safeItems.some((i) => i.mediaId) && (
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                  {safeItems
                    .filter((i) => i.mediaId)
                    .slice(-18)
                    .map((i) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        key={i.id}
                        src={`/api/media/${i.mediaId}?size=160`}
                        alt={i.file.name}
                        className="aspect-square w-full rounded-[4px] border border-border-soft object-cover"
                      />
                    ))}
                </div>
              )}

              {errCount > 0 && (
                <ul className="space-y-1.5 text-[14px] text-error">
                  {items
                    .filter((i) => i.status === "error")
                    .slice(0, 10)
                    .map((i) => (
                      <li key={i.id}>
                        {i.file.name}: {i.message}
                      </li>
                    ))}
                </ul>
              )}
            </div>
          )}
        </>
      ) : (
        <form onSubmit={handleImportUrls} className="space-y-4 rounded-[6px] border border-border-soft/70 bg-linen p-5 sm:p-6">
          <Field
            label="Photo URLs or Webpage URL"
            htmlFor="up-urls"
            help="Paste one or more direct image links (one per line), OR paste a webpage URL that contains many photos (up to 60 photos per batch)."
          >
            <textarea
              id="up-urls"
              rows={5}
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder={"https://example.com/fam-album\nhttps://example.com/photo1.jpg"}
              className={textareaClass}
            />
          </Field>

          {urlError && (
            <p role="alert" className="rounded-[6px] bg-error-soft px-3.5 py-2.5 text-[14px] text-error">
              {urlError}
            </p>
          )}

          {urlResult && (
            <div className="space-y-3 rounded-[6px] bg-forest-soft p-4">
              <p className="text-[15px] font-semibold text-forest tabular-nums">
                Imported {urlResult.imported} photos ({urlResult.skipped} duplicates skipped
                {urlResult.failed > 0 ? `, ${urlResult.failed} unreachable` : ""}).
              </p>
              {urlResult.importedIds.length > 0 && (
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                  {urlResult.importedIds.slice(0, 12).map((mid) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={mid}
                      src={`/api/media/${mid}?size=160`}
                      alt="Imported"
                      className="aspect-square w-full rounded-[4px] border border-border-soft object-cover"
                    />
                  ))}
                </div>
              )}
              <LinkButton href="/photos" variant="primary">
                Open all photos
              </LinkButton>
            </div>
          )}

          <Button type="submit" disabled={urlBusy}>
            {urlBusy ? "Importing photos..." : "Import photos from URL"}
          </Button>
        </form>
      )}
    </div>
  );
}
