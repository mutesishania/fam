export interface GedcomExportMember {
  id: string;
  fullName: string;
  sex: "FEMALE" | "MALE" | "UNKNOWN";
  birthYear: number | null;
  birthMonth: number | null;
  birthDay: number | null;
  birthQualifier: string;
  deathYear: number | null;
  deathMonth: number | null;
  deathDay: number | null;
  deathQualifier: string;
  isDeceased: boolean;
  originPlace: string | null;
  bio: string | null;
  branchName: string;
  names: Array<{ type: string; value: string }>;
}

export interface GedcomExportRel {
  id: string;
  type: "PARENT_CHILD" | "SPOUSE";
  fromMemberId: string;
  toMemberId: string;
  startYear: number | null;
}

const GED_MONTHS = ["", "JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

function formatGedDate(
  year: number | null,
  month: number | null,
  day: number | null,
  qualifier: string
): string {
  if (!year) return "";
  const prefix =
    qualifier === "ABOUT"
      ? "ABT "
      : qualifier === "BEFORE"
        ? "BEF "
        : qualifier === "AFTER"
          ? "AFT "
          : "";
  if (month && month >= 1 && month <= 12) {
    if (day && day >= 1 && day <= 31) {
      return `${prefix}${day} ${GED_MONTHS[month]} ${year}`;
    }
    return `${prefix}${GED_MONTHS[month]} ${year}`;
  }
  return `${prefix}${year}`;
}

export function exportToGedcom7(
  members: GedcomExportMember[],
  relationships: GedcomExportRel[],
  familyTitle = "Family Lineage & Union"
): string {
  const lines: string[] = [];
  const clean = (s: string) => s.replace(/\r?\n/g, " ").trim();

  lines.push("0 HEAD");
  lines.push("1 GEDC");
  lines.push("2 VERS 7.0");
  lines.push("1 SOUR FamilyLineageUnion");
  lines.push(`2 NAME ${clean(familyTitle)}`);
  lines.push(`1 DATE ${new Date().getDate()} ${GED_MONTHS[new Date().getMonth() + 1]} ${new Date().getFullYear()}`);

  const indiId = new Map<string, string>();
  members.forEach((m, idx) => indiId.set(m.id, `@I${idx + 1}@`));

  // Group families by partner pair or parent set
  interface FamGroup {
    id: string;
    partners: string[];
    children: string[];
    startYear: number | null;
  }
  const famGroups: FamGroup[] = [];
  const pairToFam = new Map<string, FamGroup>();

  for (const r of relationships) {
    if (r.type === "SPOUSE" && indiId.has(r.fromMemberId) && indiId.has(r.toMemberId)) {
      const key = `${r.fromMemberId}|${r.toMemberId}`;
      if (!pairToFam.has(key)) {
        const fg: FamGroup = {
          id: `@F${famGroups.length + 1}@`,
          partners: [r.fromMemberId, r.toMemberId],
          children: [],
          startYear: r.startYear,
        };
        pairToFam.set(key, fg);
        famGroups.push(fg);
      }
    }
  }

  // Attach children to matching parent pair or single-parent family
  const parentsOfChild = new Map<string, string[]>();
  for (const r of relationships) {
    if (r.type === "PARENT_CHILD" && indiId.has(r.fromMemberId) && indiId.has(r.toMemberId)) {
      const arr = parentsOfChild.get(r.toMemberId) || [];
      arr.push(r.fromMemberId);
      parentsOfChild.set(r.toMemberId, arr);
    }
  }

  for (const [childId, pIds] of parentsOfChild.entries()) {
    const sorted = [...new Set(pIds)].sort();
    let placed = false;
    if (sorted.length >= 2) {
      for (let i = 0; i < sorted.length; i++) {
        for (let j = i + 1; j < sorted.length; j++) {
          const fg = pairToFam.get(`${sorted[i]}|${sorted[j]}`);
          if (fg) {
            if (!fg.children.includes(childId)) fg.children.push(childId);
            placed = true;
            break;
          }
        }
        if (placed) break;
      }
    }
    if (!placed) {
      const key = sorted.join("|");
      let fg = pairToFam.get(key);
      if (!fg) {
        fg = {
          id: `@F${famGroups.length + 1}@`,
          partners: sorted,
          children: [],
          startYear: null,
        };
        pairToFam.set(key, fg);
        famGroups.push(fg);
      }
      if (!fg.children.includes(childId)) fg.children.push(childId);
    }
  }

  const famcOf = new Map<string, string[]>();
  const famsOf = new Map<string, string[]>();
  for (const fg of famGroups) {
    for (const p of fg.partners) {
      const list = famsOf.get(p) || [];
      list.push(fg.id);
      famsOf.set(p, list);
    }
    for (const c of fg.children) {
      const list = famcOf.get(c) || [];
      list.push(fg.id);
      famcOf.set(c, list);
    }
  }

  for (const m of members) {
    const gid = indiId.get(m.id)!;
    lines.push(`0 ${gid} INDI`);
    lines.push(`1 NAME ${clean(m.fullName)}`);
    for (const alt of m.names) {
      if (alt.value.trim()) {
        lines.push(`1 NAME ${clean(alt.value)}`);
        lines.push(`2 TYPE ${alt.type === "MAIDEN" ? "MAIDEN" : alt.type === "NICKNAME" ? "AKA" : "OTHER"}`);
      }
    }
    lines.push(`1 SEX ${m.sex === "MALE" ? "M" : m.sex === "FEMALE" ? "F" : "U"}`);
    const bDate = formatGedDate(m.birthYear, m.birthMonth, m.birthDay, m.birthQualifier);
    if (bDate || m.originPlace) {
      lines.push("1 BIRT");
      if (bDate) lines.push(`2 DATE ${bDate}`);
      if (m.originPlace) lines.push(`2 PLAC ${clean(m.originPlace)}`);
    }
    if (m.isDeceased) {
      lines.push("1 DEAT Y");
      const dDate = formatGedDate(m.deathYear, m.deathMonth, m.deathDay, m.deathQualifier);
      if (dDate) lines.push(`2 DATE ${dDate}`);
    }
    lines.push(`1 NOTE Branch: ${clean(m.branchName)}`);
    if (m.bio) {
      const chunks = m.bio.split(/\r?\n/);
      chunks.forEach((line, idx) => {
        if (idx === 0) lines.push(`1 NOTE ${line}`);
        else lines.push(`2 CONT ${line}`);
      });
    }
    for (const fid of famcOf.get(m.id) || []) lines.push(`1 FAMC ${fid}`);
    for (const fid of famsOf.get(m.id) || []) lines.push(`1 FAMS ${fid}`);
  }

  const memberSex = new Map(members.map((m) => [m.id, m.sex]));
  for (const fg of famGroups) {
    lines.push(`0 ${fg.id} FAM`);
    for (const p of fg.partners) {
      const sex = memberSex.get(p);
      lines.push(`1 ${sex === "FEMALE" ? "WIFE" : "HUSB"} ${indiId.get(p)!}`);
    }
    for (const c of fg.children) {
      lines.push(`1 CHIL ${indiId.get(c)!}`);
    }
    if (fg.startYear) {
      lines.push("1 MARR");
      lines.push(`2 DATE ${fg.startYear}`);
    }
  }

  lines.push("0 TRLR");
  return lines.join("\n") + "\n";
}

export interface ParsedGedcom {
  individuals: Array<{
    xref: string;
    fullName: string;
    altNames: string[];
    sex: "FEMALE" | "MALE" | "UNKNOWN";
    birthYear: number | null;
    birthMonth: number | null;
    birthDay: number | null;
    birthQualifier: "EXACT" | "ABOUT" | "BEFORE" | "AFTER" | "UNKNOWN";
    deathYear: number | null;
    isDeceased: boolean;
    originPlace: string | null;
    bio: string | null;
  }>;
  families: Array<{
    xref: string;
    parents: string[];
    children: string[];
    marriageYear: number | null;
  }>;
}

function parseGedDate(raw: string) {
  const upper = raw.toUpperCase().trim();
  let qualifier: "EXACT" | "ABOUT" | "BEFORE" | "AFTER" | "UNKNOWN" = "EXACT";
  let rest = upper;
  if (rest.startsWith("ABT ") || rest.startsWith("ABOUT ")) {
    qualifier = "ABOUT";
    rest = rest.replace(/^(ABT|ABOUT)\s+/, "");
  } else if (rest.startsWith("BEF ") || rest.startsWith("BEFORE ")) {
    qualifier = "BEFORE";
    rest = rest.replace(/^(BEF|BEFORE)\s+/, "");
  } else if (rest.startsWith("AFT ") || rest.startsWith("AFTER ")) {
    qualifier = "AFTER";
    rest = rest.replace(/^(AFT|AFTER)\s+/, "");
  }
  const yearMatch = rest.match(/(\d{4})/);
  const year = yearMatch ? Number(yearMatch[1]) : null;
  let month: number | null = null;
  GED_MONTHS.forEach((m, idx) => {
    if (idx > 0 && rest.includes(m)) month = idx;
  });
  const dayMatch = rest.match(/^(\d{1,2})\s+[A-Z]{3}\s+\d{4}/);
  const day = dayMatch ? Number(dayMatch[1]) : null;
  if (!year) qualifier = "UNKNOWN";
  return { year, month, day, qualifier };
}

export function parseGedcom(content: string): ParsedGedcom {
  const lines = content.split(/\r?\n/);
  const individuals: ParsedGedcom["individuals"] = [];
  const families: ParsedGedcom["families"] = [];

  let currentIndi: ParsedGedcom["individuals"][number] | null = null;
  let currentFam: ParsedGedcom["families"][number] | null = null;
  let subTag = "";

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const parts = line.split(/\s+/);
    const level = Number(parts[0]);
    if (Number.isNaN(level)) continue;

    if (level === 0) {
      subTag = "";
      if (currentIndi) {
        individuals.push(currentIndi);
        currentIndi = null;
      }
      if (currentFam) {
        families.push(currentFam);
        currentFam = null;
      }
      if (parts[2] === "INDI") {
        currentIndi = {
          xref: parts[1],
          fullName: "Unnamed person",
          altNames: [],
          sex: "UNKNOWN",
          birthYear: null,
          birthMonth: null,
          birthDay: null,
          birthQualifier: "UNKNOWN",
          deathYear: null,
          isDeceased: false,
          originPlace: null,
          bio: null,
        };
      } else if (parts[2] === "FAM") {
        currentFam = {
          xref: parts[1],
          parents: [],
          children: [],
          marriageYear: null,
        };
      }
      continue;
    }

    const tag = parts[1];
    const value = parts.slice(2).join(" ").trim();

    if (currentIndi) {
      if (level === 1) {
        subTag = tag;
        if (tag === "NAME") {
          const cleanName = value.replace(/\//g, "").replace(/\s+/g, " ").trim();
          if (cleanName) {
            if (currentIndi.fullName === "Unnamed person") {
              currentIndi.fullName = cleanName;
            } else {
              currentIndi.altNames.push(cleanName);
            }
          }
        } else if (tag === "SEX") {
          currentIndi.sex = value.toUpperCase() === "M" ? "MALE" : value.toUpperCase() === "F" ? "FEMALE" : "UNKNOWN";
        } else if (tag === "DEAT") {
          currentIndi.isDeceased = true;
        } else if (tag === "NOTE" && value && !value.startsWith("Branch:")) {
          currentIndi.bio = currentIndi.bio ? `${currentIndi.bio}\n${value}` : value;
        }
      } else if (level === 2) {
        if (subTag === "BIRT" && tag === "DATE") {
          const d = parseGedDate(value);
          currentIndi.birthYear = d.year;
          currentIndi.birthMonth = d.month;
          currentIndi.birthDay = d.day;
          currentIndi.birthQualifier = d.qualifier;
        } else if (subTag === "BIRT" && tag === "PLAC") {
          currentIndi.originPlace = value;
        } else if (subTag === "DEAT" && tag === "DATE") {
          const d = parseGedDate(value);
          currentIndi.deathYear = d.year;
          currentIndi.isDeceased = true;
        } else if (subTag === "NOTE" && tag === "CONT") {
          currentIndi.bio = currentIndi.bio ? `${currentIndi.bio}\n${value}` : value;
        }
      }
    } else if (currentFam) {
      if (level === 1) {
        subTag = tag;
        if (tag === "HUSB" || tag === "WIFE") {
          if (value && !currentFam.parents.includes(value)) currentFam.parents.push(value);
        } else if (tag === "CHIL") {
          if (value && !currentFam.children.includes(value)) currentFam.children.push(value);
        }
      } else if (level === 2 && subTag === "MARR" && tag === "DATE") {
        const d = parseGedDate(value);
        currentFam.marriageYear = d.year;
      }
    }
  }

  if (currentIndi) individuals.push(currentIndi);
  if (currentFam) families.push(currentFam);

  return { individuals, families };
}
