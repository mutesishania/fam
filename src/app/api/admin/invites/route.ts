import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { AuthError, requireApiRole } from "@/lib/dal";
import { createInviteSchema } from "@/lib/schemas";
import { ensureDefaultSettings } from "@/lib/lineage";
import { writeAudit } from "@/lib/audit";

export async function GET() {
  try {
    await requireApiRole(["ADMIN"]);
    const [invites, users, members] = await Promise.all([
      db.inviteToken.findMany({
        orderBy: { createdAt: "desc" },
        include: {
          member: { select: { id: true, fullName: true } },
          createdBy: { select: { name: true } },
        },
      }),
      db.user.findMany({
        where: {
          OR: [{ banReason: null }, { banReason: { not: "Account deleted by admin" } }],
        },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          banned: true,
          twoFactorEnabled: true,
          linkedMemberId: true,
          linkedMember: { select: { id: true, fullName: true } },
          createdAt: true,
        },
      }),
      db.familyMember.findMany({
        where: { deletedAt: null, mergedIntoId: null },
        orderBy: { fullName: "asc" },
        select: { id: true, fullName: true, birthYear: true },
      }),
    ]);

    return NextResponse.json({ invites, users, members });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load invites." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireApiRole(["ADMIN"]);
    const parsed = createInviteSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid invite details." },
        { status: 400 }
      );
    }

    const settings = await ensureDefaultSettings();
    const rawToken = crypto.randomBytes(32).toString("base64url");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const expiresAt = new Date(Date.now() + settings.inviteLifetimeDays * 86400000);

    const invite = await db.$transaction(async (tx) => {
      const created = await tx.inviteToken.create({
        data: {
          tokenHash,
          role: parsed.data.role,
          email: parsed.data.email?.toLowerCase() ?? null,
          phone: parsed.data.phone ?? null,
          memberId: parsed.data.memberId ?? null,
          createdById: user.id,
          expiresAt,
        },
      });
      await writeAudit(tx, user.id, "CREATE_INVITE", "InviteToken", created.id, null, {
        role: created.role,
        email: created.email,
        phone: created.phone,
        expiresAt: created.expiresAt,
      });
      return created;
    });

    const baseUrl = process.env.BETTER_AUTH_URL || req.nextUrl.origin;
    const inviteUrl = `${baseUrl}/accept-invite?token=${rawToken}`;

    return NextResponse.json({ invite, inviteUrl }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Could not create invite." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await requireApiRole(["ADMIN"]);
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Missing invite ID." }, { status: 400 });

    await db.$transaction(async (tx) => {
      const before = await tx.inviteToken.findUnique({ where: { id } });
      if (!before) return;
      const after = await tx.inviteToken.update({
        where: { id },
        data: { revokedAt: new Date() },
      });
      await writeAudit(tx, user.id, "REVOKE_INVITE", "InviteToken", id, before, after);
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Could not revoke invite." }, { status: 500 });
  }
}
