import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  AuthError,
  memberWriteAccess,
  redactMemberForUser,
  requireApiRole,
  requireApiUser,
} from "@/lib/dal";
import { loadActiveGraph } from "@/lib/lineage";
import { updateMemberSchema } from "@/lib/schemas";
import { writeAudit } from "@/lib/audit";
import { isValidPartialDate } from "@/lib/dates";
import type { Prisma } from "@/generated/prisma/client";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiUser();
    const { id } = await context.params;

    const member = await db.familyMember.findFirst({
      where: { id, deletedAt: null },
      include: {
        branch: { select: { id: true, name: true } },
        names: { orderBy: { id: "asc" } },
        affiliations: { include: { branch: { select: { id: true, name: true } } } },
        events: { orderBy: [{ year: "asc" }, { month: "asc" }, { day: "asc" }] },
        citations: { include: { source: true } },
        media: {
          where: { deletedAt: null, ...(user.role === "ADMIN" ? {} : { approved: true }) },
          orderBy: [{ isPortrait: "desc" }, { createdAt: "desc" }],
        },
        taggedIn: {
          where: {
            media: { deletedAt: null, ...(user.role === "ADMIN" ? {} : { approved: true }) },
          },
          include: {
            media: {
              include: {
                album: { select: { id: true, title: true, year: true } },
                people: { include: { member: { select: { id: true, fullName: true } } } },
              },
            },
          },
        },
      },
    });

    if (!member) {
      return NextResponse.json({ error: "Person not found." }, { status: 404 });
    }
    if (member.mergedIntoId) {
      return NextResponse.json(
        { mergedIntoId: member.mergedIntoId, redirect: `/members/${member.mergedIntoId}` },
        { status: 300 }
      );
    }

    const graph = await loadActiveGraph();
    const memberMap = new Map(graph.members.map((m) => [m.id, m]));
    const generation = graph.generationByMember.get(id) ?? 1;

    const parentLinks = graph.relationships.filter(
      (r) => r.type === "PARENT_CHILD" && r.toMemberId === id && memberMap.has(r.fromMemberId)
    );
    const childLinks = graph.relationships.filter(
      (r) => r.type === "PARENT_CHILD" && r.fromMemberId === id && memberMap.has(r.toMemberId)
    );
    const spouseLinks = graph.relationships.filter(
      (r) =>
        r.type === "SPOUSE" &&
        (r.fromMemberId === id || r.toMemberId === id) &&
        memberMap.has(r.fromMemberId === id ? r.toMemberId : r.fromMemberId)
    );

    // Siblings = share at least one parent
    const parentIds = new Set(parentLinks.map((p) => p.fromMemberId));
    const siblingMap = new Map<string, number>();
    for (const r of graph.relationships) {
      if (r.type === "PARENT_CHILD" && parentIds.has(r.fromMemberId) && r.toMemberId !== id) {
        if (memberMap.has(r.toMemberId)) {
          siblingMap.set(r.toMemberId, (siblingMap.get(r.toMemberId) || 0) + 1);
        }
      }
    }

    const brief = (mid: string) => {
      const m = memberMap.get(mid)!;
      return {
        id: m.id,
        fullName: m.fullName,
        birthYear: m.birthYear,
        birthQualifier: m.birthQualifier,
        isDeceased: m.isDeceased,
        branchName: m.branch.name,
        portraitId: m.media[0]?.id ?? null,
      };
    };

    const redacted = redactMemberForUser(member, user.role);
    const writeAccess = await memberWriteAccess(user, id);

    // Revision history visible only to editors & stewards
    const revisions =
      user.role === "VIEWER"
        ? []
        : await db.auditLog.findMany({
            where: { entityType: "FamilyMember", entityId: id },
            orderBy: { createdAt: "desc" },
            take: 15,
            include: { actor: { select: { name: true } } },
          });

    // Deduplicate photos (direct + tagged)
    const photoMap = new Map<
      string,
      {
        id: string;
        caption: string | null;
        isPortrait: boolean;
        kind: string;
        durationSec: number | null;
        consentNote: string | null;
        albumTitle: string | null;
        albumYear: number | null;
        approved: boolean;
        tags: Array<{ id: string; fullName: string }>;
      }
    >();
    for (const med of member.media) {
      if (redacted.hideChildPhoto && med.kind === "PHOTO") continue;
      photoMap.set(med.id, {
        id: med.id,
        caption: med.caption,
        isPortrait: med.isPortrait,
        kind: med.kind,
        durationSec: med.durationSec,
        consentNote: med.consentNote,
        albumTitle: null,
        albumYear: null,
        approved: med.approved,
        tags: [],
      });
    }
    for (const mp of member.taggedIn) {
      if (redacted.hideChildPhoto && mp.media.kind === "PHOTO") continue;
      photoMap.set(mp.media.id, {
        id: mp.media.id,
        caption: mp.media.caption,
        isPortrait: mp.media.isPortrait,
        kind: mp.media.kind,
        durationSec: mp.media.durationSec,
        consentNote: mp.media.consentNote,
        albumTitle: mp.media.album?.title ?? null,
        albumYear: mp.media.album?.year ?? null,
        approved: mp.media.approved,
        tags: mp.media.people.map((p) => ({ id: p.member.id, fullName: p.member.fullName })),
      });
    }

    const allMedia = Array.from(photoMap.values());
    const portrait = redacted.hideChildPhoto
      ? null
      : member.media.find((m) => m.isPortrait && m.kind === "PHOTO") || null;

    return NextResponse.json({
      member: {
        id: redacted.id,
        fullName: redacted.fullName,
        sex: redacted.sex,
        branchId: redacted.branchId,
        branchName: member.branch.name,
        generation,
        birthYear: redacted.birthYear,
        birthMonth: redacted.birthMonth,
        birthDay: redacted.birthDay,
        birthQualifier: redacted.birthQualifier,
        deathYear: redacted.deathYear,
        deathMonth: redacted.deathMonth,
        deathDay: redacted.deathDay,
        deathQualifier: redacted.deathQualifier,
        isDeceased: redacted.isDeceased,
        originPlace: redacted.originPlace,
        currentPlace: redacted.currentPlace,
        bio: redacted.bio,
        bioVisibility: redacted.bioVisibility,
        placeVisibility: redacted.placeVisibility,
        childConsentBy: redacted.childConsentBy,
        hideChildPhoto: redacted.hideChildPhoto,
        hideExactBirth: redacted.hideExactBirth,
        version: redacted.version,
        portraitId: portrait?.id ?? null,
        names: member.names,
        affiliations: member.affiliations,
        events: member.events,
        citations: member.citations,
      },
      relationships: {
        parents: parentLinks.map((r) => ({
          relationshipId: r.id,
          parentKind: r.parentKind,
          ...brief(r.fromMemberId),
        })),
        partners: spouseLinks.map((r) => ({
          relationshipId: r.id,
          unionKind: r.unionKind,
          startYear: r.startYear,
          startMonth: r.startMonth,
          startDay: r.startDay,
          endYear: r.endYear,
          endReason: r.endReason,
          ...brief(r.fromMemberId === id ? r.toMemberId : r.fromMemberId),
        })),
        siblings: Array.from(siblingMap.entries()).map(([sid, shared]) => ({
          isHalf: parentIds.size > 1 && shared === 1,
          ...brief(sid),
        })),
        children: childLinks.map((r) => ({
          relationshipId: r.id,
          parentKind: r.parentKind,
          ...brief(r.toMemberId),
        })),
      },
      photos: allMedia.filter((m) => m.kind === "PHOTO"),
      recordings: allMedia.filter((m) => m.kind === "AUDIO"),
      revisions: revisions.map((rv) => ({
        id: rv.id,
        action: rv.action,
        actorName: rv.actor.name,
        createdAt: rv.createdAt,
        changes: rv.changes,
      })),
      permissions: {
        canEditDirect: writeAccess === "direct",
        canSuggest: writeAccess === "review" || writeAccess === "suggest",
        canDelete: user.role === "ADMIN",
        isCloseOrDirect: writeAccess === "direct" || writeAccess === "review",
      },
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("GET /api/members/[id] failed:", err);
    return NextResponse.json({ error: "Failed to load profile." }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiUser();
    const { id } = await context.params;
    const access = await memberWriteAccess(user, id);
    if (access === "none") {
      return NextResponse.json({ error: "You do not have permission to edit records." }, { status: 403 });
    }

    const parsed = updateMemberSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid input." },
        { status: 400 }
      );
    }
    const data = parsed.data;

    if (!isValidPartialDate(data.birthYear, data.birthMonth, data.birthDay)) {
      return NextResponse.json({ error: "Please check the birth date." }, { status: 400 });
    }

    const existing = await db.familyMember.findFirst({
      where: { id, deletedAt: null },
      include: { names: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Person not found." }, { status: 404 });
    }

    if (access === "review" || access === "suggest") {
      const cr = await db.$transaction(async (tx) => {
        const created = await tx.changeRequest.create({
          data: {
            entityType: "UPDATE_MEMBER",
            entityId: id,
            payload: data as unknown as Prisma.InputJsonValue,
            baseVersion: data.version,
            submittedById: user.id,
          },
        });
        await writeAudit(tx, user.id, "SUBMIT_UPDATE", "ChangeRequest", created.id, null, {
          memberId: id,
          note: data.note || null,
        });
        return created;
      });
      return NextResponse.json(
        {
          pendingReview: true,
          changeRequestId: cr.id,
          message:
            access === "suggest"
              ? "Your suggestion has been sent to a family steward for review."
              : "Your edit has been saved for steward approval. The published profile stays unchanged until approved.",
        },
        { status: 202 }
      );
    }

    // Optimistic concurrency check for direct save
    const result = await db.$transaction(async (tx) => {
      const before = await tx.familyMember.findFirst({
        where: { id, deletedAt: null },
        include: { names: true },
      });
      if (!before) throw new Error("NOT_FOUND");
      if (before.version !== data.version) throw new Error("VERSION_CONFLICT");

      const after = await tx.familyMember.update({
        where: { id },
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
          version: { increment: 1 },
        },
      });

      if (data.names) {
        await tx.memberName.deleteMany({ where: { memberId: id } });
        if (data.names.length > 0) {
          await tx.memberName.createMany({
            data: data.names
              .filter((n) => n.value.trim())
              .map((n) => ({ memberId: id, type: n.type, value: n.value.trim() })),
          });
        }
      }

      await writeAudit(tx, user.id, "UPDATE", "FamilyMember", id, before, after);
      return after;
    });

    return NextResponse.json({ member: result, pendingReview: false });
  } catch (err) {
    if (err instanceof Error && err.message === "NOT_FOUND") {
      return NextResponse.json({ error: "Person not found." }, { status: 404 });
    }
    if (err instanceof Error && err.message === "VERSION_CONFLICT") {
      return NextResponse.json(
        { error: "Someone else updated this person while you were editing. Please reload and try again." },
        { status: 409 }
      );
    }
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Could not save changes." }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiRole(["ADMIN"]);
    const { id } = await context.params;

    await db.$transaction(async (tx) => {
      const before = await tx.familyMember.findFirst({ where: { id, deletedAt: null } });
      if (!before) throw new Error("NOT_FOUND");
      const after = await tx.familyMember.update({
        where: { id },
        data: { deletedAt: new Date() },
      });
      await writeAudit(tx, user.id, "ARCHIVE", "FamilyMember", id, before, after);
    });

    return NextResponse.json({ ok: true, undoUrl: `/api/members/${id}/restore` });
  } catch (err) {
    if (err instanceof Error && err.message === "NOT_FOUND") {
      return NextResponse.json({ error: "Person not found." }, { status: 404 });
    }
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Could not remove this person." }, { status: 500 });
  }
}
