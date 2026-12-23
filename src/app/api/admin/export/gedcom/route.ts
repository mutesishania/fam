import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { AuthError, requireApiRole } from "@/lib/dal";
import { exportToGedcom7 } from "@/lib/gedcom";
import { ensureDefaultSettings } from "@/lib/lineage";
import { writeAudit } from "@/lib/audit";

export async function GET() {
  try {
    const user = await requireApiRole(["ADMIN"]);
    const [settings, members, rels] = await Promise.all([
      ensureDefaultSettings(),
      db.familyMember.findMany({
        where: { deletedAt: null, mergedIntoId: null },
        include: { branch: { select: { name: true } }, names: true },
      }),
      db.relationship.findMany({ where: { deletedAt: null } }),
    ]);

    const gedcom = exportToGedcom7(
      members.map((m) => ({
        id: m.id,
        fullName: m.fullName,
        sex: m.sex,
        birthYear: m.birthYear,
        birthMonth: m.birthMonth,
        birthDay: m.birthDay,
        birthQualifier: m.birthQualifier,
        deathYear: m.deathYear,
        deathMonth: m.deathMonth,
        deathDay: m.deathDay,
        deathQualifier: m.deathQualifier,
        isDeceased: m.isDeceased,
        originPlace: m.originPlace,
        bio: m.bio,
        branchName: m.branch.name,
        names: m.names.map((n) => ({ type: n.type, value: n.value })),
      })),
      rels.map((r) => ({
        id: r.id,
        type: r.type,
        fromMemberId: r.fromMemberId,
        toMemberId: r.toMemberId,
        startYear: r.startYear,
      })),
      settings.familyTitle
    );

    await writeAudit(db, user.id, "EXPORT_GEDCOM", "Archive", "gedcom7", null, {
      memberCount: members.length,
    });

    return new NextResponse(gedcom, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": 'attachment; filename="family-lineage.ged"',
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Could not export GEDCOM file." }, { status: 500 });
  }
}
