import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { AuthError, requireApiRole } from "@/lib/dal";
import { saveProcessedPhoto, sha256Hex } from "@/lib/storage";
import { ensureDefaultSettings } from "@/lib/lineage";
import { writeAudit } from "@/lib/audit";

const importUrlSchema = z.object({
  urls: z.array(z.string().trim().url()).min(1).max(60),
  albumTitle: z.string().trim().max(160).optional(),
  albumYear: z.number().int().min(1800).max(2100).nullable().optional(),
  albumPlace: z.string().trim().max(160).nullable().optional(),
  visibility: z.enum(["FAMILY", "EDITORS", "STEWARDS"]).default("FAMILY"),
});

function isSafeExternalUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== "http:" && u.protocol !== "https:") return false;
    const host = u.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.startsWith("169.254.") ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function extractImageUrlsFromHtml(html: string, baseUrl: string): string[] {
  const found = new Set<string>();
  const add = (candidate: string) => {
    try {
      const resolved = new URL(candidate, baseUrl).toString();
      if (isSafeExternalUrl(resolved)) found.add(resolved);
    } catch {
      // ignore invalid URL
    }
  };

  // og:image meta tags
  const ogRegex = /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/gi;
  let m: RegExpExecArray | null;
  while ((m = ogRegex.exec(html)) !== null) add(m[1]);

  // <img src="..."> or data-src
  const imgRegex = /<img[^>]+(?:src|data-src)=["']([^"']+)["']/gi;
  while ((m = imgRegex.exec(html)) !== null) {
    const src = m[1];
    if (!src.startsWith("data:") && !src.endsWith(".svg")) add(src);
  }

  return Array.from(found).slice(0, 60);
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireApiRole(["ADMIN", "EDITOR"]);
    const parsed = importUrlSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Please enter at least one valid http/https URL." }, { status: 400 });
    }

    const { urls, albumTitle, albumYear, albumPlace, visibility } = parsed.data;

    let albumId: string | null = null;
    if (albumTitle?.trim()) {
      const existing = await db.album.findFirst({
        where: { title: albumTitle.trim(), year: albumYear ?? null },
      });
      if (existing) albumId = existing.id;
      else {
        const created = await db.album.create({
          data: { title: albumTitle.trim(), year: albumYear ?? null, place: albumPlace ?? null },
        });
        albumId = created.id;
      }
    }

    const settings = await ensureDefaultSettings();
    const approved = user.role === "ADMIN" || !settings.requireApproval;
    const batchId = `url-batch-${Date.now()}`;

    // Expand any HTML page URL into image URLs
    const imageUrls: string[] = [];
    for (const rawUrl of urls) {
      if (!isSafeExternalUrl(rawUrl)) continue;
      try {
        const res = await fetch(rawUrl, {
          headers: { "User-Agent": "FamLineageArchive/1.0" },
          signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) continue;
        const ct = (res.headers.get("content-type") || "").toLowerCase();
        if (ct.startsWith("image/")) {
          imageUrls.push(rawUrl);
        } else if (ct.includes("text/html")) {
          const html = await res.text();
          imageUrls.push(...extractImageUrlsFromHtml(html, rawUrl));
        }
      } catch {
        // skip unreachable URL
      }
    }

    const uniqueImageUrls = Array.from(new Set(imageUrls)).slice(0, 60);
    if (uniqueImageUrls.length === 0) {
      return NextResponse.json(
        { error: "No downloadable images were found at the provided URL(s)." },
        { status: 400 }
      );
    }

    let imported = 0;
    let skipped = 0;
    let failed = 0;
    const importedIds: string[] = [];

    const concurrency = 5;
    let idx = 0;
    const worker = async () => {
      while (idx < uniqueImageUrls.length) {
        const targetUrl = uniqueImageUrls[idx++];
        try {
          const res = await fetch(targetUrl, {
            headers: { "User-Agent": "FamLineageArchive/1.0" },
            signal: AbortSignal.timeout(12000),
          });
          if (!res.ok) {
            failed++;
            continue;
          }
          const buf = Buffer.from(await res.arrayBuffer());
          if (buf.length < 512 || buf.length > 20 * 1024 * 1024) {
            skipped++;
            continue;
          }
          const checksum = sha256Hex(buf);
          const dup = await db.media.findFirst({
            where: { checksum, deletedAt: null, kind: "PHOTO" },
            select: { id: true },
          });
          if (dup) {
            skipped++;
            continue;
          }

          const saved = await saveProcessedPhoto(buf);
          const created = await db.media.create({
            data: {
              albumId,
              batchId,
              checksum: saved.checksum,
              kind: "PHOTO",
              storageKey: saved.storageKey,
              originalName: targetUrl.split("/").pop()?.slice(0, 140) || "imported.webp",
              mimeType: saved.mimeType,
              sizeBytes: saved.sizeBytes,
              width: saved.width,
              height: saved.height,
              isPortrait: false,
              approved,
              visibility,
              data: new Uint8Array(saved.data),
              thumbData: new Uint8Array(saved.thumbData),
              uploadedById: user.id,
            },
            select: { id: true },
          });
          imported++;
          importedIds.push(created.id);
        } catch {
          failed++;
        }
      }
    };

    await Promise.all(Array.from({ length: Math.min(concurrency, uniqueImageUrls.length) }, () => worker()));

    await writeAudit(db, user.id, "IMPORT_URL_PHOTOS", "Media", batchId, null, {
      imported,
      skipped,
      failed,
    });

    return NextResponse.json({ ok: true, imported, skipped, failed, importedIds });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Could not import photos from URL." }, { status: 500 });
  }
}
