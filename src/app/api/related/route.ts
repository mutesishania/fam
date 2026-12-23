import { NextRequest, NextResponse } from "next/server";
import { AuthError, requireApiUser } from "@/lib/dal";
import { ensureKinshipTerms, loadActiveGraph } from "@/lib/lineage";
import { findRelationship, type SpeakerPerspective } from "@/lib/kinship";

export async function GET(req: NextRequest) {
  try {
    await requireApiUser();
    const sp = req.nextUrl.searchParams;
    const fromId = sp.get("a") || "";
    const toId = sp.get("b") || "";
    const speakerRaw = sp.get("speaker") || "mine";
    const speaker: SpeakerPerspective =
      speakerRaw === "yours" ? "yours" : speakerRaw === "theirs" ? "theirs" : "mine";

    const [graph, terms] = await Promise.all([loadActiveGraph(), ensureKinshipTerms()]);
    const membersBrief = graph.members.map((m) => ({
      id: m.id,
      fullName: m.fullName,
      sex: m.sex,
      birthYear: m.birthYear,
      branchId: m.branchId,
      branchName: m.branch.name,
      portraitId: m.media[0]?.id ?? null,
    }));

    if (!fromId || !toId) {
      return NextResponse.json({ members: membersBrief, result: null });
    }

    const result = findRelationship(
      fromId,
      toId,
      membersBrief,
      graph.relationships,
      terms,
      speaker
    );

    const byId = new Map(membersBrief.map((m) => [m.id, m]));
    const enrichedPath = result.path.map((step) => ({
      ...step,
      member: byId.get(step.memberId) || null,
    }));

    return NextResponse.json({
      members: membersBrief,
      result: {
        ...result,
        path: enrichedPath,
      },
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Could not calculate relationship." }, { status: 500 });
  }
}
