import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { AuthError, redactMemberForUser, requireApiUser } from "@/lib/dal";
import { loadActiveGraph } from "@/lib/lineage";
import { isUnderSixteen, upcomingDaysToRemember } from "@/lib/dates";

export async function GET() {
  try {
    const user = await requireApiUser();
    const [branchCount, graph, recentRaw, photoCount, pendingCount] = await Promise.all([
      db.branch.count({ where: { deletedAt: null } }),
      loadActiveGraph(),
      db.familyMember.findMany({
        where: { deletedAt: null, mergedIntoId: null },
        orderBy: { createdAt: "desc" },
        take: 5,
        include: {
          branch: { select: { name: true } },
          media: { where: { isPortrait: true, deletedAt: null, approved: true }, take: 1, select: { id: true } },
        },
      }),
      db.media.count({ where: { kind: "PHOTO", deletedAt: null, approved: true } }),
      user.role === "ADMIN" ? db.changeRequest.count({ where: { status: "PENDING" } }) : Promise.resolve(0),
    ]);

    const memberNameMap = new Map(graph.members.map((m) => [m.id, m.fullName]));
    const daysToRemember = upcomingDaysToRemember(
      graph.members.map((m) => {
        const hideChildExact =
          user.role === "VIEWER" &&
          !m.childConsentBy &&
          isUnderSixteen(m.birthYear, m.isDeceased);
        return {
          id: m.id,
          fullName: m.fullName,
          birthMonth: hideChildExact ? null : m.birthMonth,
          birthDay: hideChildExact ? null : m.birthDay,
          birthYear: m.birthYear,
          deathMonth: m.deathMonth,
          deathDay: m.deathDay,
          deathYear: m.deathYear,
          isDeceased: m.isDeceased,
        };
      }),
      graph.relationships
        .filter((r) => r.type === "SPOUSE" && r.startMonth && r.startDay)
        .map((r) => ({
          id: r.id,
          startMonth: r.startMonth,
          startDay: r.startDay,
          startYear: r.startYear,
          fromId: r.fromMemberId,
          toId: r.toMemberId,
          fromName: memberNameMap.get(r.fromMemberId) || "",
          toName: memberNameMap.get(r.toMemberId) || "",
        }))
    );

    const recent = recentRaw.map((m) => {
      const r = redactMemberForUser(m, user.role);
      return {
        id: m.id,
        fullName: m.fullName,
        birthYear: m.birthYear,
        birthQualifier: m.birthQualifier,
        place: r.originPlace || r.currentPlace || null,
        branchName: m.branch.name,
        portraitId: r.hideChildPhoto ? null : m.media[0]?.id ?? null,
      };
    });

    return NextResponse.json({
      counts: {
        branches: branchCount,
        generations: graph.maxGeneration,
        people: graph.members.length,
        photos: photoCount,
        pendingReviews: pendingCount,
      },
      recent,
      daysToRemember,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load home summary." }, { status: 500 });
  }
}
