import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { AuthError, requireApiRole } from "@/lib/dal";

const albumSchema = z.object({
  title: z.string().trim().min(1).max(160),
  year: z.number().int().min(1800).max(2100).nullable().optional(),
  place: z.string().trim().max(160).nullable().optional(),
});

export async function POST(req: NextRequest) {
  try {
    await requireApiRole(["ADMIN", "EDITOR"]);
    const parsed = albumSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Please enter a valid album name." }, { status: 400 });
    }
    const existing = await db.album.findFirst({
      where: { title: parsed.data.title, year: parsed.data.year ?? null },
    });
    if (existing) return NextResponse.json({ album: existing });
    const album = await db.album.create({
      data: {
        title: parsed.data.title,
        year: parsed.data.year ?? null,
        place: parsed.data.place ?? null,
      },
    });
    return NextResponse.json({ album }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Could not create album." }, { status: 500 });
  }
}
