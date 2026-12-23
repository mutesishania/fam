import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { AuthError, requireApiRole } from "@/lib/dal";
import { createRelationshipSchema } from "@/lib/schemas";
import { checkParentCycleInTx, normalizeSpouseOrder } from "@/lib/lineage";
import { writeAudit } from "@/lib/audit";

export async function POST(req: NextRequest) {
  try {
    const user = await requireApiRole(["ADMIN", "EDITOR"]);
    const parsed = createRelationshipSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid relationship details." },
        { status: 400 }
      );
    }

    const data = parsed.data;
    if (data.fromMemberId === data.toMemberId) {
      return NextResponse.json(
        { error: "A person cannot be linked to themselves." },
        { status: 400 }
      );
    }

    const rel = await db.$transaction(
      async (tx) => {
        if (data.type === "PARENT_CHILD") {
          const cycle = await checkParentCycleInTx(tx, data.fromMemberId, data.toMemberId);
          if (cycle) {
            throw new Error("CYCLE");
          }
          const created = await tx.relationship.create({
            data: {
              type: "PARENT_CHILD",
              fromMemberId: data.fromMemberId,
              toMemberId: data.toMemberId,
              parentKind: data.parentKind,
              notes: data.notes ?? null,
              createdById: user.id,
            },
          });
          await writeAudit(tx, user.id, "CREATE", "Relationship", created.id, null, created);
          return created;
        }

        // Canonical ordering for SPOUSE: smaller ID first (also enforced by DB constraint)
        const [fromId, toId] = normalizeSpouseOrder(data.fromMemberId, data.toMemberId);
        const created = await tx.relationship.create({
          data: {
            type: "SPOUSE",
            fromMemberId: fromId,
            toMemberId: toId,
            unionKind: data.unionKind,
            startYear: data.startYear ?? null,
            startMonth: data.startMonth ?? null,
            startDay: data.startDay ?? null,
            endYear: data.endYear ?? null,
            endReason: data.endReason ?? null,
            notes: data.notes ?? null,
            createdById: user.id,
          },
        });
        await writeAudit(tx, user.id, "CREATE", "Relationship", created.id, null, created);
        return created;
      },
      { isolationLevel: "Serializable" }
    );

    return NextResponse.json({ relationship: rel }, { status: 201 });
  } catch (err) {
    if (err instanceof Error && err.message === "CYCLE") {
      return NextResponse.json(
        { error: "That link would make someone their own ancestor, which is not possible." },
        { status: 400 }
      );
    }
    if (err && typeof err === "object" && "code" in err && (err as { code?: string }).code === "P2002") {
      return NextResponse.json(
        { error: "That family connection is already recorded." },
        { status: 409 }
      );
    }
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Could not save this relationship." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await requireApiRole(["ADMIN", "EDITOR"]);
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Missing relationship ID." }, { status: 400 });

    await db.$transaction(async (tx) => {
      const before = await tx.relationship.findFirst({ where: { id, deletedAt: null } });
      if (!before) return;
      const after = await tx.relationship.update({
        where: { id },
        data: { deletedAt: new Date() },
      });
      await writeAudit(tx, user.id, "REMOVE_REL", "Relationship", id, before, after);
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Could not remove relationship." }, { status: 500 });
  }
}
