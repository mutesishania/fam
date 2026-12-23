import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { AuthError, requireApiRole } from "@/lib/dal";
import { writeAudit } from "@/lib/audit";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiRole(["ADMIN"]);
    const { id } = await context.params;
    const entry = await db.auditLog.findUnique({ where: { id } });
    if (!entry || entry.entityType !== "FamilyMember") {
      return NextResponse.json({ error: "Revision not found." }, { status: 404 });
    }

    const changes = entry.changes as { before?: Record<string, unknown> | null };
    const beforeSnapshot = changes?.before;
    if (!beforeSnapshot || typeof beforeSnapshot !== "object") {
      return NextResponse.json({ error: "No previous version available to restore." }, { status: 400 });
    }

    const restored = await db.$transaction(async (tx) => {
      const current = await tx.familyMember.findUniqueOrThrow({ where: { id: entry.entityId } });
      const after = await tx.familyMember.update({
        where: { id: entry.entityId },
        data: {
          fullName: String(beforeSnapshot.fullName || current.fullName),
          sex: (beforeSnapshot.sex as "FEMALE" | "MALE" | "UNKNOWN") || current.sex,
          birthYear: (beforeSnapshot.birthYear as number | null) ?? null,
          birthMonth: (beforeSnapshot.birthMonth as number | null) ?? null,
          birthDay: (beforeSnapshot.birthDay as number | null) ?? null,
          birthQualifier:
            (beforeSnapshot.birthQualifier as "EXACT" | "ABOUT" | "BEFORE" | "AFTER" | "UNKNOWN") ||
            "UNKNOWN",
          deathYear: (beforeSnapshot.deathYear as number | null) ?? null,
          deathMonth: (beforeSnapshot.deathMonth as number | null) ?? null,
          deathDay: (beforeSnapshot.deathDay as number | null) ?? null,
          deathQualifier:
            (beforeSnapshot.deathQualifier as "EXACT" | "ABOUT" | "BEFORE" | "AFTER" | "UNKNOWN") ||
            "UNKNOWN",
          isDeceased: Boolean(beforeSnapshot.isDeceased),
          originPlace: (beforeSnapshot.originPlace as string | null) ?? null,
          currentPlace: (beforeSnapshot.currentPlace as string | null) ?? null,
          bio: (beforeSnapshot.bio as string | null) ?? null,
          deletedAt: null,
          version: { increment: 1 },
        },
      });
      await writeAudit(tx, user.id, "RESTORE_REVISION", "FamilyMember", entry.entityId, current, after);
      return after;
    });

    return NextResponse.json({ member: restored });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Could not restore this revision." }, { status: 500 });
  }
}
