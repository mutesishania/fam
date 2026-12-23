import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { AuthError, requireApiRole, requireApiUser } from "@/lib/dal";
import { branchSchema } from "@/lib/schemas";
import { writeAudit } from "@/lib/audit";

export async function GET() {
  try {
    await requireApiUser();
    const branches = await db.branch.findMany({
      where: { deletedAt: null },
      orderBy: [{ foundingYear: "asc" }, { name: "asc" }],
      include: {
        _count: {
          select: {
            members: { where: { deletedAt: null, mergedIntoId: null } },
          },
        },
        members: {
          where: { deletedAt: null, mergedIntoId: null },
          orderBy: [{ birthYear: "asc" }, { fullName: "asc" }],
          select: {
            id: true,
            fullName: true,
            birthYear: true,
            birthQualifier: true,
            isDeceased: true,
            media: { where: { isPortrait: true, deletedAt: null, approved: true }, select: { id: true }, take: 1 },
          },
        },
      },
    });
    return NextResponse.json({ branches });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load branches." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireApiRole(["ADMIN", "EDITOR"]);
    const parsed = branchSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid branch details." }, { status: 400 });
    }

    // Allow editor to create first branch if none exist yet (smooth onboarding), otherwise admin only
    if (user.role !== "ADMIN") {
      const count = await db.branch.count({ where: { deletedAt: null } });
      if (count > 0) {
        return NextResponse.json({ error: "Only family stewards can create new branches." }, { status: 403 });
      }
    }

    const branch = await db.$transaction(async (tx) => {
      const created = await tx.branch.create({
        data: {
          name: parsed.data.name,
          foundingYear: parsed.data.foundingYear ?? null,
          originLocation: parsed.data.originLocation ?? null,
          history: parsed.data.history ?? null,
          createdById: user.id,
        },
      });
      await writeAudit(tx, user.id, "CREATE", "Branch", created.id, null, created);
      return created;
    });

    return NextResponse.json({ branch }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Could not create branch." }, { status: 500 });
  }
}
