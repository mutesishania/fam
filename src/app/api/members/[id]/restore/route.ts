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

    const restored = await db.$transaction(async (tx) => {
      const before = await tx.familyMember.findUnique({ where: { id } });
      if (!before) return null;
      const after = await tx.familyMember.update({
        where: { id },
        data: { deletedAt: null, mergedIntoId: null, version: { increment: 1 } },
      });
      await writeAudit(tx, user.id, "RESTORE", "FamilyMember", id, before, after);
      return after;
    });

    if (!restored) return NextResponse.json({ error: "Person not found." }, { status: 404 });
    return NextResponse.json({ member: restored });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Could not restore person." }, { status: 500 });
  }
}
