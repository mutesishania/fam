import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { AuthError, requireApiRole } from "@/lib/dal";

export async function GET(req: NextRequest) {
  try {
    await requireApiRole(["ADMIN"]);
    const sp = req.nextUrl.searchParams;
    const entityType = sp.get("entityType") || "";
    const actorId = sp.get("actorId") || "";

    const [logs, actors] = await Promise.all([
      db.auditLog.findMany({
        where: {
          ...(entityType ? { entityType } : {}),
          ...(actorId ? { actorId } : {}),
        },
        orderBy: { createdAt: "desc" },
        take: 100,
        include: { actor: { select: { id: true, name: true, email: true } } },
      }),
      db.user.findMany({
        orderBy: { name: "asc" },
        select: { id: true, name: true },
      }),
    ]);

    return NextResponse.json({ logs, actors });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to load audit log." }, { status: 500 });
  }
}
