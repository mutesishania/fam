import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { AuthError, requireApiUser } from "@/lib/dal";
import { ensureDefaultSettings } from "@/lib/lineage";
import { writeAudit } from "@/lib/audit";

const patchSchema = z.object({
  preferredLocale: z.enum(["en", "rw", "fr"]).optional(),
  biggerText: z.boolean().optional(),
  requireApproval: z.boolean().optional(),
  inviteLifetimeDays: z.number().int().min(1).max(30).optional(),
  familyTitle: z.string().trim().min(2).max(80).optional(),
  stewardContact: z.string().trim().max(120).nullable().optional(),
});

export async function GET() {
  try {
    const user = await requireApiUser();
    const settings = await ensureDefaultSettings();
    return NextResponse.json({
      settings,
      preferences: {
        preferredLocale: user.preferredLocale,
        biggerText: user.biggerText,
      },
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load settings." }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireApiUser();
    const parsed = patchSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid input" }, { status: 400 });
    }

    const { preferredLocale, biggerText, requireApproval, inviteLifetimeDays, familyTitle, stewardContact } =
      parsed.data;

    if (preferredLocale !== undefined || biggerText !== undefined) {
      await db.user.update({
        where: { id: user.id },
        data: {
          ...(preferredLocale !== undefined ? { preferredLocale } : {}),
          ...(biggerText !== undefined ? { biggerText } : {}),
        },
      });
    }

    const updatingFamilySettings =
      requireApproval !== undefined ||
      inviteLifetimeDays !== undefined ||
      familyTitle !== undefined ||
      stewardContact !== undefined;

    if (updatingFamilySettings) {
      if (user.role !== "ADMIN") {
        return NextResponse.json({ error: "Only stewards can update family settings." }, { status: 403 });
      }
      const before = await ensureDefaultSettings();
      const after = await db.familySetting.update({
        where: { id: 1 },
        data: {
          ...(requireApproval !== undefined ? { requireApproval } : {}),
          ...(inviteLifetimeDays !== undefined ? { inviteLifetimeDays } : {}),
          ...(familyTitle !== undefined ? { familyTitle } : {}),
          ...(stewardContact !== undefined ? { stewardContact } : {}),
        },
      });
      await writeAudit(db, user.id, "UPDATE_SETTINGS", "FamilySetting", "1", before, after);
    }

    const settings = await ensureDefaultSettings();
    const updatedUser = await db.user.findUnique({
      where: { id: user.id },
      select: { preferredLocale: true, biggerText: true },
    });
    const res = NextResponse.json({ ok: true, settings, preferences: updatedUser });
    if (preferredLocale) {
      res.cookies.set("locale", preferredLocale, { path: "/", maxAge: 60 * 60 * 24 * 365 });
    }
    return res;
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to save settings." }, { status: 500 });
  }
}
