import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token")?.trim();
  if (!token) {
    return NextResponse.json({ valid: false, reason: "Missing invite link." }, { status: 400 });
  }
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  const invite = await db.inviteToken.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      role: true,
      email: true,
      phone: true,
      expiresAt: true,
      usedAt: true,
      revokedAt: true,
      member: { select: { fullName: true } },
    },
  });

  if (!invite) {
    return NextResponse.json({ valid: false, reason: "This invitation link was not recognized." }, { status: 404 });
  }
  if (invite.revokedAt) {
    return NextResponse.json({ valid: false, reason: "This invitation has been revoked. Ask a family steward for a new link." }, { status: 410 });
  }
  if (invite.usedAt) {
    return NextResponse.json({ valid: false, reason: "This invitation has already been used. Please sign in instead." }, { status: 410 });
  }
  if (invite.expiresAt < new Date()) {
    return NextResponse.json({ valid: false, reason: "This invitation has expired. Ask a family steward for a fresh link." }, { status: 410 });
  }

  return NextResponse.json({
    valid: true,
    role: invite.role,
    email: invite.email,
    phone: invite.phone,
    linkedMemberName: invite.member?.fullName ?? null,
    expiresAt: invite.expiresAt,
  });
}
