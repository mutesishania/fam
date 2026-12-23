"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Avatar } from "@/components/ui/Avatar";

interface BookMember {
  id: string;
  fullName: string;
  branchName: string;
  generation: number;
  birthYear: number | null;
  deathYear: number | null;
  isDeceased: boolean;
  originPlace: string | null;
  bio: string | null;
  portraitId: string | null;
}

export default function FamilyBookPage() {
  const [members, setMembers] = useState<BookMember[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/members?limit=200")
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then(async (data) => {
        const list = data.items || [];
        const full = await Promise.all(
          list.map((m: { id: string }) =>
            fetch(`/api/members/${m.id}`)
              .then((r) => (r.ok ? r.json() : null))
              .then((d) =>
                d
                  ? {
                      id: d.member.id,
                      fullName: d.member.fullName,
                      branchName: d.member.branchName,
                      generation: d.member.generation,
                      birthYear: d.member.birthYear,
                      deathYear: d.member.deathYear,
                      isDeceased: d.member.isDeceased,
                      originPlace: d.member.originPlace,
                      bio: d.member.bio,
                      portraitId: d.member.portraitId,
                    }
                  : null
              )
          )
        );
        setMembers(full.filter(Boolean) as BookMember[]);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="h-48 rounded-[6px] bg-linen" />;

  return (
    <div className="mx-auto max-w-[820px] space-y-10">
      <div className="no-print flex flex-wrap items-center justify-between gap-4 border-b border-border-soft pb-5">
        <Link href="/admin/export" className="text-[14px] font-semibold text-forest hover:underline">
          Back to export
        </Link>
        <Button onClick={() => window.print()}>Print or save as PDF</Button>
      </div>

      <header className="print-page-break py-12 text-center">
        <h1 className="font-serif text-[42px] font-semibold leading-tight text-ink">
          Fam Lineage & Union
        </h1>
        <p className="mt-4 text-[16px] text-muted">
          Printed on {new Date().toLocaleDateString()} · {members.length} recorded people
        </p>
      </header>

      <div className="space-y-10">
        {members.map((m) => (
          <article
            key={m.id}
            className="grid gap-6 border-b border-border-soft pb-8 sm:grid-cols-[130px_1fr] break-inside-avoid"
          >
            <Avatar name={m.fullName} portraitId={m.portraitId} size="portrait" square />
            <div className="space-y-2">
              <h2 className="font-serif text-[26px] font-semibold text-ink">{m.fullName}</h2>
              <p className="text-[14px] text-muted tabular-nums">
                {[
                  m.birthYear ? `Born ${m.birthYear}` : null,
                  m.isDeceased && m.deathYear ? `Passed ${m.deathYear}` : null,
                  m.originPlace,
                  m.branchName,
                  `Generation ${m.generation}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {m.bio && (
                <p className="max-w-[66ch] whitespace-pre-line text-[15px] leading-relaxed text-ink">
                  {m.bio}
                </p>
              )}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
