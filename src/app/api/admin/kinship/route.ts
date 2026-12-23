import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { AuthError, requireApiRole } from "@/lib/dal";
import { ensureKinshipTerms } from "@/lib/lineage";
import { kinshipTermUpdateSchema } from "@/lib/schemas";
import { writeAudit } from "@/lib/audit";

export async function GET() {
  try {
    await requireApiRole(["ADMIN"]);
    const terms = await ensureKinshipTerms();
    return NextResponse.json({ terms });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load kinship terms." }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const user = await requireApiRole(["ADMIN"]);
    const parsed = kinshipTermUpdateSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid kinship term." }, { status: 400 });
    }
    const d = parsed.data;
    const before = await db.kinshipTerm.findUnique({ where: { key: d.key } });
    const term = await db.kinshipTerm.upsert({
      where: { key: d.key },
      create: d,
      update: d,
    });
    await writeAudit(db, user.id, "UPDATE_KINSHIP_TERM", "KinshipTerm", d.key, before, term);
    return NextResponse.json({ term });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Could not save term." }, { status: 500 });
  }
}
