"use client";

import React, { useState } from "react";
import Link from "next/link";
import { UploadCloud } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Button, LinkButton } from "@/components/ui/Button";
import { Field, inputClass, selectClass } from "@/components/ui/Field";

interface QueueItem {
  id: string;
  file: File;
  status: "pending" | "uploading" | "safe" | "duplicate" | "error";
  message?: string;
}

export default function UploadPage() {
  const { user } = useApp();
  const [albumTitle, setAlbumTitle] = useState("");
  const [albumYear, setAlbumYear] = useState("");
  const [albumPlace, setAlbumPlace] = useState("");
  const [visibility, setVisibility] = useState("FAMILY");
  const [items, setItems] = useState<QueueItem[]>([]);
  const [uploading, setUploading] = useState(false);

  if (user?.role === "VIEWER") {
    return (
      <div className="mx-auto max-w-[520px] py-16 text-center">
        <h1 className="font-serif text-[28px] font-semibold text-ink">View-only account</h1>
        <p className="mt-3 text-[16px] text-muted">
          Ask a family steward for editor access if you would like to share photos.
        </p>
      </div>
    );
  }

  const addFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const next: QueueItem[] = Array.from(files).map((f) => ({
      id: `${f.name}-${f.size}-${f.lastModified}-${Math.random()}`,
      file: f,
      status: "pending",
    }));
    setItems((prev) => [...prev, ...next]);
  };

  const startUpload = async () => {
    const pending = items.filter((i) => i.status === "pending" || i.status === "error");
    if (pending.length === 0) return;
    setUploading(true);
    const batchId = `batch-${Date.now()}`;

    // Resolve album once so all concurrent uploads attach to the exact same event album
    let resolvedAlbumId = "";
    if (albumTitle.trim()) {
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
        resolvedAlbumId = aData.album?.id || "";
      }
    }

    // Upload 4 photos at a time concurrently for reliability on weak connections
    const concurrency = 4;
    let cursor = 0;

    const worker = async () => {
      while (cursor < pending.length) {
        const current = pending[cursor++];
        setItems((prev) =>
          prev.map((x) => (x.id === current.id ? { ...x, status: "uploading" } : x))
        );
        try {
          const fd = new FormData();
          fd.append("file", current.file);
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
              prev.map((x) => (x.id === current.id ? { ...x, status: "duplicate" } : x))
            );
          } else {
            setItems((prev) =>
              prev.map((x) => (x.id === current.id ? { ...x, status: "safe" } : x))
            );
          }
        } catch {
          setItems((prev) =>
            prev.map((x) =>
              x.id === current.id
                ? { ...x, status: "error", message: "Connection dropped — try again" }
                : x
            )
          );
        }
      }
    };

    await Promise.all(Array.from({ length: Math.min(concurrency, pending.length) }, () => worker()));
    setUploading(false);
  };

  const safeCount = items.filter((i) => i.status === "safe" || i.status === "duplicate").length;
  const dupCount = items.filter((i) => i.status === "duplicate").length;
  const errCount = items.filter((i) => i.status === "error").length;

  return (
    <div className="mx-auto max-w-[740px] space-y-8">
      <div>
        <Link href="/photos" className="text-[14px] font-semibold text-forest hover:underline">
          Back to all photos
        </Link>
        <h1 className="mt-1 font-serif text-[30px] font-semibold leading-9 text-ink sm:text-[40px] sm:leading-[48px]">
          Add photos
        </h1>
        <p className="mt-2 max-w-[58ch] text-[16px] text-muted">
          Choose one picture or hundreds at once. Location metadata is stripped automatically and
          duplicate photos are skipped.
        </p>
      </div>

      {/* Name the whole batch once */}
      <div className="grid gap-4 rounded-[6px] bg-linen p-6 sm:grid-cols-2">
        <Field label="Event or album name (optional)" htmlFor="up-album" className="sm:col-span-2">
          <input
            id="up-album"
            value={albumTitle}
            onChange={(e) => setAlbumTitle(e.target.value)}
            placeholder="For example: Christmas gathering"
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
            <option value="FAMILY">All family</option>
            <option value="EDITORS">Editors and stewards</option>
            <option value="STEWARDS">Stewards only</option>
          </select>
        </Field>
      </div>

      {/* File picker */}
      <label className="flex cursor-pointer flex-col items-center justify-center gap-3 rounded-[6px] border-2 border-dashed border-outline bg-canvas px-6 py-12 text-center hover:bg-linen transition-colors">
        <UploadCloud className="h-9 w-9 text-forest" />
        <span className="font-serif text-[20px] font-semibold text-ink">
          Choose photos from your phone or computer
        </span>
        <span className="text-[14px] text-muted">
          JPEG, PNG, WebP or HEIC · Tag people after uploading
        </span>
        <input
          type="file"
          multiple
          accept="image/*"
          onChange={(e) => addFiles(e.target.files)}
          className="sr-only"
        />
      </label>

      {items.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-[6px] bg-linen px-5 py-4">
            <div className="tabular-nums">
              <p className="text-[16px] font-semibold text-ink">
                {safeCount} of {items.length} photos are safe
              </p>
              {dupCount > 0 && (
                <p className="text-[14px] text-muted">{dupCount} already saved and skipped.</p>
              )}
              {errCount > 0 && (
                <p className="text-[14px] text-error">{errCount} need another try.</p>
              )}
            </div>

            <div className="flex gap-2.5">
              {safeCount === items.length ? (
                <LinkButton href="/photos">Open all photos</LinkButton>
              ) : (
                <Button onClick={startUpload} disabled={uploading}>
                  {uploading ? "Uploading..." : errCount > 0 ? "Retry failed" : "Upload photos"}
                </Button>
              )}
            </div>
          </div>

          {/* Simple clean bar */}
          <div className="h-2 w-full overflow-hidden rounded-[6px] bg-linen-deep">
            <div
              className="h-full bg-forest transition-all duration-200"
              style={{ width: `${Math.round((safeCount / items.length) * 100)}%` }}
            />
          </div>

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
    </div>
  );
}
