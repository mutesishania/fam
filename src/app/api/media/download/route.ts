import { NextRequest, NextResponse } from "next/server";
import archiver from "archiver";
import { PassThrough } from "node:stream";
import { z } from "zod";
import { db } from "@/lib/db";
import { AuthError, canSeeVisibility, requireApiUser } from "@/lib/dal";
import { readMediaFile } from "@/lib/storage";
import { writeAudit } from "@/lib/audit";

const downloadSchema = z.object({
  mediaIds: z.array(z.string().min(1)).max(500).optional(),
  memberId: z.string().min(1).optional(),
  albumId: z.string().min(1).optional(),
  all: z.boolean().optional(),
});

function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60) || "photo";
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireApiUser();
    const parsed = downloadSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid download request." }, { status: 400 });
    }

    const { mediaIds, memberId, albumId, all } = parsed.data;
    if (all && user.role !== "ADMIN") {
      return NextResponse.json({ error: "Only stewards can export the complete archive." }, { status: 403 });
    }
    if ((memberId || albumId) && user.role === "VIEWER" && !mediaIds?.length) {
      return NextResponse.json({ error: "Select specific photos to download." }, { status: 403 });
    }

    const records = await db.media.findMany({
      where: {
        deletedAt: null,
        ...(user.role === "ADMIN" ? {} : { approved: true }),
        ...(mediaIds?.length ? { id: { in: mediaIds } } : {}),
        ...(albumId ? { albumId } : {}),
        ...(memberId
          ? {
              OR: [{ memberId }, { people: { some: { memberId } } }],
            }
          : {}),
      },
      include: {
        album: { select: { title: true, year: true } },
        people: {
          include: {
            member: { select: { fullName: true, birthYear: true, isDeceased: true, childConsentBy: true } },
          },
        },
      },
    });

    const permitted = records.filter((med) => {
      if (!canSeeVisibility(med.visibility, user.role)) return false;
      if (user.role === "VIEWER" && med.kind === "PHOTO") {
        const unconsentedChild = med.people.some(
          (p) =>
            !p.member.isDeceased &&
            p.member.birthYear &&
            new Date().getFullYear() - p.member.birthYear < 16 &&
            !p.member.childConsentBy
        );
        if (unconsentedChild) return false;
      }
      return true;
    });

    if (permitted.length === 0) {
      return NextResponse.json({ error: "No permitted photos found to download." }, { status: 404 });
    }

    await writeAudit(db, user.id, "DOWNLOAD_ZIP", "Media", "batch", null, {
      count: permitted.length,
      albumId: albumId || null,
      memberId: memberId || null,
    });

    const pass = new PassThrough();
    const archive = archiver("zip", { zlib: { level: 6 } });
    const chunks: Buffer[] = [];
    pass.on("data", (c) => chunks.push(Buffer.from(c)));

    const done = new Promise<Buffer>((resolve, reject) => {
      pass.on("end", () => resolve(Buffer.concat(chunks)));
      pass.on("error", reject);
      archive.on("error", reject);
    });

    archive.pipe(pass);

    const manifestLines = ["Filename,Names,Album,Year,Caption"];
    for (let i = 0; i < permitted.length; i++) {
      const med = permitted[i];
      let buf = await readMediaFile(med.storageKey, med.kind, "1200");
      if (!buf && med.data) buf = Buffer.from(med.data);
      if (!buf) continue;
      const names = med.people.map((p) => p.member.fullName).join(" ");
      const albumPart = med.album?.title ? `${slugify(med.album.title)}-` : "";
      const namePart = names ? slugify(names) : med.caption ? slugify(med.caption) : "unnamed";
      const ext = med.kind === "AUDIO" ? (med.mimeType.includes("mpeg") ? ".mp3" : ".audio") : ".webp";
      const filename = `${String(i + 1).padStart(3, "0")}-${albumPart}${namePart}${ext}`;
      archive.append(buf, { name: filename });
      manifestLines.push(
        `"${filename}","${med.people.map((p) => p.member.fullName).join("; ")}","${med.album?.title || ""}","${med.album?.year || ""}","${(med.caption || "").replace(/"/g, '""')}"`
      );
    }
    archive.append(manifestLines.join("\n"), { name: "names-index.csv" });
    await archive.finalize();

    const zipBuffer = await done;
    return new NextResponse(new Uint8Array(zipBuffer), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="family-photos.zip"',
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Could not prepare ZIP download." }, { status: 500 });
  }
}
