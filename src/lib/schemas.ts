import { z } from "zod";

export const dateQualifierSchema = z.enum(["EXACT", "ABOUT", "BEFORE", "AFTER", "UNKNOWN"]);
export const sexSchema = z.enum(["FEMALE", "MALE", "UNKNOWN"]);
export const visibilitySchema = z.enum(["FAMILY", "EDITORS", "STEWARDS"]);
export const nameTypeSchema = z.enum([
  "GIVEN",
  "KINYARWANDA",
  "BAPTISMAL",
  "PREFERRED",
  "MAIDEN",
  "NICKNAME",
  "OTHER",
]);
export const parentKindSchema = z.enum([
  "BIOLOGICAL",
  "ADOPTIVE",
  "STEP",
  "FOSTER",
  "GUARDIAN",
  "UNKNOWN",
]);
export const unionKindSchema = z.enum([
  "CIVIL",
  "CUSTOMARY",
  "RELIGIOUS",
  "PARTNERSHIP",
  "UNKNOWN",
]);
export const unionEndSchema = z.enum(["DEATH", "DIVORCE", "SEPARATION", "UNKNOWN"]);
export const confidenceSchema = z.enum(["CONFIRMED", "LIKELY", "DISPUTED", "UNVERIFIED"]);

const optInt = (min: number, max: number) =>
  z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().int().min(min).max(max).nullable()
  );

const optStr = (max = 200) =>
  z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? null : v),
    z.string().trim().max(max).nullable()
  );

export const branchSchema = z.object({
  name: z.string().trim().min(1, "Please give this branch a name.").max(120),
  foundingYear: optInt(1000, new Date().getFullYear() + 1).optional(),
  originLocation: optStr(160).optional(),
  history: optStr(5000).optional(),
});

export const memberNameInputSchema = z.object({
  type: nameTypeSchema,
  value: z.string().trim().min(1).max(120),
});

export const createMemberSchema = z.object({
  fullName: z.string().trim().min(1, "Please enter a name.").max(160),
  sex: sexSchema.default("UNKNOWN"),
  branchId: z.string().trim().min(1, "Please choose a branch."),
  birthYear: optInt(1000, new Date().getFullYear() + 1).optional(),
  birthMonth: optInt(1, 12).optional(),
  birthDay: optInt(1, 31).optional(),
  birthQualifier: dateQualifierSchema.default("UNKNOWN"),
  deathYear: optInt(1000, new Date().getFullYear() + 1).optional(),
  deathMonth: optInt(1, 12).optional(),
  deathDay: optInt(1, 31).optional(),
  deathQualifier: dateQualifierSchema.default("UNKNOWN"),
  isDeceased: z.boolean().default(false),
  originPlace: optStr(160).optional(),
  currentPlace: optStr(160).optional(),
  bio: optStr(10000).optional(),
  bioVisibility: visibilitySchema.default("FAMILY"),
  placeVisibility: visibilitySchema.default("FAMILY"),
  childConsentBy: optStr(160).optional(),
  names: z.array(memberNameInputSchema).max(20).optional(),
  parentLinks: z
    .array(
      z.object({
        parentId: z.string().min(1),
        parentKind: parentKindSchema.default("BIOLOGICAL"),
      })
    )
    .max(6)
    .optional(),
  partnerLinks: z
    .array(
      z.object({
        partnerId: z.string().min(1),
        unionKind: unionKindSchema.default("UNKNOWN"),
        startYear: optInt(1000, new Date().getFullYear() + 1).optional(),
      })
    )
    .max(6)
    .optional(),
  source: z
    .object({
      title: z.string().trim().min(1).max(160),
      informant: optStr(160).optional(),
      confidence: confidenceSchema.default("UNVERIFIED"),
      notes: optStr(1000).optional(),
    })
    .optional(),
});

export const updateMemberSchema = z.object({
  fullName: z.string().trim().min(1, "Please enter a name.").max(160),
  sex: sexSchema.default("UNKNOWN"),
  branchId: z.string().trim().min(1),
  birthYear: optInt(1000, new Date().getFullYear() + 1).optional(),
  birthMonth: optInt(1, 12).optional(),
  birthDay: optInt(1, 31).optional(),
  birthQualifier: dateQualifierSchema.default("UNKNOWN"),
  deathYear: optInt(1000, new Date().getFullYear() + 1).optional(),
  deathMonth: optInt(1, 12).optional(),
  deathDay: optInt(1, 31).optional(),
  deathQualifier: dateQualifierSchema.default("UNKNOWN"),
  isDeceased: z.boolean().default(false),
  originPlace: optStr(160).optional(),
  currentPlace: optStr(160).optional(),
  bio: optStr(10000).optional(),
  bioVisibility: visibilitySchema.default("FAMILY"),
  placeVisibility: visibilitySchema.default("FAMILY"),
  childConsentBy: optStr(160).optional(),
  version: z.number().int().min(1),
  names: z.array(memberNameInputSchema).max(20).optional(),
  note: optStr(500).optional(),
});

export const createRelationshipSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("PARENT_CHILD"),
    fromMemberId: z.string().min(1),
    toMemberId: z.string().min(1),
    parentKind: parentKindSchema.default("BIOLOGICAL"),
    notes: optStr(500).optional(),
  }),
  z.object({
    type: z.literal("SPOUSE"),
    fromMemberId: z.string().min(1),
    toMemberId: z.string().min(1),
    unionKind: unionKindSchema.default("UNKNOWN"),
    startYear: optInt(1000, new Date().getFullYear() + 1).optional(),
    startMonth: optInt(1, 12).optional(),
    startDay: optInt(1, 31).optional(),
    endYear: optInt(1000, new Date().getFullYear() + 1).optional(),
    endReason: unionEndSchema.optional().nullable(),
    notes: optStr(500).optional(),
  }),
]);

export const memberEventSchema = z.object({
  title: z.string().trim().min(1, "Please add a short title.").max(140),
  description: optStr(1500).optional(),
  year: optInt(1000, new Date().getFullYear() + 1).optional(),
  month: optInt(1, 12).optional(),
  day: optInt(1, 31).optional(),
  place: optStr(160).optional(),
});

export const sourceCitationSchema = z.object({
  title: z.string().trim().min(1, "Please say where this came from.").max(160),
  informant: optStr(160).optional(),
  notes: optStr(1000).optional(),
  field: optStr(80).optional(),
  confidence: confidenceSchema.default("LIKELY"),
});

export const createInviteSchema = z.object({
  role: z.enum(["ADMIN", "EDITOR", "VIEWER"]).default("VIEWER"),
  email: z
    .preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), z.string().email().nullable())
    .optional(),
  phone: optStr(40).optional(),
  memberId: optStr(64).optional(),
});

export const acceptInviteSchema = z.object({
  token: z.string().trim().min(10),
  name: z.string().trim().min(1, "Please enter your name.").max(120),
  email: z.string().trim().email("Please enter a valid email address."),
  password: z.string().min(10, "Please use a password with at least 10 characters.").max(128),
});

export const kinshipTermUpdateSchema = z.object({
  key: z.string().min(1),
  mine: z.string().trim().min(1).max(120),
  yours: z.string().trim().min(1).max(120),
  theirs: z.string().trim().min(1).max(120),
  english: z.string().trim().min(1).max(120),
  french: z.string().trim().min(1).max(120),
});
