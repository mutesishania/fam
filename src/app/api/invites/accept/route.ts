import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { auth } from "@/lib/auth";
import { acceptInviteSchema } from "@/lib/schemas";
import { writeAudit } from "@/lib/audit";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = acceptInviteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Please check your details." },
        { status: 400 }
      );
    }

    const tokenHash = crypto.createHash("sha256").update(parsed.data.token).digest("hex");

    // Atomically claim the invite token first to prevent race conditions
    const claimed = await db.$transaction(async (tx) => {
      const invite = await tx.inviteToken.findUnique({ where: { tokenHash } });
      if (!invite || invite.revokedAt || invite.usedAt || invite.expiresAt < new Date()) {
        return null;
      }
      if (invite.email && invite.email.toLowerCase() !== parsed.data.email.toLowerCase()) {
        throw new Error("EMAIL_MISMATCH");
      }

      const existingUser = await tx.user.findUnique({
        where: { email: parsed.data.email.toLowerCase() },
      });
      if (existingUser) {
        throw new Error("EMAIL_EXISTS");
      }

      const updated = await tx.inviteToken.updateMany({
        where: {
          id: invite.id,
          usedAt: null,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        data: { usedAt: new Date() },
      });
      if (updated.count !== 1) return null;
      return invite;
    });

    if (!claimed) {
      return NextResponse.json(
        { error: "This invitation is invalid, already used, revoked, or expired." },
        { status: 410 }
      );
    }

    try {
      const created = await auth.api.createUser({
        body: {
          email: parsed.data.email.toLowerCase(),
          name: parsed.data.name,
          password: parsed.data.password,
          role: claimed.role as "ADMIN" | "EDITOR" | "VIEWER",
        },
      });

      if (claimed.memberId) {
        await db.user.update({
          where: { id: created.user.id },
          data: { linkedMemberId: claimed.memberId },
        });
      }

      await writeAudit(
        db,
        created.user.id,
        "ACCEPT_INVITE",
        "User",
        created.user.id,
        null,
        { role: claimed.role, linkedMemberId: claimed.memberId }
      );

      return NextResponse.json({ ok: true, email: created.user.email });
    } catch (err) {
      // Roll back the claimed token if user creation fails
      await db.inviteToken.update({
        where: { id: claimed.id },
        data: { usedAt: null },
      });
      throw err;
    }
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === "EMAIL_MISMATCH") {
        return NextResponse.json(
          { error: "Please use the email address this invitation was sent to." },
          { status: 400 }
        );
      }
      if (err.message === "EMAIL_EXISTS") {
        return NextResponse.json(
          { error: "An account with this email already exists. Please sign in." },
          { status: 409 }
        );
      }
    }
    return NextResponse.json({ error: "Could not complete your account setup." }, { status: 500 });
  }
}
