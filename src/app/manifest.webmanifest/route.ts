import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    name: "Family Lineage & Union",
    short_name: "Lineage",
    start_url: "/",
    display: "standalone",
    background_color: "#FAF8F5",
    theme_color: "#2C4C3B",
  });
}
