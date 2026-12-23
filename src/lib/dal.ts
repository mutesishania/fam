import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./auth";
import { db } from "./db";
import { isUnderSixteen } from "./dates";
import type { Visibility } from "@/generated/prisma/client";

export type AppRole = "ADMIN" | "EDITOR" | "VIEWER";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: AppRole;
  banned: boolean;
  twoFactorEnabled: boolean;
  preferredLocale: "en" | "rw" | "fr";
  biggerText: boolean;
  linkedMemberId: string | null;
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });
    if (!session?.user?.id) return null;
    const dbUser = await db.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        banned: true,
        twoFactorEnabled: true,
        preferredLocale: true,
        biggerText: true,
        linkedMemberId: true,
      },
    });
    if (!dbUser || dbUser.banned) return null;
    const role: AppRole =
      dbUser.role === "ADMIN" ? "ADMIN" : dbUser.role === "EDITOR" ? "EDITOR" : "VIEWER";
    const locale: "en" | "rw" | "fr" =
      dbUser.preferredLocale === "rw"
        ? "rw"
        : dbUser.preferredLocale === "fr"
          ? "fr"
          : "en";
    return {
      id: dbUser.id,
      name: dbUser.name,
      email: dbUser.email,
      role,
      banned: Boolean(dbUser.banned),
      twoFactorEnabled: Boolean(dbUser.twoFactorEnabled),
      preferredLocale: locale,
      biggerText: Boolean(dbUser.biggerText),
      linkedMemberId: dbUser.linkedMemberId,
    };
  } catch {
    return null;
  }
}

export async function requirePageUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  return user;
}

export async function requirePageAdmin(): Promise<SessionUser> {
  const user = await requirePageUser();
  if (user.role !== "ADMIN") redirect("/");
  return user;
}

export async function requireApiUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw new AuthError("Please sign in first.", 401);
  return user;
}

export async function requireApiRole(allowed: AppRole[]): Promise<SessionUser> {
  const user = await requireApiUser();
  if (!allowed.includes(user.role)) {
    throw new AuthError("You do not have permission for this action.", 403);
  }
  return user;
}

/**
 * Checks if targetMemberId is within the user's "close family":
 * self, parents, partners, siblings, and all descendants.
 */
export async function isCloseFamily(
  userMemberId: string | null,
  targetMemberId: string
): Promise<boolean> {
  if (!userMemberId) return false;
  if (userMemberId === targetMemberId) return true;

  const rels = await db.relationship.findMany({
    where: { deletedAt: null },
    select: { type: true, fromMemberId: true, toMemberId: true },
  });

  const parentsOfMe = new Set<string>();
  const partnersOfMe = new Set<string>();
  const childrenOf = new Map<string, Set<string>>();
  const parentsOf = new Map<string, Set<string>>();

  for (const r of rels) {
    if (r.type === "SPOUSE") {
      if (r.fromMemberId === userMemberId) partnersOfMe.add(r.toMemberId);
      if (r.toMemberId === userMemberId) partnersOfMe.add(r.fromMemberId);
    } else if (r.type === "PARENT_CHILD") {
      if (!childrenOf.has(r.fromMemberId)) childrenOf.set(r.fromMemberId, new Set());
      childrenOf.get(r.fromMemberId)!.add(r.toMemberId);
      if (!parentsOf.has(r.toMemberId)) parentsOf.set(r.toMemberId, new Set());
      parentsOf.get(r.toMemberId)!.add(r.fromMemberId);
      if (r.toMemberId === userMemberId) parentsOfMe.add(r.fromMemberId);
    }
  }

  if (parentsOfMe.has(targetMemberId) || partnersOfMe.has(targetMemberId)) {
    return true;
  }

  // Siblings share at least one parent with me
  for (const p of parentsOfMe) {
    if (childrenOf.get(p)?.has(targetMemberId)) return true;
  }

  // All descendants of me
  const visited = new Set<string>([userMemberId]);
  const queue = [userMemberId];
  while (queue.length) {
    const cur = queue.shift()!;
    for (const ch of childrenOf.get(cur) || []) {
      if (ch === targetMemberId) return true;
      if (!visited.has(ch)) {
        visited.add(ch);
        queue.push(ch);
      }
    }
  }

  return false;
}

export async function memberWriteAccess(
  user: SessionUser,
  targetMemberId?: string
): Promise<"direct" | "review" | "suggest" | "none"> {
  if (user.role === "ADMIN") return "direct";
  if (user.role === "VIEWER") return "none";

  const settings = await db.familySetting.findUnique({ where: { id: 1 } });
  const requireApproval = settings?.requireApproval ?? true;

  if (!targetMemberId) {
    // Adding a new person as EDITOR
    return requireApproval ? "review" : "direct";
  }

  const close = user.linkedMemberId
    ? await isCloseFamily(user.linkedMemberId, targetMemberId)
    : true; // If editor has no linked member yet, allow edit with review

  if (!close) return "suggest";
  return requireApproval ? "review" : "direct";
}

export function canSeeVisibility(visibility: Visibility, role: AppRole): boolean {
  if (role === "ADMIN") return true;
  if (visibility === "STEWARDS") return false;
  if (visibility === "EDITORS") return role === "EDITOR";
  return true;
}

export function redactMemberForUser<
  T extends {
    bio?: string | null;
    bioVisibility: Visibility;
    originPlace?: string | null;
    currentPlace?: string | null;
    placeVisibility: Visibility;
    birthYear?: number | null;
    birthMonth?: number | null;
    birthDay?: number | null;
    isDeceased: boolean;
    childConsentBy?: string | null;
  },
>(member: T, role: AppRole): T & { hideChildPhoto: boolean; hideExactBirth: boolean } {
  const canSeeBio = canSeeVisibility(member.bioVisibility, role);
  const canSeePlace = canSeeVisibility(member.placeVisibility, role);
  const under16 = isUnderSixteen(member.birthYear, member.isDeceased);
  const hideChildDetails = under16 && role === "VIEWER" && !member.childConsentBy;

  return {
    ...member,
    bio: canSeeBio ? member.bio : null,
    originPlace: canSeePlace ? member.originPlace : null,
    currentPlace: canSeePlace ? member.currentPlace : null,
    birthMonth: hideChildDetails ? null : member.birthMonth,
    birthDay: hideChildDetails ? null : member.birthDay,
    hideChildPhoto: hideChildDetails,
    hideExactBirth: hideChildDetails,
  };
}
