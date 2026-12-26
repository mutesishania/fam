"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, GitFork, Images, Search, Upload } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Avatar } from "@/components/ui/Avatar";
import { LinkButton } from "@/components/ui/Button";
import { formatPartialDate } from "@/lib/dates";

interface HomeSummary {
  counts: {
    branches: number;
    generations: number;
    people: number;
    photos: number;
    pendingReviews: number;
  };
  recent: Array<{
    id: string;
    fullName: string;
    birthYear: number | null;
    birthQualifier: "EXACT" | "ABOUT" | "BEFORE" | "AFTER" | "UNKNOWN";
    place: string | null;
    branchName: string;
    portraitId: string | null;
  }>;
  daysToRemember: Array<{
    kind: "BIRTHDAY" | "REMEMBRANCE" | "ANNIVERSARY";
    month: number;
    day: number;
    year: number | null;
    label: string;
    href: string;
    daysAway: number;
  }>;
}

const MONTH_NAMES = [
  "", "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

export default function HomePage() {
  const { user, locale, t } = useApp();
  const [data, setData] = useState<HomeSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/home")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setData(d))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-8 py-6">
        <div className="h-12 w-72 max-w-full rounded-[6px] bg-linen" />
        <div className="h-28 w-full rounded-[6px] bg-linen" />
      </div>
    );
  }

  const counts = data?.counts ?? { branches: 0, generations: 0, people: 0, photos: 0, pendingReviews: 0 };
  const canWrite = user?.role === "ADMIN" || user?.role === "EDITOR";

  // Calm invitation empty state matching Page 19 of the Master Plan
  if (counts.people === 0) {
    return (
      <div className="surface-card mx-auto my-6 flex max-w-[680px] flex-col items-center px-6 py-11 text-center sm:my-14 sm:px-12 sm:py-14">
        <span className="mb-4 inline-flex items-center rounded-full border border-[#DDD2C1] bg-[#FAF8F5] px-3.5 py-1 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-forest shadow-xs">
          Roots · Trunk · Branches · Leaves
        </span>
        <h1 className="font-serif text-[32px] font-semibold leading-10 text-ink sm:text-[42px] sm:leading-[50px]">
          {t.home.emptyTitle}
        </h1>
        <p className="mt-4 max-w-[50ch] text-[16px] leading-relaxed text-muted">
          {t.home.emptySubtitle}
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          {canWrite && (
            <>
              <LinkButton href="/add-member" variant="primary">
                {t.home.addFounding}
              </LinkButton>
              <LinkButton href="/branches?create=1" variant="quiet">
                {t.home.createFirstBranch}
              </LinkButton>
            </>
          )}
        </div>

        <div className="surface-subcard mt-10 grid w-full max-w-[480px] grid-cols-3 divide-x divide-[#DDD2C1] py-5 sm:py-6">
          <div className="px-3">
            <p className="font-serif text-[36px] font-semibold leading-none text-clay tabular-nums sm:text-[40px]">
              {counts.branches}
            </p>
            <p className="mt-2 text-[13px] font-medium tracking-wide text-muted sm:text-[14px]">
              {t.common.branches}
            </p>
          </div>
          <div className="px-3">
            <p className="font-serif text-[36px] font-semibold leading-none text-clay tabular-nums sm:text-[40px]">
              {counts.generations}
            </p>
            <p className="mt-2 text-[13px] font-medium tracking-wide text-muted sm:text-[14px]">
              {t.common.generations}
            </p>
          </div>
          <div className="px-3">
            <p className="font-serif text-[36px] font-semibold leading-none text-clay tabular-nums sm:text-[40px]">
              {counts.people}
            </p>
            <p className="mt-2 text-[13px] font-medium tracking-wide text-muted sm:text-[14px]">
              {t.common.people}
            </p>
          </div>
        </div>

        {user?.role === "ADMIN" && (
          <p className="mt-8 text-[14px] text-muted">
            {t.home.importGedcomPrompt}{" "}
            <Link href="/admin/export" className="font-semibold text-forest hover:underline">
              {t.home.importGedcomLink}
            </Link>
          </p>
        )}
      </div>
    );
  }

  // Populated Home matching Page 20 of the Master Plan
  return (
    <div className="space-y-8">
      {/* Hero section: introduction beside counts */}
      <section className="surface-card grid gap-8 p-6 sm:p-8 lg:grid-cols-[1.2fr_1fr] lg:items-center">
        <div>
          {user && (
            <div className="mb-3 inline-flex items-center gap-2 rounded-[6px] border border-white-chocolate-border bg-white-chocolate px-3 py-1 text-[13px] font-semibold text-ink">
              <span>Welcome, {user.name.split(" ")[0]}</span>
              <span className="text-muted">·</span>
              <span className="text-forest">
                {user.role === "ADMIN" ? "Steward" : user.role === "EDITOR" ? "Editor" : "Fam"}
              </span>
            </div>
          )}
          <h1 className="font-serif text-[32px] font-semibold leading-10 text-ink sm:text-[40px] sm:leading-[48px]">
            {t.home.heroTitle}
          </h1>
          <p className="mt-4 max-w-[52ch] text-[16px] leading-relaxed text-muted">
            {t.home.heroSubtitle}
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-4">
            <LinkButton href="/tree" variant="primary">
              {t.home.exploreTree}
            </LinkButton>
            <Link
              href="/related"
              className="inline-flex min-h-[44px] items-center text-[15px] font-semibold text-ink hover:text-forest hover:underline"
            >
              {t.home.howRelated}
            </Link>
          </div>
        </div>

        <div className="surface-subcard grid grid-cols-3 divide-x divide-[#DDD2C1] p-2 sm:p-3">
          <Link
            href="/branches"
            className="group rounded-[8px] p-3 text-center transition-colors duration-150 hover:bg-[#FAF8F5]/80"
          >
            <p className="font-serif text-[34px] font-semibold leading-none text-clay tabular-nums sm:text-[40px]">
              {counts.branches}
            </p>
            <p className="mt-2 inline-flex items-center justify-center gap-1 text-[13px] font-medium text-muted transition-colors group-hover:text-ink sm:text-[14px]">
              <span>{t.common.branches}</span>
              <ChevronRight className="hidden h-3.5 w-3.5 opacity-0 transition-all duration-150 group-hover:translate-x-0.5 group-hover:opacity-100 sm:inline" />
            </p>
          </Link>
          <Link
            href="/tree"
            className="group rounded-[8px] p-3 text-center transition-colors duration-150 hover:bg-[#FAF8F5]/80"
          >
            <p className="font-serif text-[34px] font-semibold leading-none text-clay tabular-nums sm:text-[40px]">
              {counts.generations}
            </p>
            <p className="mt-2 inline-flex items-center justify-center gap-1 text-[13px] font-medium text-muted transition-colors group-hover:text-ink sm:text-[14px]">
              <span>{t.common.generations}</span>
              <ChevronRight className="hidden h-3.5 w-3.5 opacity-0 transition-all duration-150 group-hover:translate-x-0.5 group-hover:opacity-100 sm:inline" />
            </p>
          </Link>
          <Link
            href="/members"
            className="group rounded-[8px] p-3 text-center transition-colors duration-150 hover:bg-[#FAF8F5]/80"
          >
            <p className="font-serif text-[34px] font-semibold leading-none text-clay tabular-nums sm:text-[40px]">
              {counts.people}
            </p>
            <p className="mt-2 inline-flex items-center justify-center gap-1 text-[13px] font-medium text-muted transition-colors group-hover:text-ink sm:text-[14px]">
              <span>{t.common.people}</span>
              <ChevronRight className="hidden h-3.5 w-3.5 opacity-0 transition-all duration-150 group-hover:translate-x-0.5 group-hover:opacity-100 sm:inline" />
            </p>
          </Link>
        </div>
      </section>

      {/* Simple 4-button fam bar for relatives who prefer direct shortcuts */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <Link
          href="/tree"
          className="surface-tile group flex min-h-[58px] items-center justify-between gap-3 px-4 py-3 text-[15px] font-semibold text-ink"
        >
          <span className="inline-flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-forest-soft text-forest">
              <GitFork className="h-4 w-4" />
            </span>
            <span>{t.nav.tree}</span>
          </span>
          <ChevronRight className="h-4 w-4 text-muted transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-forest" />
        </Link>
        <Link
          href="/photos"
          className="surface-tile group flex min-h-[58px] items-center justify-between gap-3 px-4 py-3 text-[15px] font-semibold text-ink"
        >
          <span className="inline-flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-forest-soft text-forest">
              <Images className="h-4 w-4" />
            </span>
            <span>{t.home.allPhotos}</span>
          </span>
          <ChevronRight className="h-4 w-4 text-muted transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-forest" />
        </Link>
        {canWrite ? (
          <Link
            href="/upload"
            className="surface-tile group flex min-h-[58px] items-center justify-between gap-3 px-4 py-3 text-[15px] font-semibold text-ink"
          >
            <span className="inline-flex items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-forest-soft text-forest">
                <Upload className="h-4 w-4" />
              </span>
              <span>{t.home.addPhotos}</span>
            </span>
            <ChevronRight className="h-4 w-4 text-muted transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-forest" />
          </Link>
        ) : (
          <Link
            href="/branches"
            className="surface-tile group flex min-h-[58px] items-center justify-between gap-3 px-4 py-3 text-[15px] font-semibold text-ink"
          >
            <span className="inline-flex items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-forest-soft text-forest">
                <GitFork className="h-4 w-4" />
              </span>
              <span>{t.nav.branches}</span>
            </span>
            <ChevronRight className="h-4 w-4 text-muted transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-forest" />
          </Link>
        )}
        <Link
          href="/members"
          className="surface-tile group flex min-h-[58px] items-center justify-between gap-3 px-4 py-3 text-[15px] font-semibold text-ink"
        >
          <span className="inline-flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-forest-soft text-forest">
              <Search className="h-4 w-4" />
            </span>
            <span>{t.home.findPerson}</span>
          </span>
          <ChevronRight className="h-4 w-4 text-muted transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-forest" />
        </Link>
      </section>

      {/* Steward review notice if pending items exist */}
      {user?.role === "ADMIN" && counts.pendingReviews > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[6px] bg-caution-soft px-5 py-4">
          <p className="text-[15px] text-caution">
            <span className="font-semibold tabular-nums">{counts.pendingReviews}</span>{" "}
            {counts.pendingReviews === 1 ? "suggested change is" : "suggested changes are"} waiting for review.
          </p>
          <Link href="/admin/review" className="text-[15px] font-semibold text-forest hover:underline">
            Open review queue
          </Link>
        </div>
      )}

      {/* Two clean lists below — empty sections are left out */}
      <section className="grid gap-8 lg:grid-cols-2">
        {data && data.recent.length > 0 && (
          <div className="surface-card p-6 sm:p-7">
            <h2 className="font-serif text-[26px] font-semibold leading-8 text-ink">
              {t.home.recentlyAdded}
            </h2>
            <ul className="mt-5 divide-y divide-border-soft/70">
              {data.recent.map((m) => {
                const born = formatPartialDate(
                  { year: m.birthYear, qualifier: m.birthQualifier },
                  locale
                );
                const meta = [born ? `${t.common.born} ${born}` : null, m.place, m.branchName]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <li key={m.id}>
                    <Link
                      href={`/members/${m.id}`}
                      className="group flex items-center justify-between gap-4 rounded-[6px] px-2.5 py-3.5 -mx-2.5 transition-all duration-150 hover:bg-linen/80"
                    >
                      <div className="flex min-w-0 items-center gap-4">
                        <Avatar name={m.fullName} portraitId={m.portraitId} size="md" />
                        <div className="min-w-0">
                          <p className="font-serif text-[18px] font-semibold leading-6 text-ink transition-colors group-hover:text-forest truncate">
                            {m.fullName}
                          </p>
                          <p className="text-[14px] leading-5 text-muted tabular-nums truncate">
                            {meta}
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted opacity-0 transition-all duration-150 group-hover:translate-x-0.5 group-hover:opacity-100" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {data && data.daysToRemember.length > 0 && (
          <div className="surface-card p-6 sm:p-7">
            <h2 className="font-serif text-[26px] font-semibold leading-8 text-ink">
              {t.home.daysToRemember}
            </h2>
            <ul className="mt-5 divide-y divide-border-soft/70">
              {data.daysToRemember.map((item, idx) => {
                const label =
                  item.kind === "BIRTHDAY"
                    ? t.home.birthday
                    : item.kind === "ANNIVERSARY"
                      ? t.home.anniversary
                      : t.home.remembrance;
                const dateStr = `${item.day} ${MONTH_NAMES[item.month]}`;
                return (
                  <li key={`${item.href}-${idx}`}>
                    <Link
                      href={item.href}
                      className="group flex items-center justify-between gap-3 rounded-[6px] px-2.5 py-3.5 -mx-2.5 transition-all duration-150 hover:bg-linen/80"
                    >
                      <div>
                        <p className="text-[15px] font-semibold text-ink tabular-nums transition-colors group-hover:text-forest">
                          {label} · {dateStr}
                        </p>
                        <p className="text-[14px] text-muted">{item.label}</p>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted opacity-0 transition-all duration-150 group-hover:translate-x-0.5 group-hover:opacity-100" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
