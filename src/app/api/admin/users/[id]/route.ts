import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { AuthError, requireApiRole } from "@/lib/dal";
import { writeAudit } from "@/lib/audit";

const patchUserSchema = z.object({
  role: z.enum(["ADMIN", "EDITOR", "VIEWER"]).optional(),
  banned: z.boolean().optional(),
  linkedMemberId: z.string().nullable().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireApiRole(["ADMIN"]);
    const { id } = await context.params;
    const parsed = patchUserSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid user update." }, { status: 400 });
    }

    if (id === actor.id && (parsed.data.banned === true || (parsed.data.role && parsed.data.role !== "ADMIN"))) {
      return NextResponse.json(
        { error: "You cannot remove your own steward access." },
        { status: 400 }
      );
    }

    const updated = await db.$transaction(async (tx) => {
      const before = await tx.user.findUnique({ where: { id } });
      if (!before) return null;
      const after = await tx.user.update({
        where: { id },
        data: {
          ...(parsed.data.role !== undefined ? { role: parsed.data.role } : {}),
          ...(parsed.data.banned !== undefined ? { banned: parsed.data.banned } : {}),
          ...(parsed.data.linkedMemberId !== undefined
            ? { linkedMemberId: parsed.data.linkedMemberId }
            : {}),
        },
        select: { id: true, name: true, email: true, role: true, banned: true, linkedMemberId: true },
      });
      await writeAudit(tx, actor.id, "UPDATE_USER", "User", id, { role: before.role, banned: before.banned }, after);
      return after;
    });

    if (!updated) return NextResponse.json({ error: "Account not found." }, { status: 404 });
    return NextResponse.json({ user: updated });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Could not update account." }, { status: 500 });
  }
}
