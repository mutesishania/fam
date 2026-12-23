export type DateQualifier = "EXACT" | "ABOUT" | "BEFORE" | "AFTER" | "UNKNOWN";

export interface PartialDateInput {
  year?: number | null;
  month?: number | null;
  day?: number | null;
  qualifier?: DateQualifier;
}

const MONTHS_EN = [
  "", "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const MONTHS_FR = [
  "", "janv.", "févr.", "mars", "avr.", "mai", "juin",
  "juil.", "août", "sept.", "oct.", "nov.", "déc.",
];

const MONTHS_RW = [
  "", "Mut", "Gas", "Wer", "Mat", "Gic", "Kam",
  "Nya", "Kan", "Nze", "Ukw", "Ugu", "Uku",
];

export function formatPartialDate(
  date: PartialDateInput,
  locale: "en" | "rw" | "fr" = "en",
  hideExactForChild = false
): string {
  if (!date.year || date.qualifier === "UNKNOWN") {
    return "";
  }
  const months =
    locale === "fr" ? MONTHS_FR : locale === "rw" ? MONTHS_RW : MONTHS_EN;
  const qualifierPrefix = (() => {
    if (date.qualifier === "ABOUT") {
      return locale === "fr" ? "vers " : locale === "rw" ? "hafi " : "about ";
    }
    if (date.qualifier === "BEFORE") {
      return locale === "fr" ? "avant " : locale === "rw" ? "mbere ya " : "before ";
    }
    if (date.qualifier === "AFTER") {
      return locale === "fr" ? "après " : locale === "rw" ? "nyuma ya " : "after ";
    }
    return "";
  })();

  if (hideExactForChild) {
    return `${qualifierPrefix}${date.year}`;
  }
  if (date.month && date.month >= 1 && date.month <= 12) {
    const m = months[date.month];
    if (date.day && date.day >= 1 && date.day <= 31) {
      return `${qualifierPrefix}${date.day} ${m} ${date.year}`;
    }
    return `${qualifierPrefix}${m} ${date.year}`;
  }
  return `${qualifierPrefix}${date.year}`;
}

export function formatLifeSpan(
  birth: PartialDateInput,
  death: PartialDateInput,
  isDeceased: boolean,
  locale: "en" | "rw" | "fr" = "en",
  hideExactForChild = false
): string {
  const b = formatPartialDate(birth, locale, hideExactForChild);
  const d = isDeceased ? formatPartialDate(death, locale, false) : "";
  if (b && d) return `${b} – ${d}`;
  if (b) return b;
  if (d) return `– ${d}`;
  return "";
}

export function isUnderSixteen(
  birthYear: number | null | undefined,
  isDeceased: boolean,
  nowYear = new Date().getFullYear()
): boolean {
  if (isDeceased || !birthYear) return false;
  return nowYear - birthYear < 16;
}

export function isValidPartialDate(
  year?: number | null,
  month?: number | null,
  day?: number | null
): boolean {
  if (month && !year) return false;
  if (day && !month) return false;
  if (year !== null && year !== undefined && (year < 1000 || year > new Date().getFullYear() + 1)) {
    return false;
  }
  if (month !== null && month !== undefined && (month < 1 || month > 12)) {
    return false;
  }
  if (day !== null && day !== undefined && (day < 1 || day > 31)) {
    return false;
  }
  return true;
}

export function upcomingDaysToRemember(
  members: Array<{
    id: string;
    fullName: string;
    birthMonth: number | null;
    birthDay: number | null;
    birthYear: number | null;
    deathMonth: number | null;
    deathDay: number | null;
    deathYear: number | null;
    isDeceased: boolean;
  }>,
  unions: Array<{
    id: string;
    startMonth: number | null;
    startDay: number | null;
    startYear: number | null;
    fromName: string;
    toName: string;
    fromId: string;
    toId: string;
  }>,
  now = new Date(),
  windowDays = 60
) {
  const results: Array<{
    kind: "BIRTHDAY" | "REMEMBRANCE" | "ANNIVERSARY";
    month: number;
    day: number;
    year: number | null;
    label: string;
    href: string;
    daysAway: number;
  }> = [];

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const calcDaysAway = (month: number, day: number) => {
    let next = new Date(today.getFullYear(), month - 1, day);
    if (next < today) {
      next = new Date(today.getFullYear() + 1, month - 1, day);
    }
    return Math.round((next.getTime() - today.getTime()) / 86400000);
  };

  for (const m of members) {
    if (!m.isDeceased && m.birthMonth && m.birthDay) {
      // Hide exact birthday of children under 16 handled by caller if viewer
      const daysAway = calcDaysAway(m.birthMonth, m.birthDay);
      if (daysAway <= windowDays) {
        results.push({
          kind: "BIRTHDAY",
          month: m.birthMonth,
          day: m.birthDay,
          year: m.birthYear,
          label: m.fullName,
          href: `/members/${m.id}`,
          daysAway,
        });
      }
    }
    if (m.isDeceased && m.deathMonth && m.deathDay) {
      const daysAway = calcDaysAway(m.deathMonth, m.deathDay);
      if (daysAway <= windowDays) {
        results.push({
          kind: "REMEMBRANCE",
          month: m.deathMonth,
          day: m.deathDay,
          year: m.deathYear,
          label: m.fullName,
          href: `/members/${m.id}`,
          daysAway,
        });
      }
    }
  }

  for (const u of unions) {
    if (u.startMonth && u.startDay) {
      const daysAway = calcDaysAway(u.startMonth, u.startDay);
      if (daysAway <= windowDays) {
        results.push({
          kind: "ANNIVERSARY",
          month: u.startMonth,
          day: u.startDay,
          year: u.startYear,
          label: `${u.fromName} & ${u.toName}`,
          href: `/members/${u.fromId}`,
          daysAway,
        });
      }
    }
  }

  return results.sort((a, b) => a.daysAway - b.daysAway).slice(0, 8);
}
