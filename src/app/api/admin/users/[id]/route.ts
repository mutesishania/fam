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
      if (parsed.data.banned === true) {
        await tx.session.deleteMany({ where: { userId: id } });
      }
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

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireApiRole(["ADMIN"]);
    const { id } = await context.params;

    if (id === actor.id) {
      return NextResponse.json(
        { error: "You cannot delete your own admin account." },
        { status: 400 }
      );
    }

    const result = await db.$transaction(async (tx) => {
      const before = await tx.user.findUnique({
        where: { id },
        select: { id: true, name: true, email: true, role: true },
      });
      if (!before) return null;

      // Remove all sessions, passwords/accounts, and 2FA secrets so they can never log in again
      await tx.session.deleteMany({ where: { userId: id } });
      await tx.account.deleteMany({ where: { userId: id } });
      await tx.twoFactor.deleteMany({ where: { userId: id } });

      const [auditCount, inviteCount, reqCount] = await Promise.all([
        tx.auditLog.count({ where: { actorId: id } }),
        tx.inviteToken.count({ where: { createdById: id } }),
        tx.changeRequest.count({
          where: { OR: [{ submittedById: id }, { reviewedById: id }] },
        }),
      ]);

      await writeAudit(tx, actor.id, "DELETE_USER", "User", id, before, { deleted: true });

      if (auditCount === 0 && inviteCount === 0 && reqCount === 0) {
        await tx.user.delete({ where: { id } });
      } else {
        await tx.user.update({
          where: { id },
          data: {
            banned: true,
            banReason: "Account deleted by admin",
            role: "VIEWER",
            linkedMemberId: null,
            email: `deleted+${id}@removed.local`,
          },
        });
      }

      return before;
    });

    if (!result) return NextResponse.json({ error: "Account not found." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Could not delete account." }, { status: 500 });
  }
}
