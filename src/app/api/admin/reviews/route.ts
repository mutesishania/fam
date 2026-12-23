import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { AuthError, requireApiRole } from "@/lib/dal";
import { detectDuplicates, checkParentCycleInTx, normalizeSpouseOrder } from "@/lib/lineage";
import { writeAudit } from "@/lib/audit";

export async function GET() {
  try {
    await requireApiRole(["ADMIN"]);
    const [requests, unapprovedMedia, members, rels, merged] = await Promise.all([
      db.changeRequest.findMany({
        orderBy: [{ status: "asc" }, { createdAt: "desc" }],
        take: 50,
        include: {
          submittedBy: { select: { name: true, email: true } },
          reviewedBy: { select: { name: true } },
        },
      }),
      db.media.findMany({
        where: { approved: false, deletedAt: null },
        orderBy: { createdAt: "desc" },
        include: { album: { select: { title: true, year: true } } },
      }),
      db.familyMember.findMany({
        where: { deletedAt: null, mergedIntoId: null },
        include: { names: { select: { value: true } } },
      }),
      db.relationship.findMany({
        where: { deletedAt: null },
        select: { type: true, fromMemberId: true, toMemberId: true },
      }),
      db.familyMember.findMany({
        where: { mergedIntoId: { not: null } },
        select: {
          id: true,
          fullName: true,
          mergedIntoId: true,
          mergedInto: { select: { fullName: true } },
        },
      }),
    ]);

    const memberById = new Map(members.map((m) => [m.id, m]));
    const enrichedRequests = requests.map((r) => ({
      ...r,
      currentMember: r.entityId ? memberById.get(r.entityId) ?? null : null,
      hasConflict:
        Boolean(r.entityId && r.baseVersion) &&
        (memberById.get(r.entityId!)?.version ?? 0) !== r.baseVersion,
    }));

    // Group unapproved media by batchId
    const batchMap = new Map<
      string,
      { batchId: string; albumTitle: string | null; count: number; sampleIds: string[] }
    >();
    for (const m of unapprovedMedia) {
      const key = m.batchId || m.id;
      const existing = batchMap.get(key) || {
        batchId: key,
        albumTitle: m.album?.title ?? "Unlabeled upload",
        count: 0,
        sampleIds: [],
      };
      existing.count += 1;
      if (existing.sampleIds.length < 4) existing.sampleIds.push(m.id);
      batchMap.set(key, existing);
    }

    const duplicates = detectDuplicates(members, rels);

    return NextResponse.json({
      requests: enrichedRequests,
      photoBatches: Array.from(batchMap.values()),
      duplicates,
      mergedRecords: merged,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load review queue." }, { status: 500 });
  }
}

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("APPROVE"),
    id: z.string().min(1),
    note: z.string().max(500).optional(),
  }),
  z.object({
    action: z.literal("REJECT"),
    id: z.string().min(1),
    note: z.string().max(500).optional(),
  }),
  z.object({
    action: z.literal("APPROVE_BATCH"),
    batchId: z.string().min(1),
  }),
  z.object({
    action: z.literal("MERGE"),
    survivorId: z.string().min(1),
    loserId: z.string().min(1),
  }),
  z.object({
    action: z.literal("UNDO_MERGE"),
    loserId: z.string().min(1),
  }),
]);

export async function POST(req: NextRequest) {
  try {
    const user = await requireApiRole(["ADMIN"]);
    const parsed = actionSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid review action." }, { status: 400 });
    }
    const body = parsed.data;

    if (body.action === "APPROVE_BATCH") {
      await db.$transaction(async (tx) => {
        const res = await tx.media.updateMany({
          where: {
            OR: [{ batchId: body.batchId }, { id: body.batchId }],
            approved: false,
            deletedAt: null,
          },
          data: { approved: true },
        });
        await writeAudit(tx, user.id, "APPROVE_BATCH", "Media", body.batchId, null, {
          approvedCount: res.count,
        });
      });
      return NextResponse.json({ ok: true });
    }

    if (body.action === "MERGE") {
      if (body.survivorId === body.loserId) {
        return NextResponse.json({ error: "Cannot merge a person with themselves." }, { status: 400 });
      }
      await db.$transaction(async (tx) => {
        const survivor = await tx.familyMember.findUniqueOrThrow({ where: { id: body.survivorId } });
        const loser = await tx.familyMember.findUniqueOrThrow({ where: { id: body.loserId } });

        // Point loser to survivor without deleting history
        await tx.familyMember.update({
          where: { id: body.loserId },
          data: { mergedIntoId: body.survivorId, version: { increment: 1 } },
        });

        // Move loser's alternate names and primary name onto survivor
        await tx.memberName.create({
          data: { memberId: body.survivorId, type: "OTHER", value: loser.fullName },
        });

        // Repoint media tags where not already present
        const loserTags = await tx.mediaPerson.findMany({ where: { memberId: body.loserId } });
        for (const t of loserTags) {
          await tx.mediaPerson.upsert({
            where: { mediaId_memberId: { mediaId: t.mediaId, memberId: body.survivorId } },
            create: { mediaId: t.mediaId, memberId: body.survivorId },
            update: {},
          });
        }

        // Fill empty fields on survivor from loser
        await tx.familyMember.update({
          where: { id: body.survivorId },
          data: {
            birthYear: survivor.birthYear ?? loser.birthYear,
            originPlace: survivor.originPlace ?? loser.originPlace,
            bio: survivor.bio ?? loser.bio,
            version: { increment: 1 },
          },
        });

        await writeAudit(tx, user.id, "MERGE", "FamilyMember", body.survivorId, { loserId: body.loserId }, { survivorId: body.survivorId });
      });
      return NextResponse.json({ ok: true });
    }

    if (body.action === "UNDO_MERGE") {
      await db.$transaction(async (tx) => {
        const before = await tx.familyMember.findUniqueOrThrow({ where: { id: body.loserId } });
        const after = await tx.familyMember.update({
          where: { id: body.loserId },
          data: { mergedIntoId: null, version: { increment: 1 } },
        });
        await writeAudit(tx, user.id, "UNDO_MERGE", "FamilyMember", body.loserId, before, after);
      });
      return NextResponse.json({ ok: true });
    }

    const cr = await db.changeRequest.findUnique({ where: { id: body.id } });
    if (!cr || cr.status !== "PENDING") {
      return NextResponse.json({ error: "This change request is no longer pending." }, { status: 404 });
    }

    if (body.action === "REJECT") {
      await db.$transaction(async (tx) => {
        const after = await tx.changeRequest.update({
          where: { id: body.id },
          data: {
            status: "REJECTED",
            reviewedById: user.id,
            reviewedAt: new Date(),
            reviewNote: body.note || null,
          },
        });
        await writeAudit(tx, user.id, "REJECT_CHANGE", "ChangeRequest", body.id, cr, after);
      });
      return NextResponse.json({ ok: true });
    }

    // APPROVE
    const payload = cr.payload as Record<string, unknown>;
    await db.$transaction(async (tx) => {
      if (cr.entityType === "CREATE_MEMBER") {
        const created = await tx.familyMember.create({
          data: {
            fullName: String(payload.fullName),
            sex: (payload.sex as "FEMALE" | "MALE" | "UNKNOWN") || "UNKNOWN",
            branchId: String(payload.branchId),
            birthYear: (payload.birthYear as number | null) ?? null,
            birthMonth: (payload.birthMonth as number | null) ?? null,
            birthDay: (payload.birthDay as number | null) ?? null,
            birthQualifier:
              (payload.birthQualifier as "EXACT" | "ABOUT" | "BEFORE" | "AFTER" | "UNKNOWN") ||
              "UNKNOWN",
            deathYear: payload.isDeceased ? (payload.deathYear as number | null) ?? null : null,
            isDeceased: Boolean(payload.isDeceased),
            originPlace: (payload.originPlace as string | null) ?? null,
            currentPlace: (payload.currentPlace as string | null) ?? null,
            bio: (payload.bio as string | null) ?? null,
            bioVisibility: (payload.bioVisibility as "FAMILY" | "EDITORS" | "STEWARDS") || "FAMILY",
            placeVisibility: (payload.placeVisibility as "FAMILY" | "EDITORS" | "STEWARDS") || "FAMILY",
            createdById: cr.submittedById,
          },
        });

        const names = payload.names as Array<{ type: string; value: string }> | undefined;
        if (names?.length) {
          await tx.memberName.createMany({
            data: names.map((n) => ({
              memberId: created.id,
              type: n.type as "GIVEN" | "KINYARWANDA" | "BAPTISMAL" | "PREFERRED" | "MAIDEN" | "NICKNAME" | "OTHER",
              value: n.value,
            })),
          });
        }

        const parentLinks = payload.parentLinks as Array<{ parentId: string; parentKind: string }> | undefined;
        if (parentLinks?.length) {
          for (const pl of parentLinks) {
            if (!(await checkParentCycleInTx(tx, pl.parentId, created.id))) {
              await tx.relationship.create({
                data: {
                  type: "PARENT_CHILD",
                  fromMemberId: pl.parentId,
                  toMemberId: created.id,
                  parentKind: pl.parentKind as "BIOLOGICAL" | "ADOPTIVE" | "STEP" | "FOSTER" | "GUARDIAN" | "UNKNOWN",
                  createdById: cr.submittedById,
                },
              });
            }
          }
        }

        const partnerLinks = payload.partnerLinks as Array<{ partnerId: string; unionKind: string; startYear?: number | null }> | undefined;
        if (partnerLinks?.length) {
          for (const pt of partnerLinks) {
            const [fromId, toId] = normalizeSpouseOrder(created.id, pt.partnerId);
            await tx.relationship.create({
              data: {
                type: "SPOUSE",
                fromMemberId: fromId,
                toMemberId: toId,
                unionKind: pt.unionKind as "CIVIL" | "CUSTOMARY" | "RELIGIOUS" | "PARTNERSHIP" | "UNKNOWN",
                startYear: pt.startYear ?? null,
                createdById: cr.submittedById,
              },
            });
          }
        }
        await writeAudit(tx, user.id, "APPROVE_CREATE", "FamilyMember", created.id, null, created);
      } else if (cr.entityType === "UPDATE_MEMBER" && cr.entityId) {
        const before = await tx.familyMember.findUniqueOrThrow({ where: { id: cr.entityId } });
        const after = await tx.familyMember.update({
          where: { id: cr.entityId },
          data: {
            fullName: String(payload.fullName || before.fullName),
            sex: (payload.sex as "FEMALE" | "MALE" | "UNKNOWN") || before.sex,
            branchId: String(payload.branchId || before.branchId),
            birthYear: (payload.birthYear as number | null) ?? null,
            birthMonth: (payload.birthMonth as number | null) ?? null,
            birthDay: (payload.birthDay as number | null) ?? null,
            birthQualifier:
              (payload.birthQualifier as "EXACT" | "ABOUT" | "BEFORE" | "AFTER" | "UNKNOWN") ||
              "UNKNOWN",
            deathYear: payload.isDeceased ? (payload.deathYear as number | null) ?? null : null,
            deathMonth: payload.isDeceased ? (payload.deathMonth as number | null) ?? null : null,
            deathDay: payload.isDeceased ? (payload.deathDay as number | null) ?? null : null,
            isDeceased: Boolean(payload.isDeceased),
            originPlace: (payload.originPlace as string | null) ?? null,
            currentPlace: (payload.currentPlace as string | null) ?? null,
            bio: (payload.bio as string | null) ?? null,
            bioVisibility: (payload.bioVisibility as "FAMILY" | "EDITORS" | "STEWARDS") || before.bioVisibility,
            placeVisibility: (payload.placeVisibility as "FAMILY" | "EDITORS" | "STEWARDS") || before.placeVisibility,
            version: { increment: 1 },
          },
        });
        const names = payload.names as Array<{ type: string; value: string }> | undefined;
        if (names) {
          await tx.memberName.deleteMany({ where: { memberId: cr.entityId } });
          if (names.length > 0) {
            await tx.memberName.createMany({
              data: names.map((n) => ({
                memberId: cr.entityId!,
                type: n.type as "GIVEN" | "KINYARWANDA" | "BAPTISMAL" | "PREFERRED" | "MAIDEN" | "NICKNAME" | "OTHER",
                value: n.value,
              })),
            });
          }
        }
        await writeAudit(tx, user.id, "APPROVE_UPDATE", "FamilyMember", cr.entityId, before, after);
      }

      await tx.changeRequest.update({
        where: { id: body.id },
        data: {
          status: "APPROVED",
          reviewedById: user.id,
          reviewedAt: new Date(),
          reviewNote: body.note || null,
        },
      });
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("POST /api/admin/reviews failed:", err);
    return NextResponse.json({ error: "Could not process review action." }, { status: 500 });
  }
}
