import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { AuthError, requireApiRole } from "@/lib/dal";
import { memberEventSchema } from "@/lib/schemas";
import { writeAudit } from "@/lib/audit";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiRole(["ADMIN", "EDITOR"]);
    const { id } = await context.params;
    const parsed = memberEventSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid milestone." }, { status: 400 });
    }

    const event = await db.$transaction(async (tx) => {
      const created = await tx.memberEvent.create({
        data: {
          memberId: id,
          title: parsed.data.title,
          description: parsed.data.description ?? null,
          year: parsed.data.year ?? null,
          month: parsed.data.month ?? null,
          day: parsed.data.day ?? null,
          place: parsed.data.place ?? null,
          createdById: user.id,
        },
      });
      await writeAudit(tx, user.id, "CREATE", "MemberEvent", created.id, null, created);
      return created;
    });

    return NextResponse.json({ event }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Could not add milestone." }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiRole(["ADMIN", "EDITOR"]);
    await context.params;
    const eventId = req.nextUrl.searchParams.get("eventId");
    if (!eventId) return NextResponse.json({ error: "Missing milestone ID." }, { status: 400 });

    await db.$transaction(async (tx) => {
      const before = await tx.memberEvent.findUnique({ where: { id: eventId } });
      if (!before) return;
      await tx.memberEvent.delete({ where: { id: eventId } });
      await writeAudit(tx, user.id, "DELETE", "MemberEvent", eventId, before, null);
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Could not delete milestone." }, { status: 500 });
  }
}
