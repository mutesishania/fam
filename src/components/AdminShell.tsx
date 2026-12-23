"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useApp } from "./AppProvider";

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user } = useApp();

  if (user?.role !== "ADMIN") {
    return (
      <div className="mx-auto max-w-[520px] py-16 text-center">
        <h1 className="font-serif text-[28px] font-semibold text-ink">Stewards only</h1>
        <p className="mt-3 text-[16px] text-muted">
          Only fam stewards can open the review queue, invitations, audit log, and exports.
        </p>
      </div>
    );
  }

  const links = [
    { href: "/admin/review", label: "Waiting for review" },
    { href: "/admin/invites", label: "Invites and roles" },
    { href: "/admin/audit-log", label: "Audit log" },
    { href: "/admin/export", label: "Export and backup" },
  ];

  return (
    <div className="grid gap-8 lg:grid-cols-[240px_1fr]">
      <aside className="no-print h-fit rounded-[6px] border border-white-chocolate-border bg-white-chocolate p-3.5 lg:sticky lg:top-[92px] lg:p-4">
        <p className="border-b border-white-chocolate-border/80 px-2.5 pb-3 mb-2 font-serif text-[20px] font-semibold text-ink">
          Stewardship
        </p>
        <nav aria-label="Stewardship" className="flex flex-row gap-1.5 overflow-x-auto lg:flex-col">
          {links.map((l) => {
            const active = pathname === l.href || pathname.startsWith(`${l.href}/`);
            return (
              <Link
                key={l.href}
                href={l.href}
                className={`whitespace-nowrap rounded-[6px] border-l-2 px-3 py-2.5 text-[15px] transition-all duration-150 ${
                  active
                    ? "border-forest bg-canvas font-semibold text-ink"
                    : "border-transparent text-muted hover:bg-white-chocolate-hover/80 hover:text-ink"
                }`}
              >
                {l.label}
              </Link>
            );
          })}
        </nav>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
