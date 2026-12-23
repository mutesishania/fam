import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { AuthError, requireApiRole, requireApiUser } from "@/lib/dal";
import { branchSchema } from "@/lib/schemas";
import { writeAudit } from "@/lib/audit";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireApiUser();
    const { id } = await context.params;
    const branch = await db.branch.findFirst({
      where: { id, deletedAt: null },
      include: {
        members: {
          where: { deletedAt: null, mergedIntoId: null },
          orderBy: [{ birthYear: "asc" }, { fullName: "asc" }],
          include: {
            media: { where: { isPortrait: true, deletedAt: null, approved: true }, select: { id: true }, take: 1 },
          },
        },
      },
    });
    if (!branch) return NextResponse.json({ error: "Branch not found." }, { status: 404 });
    return NextResponse.json({ branch });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load branch." }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiRole(["ADMIN"]);
    const { id } = await context.params;
    const parsed = branchSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid input." }, { status: 400 });
    }

    const updated = await db.$transaction(async (tx) => {
      const before = await tx.branch.findFirst({ where: { id, deletedAt: null } });
      if (!before) return null;
      const after = await tx.branch.update({
        where: { id },
        data: {
          name: parsed.data.name,
          foundingYear: parsed.data.foundingYear ?? null,
          originLocation: parsed.data.originLocation ?? null,
          history: parsed.data.history ?? null,
          version: { increment: 1 },
        },
      });
      await writeAudit(tx, user.id, "UPDATE", "Branch", id, before, after);
      return after;
    });

    if (!updated) return NextResponse.json({ error: "Branch not found." }, { status: 404 });
    return NextResponse.json({ branch: updated });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to update branch." }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiRole(["ADMIN"]);
    const { id } = await context.params;
    const memberCount = await db.familyMember.count({
      where: { branchId: id, deletedAt: null, mergedIntoId: null },
    });
    if (memberCount > 0) {
      return NextResponse.json(
        { error: "Move or archive the people in this branch before removing it." },
        { status: 409 }
      );
    }

    await db.$transaction(async (tx) => {
      const before = await tx.branch.findFirst({ where: { id, deletedAt: null } });
      if (!before) throw new Error("NOT_FOUND");
      const after = await tx.branch.update({
        where: { id },
        data: { deletedAt: new Date() },
      });
      await writeAudit(tx, user.id, "ARCHIVE", "Branch", id, before, after);
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Error && err.message === "NOT_FOUND") {
      return NextResponse.json({ error: "Branch not found." }, { status: 404 });
    }
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to remove branch." }, { status: 500 });
  }
}
