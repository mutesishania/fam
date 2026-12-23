import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { AuthError, requireApiRole } from "@/lib/dal";
import { loadActiveGraph } from "@/lib/lineage";
import { writeAudit } from "@/lib/audit";

export async function GET() {
  try {
    const user = await requireApiRole(["ADMIN"]);
    const [graph, members] = await Promise.all([
      loadActiveGraph(),
      db.familyMember.findMany({
        where: { deletedAt: null, mergedIntoId: null },
        include: { branch: { select: { name: true } }, names: true },
        orderBy: [{ birthYear: "asc" }, { fullName: "asc" }],
      }),
    ]);

    const esc = (v: string | number | null | undefined) =>
      `"${String(v ?? "").replace(/"/g, '""')}"`;

    const rows = [
      "Name,Other names,Sex,Branch,Generation,Birth year,Qualifier,Deceased,Death year,Origin place,Current place",
      ...members.map((m) =>
        [
          esc(m.fullName),
          esc(m.names.map((n) => n.value).join("; ")),
          esc(m.sex),
          esc(m.branch.name),
          esc(graph.generationByMember.get(m.id) ?? 1),
          esc(m.birthYear),
          esc(m.birthQualifier),
          esc(m.isDeceased ? "Yes" : "No"),
          esc(m.deathYear),
          esc(m.originPlace),
          esc(m.currentPlace),
        ].join(",")
      ),
    ];

    await writeAudit(db, user.id, "EXPORT_CSV", "Archive", "csv", null, {
      memberCount: members.length,
    });

    return new NextResponse(rows.join("\n") + "\n", {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="family-members.csv"',
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Could not export spreadsheet." }, { status: 500 });
  }
}
