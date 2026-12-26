"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Avatar } from "@/components/ui/Avatar";
import { Button, LinkButton } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { inputClass, selectClass } from "@/components/ui/Field";
import { formatPartialDate } from "@/lib/dates";

interface DirectoryItem {
  id: string;
  fullName: string;
  branchId: string;
  branchName: string;
  generation: number;
  birthYear: number | null;
  birthQualifier: "EXACT" | "ABOUT" | "BEFORE" | "AFTER" | "UNKNOWN";
  isDeceased: boolean;
  place: string | null;
  portraitId: string | null;
  partners?: Array<{ id: string; fullName: string }>;
}

interface BranchOption {
  id: string;
  name: string;
}

export default function DirectoryPage() {
  const { user, locale, t } = useApp();
  const [items, setItems] = useState<DirectoryItem[]>([]);
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [places, setPlaces] = useState<string[]>([]);
  const [maxGeneration, setMaxGeneration] = useState(0);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState("");
  const [branchId, setBranchId] = useState("");
  const [generation, setGeneration] = useState("");
  const [status, setStatus] = useState("");
  const [place, setPlace] = useState("");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const activeFilterCount = [branchId, generation, status, place].filter(Boolean).length;

  useEffect(() => {
    fetch("/api/branches")
      .then((r) => (r.ok ? r.json() : { branches: [] }))
      .then((d) => setBranches(d.branches || []));
  }, []);

  const loadPage = useCallback(
    async (offset = 0, append = false) => {
      if (!append) setLoading(true);
      const sp = new URLSearchParams();
      if (q.trim()) sp.set("q", q.trim());
      if (branchId) sp.set("branchId", branchId);
      if (generation) sp.set("generation", generation);
      if (status) sp.set("status", status);
      if (place) sp.set("place", place);
      sp.set("limit", "24");
      sp.set("offset", String(offset));

      const res = await fetch(`/api/members?${sp.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setItems((prev) => (append ? [...prev, ...data.items] : data.items));
        setTotal(data.total);
        setHasMore(data.hasMore);
        setMaxGeneration(data.maxGeneration || 0);
        setPlaces(data.places || []);
      }
      setLoading(false);
    },
    [q, branchId, generation, status, place]
  );

  useEffect(() => {
    const timer = setTimeout(() => loadPage(0, false), 150);
    return () => clearTimeout(timer);
  }, [loadPage]);

  const canWrite = user?.role === "ADMIN" || user?.role === "EDITOR";

  return (
    <div className="surface-card space-y-6 p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-serif text-[30px] font-semibold leading-9 text-ink sm:text-[40px] sm:leading-[48px]">
          {t.directory.title}
        </h1>
        {canWrite && (
          <LinkButton href="/add-member" variant="primary">
            {t.directory.addPerson}
          </LinkButton>
        )}
      </div>

      {/* Filter row — single search + sheet toggle on phone, full row on tablet/desktop */}
      <div className="space-y-3">
        <div className="flex gap-2.5 md:hidden">
          <input
            type="search"
            aria-label={t.directory.searchPlaceholder}
            placeholder={t.directory.searchPlaceholder}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className={inputClass}
          />
          <Button
            variant="quiet"
            onClick={() => setMobileFiltersOpen((v) => !v)}
            aria-expanded={mobileFiltersOpen}
          >
            Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
          </Button>
        </div>

        <div
          className={`${
            mobileFiltersOpen ? "grid" : "hidden"
          } gap-3 md:grid md:grid-cols-[2fr_1fr_1fr_1fr_1fr]`}
        >
          <input
            type="search"
            aria-label={t.directory.searchPlaceholder}
            placeholder={t.directory.searchPlaceholder}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className={`${inputClass} hidden md:block`}
          />
          <select
            aria-label={t.common.branch}
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className={selectClass}
          >
            <option value="">{t.common.branch}</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <select
            aria-label={t.common.generation}
            value={generation}
            onChange={(e) => setGeneration(e.target.value)}
            className={selectClass}
          >
            <option value="">{t.common.generation}</option>
            {Array.from({ length: maxGeneration }, (_, i) => i + 1).map((g) => (
              <option key={g} value={String(g)}>
                {t.common.generation} {g}
              </option>
            ))}
          </select>
          <select
            aria-label={t.directory.livingOrAncestor}
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className={selectClass}
          >
            <option value="">{t.directory.livingOrAncestor}</option>
            <option value="living">{t.common.living}</option>
            <option value="ancestor">{t.common.ancestor}</option>
          </select>
          <select
            aria-label={t.directory.place}
            value={place}
            onChange={(e) => setPlace(e.target.value)}
            className={selectClass}
          >
            <option value="">{t.directory.place}</option>
            {places.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-16 rounded-[6px] bg-linen" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title={q || branchId || generation || status || place ? "No matching people" : t.directory.emptyTitle}
          description={
            q || branchId || generation || status || place
              ? "Try clearing a filter or searching by another name they are known by."
              : t.directory.emptyBody
          }
          action={
            q || branchId || generation || status || place ? (
              <Button
                variant="quiet"
                onClick={() => {
                  setQ("");
                  setBranchId("");
                  setGeneration("");
                  setStatus("");
                  setPlace("");
                }}
              >
                Clear filters
              </Button>
            ) : canWrite ? (
              <LinkButton href="/add-member">{t.directory.addPerson}</LinkButton>
            ) : undefined
          }
        />
      ) : (
        <>
          <p className="text-[14px] text-muted tabular-nums">
            {total} {total === 1 ? "person" : t.common.people.toLowerCase()}
          </p>

          <ul className="grid gap-x-10 md:grid-cols-2">
            {items.map((m) => {
              const partnerText =
                m.partners && m.partners.length > 0
                  ? `Partner: ${m.partners.map((p) => p.fullName).join(", ")}`
                  : null;
              const meta = [
                m.isDeceased ? t.common.ancestor : t.common.living,
                partnerText,
                m.place,
                m.branchName,
              ]
                .filter(Boolean)
                .join(" · ");

              return (
                <li key={m.id} className="border-b border-border-soft/70">
                  <Link
                    href={`/members/${m.id}`}
                    className="group flex items-center justify-between gap-4 rounded-[6px] px-2.5 py-4 -mx-2.5 transition-all duration-150 hover:bg-linen/80"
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

          {hasMore && (
            <div className="pt-4">
              <Button variant="quiet" onClick={() => loadPage(items.length, true)}>
                {t.common.showMore}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
