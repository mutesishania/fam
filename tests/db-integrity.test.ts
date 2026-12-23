import { describe, expect, it } from "vitest";
import { canSeeVisibility, redactMemberForUser } from "../src/lib/dal";
import { isUnderSixteen, formatPartialDate } from "../src/lib/dates";
import { detectDuplicates, normalizeSpouseOrder } from "../src/lib/lineage";

describe("privacy, visibility, and stewardship safeguards", () => {
  it("enforces visibility tiers for family, editors, and stewards", () => {
    expect(canSeeVisibility("FAMILY", "VIEWER")).toBe(true);
    expect(canSeeVisibility("EDITORS", "VIEWER")).toBe(false);
    expect(canSeeVisibility("EDITORS", "EDITOR")).toBe(true);
    expect(canSeeVisibility("STEWARDS", "EDITOR")).toBe(false);
    expect(canSeeVisibility("STEWARDS", "ADMIN")).toBe(true);
  });

  it("redacts hidden bio, places, and unconsented child details for viewers", () => {
    const nowYear = new Date().getFullYear();
    const child = {
      bio: "Private story",
      bioVisibility: "STEWARDS" as const,
      originPlace: "Kigali",
      currentPlace: "Huye",
      placeVisibility: "EDITORS" as const,
      birthYear: nowYear - 10,
      birthMonth: 5,
      birthDay: 14,
      isDeceased: false,
      childConsentBy: null,
    };

    const forViewer = redactMemberForUser(child, "VIEWER");
    expect(forViewer.bio).toBeNull();
    expect(forViewer.originPlace).toBeNull();
    expect(forViewer.birthMonth).toBeNull();
    expect(forViewer.birthDay).toBeNull();
    expect(forViewer.hideChildPhoto).toBe(true);
    expect(forViewer.hideExactBirth).toBe(true);

    const forAdmin = redactMemberForUser(child, "ADMIN");
    expect(forAdmin.bio).toBe("Private story");
    expect(forAdmin.originPlace).toBe("Kigali");
    expect(forAdmin.birthMonth).toBe(5);
    expect(forAdmin.hideChildPhoto).toBe(false);
  });

  it("shows child photo and exact birth when guardian consent is recorded", () => {
    const nowYear = new Date().getFullYear();
    const child = {
      bio: "Family note",
      bioVisibility: "FAMILY" as const,
      originPlace: "Kigali",
      currentPlace: null,
      placeVisibility: "FAMILY" as const,
      birthYear: nowYear - 8,
      birthMonth: 3,
      birthDay: 2,
      isDeceased: false,
      childConsentBy: "Mother",
    };
    const forViewer = redactMemberForUser(child, "VIEWER");
    expect(forViewer.hideChildPhoto).toBe(false);
    expect(forViewer.birthMonth).toBe(3);
  });

  it("orders spouse pairs deterministically and formats uncertain dates", () => {
    expect(normalizeSpouseOrder("member_b", "member_a")).toEqual(["member_a", "member_b"]);
    expect(isUnderSixteen(new Date().getFullYear() - 5, false)).toBe(true);
    expect(isUnderSixteen(new Date().getFullYear() - 5, true)).toBe(false);
    expect(formatPartialDate({ year: 1930, qualifier: "ABOUT" }, "en")).toBe("about 1930");
    expect(formatPartialDate({ year: 1930, qualifier: "ABOUT" }, "rw")).toBe("hafi 1930");
  });

  it("spots possible duplicate records by name, year, and shared relative", () => {
    const dupes = detectDuplicates(
      [
        { id: "1", fullName: "Jean Bosco Mugisha", birthYear: 1962, branchId: "b1", names: [] },
        { id: "2", fullName: "Jean Bosco Mugisha", birthYear: 1963, branchId: "b1", names: [] },
        { id: "3", fullName: "Claudine Uwimana", birthYear: 1985, branchId: "b1", names: [] },
      ],
      [{ type: "PARENT_CHILD", fromMemberId: "1", toMemberId: "3" }]
    );
    expect(dupes.length).toBe(1);
    expect(dupes[0].a.id).toBe("1");
    expect(dupes[0].b.id).toBe("2");
  });
});
