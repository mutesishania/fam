import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { AuthError, requireApiRole } from "@/lib/dal";
import { sourceCitationSchema } from "@/lib/schemas";
import { writeAudit } from "@/lib/audit";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiRole(["ADMIN", "EDITOR"]);
    const { id } = await context.params;
    const parsed = sourceCitationSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid source." }, { status: 400 });
    }

    const citation = await db.$transaction(async (tx) => {
      const source = await tx.source.create({
        data: {
          title: parsed.data.title,
          informant: parsed.data.informant ?? null,
          notes: parsed.data.notes ?? null,
          recordedAt: new Date(),
        },
      });
      const created = await tx.citation.create({
        data: {
          sourceId: source.id,
          memberId: id,
          field: parsed.data.field ?? "profile",
          confidence: parsed.data.confidence,
        },
        include: { source: true },
      });
      await writeAudit(tx, user.id, "CREATE", "Citation", created.id, null, created);
      return created;
    });

    return NextResponse.json({ citation }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Could not save source." }, { status: 500 });
  }
}
