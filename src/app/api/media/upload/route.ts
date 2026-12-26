import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { AuthError, requireApiRole } from "@/lib/dal";
import { saveAudioFile, saveProcessedPhoto, sha256Hex } from "@/lib/storage";
import { ensureDefaultSettings } from "@/lib/lineage";
import { writeAudit } from "@/lib/audit";

const MAX_PHOTO_BYTES = 25 * 1024 * 1024;
const MAX_AUDIO_BYTES = 40 * 1024 * 1024;

export async function POST(req: NextRequest) {
  try {
    const user = await requireApiRole(["ADMIN", "EDITOR"]);
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Please choose a file to upload." }, { status: 400 });
    }

    const kindRaw = String(form.get("kind") || "PHOTO").toUpperCase();
    const kind: "PHOTO" | "AUDIO" = kindRaw === "AUDIO" ? "AUDIO" : "PHOTO";
    const maxBytes = kind === "AUDIO" ? MAX_AUDIO_BYTES : MAX_PHOTO_BYTES;

    if (file.size === 0 || file.size > maxBytes) {
      return NextResponse.json(
        { error: `File must be smaller than ${kind === "AUDIO" ? "40" : "25"} MB.` },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const checksum = sha256Hex(buffer);

    // Deduplicate identical uploads in the same batch/archive
    const memberId = String(form.get("memberId") || "").trim() || null;
    const isPortrait = String(form.get("isPortrait") || "false") === "true";
    const existing = await db.media.findFirst({
      where: { checksum, deletedAt: null, kind },
      select: { id: true, storageKey: true, memberId: true },
    });
    if (existing && !isPortrait) {
      return NextResponse.json({ skippedDuplicate: true, media: existing });
    }

    const albumTitle = String(form.get("albumTitle") || "").trim();
    const albumYearRaw = String(form.get("albumYear") || "").trim();
    const albumPlace = String(form.get("albumPlace") || "").trim() || null;
    let albumId = String(form.get("albumId") || "").trim() || null;
    const batchId = String(form.get("batchId") || "").trim() || null;
    const caption = String(form.get("caption") || "").trim() || null;
    const consentNote = String(form.get("consentNote") || "").trim() || null;
    const visRaw = String(form.get("visibility") || "FAMILY").toUpperCase();
    const visibility: "FAMILY" | "EDITORS" | "STEWARDS" =
      visRaw === "STEWARDS" ? "STEWARDS" : visRaw === "EDITORS" ? "EDITORS" : "FAMILY";

    if (!albumId && albumTitle) {
      const yearNum = albumYearRaw ? Number(albumYearRaw) : null;
      const validYear = yearNum && !Number.isNaN(yearNum) ? yearNum : null;
      const existingAlbum = await db.album.findFirst({
        where: { title: albumTitle, year: validYear },
      });
      if (existingAlbum) {
        albumId = existingAlbum.id;
      } else {
        const createdAlbum = await db.album.create({
          data: { title: albumTitle, year: validYear, place: albumPlace },
        });
        albumId = createdAlbum.id;
      }
    }

    const settings = await ensureDefaultSettings();
    const approved = user.role === "ADMIN" || !settings.requireApproval || isPortrait;

    const saved =
      kind === "AUDIO"
        ? await saveAudioFile(buffer, file.name)
        : await saveProcessedPhoto(buffer);

    const media = await db.$transaction(async (tx) => {
      if (isPortrait && memberId && kind === "PHOTO") {
        await tx.media.updateMany({
          where: { memberId, isPortrait: true },
          data: { isPortrait: false },
        });
      }
      const created = await tx.media.create({
        data: {
          memberId,
          albumId,
          batchId,
          checksum: saved.checksum,
          kind,
          storageKey: saved.storageKey,
          originalName: file.name.slice(0, 160),
          mimeType: saved.mimeType,
          sizeBytes: saved.sizeBytes,
          width: "width" in saved && typeof saved.width === "number" ? saved.width : null,
          height: "height" in saved && typeof saved.height === "number" ? saved.height : null,
          caption,
          isPortrait: kind === "PHOTO" && isPortrait,
          approved,
          consentNote,
          visibility,
          data: new Uint8Array(saved.data),
          thumbData:
            "thumbData" in saved && saved.thumbData instanceof Buffer
              ? new Uint8Array(saved.thumbData)
              : null,
          uploadedById: user.id,
        },
      });
      if (memberId && kind === "PHOTO") {
        await tx.mediaPerson.create({
          data: { mediaId: created.id, memberId },
        }).catch(() => {});
      }
      await writeAudit(tx, user.id, "UPLOAD_MEDIA", "Media", created.id, null, {
        kind,
        albumId,
        batchId,
        approved,
      });
      return created;
    });

    return NextResponse.json({ media, skippedDuplicate: false, approved }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    const msg = err instanceof Error ? err.message : "Could not upload this file.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
