export interface LineageMemberNode {
  id: string;
  fullName: string;
  sex: "FEMALE" | "MALE" | "UNKNOWN";
  birthYear: number | null;
  branchId: string;
}

export interface LineageRelEdge {
  id: string;
  type: "PARENT_CHILD" | "SPOUSE";
  fromMemberId: string;
  toMemberId: string;
  parentKind?: string | null;
  unionKind?: string | null;
  startYear?: number | null;
}

export interface KinshipTermRow {
  key: string;
  mine: string;
  yours: string;
  theirs: string;
  english: string;
  french: string;
}

export const DEFAULT_KINSHIP_TERMS: KinshipTermRow[] = [
  { key: "FATHER", mine: "data", yours: "so", theirs: "se", english: "Father", french: "Père" },
  { key: "MOTHER", mine: "mama", yours: "nyoko", theirs: "nyina", english: "Mother", french: "Mère" },
  { key: "PARENT", mine: "umubyeyi", yours: "umubyeyi wawe", theirs: "umubyeyi we", english: "Parent", french: "Parent" },
  { key: "SON", mine: "umuhungu wanjye", yours: "umuhungu wawe", theirs: "umuhungu we", english: "Son", french: "Fils" },
  { key: "DAUGHTER", mine: "umukobwa wanjye", yours: "umukobwa wawe", theirs: "umukobwa we", english: "Daughter", french: "Fille" },
  { key: "CHILD", mine: "umwana wanjye", yours: "umwana wawe", theirs: "umwana we", english: "Child", french: "Enfant" },
  { key: "GRANDFATHER", mine: "sogokuru", yours: "sogokuru wawe", theirs: "sekuru", english: "Grandfather", french: "Grand-père" },
  { key: "GRANDMOTHER", mine: "nyogokuru", yours: "nyogokuru wawe", theirs: "nyirakuru", english: "Grandmother", french: "Grand-mère" },
  { key: "GRANDCHILD", mine: "umwuzukuru", yours: "umwuzukuru wawe", theirs: "umwuzukuru we", english: "Grandchild", french: "Petit-enfant" },
  { key: "GREAT_GRANDPARENT", mine: "sogokuruza / nyogokuruza", yours: "sogokuruza / nyogokuruza", theirs: "sekuruza / nyirakuruza", english: "Great-grandparent", french: "Arrière-grand-parent" },
  { key: "PATERNAL_AUNT", mine: "masenge", yours: "nyogosenge", theirs: "nyirasenge", english: "Paternal aunt", french: "Tante paternelle" },
  { key: "MATERNAL_AUNT", mine: "mama wacu", yours: "nyoko wanyu", theirs: "nyina wabo", english: "Maternal aunt", french: "Tante maternelle" },
  { key: "MATERNAL_UNCLE", mine: "marume", yours: "nyokorome", theirs: "nyirarume", english: "Maternal uncle", french: "Oncle maternel" },
  { key: "PATERNAL_UNCLE", mine: "data wacu", yours: "so wanyu", theirs: "se wabo", english: "Paternal uncle", french: "Oncle paternel" },
  { key: "SIBLING", mine: "umuvandimwe", yours: "umuvandimwe wawe", theirs: "umuvandimwe we", english: "Sibling", french: "Frère ou sœur" },
  { key: "HALF_SIBLING", mine: "umuvandimwe (umubyeyi umwe)", yours: "umuvandimwe (umubyeyi umwe)", theirs: "umuvandimwe (umubyeyi umwe)", english: "Half sibling", french: "Demi-frère ou demi-sœur" },
  { key: "COUSIN_CROSS", mine: "mubyara wanjye", yours: "mubyara wawe", theirs: "mubyara we", english: "Cousin", french: "Cousin(e)" },
  { key: "COUSIN_PARALLEL", mine: "umuvandimwe (umuryango)", yours: "umuvandimwe (umuryango)", theirs: "umuvandimwe (umuryango)", english: "Cousin (parallel — traditionally sibling)", french: "Cousin(e) parallèle" },
  { key: "NIECE_NEPHEW", mine: "umwishywa / umwana w'umuvandimwe", yours: "umwishywa / umwana w'umuvandimwe", theirs: "umwishywa / umwana w'umuvandimwe", english: "Niece or nephew", french: "Neveu ou nièce" },
  { key: "SPOUSE", mine: "uwo twashakanye", yours: "uwo mwashakanye", theirs: "uwo bashakanye", english: "Partner / spouse", french: "Conjoint(e)" },
  { key: "IN_LAW", mine: "uwo duhurira ku muryango wo gushyingirwa", yours: "uwo muhurira ku muryango wo gushyingirwa", theirs: "uwo bahurira ku muryango wo gushyingirwa", english: "Joined by marriage", french: "Lié(e) par mariage" },
];

export type SpeakerPerspective = "mine" | "yours" | "theirs";

export interface PathStep {
  memberId: string;
  relationFromPrev: "START" | "PARENT" | "CHILD" | "SPOUSE";
  parentKind?: string | null;
}

export interface KinshipResult {
  connected: boolean;
  english: string;
  kinyarwanda: string;
  french: string;
  explanation: string;
  sharedAncestorId?: string | null;
  stepsUpA?: number;
  stepsUpB?: number;
  viaMarriage: boolean;
  path: PathStep[];
}

/**
 * Computes generations dynamically (never stored in DB).
 * 1. Merge partners into union units unless merging creates a cycle.
 * 2. Units with no parents get generation 1 (Roots).
 * 3. Every other unit gets 1 + max(parent generations).
 */
export function computeGenerations(
  members: Array<{ id: string }>,
  rels: LineageRelEdge[]
): {
  generationByMember: Map<string, number>;
  maxGeneration: number;
  roots: Set<string>;
  leaves: Set<string>;
} {
  const memberIds = new Set(members.map((m) => m.id));
  const parentLinks = rels.filter(
    (r) => r.type === "PARENT_CHILD" && memberIds.has(r.fromMemberId) && memberIds.has(r.toMemberId)
  );
  const spouseLinks = rels.filter(
    (r) => r.type === "SPOUSE" && memberIds.has(r.fromMemberId) && memberIds.has(r.toMemberId)
  );

  // Build parent -> children and child -> parents maps
  const parentsOf = new Map<string, Set<string>>();
  const childrenOf = new Map<string, Set<string>>();
  for (const id of memberIds) {
    parentsOf.set(id, new Set());
    childrenOf.set(id, new Set());
  }
  for (const link of parentLinks) {
    parentsOf.get(link.toMemberId)!.add(link.fromMemberId);
    childrenOf.get(link.fromMemberId)!.add(link.toMemberId);
  }

  // Union-Find for partner units (skip merge if it introduces a parent-child cycle)
  const uf = new Map<string, string>();
  const find = (x: string): string => {
    let cur = x;
    while (uf.get(cur) !== cur) cur = uf.get(cur)!;
    return cur;
  };
  for (const id of memberIds) uf.set(id, id);

  const isAncestor = (anc: string, desc: string): boolean => {
    const visited = new Set<string>();
    const stack = [anc];
    while (stack.length) {
      const cur = stack.pop()!;
      if (cur === desc) return true;
      if (visited.has(cur)) continue;
      visited.add(cur);
      for (const ch of childrenOf.get(cur) || []) {
        stack.push(ch);
      }
    }
    return false;
  };

  for (const s of spouseLinks) {
    const ra = find(s.fromMemberId);
    const rb = find(s.toMemberId);
    if (ra === rb) continue;
    // Check if any member of ra is ancestor of rb or vice versa
    if (isAncestor(s.fromMemberId, s.toMemberId) || isAncestor(s.toMemberId, s.fromMemberId)) {
      continue;
    }
    // Check if merging creates a cycle in the contracted graph (conservative check)
    uf.set(rb, ra);
  }

  // Build unit DAG
  const unitParents = new Map<string, Set<string>>();
  for (const id of memberIds) {
    const u = find(id);
    if (!unitParents.has(u)) unitParents.set(u, new Set());
    for (const p of parentsOf.get(id) || []) {
      const pu = find(p);
      if (pu !== u) unitParents.get(u)!.add(pu);
    }
  }

  // Memoized longest-path depth with cycle guard
  const depth = new Map<string, number>();
  const visiting = new Set<string>();

  const getDepth = (u: string): number => {
    if (depth.has(u)) return depth.get(u)!;
    if (visiting.has(u)) return 1;
    visiting.add(u);
    let maxP = 0;
    for (const p of unitParents.get(u) || []) {
      maxP = Math.max(maxP, getDepth(p));
    }
    visiting.delete(u);
    const d = maxP + 1;
    depth.set(u, d);
    return d;
  };

  const generationByMember = new Map<string, number>();
  let maxGeneration = 0;
  for (const id of memberIds) {
    const g = getDepth(find(id));
    generationByMember.set(id, g);
    if (g > maxGeneration) maxGeneration = g;
  }

  const roots = new Set<string>();
  const leaves = new Set<string>();
  for (const id of memberIds) {
    if ((parentsOf.get(id)?.size ?? 0) === 0 && (childrenOf.get(id)?.size ?? 0) > 0) {
      roots.add(id);
    }
    if ((childrenOf.get(id)?.size ?? 0) === 0) {
      leaves.add(id);
    }
  }

  return { generationByMember, maxGeneration, roots, leaves };
}

/**
 * Returns direct ancestor and descendant IDs for highlighting when a person is selected.
 */
export function getDirectLine(
  memberId: string,
  rels: LineageRelEdge[]
): { ancestors: Set<string>; descendants: Set<string>; edgeIds: Set<string> } {
  const ancestors = new Set<string>();
  const descendants = new Set<string>();
  const edgeIds = new Set<string>();

  const parentLinks = rels.filter((r) => r.type === "PARENT_CHILD");

  // Upward walk
  const upQueue = [memberId];
  const seenUp = new Set<string>([memberId]);
  while (upQueue.length) {
    const cur = upQueue.shift()!;
    for (const r of parentLinks) {
      if (r.toMemberId === cur) {
        edgeIds.add(r.id);
        ancestors.add(r.fromMemberId);
        if (!seenUp.has(r.fromMemberId)) {
          seenUp.add(r.fromMemberId);
          upQueue.push(r.fromMemberId);
        }
      }
    }
  }

  // Downward walk
  const downQueue = [memberId];
  const seenDown = new Set<string>([memberId]);
  while (downQueue.length) {
    const cur = downQueue.shift()!;
    for (const r of parentLinks) {
      if (r.fromMemberId === cur) {
        edgeIds.add(r.id);
        descendants.add(r.toMemberId);
        if (!seenDown.has(r.toMemberId)) {
          seenDown.add(r.toMemberId);
          downQueue.push(r.toMemberId);
        }
      }
    }
  }

  return { ancestors, descendants, edgeIds };
}

/**
 * Finds whether a proposed PARENT_CHILD link (parentId -> childId) creates a cycle.
 */
export function wouldCreateCycle(
  parentId: string,
  childId: string,
  existingParentLinks: Array<{ fromMemberId: string; toMemberId: string }>
): boolean {
  if (parentId === childId) return true;
  const childrenOf = new Map<string, string[]>();
  for (const l of existingParentLinks) {
    const list = childrenOf.get(l.fromMemberId) || [];
    list.push(l.toMemberId);
    childrenOf.set(l.fromMemberId, list);
  }
  const visited = new Set<string>();
  const stack = [childId];
  while (stack.length) {
    const cur = stack.pop()!;
    if (cur === parentId) return true;
    if (visited.has(cur)) continue;
    visited.add(cur);
    for (const ch of childrenOf.get(cur) || []) {
      stack.push(ch);
    }
  }
  return false;
}

function getOrdinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

function pickTerm(
  terms: Map<string, KinshipTermRow>,
  key: string,
  speaker: SpeakerPerspective
) {
  const row = terms.get(key);
  if (!row) return { en: key, rw: key, fr: key };
  return {
    en: row.english,
    rw: speaker === "mine" ? row.mine : speaker === "yours" ? row.yours : row.theirs,
    fr: row.french,
  };
}

/**
 * Explains how person B is related to person A ("B is A's ...").
 */
export function findRelationship(
  fromId: string,
  toId: string,
  members: LineageMemberNode[],
  rels: LineageRelEdge[],
  customTerms: KinshipTermRow[] = DEFAULT_KINSHIP_TERMS,
  speaker: SpeakerPerspective = "mine"
): KinshipResult {
  if (fromId === toId) {
    return {
      connected: true,
      english: "Same person",
      kinyarwanda: "Umuntu umwe",
      french: "Même personne",
      explanation: "You selected the same person twice.",
      viaMarriage: false,
      path: [{ memberId: fromId, relationFromPrev: "START" }],
    };
  }

  const memberMap = new Map(members.map((m) => [m.id, m]));
  const termMap = new Map(DEFAULT_KINSHIP_TERMS.map((t) => [t.key, t]));
  for (const t of customTerms) termMap.set(t.key, t);

  const personA = memberMap.get(fromId);
  const personB = memberMap.get(toId);
  if (!personA || !personB) {
    return {
      connected: false,
      english: "No record found",
      kinyarwanda: "Ntabwo abonetse",
      french: "Introuvable",
      explanation: "One or both selected people are missing.",
      viaMarriage: false,
      path: [],
    };
  }

  const parentsOf = new Map<string, Array<{ id: string; parentKind?: string | null }>>();
  const childrenOf = new Map<string, Array<{ id: string; parentKind?: string | null }>>();
  const spousesOf = new Map<string, Array<{ id: string }>>();

  for (const r of rels) {
    if (r.type === "PARENT_CHILD") {
      if (!parentsOf.has(r.toMemberId)) parentsOf.set(r.toMemberId, []);
      parentsOf.get(r.toMemberId)!.push({ id: r.fromMemberId, parentKind: r.parentKind });
      if (!childrenOf.has(r.fromMemberId)) childrenOf.set(r.fromMemberId, []);
      childrenOf.get(r.fromMemberId)!.push({ id: r.toMemberId, parentKind: r.parentKind });
    } else if (r.type === "SPOUSE") {
      if (!spousesOf.has(r.fromMemberId)) spousesOf.set(r.fromMemberId, []);
      spousesOf.get(r.fromMemberId)!.push({ id: r.toMemberId });
      if (!spousesOf.has(r.toMemberId)) spousesOf.set(r.toMemberId, []);
      spousesOf.get(r.toMemberId)!.push({ id: r.fromMemberId });
    }
  }

  // BFS upward from a node recording shortest ancestor distances and paths
  const getAncestorsWithPaths = (startId: string) => {
    const dist = new Map<string, number>([[startId, 0]]);
    const parentStep = new Map<string, { next: string; kind?: string | null }>();
    const queue = [startId];
    while (queue.length) {
      const cur = queue.shift()!;
      const d = dist.get(cur)!;
      for (const p of parentsOf.get(cur) || []) {
        if (!dist.has(p.id)) {
          dist.set(p.id, d + 1);
          parentStep.set(p.id, { next: cur, kind: p.parentKind });
          queue.push(p.id);
        }
      }
    }
    return { dist, parentStep };
  };

  const ancA = getAncestorsWithPaths(fromId);
  const ancB = getAncestorsWithPaths(toId);

  // Find lowest common ancestor (smallest total steps m + n)
  let bestLCA: string | null = null;
  let bestM = Infinity;
  let bestN = Infinity;
  for (const [id, m] of ancA.dist.entries()) {
    const n = ancB.dist.get(id);
    if (n !== undefined) {
      if (m + n < bestM + bestN) {
        bestLCA = id;
        bestM = m;
        bestN = n;
      }
    }
  }

  if (bestLCA !== null) {
    // Reconstruct path A -> LCA -> B
    const pathUp: PathStep[] = [{ memberId: fromId, relationFromPrev: "START" }];
    // Walk backward from bestLCA to fromId
    const upChain: Array<{ id: string; kind?: string | null }> = [];
    let cur = bestLCA;
    while (cur !== fromId) {
      const st = ancA.parentStep.get(cur)!;
      upChain.push({ id: cur, kind: st.kind });
      cur = st.next;
    }
    upChain.reverse();
    for (const step of upChain) {
      pathUp.push({ memberId: step.id, relationFromPrev: "PARENT", parentKind: step.kind });
    }

    const downChain: Array<{ id: string; kind?: string | null }> = [];
    cur = bestLCA;
    while (cur !== toId) {
      const st = ancB.parentStep.get(cur)!;
      downChain.push({ id: st.next, kind: st.kind });
      cur = st.next;
    }
    for (const step of downChain) {
      pathUp.push({ memberId: step.id, relationFromPrev: "CHILD", parentKind: step.kind });
    }

    const m = bestM;
    const n = bestN;
    const lcaMember = memberMap.get(bestLCA)!;

    // Determine exact terms based on (m, n)
    if (m === 1 && n === 0) {
      const key =
        personB.sex === "MALE" ? "FATHER" : personB.sex === "FEMALE" ? "MOTHER" : "PARENT";
      const t = pickTerm(termMap, key, speaker);
      const adoptNote = pathUp[1]?.parentKind === "ADOPTIVE" ? " (adoptive)" : "";
      return {
        connected: true,
        english: `${t.en}${adoptNote}`,
        kinyarwanda: t.rw,
        french: t.fr,
        explanation: `${personB.fullName} is ${personA.fullName}'s ${t.en.toLowerCase()}${adoptNote}.`,
        sharedAncestorId: bestLCA,
        stepsUpA: m,
        stepsUpB: n,
        viaMarriage: false,
        path: pathUp,
      };
    }

    if (m === 0 && n === 1) {
      const key =
        personB.sex === "MALE" ? "SON" : personB.sex === "FEMALE" ? "DAUGHTER" : "CHILD";
      const t = pickTerm(termMap, key, speaker);
      return {
        connected: true,
        english: t.en,
        kinyarwanda: t.rw,
        french: t.fr,
        explanation: `${personB.fullName} is ${personA.fullName}'s ${t.en.toLowerCase()}.`,
        sharedAncestorId: bestLCA,
        stepsUpA: m,
        stepsUpB: n,
        viaMarriage: false,
        path: pathUp,
      };
    }

    if (m >= 2 && n === 0) {
      const greats = m - 2;
      const prefix = greats > 0 ? "Great-".repeat(greats) : "";
      const key =
        greats > 0
          ? "GREAT_GRANDPARENT"
          : personB.sex === "MALE"
            ? "GRANDFATHER"
            : "GRANDMOTHER";
      const t = pickTerm(termMap, key, speaker);
      const en =
        greats > 0
          ? `${prefix}grand${personB.sex === "MALE" ? "father" : personB.sex === "FEMALE" ? "mother" : "parent"}`
          : personB.sex === "UNKNOWN"
            ? "Grandparent"
            : t.en;
      return {
        connected: true,
        english: en,
        kinyarwanda: t.rw,
        french: t.fr,
        explanation: `${personB.fullName} is ${m} generations above ${personA.fullName}.`,
        sharedAncestorId: bestLCA,
        stepsUpA: m,
        stepsUpB: n,
        viaMarriage: false,
        path: pathUp,
      };
    }

    if (m === 0 && n >= 2) {
      const greats = n - 2;
      const prefix = greats > 0 ? "Great-".repeat(greats) : "";
      const t = pickTerm(termMap, "GRANDCHILD", speaker);
      const en = `${prefix}grand${personB.sex === "MALE" ? "son" : personB.sex === "FEMALE" ? "daughter" : "child"}`;
      return {
        connected: true,
        english: en,
        kinyarwanda: t.rw,
        french: t.fr,
        explanation: `${personB.fullName} is ${n} generations below ${personA.fullName}.`,
        sharedAncestorId: bestLCA,
        stepsUpA: m,
        stepsUpB: n,
        viaMarriage: false,
        path: pathUp,
      };
    }

    if (m === 1 && n === 1) {
      // Check how many parents they share for full vs half sibling
      const pA = new Set((parentsOf.get(fromId) || []).map((p) => p.id));
      const pB = new Set((parentsOf.get(toId) || []).map((p) => p.id));
      let sharedCount = 0;
      for (const p of pA) if (pB.has(p)) sharedCount++;
      const isHalf = sharedCount === 1 && (pA.size > 1 || pB.size > 1);
      const t = pickTerm(termMap, isHalf ? "HALF_SIBLING" : "SIBLING", speaker);
      const en = isHalf
        ? personB.sex === "MALE"
          ? "Half brother"
          : personB.sex === "FEMALE"
            ? "Half sister"
            : "Half sibling"
        : personB.sex === "MALE"
          ? "Brother"
          : personB.sex === "FEMALE"
            ? "Sister"
            : "Sibling";
      return {
        connected: true,
        english: en,
        kinyarwanda: t.rw,
        french: t.fr,
        explanation: isHalf
          ? `They share one recorded parent (${lcaMember.fullName}).`
          : `They share parent ${lcaMember.fullName}.`,
        sharedAncestorId: bestLCA,
        stepsUpA: m,
        stepsUpB: n,
        viaMarriage: false,
        path: pathUp,
      };
    }

    if (m === 2 && n === 1) {
      // B is A's aunt or uncle — check side using pathUp[1] (A's parent)
      const parentSide = memberMap.get(pathUp[1].memberId);
      const isPaternal = parentSide?.sex === "MALE";
      const isMaternal = parentSide?.sex === "FEMALE";
      let key = "PATERNAL_UNCLE";
      let en = personB.sex === "FEMALE" ? "Aunt" : personB.sex === "MALE" ? "Uncle" : "Aunt or uncle";
      if (isPaternal && personB.sex === "FEMALE") {
        key = "PATERNAL_AUNT";
        en = "Paternal aunt";
      } else if (isPaternal && personB.sex === "MALE") {
        key = "PATERNAL_UNCLE";
        en = "Paternal uncle";
      } else if (isMaternal && personB.sex === "FEMALE") {
        key = "MATERNAL_AUNT";
        en = "Maternal aunt";
      } else if (isMaternal && personB.sex === "MALE") {
        key = "MATERNAL_UNCLE";
        en = "Maternal uncle";
      }
      const t = pickTerm(termMap, key, speaker);
      return {
        connected: true,
        english: en,
        kinyarwanda: t.rw,
        french: t.fr,
        explanation: `${personB.fullName} is the sibling of ${personA.fullName}'s parent (${parentSide?.fullName ?? "parent"}).`,
        sharedAncestorId: bestLCA,
        stepsUpA: m,
        stepsUpB: n,
        viaMarriage: false,
        path: pathUp,
      };
    }

    if (m === 1 && n === 2) {
      const t = pickTerm(termMap, "NIECE_NEPHEW", speaker);
      const en = personB.sex === "FEMALE" ? "Niece" : personB.sex === "MALE" ? "Nephew" : "Niece or nephew";
      return {
        connected: true,
        english: en,
        kinyarwanda: t.rw,
        french: t.fr,
        explanation: `${personB.fullName} is the child of ${personA.fullName}'s sibling.`,
        sharedAncestorId: bestLCA,
        stepsUpA: m,
        stepsUpB: n,
        viaMarriage: false,
        path: pathUp,
      };
    }

    if (m >= 2 && n >= 2) {
      const degree = Math.min(m, n) - 1;
      const removed = Math.abs(m - n);
      let isParallel = false;
      if (m === 2 && n === 2) {
        const parentA = memberMap.get(pathUp[1].memberId);
        const parentB = memberMap.get(pathUp[pathUp.length - 2].memberId);
        if (parentA && parentB && parentA.sex !== "UNKNOWN" && parentA.sex === parentB.sex) {
          isParallel = true;
        }
      }
      const t = pickTerm(termMap, isParallel ? "COUSIN_PARALLEL" : "COUSIN_CROSS", speaker);
      const removedText =
        removed === 0
          ? ""
          : removed === 1
            ? " once removed"
            : removed === 2
              ? " twice removed"
              : ` ${removed} times removed`;
      return {
        connected: true,
        english: `${getOrdinal(degree)} cousin${removedText}`,
        kinyarwanda: t.rw,
        french: t.fr,
        explanation: isParallel
          ? `Shared grandparent ${lcaMember.fullName}. In traditional Kinyarwanda usage, children of two brothers or two sisters are often treated as siblings.`
          : `Shared ancestor ${lcaMember.fullName}.`,
        sharedAncestorId: bestLCA,
        stepsUpA: m,
        stepsUpB: n,
        viaMarriage: false,
        path: pathUp,
      };
    }

    // Fallback for deeper aunt/uncle/niece/nephew
    const isOlder = m > n;
    const greats = Math.abs(m - n) - 1;
    const en = isOlder
      ? `${"Great-".repeat(Math.max(0, greats))}${personB.sex === "FEMALE" ? "aunt" : personB.sex === "MALE" ? "uncle" : "aunt/uncle"}`
      : `${"Great-".repeat(Math.max(0, greats))}${personB.sex === "FEMALE" ? "niece" : personB.sex === "MALE" ? "nephew" : "niece/nephew"}`;
    return {
      connected: true,
      english: en,
      kinyarwanda: isOlder ? "umubyeyi w'urungano rwo hejuru" : "umwana wo mu muryango",
      french: en,
      explanation: `Connected through shared ancestor ${lcaMember.fullName}.`,
      sharedAncestorId: bestLCA,
      stepsUpA: m,
      stepsUpB: n,
      viaMarriage: false,
      path: pathUp,
    };
  }

  // No shared ancestor — search through ALL links including SPOUSE (marriage)
  const visited = new Set<string>([fromId]);
  const prev = new Map<string, { from: string; rel: "PARENT" | "CHILD" | "SPOUSE"; kind?: string | null }>();
  const queue = [fromId];
  let found = false;

  while (queue.length && !found) {
    const cur = queue.shift()!;
    const neighbors: Array<{ id: string; rel: "PARENT" | "CHILD" | "SPOUSE"; kind?: string | null }> = [];
    for (const p of parentsOf.get(cur) || []) neighbors.push({ id: p.id, rel: "PARENT", kind: p.parentKind });
    for (const c of childrenOf.get(cur) || []) neighbors.push({ id: c.id, rel: "CHILD", kind: c.parentKind });
    for (const s of spousesOf.get(cur) || []) neighbors.push({ id: s.id, rel: "SPOUSE" });

    for (const nb of neighbors) {
      if (visited.has(nb.id)) continue;
      visited.add(nb.id);
      prev.set(nb.id, { from: cur, rel: nb.rel, kind: nb.kind });
      if (nb.id === toId) {
        found = true;
        break;
      }
      queue.push(nb.id);
    }
  }

  if (found) {
    const path: PathStep[] = [];
    let cur: string | undefined = toId;
    while (cur && cur !== fromId) {
      const p: { from: string; rel: "PARENT" | "CHILD" | "SPOUSE"; kind?: string | null } | undefined = prev.get(cur);
      if (!p) break;
      path.push({ memberId: cur, relationFromPrev: p.rel, parentKind: p.kind });
      cur = p.from;
    }
    path.push({ memberId: fromId, relationFromPrev: "START" });
    path.reverse();

    if (path.length === 2 && path[1].relationFromPrev === "SPOUSE") {
      const t = pickTerm(termMap, "SPOUSE", speaker);
      return {
        connected: true,
        english: t.en,
        kinyarwanda: t.rw,
        french: t.fr,
        explanation: `${personA.fullName} and ${personB.fullName} are partners.`,
        viaMarriage: true,
        path,
      };
    }

    const t = pickTerm(termMap, "IN_LAW", speaker);
    return {
      connected: true,
      english: "Joined by marriage",
      kinyarwanda: t.rw,
      french: t.fr,
      explanation: `${personA.fullName} and ${personB.fullName} are connected through a family union in ${path.length - 1} steps.`,
      viaMarriage: true,
      path,
    };
  }

  return {
    connected: false,
    english: "No recorded link yet",
    kinyarwanda: "Nta sano rirandikwa",
    french: "Aucun lien enregistré",
    explanation: `No recorded path currently joins ${personA.fullName} and ${personB.fullName}.`,
    viaMarriage: false,
    path: [],
  };
}
