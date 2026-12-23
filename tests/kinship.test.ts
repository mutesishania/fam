import { describe, expect, it } from "vitest";
import {
  computeGenerations,
  findRelationship,
  getDirectLine,
  wouldCreateCycle,
  type LineageMemberNode,
  type LineageRelEdge,
} from "../src/lib/kinship";
import { exportToGedcom7, parseGedcom } from "../src/lib/gedcom";

const sampleMembers: LineageMemberNode[] = [
  { id: "g1m", fullName: "Ancestor One", sex: "MALE", birthYear: 1920, branchId: "b1" },
  { id: "g1f", fullName: "Ancestor Two", sex: "FEMALE", birthYear: 1925, branchId: "b1" },
  { id: "g2a", fullName: "Father A", sex: "MALE", birthYear: 1950, branchId: "b1" },
  { id: "g2b", fullName: "Aunt B", sex: "FEMALE", birthYear: 1953, branchId: "b1" },
  { id: "g2c", fullName: "Uncle C", sex: "MALE", birthYear: 1955, branchId: "b1" },
  { id: "g2spouse", fullName: "Mother Spouse", sex: "FEMALE", birthYear: 1954, branchId: "b2" },
  { id: "g2second", fullName: "Second Partner", sex: "FEMALE", birthYear: 1960, branchId: "b3" },
  { id: "g3a", fullName: "Child A", sex: "MALE", birthYear: 1980, branchId: "b1" },
  { id: "g3a_half", fullName: "Half Sister", sex: "FEMALE", birthYear: 1988, branchId: "b1" },
  { id: "g3b", fullName: "Cross Cousin", sex: "FEMALE", birthYear: 1982, branchId: "b1" },
  { id: "g3c", fullName: "Parallel Cousin", sex: "MALE", birthYear: 1984, branchId: "b1" },
  { id: "g3adopt", fullName: "Adopted Child", sex: "FEMALE", birthYear: 1990, branchId: "b1" },
];

const sampleRels: LineageRelEdge[] = [
  { id: "s1", type: "SPOUSE", fromMemberId: "g1f", toMemberId: "g1m" },
  { id: "p1", type: "PARENT_CHILD", fromMemberId: "g1m", toMemberId: "g2a", parentKind: "BIOLOGICAL" },
  { id: "p2", type: "PARENT_CHILD", fromMemberId: "g1f", toMemberId: "g2a", parentKind: "BIOLOGICAL" },
  { id: "p3", type: "PARENT_CHILD", fromMemberId: "g1m", toMemberId: "g2b", parentKind: "BIOLOGICAL" },
  { id: "p4", type: "PARENT_CHILD", fromMemberId: "g1f", toMemberId: "g2b", parentKind: "BIOLOGICAL" },
  { id: "p5", type: "PARENT_CHILD", fromMemberId: "g1m", toMemberId: "g2c", parentKind: "BIOLOGICAL" },
  { id: "p6", type: "PARENT_CHILD", fromMemberId: "g1f", toMemberId: "g2c", parentKind: "BIOLOGICAL" },
  { id: "s2", type: "SPOUSE", fromMemberId: "g2a", toMemberId: "g2spouse" },
  { id: "s3", type: "SPOUSE", fromMemberId: "g2a", toMemberId: "g2second" },
  { id: "p7", type: "PARENT_CHILD", fromMemberId: "g2a", toMemberId: "g3a", parentKind: "BIOLOGICAL" },
  { id: "p8", type: "PARENT_CHILD", fromMemberId: "g2spouse", toMemberId: "g3a", parentKind: "BIOLOGICAL" },
  { id: "p9", type: "PARENT_CHILD", fromMemberId: "g2a", toMemberId: "g3a_half", parentKind: "BIOLOGICAL" },
  { id: "p10", type: "PARENT_CHILD", fromMemberId: "g2second", toMemberId: "g3a_half", parentKind: "BIOLOGICAL" },
  { id: "p11", type: "PARENT_CHILD", fromMemberId: "g2b", toMemberId: "g3b", parentKind: "BIOLOGICAL" },
  { id: "p12", type: "PARENT_CHILD", fromMemberId: "g2c", toMemberId: "g3c", parentKind: "BIOLOGICAL" },
  { id: "p13", type: "PARENT_CHILD", fromMemberId: "g2a", toMemberId: "g3adopt", parentKind: "ADOPTIVE" },
];

describe("lineage & kinship", () => {
  it("computes generations dynamically and keeps partners aligned", () => {
    const res = computeGenerations(sampleMembers, sampleRels);
    expect(res.generationByMember.get("g1m")).toBe(1);
    expect(res.generationByMember.get("g1f")).toBe(1);
    expect(res.generationByMember.get("g2a")).toBe(2);
    expect(res.generationByMember.get("g2spouse")).toBe(2);
    expect(res.generationByMember.get("g3a")).toBe(3);
    expect(res.maxGeneration).toBe(3);
    expect(res.roots.has("g1m")).toBe(true);
    expect(res.leaves.has("g3a")).toBe(true);
  });

  it("refuses cycles in parent-child links", () => {
    expect(wouldCreateCycle("g3a", "g1m", sampleRels)).toBe(true);
    expect(wouldCreateCycle("g1m", "g1m", sampleRels)).toBe(true);
    expect(wouldCreateCycle("g1m", "g3a", sampleRels)).toBe(false);
  });

  it("identifies half siblings, adoptive parents, paternal aunt, and Kinyarwanda terms", () => {
    const half = findRelationship("g3a", "g3a_half", sampleMembers, sampleRels);
    expect(half.english).toBe("Half sister");

    const adopt = findRelationship("g3adopt", "g2a", sampleMembers, sampleRels);
    expect(adopt.english).toContain("Father");
    expect(adopt.english).toContain("adoptive");
    expect(adopt.kinyarwanda).toBe("data");

    const auntMine = findRelationship("g3a", "g2b", sampleMembers, sampleRels, undefined, "mine");
    expect(auntMine.english).toBe("Paternal aunt");
    expect(auntMine.kinyarwanda).toBe("masenge");

    const auntTheirs = findRelationship("g3a", "g2b", sampleMembers, sampleRels, undefined, "theirs");
    expect(auntTheirs.kinyarwanda).toBe("nyirasenge");

    const crossCousin = findRelationship("g3a", "g3b", sampleMembers, sampleRels);
    expect(crossCousin.english).toBe("1st cousin");
    expect(crossCousin.kinyarwanda).toBe("mubyara wanjye");

    const parallelCousin = findRelationship("g3a", "g3c", sampleMembers, sampleRels);
    expect(parallelCousin.english).toBe("1st cousin");
    expect(parallelCousin.kinyarwanda).toContain("umuvandimwe");
  });

  it("finds connections across marriage", () => {
    const res = findRelationship("g2spouse", "g2b", sampleMembers, sampleRels);
    expect(res.connected).toBe(true);
    expect(res.viaMarriage).toBe(true);
  });

  it("highlights direct ancestor and descendant line", () => {
    const line = getDirectLine("g2a", sampleRels);
    expect(line.ancestors.has("g1m")).toBe(true);
    expect(line.descendants.has("g3a")).toBe(true);
    expect(line.ancestors.has("g2b")).toBe(false);
  });

  it("round-trips GEDCOM 7.0 export and parse", () => {
    const ged = exportToGedcom7(
      sampleMembers.map((m) => ({
        ...m,
        birthMonth: null,
        birthDay: null,
        birthQualifier: "ABOUT",
        deathYear: null,
        deathMonth: null,
        deathDay: null,
        deathQualifier: "UNKNOWN",
        isDeceased: false,
        originPlace: "Kigali",
        bio: "Test story line",
        branchName: "Test Branch",
        names: [],
      })),
      sampleRels.map((r) => ({ ...r, startYear: null }))
    );
    expect(ged).toContain("2 VERS 7.0");
    const parsed = parseGedcom(ged);
    expect(parsed.individuals.length).toBe(sampleMembers.length);
    expect(parsed.families.length).toBeGreaterThan(0);
  });
});
