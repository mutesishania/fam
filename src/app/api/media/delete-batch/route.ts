import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { AuthError, requireApiRole } from "@/lib/dal";
import { deleteMediaFiles } from "@/lib/storage";
import { writeAudit } from "@/lib/audit";

const deleteBatchSchema = z.object({
  mediaIds: z.array(z.string().min(1)).min(1).max(200),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireApiRole(["ADMIN", "EDITOR"]);
    const parsed = deleteBatchSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Select at least one photo to delete." }, { status: 400 });
    }

    const targets = await db.media.findMany({
      where: {
        id: { in: parsed.data.mediaIds },
        deletedAt: null,
        ...(user.role === "ADMIN" ? {} : { uploadedById: user.id }),
      },
      select: { id: true, storageKey: true, kind: true },
    });

    if (targets.length === 0) {
      return NextResponse.json(
        { error: "No selected photos could be deleted with your permission." },
        { status: 403 }
      );
    }

    const targetIds = targets.map((t) => t.id);
    await db.$transaction(async (tx) => {
      await tx.media.updateMany({
        where: { id: { in: targetIds } },
        data: { deletedAt: new Date(), isPortrait: false, data: null, thumbData: null },
      });
      await writeAudit(tx, user.id, "DELETE_MEDIA_BATCH", "Media", "batch", null, {
        count: targetIds.length,
        mediaIds: targetIds,
      });
    });

    await Promise.all(targets.map((t) => deleteMediaFiles(t.storageKey, t.kind)));

    return NextResponse.json({ ok: true, deletedCount: targetIds.length });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Could not delete selected photos." }, { status: 500 });
  }
}
