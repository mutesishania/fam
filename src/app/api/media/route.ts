import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  AuthError,
  canSeeVisibility,
  redactMemberForUser,
  requireApiUser,
} from "@/lib/dal";

export async function GET(req: NextRequest) {
  try {
    const user = await requireApiUser();
    const sp = req.nextUrl.searchParams;
    const tab = sp.get("tab") || "photos"; // photos | people | untagged
    const q = (sp.get("q") || "").trim().toLowerCase();
    const albumId = sp.get("albumId") || "";

    const [albums, peopleRaw] = await Promise.all([
      db.album.findMany({
        orderBy: [{ year: "desc" }, { createdAt: "desc" }],
        include: {
          _count: { select: { media: { where: { deletedAt: null, kind: "PHOTO" } } } },
        },
      }),
      db.familyMember.findMany({
        where: { deletedAt: null, mergedIntoId: null },
        orderBy: [{ fullName: "asc" }],
        include: {
          branch: { select: { name: true } },
          names: { select: { value: true } },
          media: {
            where: { isPortrait: true, deletedAt: null, approved: true },
            select: { id: true },
            take: 1,
          },
        },
      }),
    ]);

    if (tab === "people") {
      const people = peopleRaw
        .map((m) => {
          const r = redactMemberForUser(m, user.role);
          return {
            id: m.id,
            fullName: m.fullName,
            birthYear: m.birthYear,
            branchName: m.branch.name,
            altNames: m.names.map((n) => n.value),
            portraitId: r.hideChildPhoto ? null : m.media[0]?.id ?? null,
            hideChildPhoto: r.hideChildPhoto,
          };
        })
        .filter((p) => {
          if (!q) return true;
          return (
            p.fullName.toLowerCase().includes(q) ||
            p.altNames.some((n) => n.toLowerCase().includes(q)) ||
            p.branchName.toLowerCase().includes(q) ||
            (p.birthYear ? String(p.birthYear).includes(q) : false)
          );
        });
      return NextResponse.json({ people, albums });
    }

    const mediaRaw = await db.media.findMany({
      where: {
        kind: "PHOTO",
        deletedAt: null,
        ...(user.role === "ADMIN" ? {} : { approved: true }),
        ...(albumId ? { albumId } : {}),
      },
      orderBy: [{ createdAt: "desc" }],
      include: {
        album: { select: { id: true, title: true, year: true, place: true } },
        member: {
          select: {
            id: true,
            fullName: true,
            birthYear: true,
            isDeceased: true,
            childConsentBy: true,
          },
        },
        people: {
          include: {
            member: {
              select: {
                id: true,
                fullName: true,
                birthYear: true,
                isDeceased: true,
                childConsentBy: true,
                names: { select: { value: true } },
              },
            },
          },
        },
      },
    });

    const photos = mediaRaw
      .filter((med) => canSeeVisibility(med.visibility, user.role))
      .filter((med) => {
        // Hide children's photos from viewers without recorded consent
        if (user.role === "VIEWER") {
          const allTagged = [
            ...(med.member ? [med.member] : []),
            ...med.people.map((p) => p.member),
          ];
          const hasUnconsentedChild = allTagged.some(
            (m) =>
              !m.isDeceased &&
              m.birthYear &&
              new Date().getFullYear() - m.birthYear < 16 &&
              !m.childConsentBy
          );
          if (hasUnconsentedChild) return false;
        }
        return true;
      })
      .map((med) => {
        const tagMap = new Map<string, { id: string; fullName: string; alt: string[] }>();
        if (med.member) {
          tagMap.set(med.member.id, {
            id: med.member.id,
            fullName: med.member.fullName,
            alt: [],
          });
        }
        for (const p of med.people) {
          tagMap.set(p.member.id, {
            id: p.member.id,
            fullName: p.member.fullName,
            alt: p.member.names.map((n) => n.value),
          });
        }
        return {
          id: med.id,
          caption: med.caption,
          isPortrait: med.isPortrait,
          approved: med.approved,
          album: med.album,
          visibility: med.visibility,
          createdAt: med.createdAt,
          tags: Array.from(tagMap.values()),
        };
      })
      .filter((photo) => {
        if (tab === "untagged" && photo.tags.length > 0) return false;
        if (!q) return true;
        return (
          (photo.caption || "").toLowerCase().includes(q) ||
          (photo.album?.title || "").toLowerCase().includes(q) ||
          (photo.album?.place || "").toLowerCase().includes(q) ||
          (photo.album?.year ? String(photo.album.year).includes(q) : false) ||
          photo.tags.some(
            (t) =>
              t.fullName.toLowerCase().includes(q) ||
              t.alt.some((n) => n.toLowerCase().includes(q))
          )
        );
      });

    const untaggedCount = photos.filter((p) => p.tags.length === 0).length;

    return NextResponse.json({
      photos,
      albums,
      untaggedCount,
      allPeople: peopleRaw.map((p) => ({
        id: p.id,
        fullName: p.fullName,
        birthYear: p.birthYear,
        branchName: p.branch.name,
      })),
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load photos." }, { status: 500 });
  }
}
