import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { AuthError, requireApiRole } from "@/lib/dal";
import { parseGedcom } from "@/lib/gedcom";
import { checkParentCycleInTx, normalizeSpouseOrder } from "@/lib/lineage";
import { writeAudit } from "@/lib/audit";

const importSchema = z.object({
  content: z.string().min(10, "Please upload a valid GEDCOM file.").max(5_000_000),
  branchName: z.string().trim().max(120).optional(),
  dryRun: z.boolean().default(true),
});

export async function POST(req: NextRequest) {
  try {
    const user = await requireApiRole(["ADMIN"]);
    const parsed = importSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid GEDCOM data." }, { status: 400 });
    }

    const ged = parseGedcom(parsed.data.content);
    if (ged.individuals.length === 0) {
      return NextResponse.json({ error: "No people were found inside that GEDCOM file." }, { status: 400 });
    }

    if (parsed.data.dryRun) {
      return NextResponse.json({
        preview: true,
        individualCount: ged.individuals.length,
        familyCount: ged.families.length,
        sampleNames: ged.individuals.slice(0, 8).map((i) => i.fullName),
      });
    }

    const result = await db.$transaction(async (tx) => {
      let branch = await tx.branch.findFirst({ where: { deletedAt: null } });
      if (!branch || parsed.data.branchName) {
        const targetName = parsed.data.branchName || "Imported lineage";
        branch = await tx.branch.create({
          data: {
            name: targetName,
            history: "Created while importing a GEDCOM family file.",
            createdById: user.id,
          },
        });
      }

      const xrefToMemberId = new Map<string, string>();
      for (const indi of ged.individuals) {
        const created = await tx.familyMember.create({
          data: {
            fullName: indi.fullName,
            sex: indi.sex,
            branchId: branch.id,
            birthYear: indi.birthYear,
            birthMonth: indi.birthMonth,
            birthDay: indi.birthDay,
            birthQualifier: indi.birthQualifier,
            deathYear: indi.deathYear,
            isDeceased: indi.isDeceased,
            originPlace: indi.originPlace,
            bio: indi.bio,
            createdById: user.id,
          },
        });
        xrefToMemberId.set(indi.xref, created.id);
        if (indi.altNames.length > 0) {
          await tx.memberName.createMany({
            data: indi.altNames.map((v) => ({
              memberId: created.id,
              type: "OTHER",
              value: v,
            })),
          });
        }
      }

      let relCount = 0;
      for (const fam of ged.families) {
        const parentIds = fam.parents.map((p) => xrefToMemberId.get(p)).filter(Boolean) as string[];
        const childIds = fam.children.map((c) => xrefToMemberId.get(c)).filter(Boolean) as string[];

        if (parentIds.length >= 2) {
          const [fromId, toId] = normalizeSpouseOrder(parentIds[0], parentIds[1]);
          await tx.relationship
            .create({
              data: {
                type: "SPOUSE",
                fromMemberId: fromId,
                toMemberId: toId,
                unionKind: "UNKNOWN",
                startYear: fam.marriageYear,
                createdById: user.id,
              },
            })
            .then(() => relCount++)
            .catch(() => {});
        }
        for (const p of parentIds) {
          for (const c of childIds) {
            if (!(await checkParentCycleInTx(tx, p, c))) {
              await tx.relationship
                .create({
                  data: {
                    type: "PARENT_CHILD",
                    fromMemberId: p,
                    toMemberId: c,
                    parentKind: "UNKNOWN",
                    createdById: user.id,
                  },
                })
                .then(() => relCount++)
                .catch(() => {});
            }
          }
        }
      }

      await writeAudit(tx, user.id, "IMPORT_GEDCOM", "Archive", branch.id, null, {
        individuals: ged.individuals.length,
        relationships: relCount,
      });

      return { importedPeople: ged.individuals.length, importedLinks: relCount, branchId: branch.id };
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("GEDCOM import error:", err);
    return NextResponse.json({ error: "Could not import GEDCOM file." }, { status: 500 });
  }
}
