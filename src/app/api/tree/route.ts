import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { AuthError, requireApiUser } from "@/lib/dal";
import { loadActiveGraph } from "@/lib/lineage";

export async function GET(req: NextRequest) {
  try {
    const user = await requireApiUser();
    const branchId = req.nextUrl.searchParams.get("branchId") || "";
    const [graph, branches] = await Promise.all([
      loadActiveGraph(),
      db.branch.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    ]);

    let members = graph.members;
    if (branchId) {
      const inBranch = new Set(members.filter((m) => m.branchId === branchId).map((m) => m.id));
      // Keep partners and direct parents of branch members so unions stay visible
      for (const r of graph.relationships) {
        if (r.type === "SPOUSE" && (inBranch.has(r.fromMemberId) || inBranch.has(r.toMemberId))) {
          inBranch.add(r.fromMemberId);
          inBranch.add(r.toMemberId);
        }
        if (r.type === "PARENT_CHILD" && inBranch.has(r.toMemberId)) {
          inBranch.add(r.fromMemberId);
        }
      }
      members = members.filter((m) => inBranch.has(m.id));
    }

    const visibleIds = new Set(members.map((m) => m.id));
    const nodes = members.map((m) => ({
      id: m.id,
      fullName: m.fullName,
      sex: m.sex,
      branchId: m.branchId,
      branchName: m.branch.name,
      generation: graph.generationByMember.get(m.id) ?? 1,
      birthYear: m.birthYear,
      birthQualifier: m.birthQualifier,
      deathYear: m.deathYear,
      isDeceased: m.isDeceased,
      isRoot: graph.roots.has(m.id),
      isLeaf: graph.leaves.has(m.id),
      portraitId:
        user.role === "VIEWER" &&
        !m.childConsentBy &&
        !m.isDeceased &&
        m.birthYear &&
        new Date().getFullYear() - m.birthYear < 16
          ? null
          : m.media[0]?.id ?? null,
    }));

    const edges = graph.relationships.filter(
      (r) => visibleIds.has(r.fromMemberId) && visibleIds.has(r.toMemberId)
    );

    return NextResponse.json({
      nodes,
      edges,
      branches,
      maxGeneration: graph.maxGeneration,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load tree." }, { status: 500 });
  }
}
