import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  AuthError,
  canSeeVisibility,
  requireApiRole,
  requireApiUser,
} from "@/lib/dal";
import { readMediaFile } from "@/lib/storage";
import { writeAudit } from "@/lib/audit";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiUser();
    const { id } = await context.params;
    const sizeParam = req.nextUrl.searchParams.get("size");
    const size: "160" | "480" | "1200" =
      sizeParam === "160" ? "160" : sizeParam === "480" ? "480" : "1200";

    const media = await db.media.findFirst({
      where: { id, deletedAt: null },
      include: {
        member: {
          select: { birthYear: true, isDeceased: true, childConsentBy: true },
        },
        people: {
          include: {
            member: { select: { birthYear: true, isDeceased: true, childConsentBy: true } },
          },
        },
      },
    });
    if (!media) return NextResponse.json({ error: "File not found." }, { status: 404 });
    if (!media.approved && user.role !== "ADMIN" && media.uploadedById !== user.id) {
      return NextResponse.json({ error: "Awaiting steward approval." }, { status: 403 });
    }
    if (!canSeeVisibility(media.visibility, user.role)) {
      return NextResponse.json({ error: "Private file." }, { status: 403 });
    }

    if (user.role === "VIEWER" && media.kind === "PHOTO") {
      const tagged = [
        ...(media.member ? [media.member] : []),
        ...media.people.map((p) => p.member),
      ];
      const unconsentedChild = tagged.some(
        (m) =>
          !m.isDeceased &&
          m.birthYear &&
          new Date().getFullYear() - m.birthYear < 16 &&
          !m.childConsentBy
      );
      if (unconsentedChild) {
        return NextResponse.json({ error: "Child photo hidden for privacy." }, { status: 403 });
      }
    }

    let bytes = await readMediaFile(media.storageKey, media.kind, size);
    if (!bytes) {
      const dbBytes =
        size === "1200" || media.kind !== "PHOTO"
          ? media.data ?? media.thumbData
          : media.thumbData ?? media.data;
      if (dbBytes) bytes = Buffer.from(dbBytes);
    }
    if (!bytes) return NextResponse.json({ error: "Stored file missing." }, { status: 404 });

    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": media.mimeType,
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Could not read file." }, { status: 500 });
  }
}

const patchMediaSchema = z.object({
  caption: z.string().trim().max(300).nullable().optional(),
  addTagMemberId: z.string().min(1).optional(),
  removeTagMemberId: z.string().min(1).optional(),
  setPortraitForMemberId: z.string().min(1).optional(),
  visibility: z.enum(["FAMILY", "EDITORS", "STEWARDS"]).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiUser();
    const { id } = await context.params;
    const parsed = patchMediaSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid update." }, { status: 400 });
    }
    const data = parsed.data;

    // Viewers may help answer "Who is this?" by tagging names; other edits require editor/admin
    const onlyTagging =
      (data.addTagMemberId || data.removeTagMemberId) &&
      !data.caption &&
      !data.setPortraitForMemberId &&
      !data.visibility;
    if (!onlyTagging && user.role === "VIEWER") {
      return NextResponse.json({ error: "Only editors and stewards can change photo details." }, { status: 403 });
    }

    await db.$transaction(async (tx) => {
      const media = await tx.media.findFirst({ where: { id, deletedAt: null } });
      if (!media) throw new Error("NOT_FOUND");

      if (data.addTagMemberId) {
        await tx.mediaPerson.upsert({
          where: { mediaId_memberId: { mediaId: id, memberId: data.addTagMemberId } },
          create: { mediaId: id, memberId: data.addTagMemberId },
          update: {},
        });
      }
      if (data.removeTagMemberId) {
        await tx.mediaPerson.deleteMany({
          where: { mediaId: id, memberId: data.removeTagMemberId },
        });
      }
      if (data.setPortraitForMemberId && media.kind === "PHOTO") {
        await tx.media.updateMany({
          where: { memberId: data.setPortraitForMemberId, isPortrait: true },
          data: { isPortrait: false },
        });
        await tx.media.update({
          where: { id },
          data: { memberId: data.setPortraitForMemberId, isPortrait: true },
        });
        await tx.mediaPerson.upsert({
          where: { mediaId_memberId: { mediaId: id, memberId: data.setPortraitForMemberId } },
          create: { mediaId: id, memberId: data.setPortraitForMemberId },
          update: {},
        });
      }
      if (data.caption !== undefined || data.visibility !== undefined) {
        await tx.media.update({
          where: { id },
          data: {
            ...(data.caption !== undefined ? { caption: data.caption } : {}),
            ...(data.visibility !== undefined ? { visibility: data.visibility } : {}),
          },
        });
      }
      await writeAudit(tx, user.id, "UPDATE_MEDIA", "Media", id, null, data);
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Error && err.message === "NOT_FOUND") {
      return NextResponse.json({ error: "Photo not found." }, { status: 404 });
    }
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Could not update photo." }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiRole(["ADMIN", "EDITOR"]);
    const { id } = await context.params;
    await db.$transaction(async (tx) => {
      const before = await tx.media.findFirst({ where: { id, deletedAt: null } });
      if (!before) return;
      if (user.role !== "ADMIN" && before.uploadedById !== user.id) {
        throw new AuthError("Only stewards or the person who uploaded this photo can remove it.", 403);
      }
      const after = await tx.media.update({
        where: { id },
        data: { deletedAt: new Date(), isPortrait: false, data: null, thumbData: null },
      });
      await writeAudit(tx, user.id, "ARCHIVE_MEDIA", "Media", id, { id: before.id, caption: before.caption }, { id: after.id, deletedAt: after.deletedAt });
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Could not remove photo." }, { status: 500 });
  }
}
