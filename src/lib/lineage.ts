import { db } from "./db";
import { computeGenerations, DEFAULT_KINSHIP_TERMS, type KinshipTermRow } from "./kinship";

export async function ensureDefaultSettings() {
  const existing = await db.familySetting.findUnique({ where: { id: 1 } });
  if (existing) return existing;
  return db.familySetting.upsert({
    where: { id: 1 },
    create: {
      id: 1,
      requireApproval: true,
      inviteLifetimeDays: 3,
      familyTitle: "Fam Lineage & Union",
      stewardContact: process.env.FAMILY_STEWARD_CONTACT || "+250 790 741 424 · shaniamutesi01@gmail.com",
    },
    update: {},
  });
}

export async function ensureKinshipTerms(): Promise<KinshipTermRow[]> {
  const count = await db.kinshipTerm.count();
  if (count === 0) {
    await db.kinshipTerm.createMany({
      data: DEFAULT_KINSHIP_TERMS,
      skipDuplicates: true,
    });
  }
  return db.kinshipTerm.findMany({ orderBy: { key: "asc" } });
}

export async function loadActiveGraph() {
  const [members, relationships] = await Promise.all([
    db.familyMember.findMany({
      where: { deletedAt: null, mergedIntoId: null },
      select: {
        id: true,
        fullName: true,
        sex: true,
        branchId: true,
        birthYear: true,
        birthMonth: true,
        birthDay: true,
        birthQualifier: true,
        deathYear: true,
        deathMonth: true,
        deathDay: true,
        deathQualifier: true,
        isDeceased: true,
        originPlace: true,
        currentPlace: true,
        placeVisibility: true,
        childConsentBy: true,
        branch: { select: { id: true, name: true } },
        media: {
          where: { isPortrait: true, deletedAt: null },
          select: { id: true },
          take: 1,
        },
      },
    }),
    db.relationship.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        type: true,
        fromMemberId: true,
        toMemberId: true,
        parentKind: true,
        unionKind: true,
        startYear: true,
        startMonth: true,
        startDay: true,
        endYear: true,
        endReason: true,
      },
    }),
  ]);

  const gen = computeGenerations(members, relationships);
  return { members, relationships, ...gen };
}

/**
 * Checks whether adding parentId -> childId creates a cycle inside a DB transaction
 * using the recursive CTE from the master plan.
 */
export async function checkParentCycleInTx(
  tx: Parameters<Parameters<typeof db.$transaction>[0]>[0],
  parentId: string,
  childId: string
): Promise<boolean> {
  if (parentId === childId) return true;
  const rows = await tx.$queryRaw<Array<{ found: number }>>`
    WITH RECURSIVE line AS (
      SELECT ${childId}::text AS id
      UNION
      SELECT r."toMemberId" FROM "Relationship" r
      JOIN line ON r."fromMemberId" = line.id
      WHERE r.type = 'PARENT_CHILD' AND r."deletedAt" IS NULL
    )
    SELECT 1 AS found FROM line WHERE id = ${parentId}
    LIMIT 1
  `;
  return rows.length > 0;
}

export function normalizeSpouseOrder(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

export function detectDuplicates(
  members: Array<{
    id: string;
    fullName: string;
    birthYear: number | null;
    branchId: string;
    names: Array<{ value: string }>;
  }>,
  relationships: Array<{ type: string; fromMemberId: string; toMemberId: string }>
) {
  const neighbors = new Map<string, Set<string>>();
  for (const r of relationships) {
    if (!neighbors.has(r.fromMemberId)) neighbors.set(r.fromMemberId, new Set());
    if (!neighbors.has(r.toMemberId)) neighbors.set(r.toMemberId, new Set());
    neighbors.get(r.fromMemberId)!.add(r.toMemberId);
    neighbors.get(r.toMemberId)!.add(r.fromMemberId);
  }

  const norm = (s: string) =>
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9\s]/g, "")
      .trim();

  const pairs: Array<{
    a: { id: string; fullName: string; birthYear: number | null };
    b: { id: string; fullName: string; birthYear: number | null };
    reason: string;
    score: number;
  }> = [];

  for (let i = 0; i < members.length; i++) {
    for (let j = i + 1; j < members.length; j++) {
      const m1 = members[i];
      const m2 = members[j];
      const n1 = new Set([norm(m1.fullName), ...m1.names.map((x) => norm(x.value))]);
      const n2 = new Set([norm(m2.fullName), ...m2.names.map((x) => norm(x.value))]);
      let nameMatch = false;
      for (const s of n1) {
        if (s.length >= 2 && n2.has(s)) {
          nameMatch = true;
          break;
        }
      }
      if (!nameMatch) {
        // Check token overlap (e.g. shared Kinyarwanda name token)
        const t1 = norm(m1.fullName).split(/\s+/).filter((w) => w.length >= 3);
        const t2 = new Set(norm(m2.fullName).split(/\s+/).filter((w) => w.length >= 3));
        const shared = t1.filter((w) => t2.has(w));
        if (shared.length === 0) continue;
        nameMatch = shared.length >= 1;
      }

      const yearClose =
        m1.birthYear && m2.birthYear
          ? Math.abs(m1.birthYear - m2.birthYear) <= 5
          : false;

      let sharedRelative = false;
      const nb1 = neighbors.get(m1.id) || new Set();
      const nb2 = neighbors.get(m2.id) || new Set();
      for (const id of nb1) {
        if (nb2.has(id)) {
          sharedRelative = true;
          break;
        }
      }

      const exactName = norm(m1.fullName) === norm(m2.fullName);
      let score = 0;
      const reasons: string[] = [];
      if (exactName) {
        score += 3;
        reasons.push("Exact name match");
      } else if (nameMatch) {
        score += 1;
        reasons.push("Similar name");
      }
      if (yearClose) {
        score += 2;
        reasons.push("Birth years within 5 years");
      }
      if (sharedRelative) {
        score += 2;
        reasons.push("Shares a recorded relative");
      }

      if (score >= 3) {
        pairs.push({
          a: { id: m1.id, fullName: m1.fullName, birthYear: m1.birthYear },
          b: { id: m2.id, fullName: m2.fullName, birthYear: m2.birthYear },
          reason: reasons.join(" · "),
          score,
        });
      }
    }
  }

  return pairs.sort((x, y) => y.score - x.score);
}
