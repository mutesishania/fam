import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  AuthError,
  memberWriteAccess,
  redactMemberForUser,
  requireApiUser,
} from "@/lib/dal";
import {
  checkParentCycleInTx,
  loadActiveGraph,
  normalizeSpouseOrder,
} from "@/lib/lineage";
import { createMemberSchema } from "@/lib/schemas";
import { writeAudit } from "@/lib/audit";
import { isValidPartialDate } from "@/lib/dates";
import type { Prisma } from "@/generated/prisma/client";

export async function GET(req: NextRequest) {
  try {
    const user = await requireApiUser();
    const sp = req.nextUrl.searchParams;
    const q = (sp.get("q") || "").trim().toLowerCase();
    const branchId = sp.get("branchId") || "";
    const genFilter = sp.get("generation") ? Number(sp.get("generation")) : null;
    const status = sp.get("status") || ""; // living | ancestor
    const place = (sp.get("place") || "").trim().toLowerCase();
    const limit = Math.min(Math.max(Number(sp.get("limit") || 24), 1), 200);
    const offset = Math.max(Number(sp.get("offset") || 0), 0);

    const [graph, fullMembers] = await Promise.all([
      loadActiveGraph(),
      db.familyMember.findMany({
        where: { deletedAt: null, mergedIntoId: null },
        include: {
          branch: { select: { id: true, name: true } },
          names: { select: { id: true, type: true, value: true } },
          media: {
            where: { isPortrait: true, deletedAt: null, approved: true },
            select: { id: true },
            take: 1,
          },
        },
        orderBy: [{ birthYear: "asc" }, { fullName: "asc" }],
      }),
    ]);

    const filtered = fullMembers
      .map((m) => {
        const redacted = redactMemberForUser(m, user.role);
        return {
          ...redacted,
          generation: graph.generationByMember.get(m.id) ?? 1,
          portraitId: redacted.hideChildPhoto ? null : m.media[0]?.id ?? null,
        };
      })
      .filter((m) => {
        if (branchId && m.branchId !== branchId) return false;
        if (genFilter && m.generation !== genFilter) return false;
        if (status === "living" && m.isDeceased) return false;
        if (status === "ancestor" && !m.isDeceased) return false;
        if (place) {
          const pMatch =
            (m.originPlace || "").toLowerCase().includes(place) ||
            (m.currentPlace || "").toLowerCase().includes(place);
          if (!pMatch) return false;
        }
        if (q) {
          const inMain = m.fullName.toLowerCase().includes(q);
          const inAlt = m.names.some((n) => n.value.toLowerCase().includes(q));
          const inBranch = m.branch.name.toLowerCase().includes(q);
          if (!inMain && !inAlt && !inBranch) return false;
        }
        return true;
      });

    const memberNameById = new Map(graph.members.map((m) => [m.id, m.fullName]));
    const partnersByMember = new Map<string, Array<{ id: string; fullName: string }>>();
    for (const r of graph.relationships) {
      if (r.type === "SPOUSE") {
        const nameA = memberNameById.get(r.fromMemberId);
        const nameB = memberNameById.get(r.toMemberId);
        if (nameA && nameB) {
          partnersByMember.set(r.fromMemberId, [
            ...(partnersByMember.get(r.fromMemberId) || []),
            { id: r.toMemberId, fullName: nameB },
          ]);
          partnersByMember.set(r.toMemberId, [
            ...(partnersByMember.get(r.toMemberId) || []),
            { id: r.fromMemberId, fullName: nameA },
          ]);
        }
      }
    }

    const total = filtered.length;
    const items = filtered.slice(offset, offset + limit).map((m) => ({
      id: m.id,
      fullName: m.fullName,
      sex: m.sex,
      branchId: m.branchId,
      branchName: m.branch.name,
      generation: m.generation,
      birthYear: m.birthYear,
      birthMonth: m.birthMonth,
      birthDay: m.birthDay,
      birthQualifier: m.birthQualifier,
      deathYear: m.deathYear,
      isDeceased: m.isDeceased,
      place: m.originPlace || m.currentPlace || null,
      portraitId: m.portraitId,
      altNames: m.names.map((n) => n.value),
      partners: partnersByMember.get(m.id) || [],
      hideChildPhoto: m.hideChildPhoto,
    }));

    const places = Array.from(
      new Set(
        fullMembers
          .map((m) => {
            const r = redactMemberForUser(m, user.role);
            return [r.originPlace, r.currentPlace].filter(Boolean) as string[];
          })
          .flat()
      )
    ).sort();

    return NextResponse.json({
      items,
      total,
      hasMore: offset + limit < total,
      maxGeneration: graph.maxGeneration,
      places,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load directory." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireApiUser();
    const access = await memberWriteAccess(user);
    if (access === "none") {
      return NextResponse.json(
        { error: "Only editors and family stewards can add people." },
        { status: 403 }
      );
    }

    const parsed = createMemberSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Please check the details entered." },
        { status: 400 }
      );
    }
    const data = parsed.data;

    if (!isValidPartialDate(data.birthYear, data.birthMonth, data.birthDay)) {
      return NextResponse.json({ error: "Please check the birth date." }, { status: 400 });
    }
    if (data.isDeceased && !isValidPartialDate(data.deathYear, data.deathMonth, data.deathDay)) {
      return NextResponse.json({ error: "Please check the date of passing." }, { status: 400 });
    }

    // Verify branch exists
    const branch = await db.branch.findFirst({
      where: { id: data.branchId, deletedAt: null },
    });
    if (!branch) {
      return NextResponse.json({ error: "Selected branch was not found." }, { status: 404 });
    }

    if (access === "review" || access === "suggest") {
      const request = await db.$transaction(async (tx) => {
        const cr = await tx.changeRequest.create({
          data: {
            entityType: "CREATE_MEMBER",
            entityId: null,
            payload: data as unknown as Prisma.InputJsonValue,
            baseVersion: null,
            submittedById: user.id,
          },
        });
        await writeAudit(tx, user.id, "SUBMIT_CREATE", "ChangeRequest", cr.id, null, cr);
        return cr;
      });
      return NextResponse.json(
        {
          pendingReview: true,
          changeRequestId: request.id,
          message: "Sent to a family steward for review before appearing on the tree.",
        },
        { status: 202 }
      );
    }

    const member = await db.$transaction(
      async (tx) => {
        const created = await tx.familyMember.create({
          data: {
            fullName: data.fullName,
            sex: data.sex,
            branchId: data.branchId,
            birthYear: data.birthYear ?? null,
            birthMonth: data.birthMonth ?? null,
            birthDay: data.birthDay ?? null,
            birthQualifier: data.birthYear ? data.birthQualifier : "UNKNOWN",
            deathYear: data.isDeceased ? data.deathYear ?? null : null,
            deathMonth: data.isDeceased ? data.deathMonth ?? null : null,
            deathDay: data.isDeceased ? data.deathDay ?? null : null,
            deathQualifier:
              data.isDeceased && data.deathYear ? data.deathQualifier : "UNKNOWN",
            isDeceased: data.isDeceased,
            originPlace: data.originPlace ?? null,
            currentPlace: data.currentPlace ?? null,
            bio: data.bio ?? null,
            bioVisibility: data.bioVisibility,
            placeVisibility: data.placeVisibility,
            childConsentBy: data.childConsentBy ?? null,
            createdById: user.id,
          },
        });

        if (data.names?.length) {
          await tx.memberName.createMany({
            data: data.names
              .filter((n) => n.value.trim())
              .map((n) => ({
                memberId: created.id,
                type: n.type,
                value: n.value.trim(),
              })),
          });
        }

        if (data.parentLinks?.length) {
          for (const pl of data.parentLinks) {
            const hasCycle = await checkParentCycleInTx(tx, pl.parentId, created.id);
            if (!hasCycle) {
              await tx.relationship.create({
                data: {
                  type: "PARENT_CHILD",
                  fromMemberId: pl.parentId,
                  toMemberId: created.id,
                  parentKind: pl.parentKind,
                  createdById: user.id,
                },
              });
            }
          }
        }

        if (data.partnerLinks?.length) {
          for (const pt of data.partnerLinks) {
            if (pt.partnerId === created.id) continue;
            const [fromId, toId] = normalizeSpouseOrder(created.id, pt.partnerId);
            await tx.relationship.create({
              data: {
                type: "SPOUSE",
                fromMemberId: fromId,
                toMemberId: toId,
                unionKind: pt.unionKind,
                startYear: pt.startYear ?? null,
                createdById: user.id,
              },
            });
          }
        }

        if (data.source?.title) {
          const src = await tx.source.create({
            data: {
              title: data.source.title,
              informant: data.source.informant ?? null,
              notes: data.source.notes ?? null,
              recordedAt: new Date(),
            },
          });
          await tx.citation.create({
            data: {
              sourceId: src.id,
              memberId: created.id,
              field: "profile",
              confidence: data.source.confidence,
            },
          });
        }

        await writeAudit(tx, user.id, "CREATE", "FamilyMember", created.id, null, created);
        return created;
      },
      { isolationLevel: "Serializable" }
    );

    return NextResponse.json({ member, pendingReview: false }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("POST /api/members failed:", err);
    return NextResponse.json({ error: "Could not save this person." }, { status: 500 });
  }
}
