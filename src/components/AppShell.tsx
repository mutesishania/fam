"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Home,
  GitFork,
  Users,
  Images,
  PlusCircle,
  HelpCircle,
  Share2,
  Mail,
  LogOut,
  Menu,
} from "lucide-react";
import { authClient } from "@/lib/auth-client";

export function WhatsAppIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M12.031 2c-5.516 0-9.969 4.453-9.969 9.969 0 1.766.469 3.484 1.344 5l-1.406 5.156 5.281-1.375c1.469.797 3.109 1.219 4.75 1.219 5.516 0 9.969-4.453 9.969-9.969S17.547 2 12.031 2zm5.813 14.125c-.25.703-1.438 1.344-2 1.422-.516.078-1.172.109-1.891-.125-.438-.141-1-.328-1.719-.641-3.031-1.313-5-4.375-5.156-4.578-.156-.203-1.234-1.641-1.234-3.125s.781-2.219 1.063-2.516c.281-.297.609-.375.813-.375.203 0 .406.016.578.016.188 0 .438-.078.688.516.25.609.859 2.094.938 2.25.078.156.125.344.031.547-.094.203-.156.328-.313.5-.156.172-.328.391-.469.516-.156.156-.313.328-.141.641.172.313.781 1.297 1.688 2.094 1.156 1.031 2.141 1.344 2.453 1.5.313.156.484.125.672-.078.188-.203.766-.891.969-1.203.203-.313.406-.25.688-.156.281.094 1.797.844 2.109 1 .313.156.516.234.594.359.078.125.078.734-.172 1.438z" />
    </svg>
  );
}
import { useApp } from "./AppProvider";
import { Dialog } from "./ui/Dialog";
import { Button } from "./ui/Button";

export function BrandMark() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0 transition-transform duration-200 group-hover:scale-105"
    >
      <path
        d="M12 4.5V11.5M12 11.5L6.5 17M12 11.5L17.5 17"
        stroke="#2C4C3B"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="4.5" r="2.2" fill="#8C6239" />
      <circle cx="6.5" cy="17.5" r="2.2" fill="#2C4C3B" />
      <circle cx="17.5" cy="17.5" r="2.2" fill="#2C4C3B" />
    </svg>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, familyTitle, t } = useApp();
  const [helpOpen, setHelpOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      localStorage.removeItem("lineage_add_member_draft_v1");
      localStorage.removeItem("lineage_add_member_draft_v2");
      localStorage.removeItem("lineage_offline_enabled");
      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(
          keys.filter((k) => k.startsWith("lineage-offline")).map((k) => caches.delete(k))
        );
      }
      if ("serviceWorker" in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        for (const r of regs) {
          r.active?.postMessage({ type: "CLEAR_OFFLINE_CACHE" });
          await r.unregister();
        }
      }
    } catch {
      // ignore cleanup failures
    }
    await authClient.signOut();
    router.push("/sign-in");
    router.refresh();
  };

  const floatingWhatsApp = (
    <a
      href="https://wa.me/250790741424"
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat on WhatsApp"
      title="WhatsApp"
      className="no-print fixed bottom-20 right-3 z-40 flex h-13 w-13 items-center justify-center rounded-full bg-[#25D366] text-white shadow-md transition-transform duration-150 hover:scale-105 active:scale-95 sm:right-4 sm:h-14 sm:w-14 md:bottom-6 md:right-6"
    >
      <WhatsAppIcon className="h-7 w-7" />
    </a>
  );

  const isAuthPage = pathname === "/sign-in" || pathname === "/accept-invite";
  if (isAuthPage) {
    return (
      <main className="min-h-screen">
        {children}
        {floatingWhatsApp}
      </main>
    );
  }

  const navItems = [
    { href: "/", label: t.nav.home, match: (p: string) => p === "/" },
    { href: "/tree", label: t.nav.tree, match: (p: string) => p.startsWith("/tree") },
    {
      href: "/members",
      label: t.nav.directory,
      match: (p: string) => p.startsWith("/members") || p.startsWith("/add-member"),
    },
    {
      href: "/photos",
      label: t.nav.photos,
      match: (p: string) => p.startsWith("/photos") || p.startsWith("/upload"),
    },
    {
      href: "/branches",
      label: t.nav.branches,
      match: (p: string) => p.startsWith("/branches"),
    },
    {
      href: "/related",
      label: t.nav.related,
      match: (p: string) => p.startsWith("/related"),
    },
    ...(user?.role === "ADMIN"
      ? [{ href: "/admin/review", label: t.nav.admin, match: (p: string) => p.startsWith("/admin") }]
      : []),
    {
      href: "/account",
      label: t.nav.account,
      match: (p: string) => p.startsWith("/account"),
    },
  ];

  const mobileNav = [
    { href: "/", label: t.nav.home, icon: Home, match: (p: string) => p === "/" },
    { href: "/tree", label: t.nav.tree, icon: GitFork, match: (p: string) => p.startsWith("/tree") },
    {
      href: "/members",
      label: t.nav.directory,
      icon: Users,
      match: (p: string) => p.startsWith("/members"),
    },
    {
      href: "/photos",
      label: t.nav.photos,
      icon: Images,
      match: (p: string) => p.startsWith("/photos") || p.startsWith("/upload"),
    },
    user?.role === "ADMIN" || user?.role === "EDITOR"
      ? {
          href: "/add-member",
          label: t.nav.add,
          icon: PlusCircle,
          match: (p: string) => p.startsWith("/add-member"),
        }
      : {
          href: "/related",
          label: t.nav.related,
          icon: Share2,
          match: (p: string) => p.startsWith("/related"),
        },
  ];

  return (
    <div className="flex min-h-screen w-full max-w-full flex-col overflow-x-clip text-ink">
      {/* Top Header */}
      <header className="no-print sticky top-0 z-30 w-full border-b border-white-chocolate-border bg-white-chocolate">
        <div className="mx-auto flex h-[60px] max-w-[1200px] items-center justify-between gap-2 px-3 sm:h-[68px] sm:gap-4 sm:px-8 lg:px-14">
          <Link
            href="/"
            className="group inline-flex min-w-0 flex-1 items-center gap-2 font-serif text-[16px] font-semibold leading-6 text-ink transition-colors duration-150 hover:text-forest md:flex-none sm:text-[19px]"
          >
            <BrandMark />
            <span className="truncate">{familyTitle}</span>
          </Link>

          <nav aria-label="Main" className="hidden md:flex shrink-0 items-center gap-0.5 lg:gap-2">
            {navItems.map((item) => {
              const active = item.match(pathname);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`relative rounded-[6px] px-2 py-2 text-[13.5px] leading-5 transition-all duration-150 whitespace-nowrap lg:px-2.5 lg:text-[15px] after:absolute after:bottom-0.5 after:left-2 after:right-2 after:h-[2px] after:bg-forest after:transition-transform after:duration-200 after:origin-left ${
                    active
                      ? "bg-canvas/70 font-semibold text-ink after:scale-x-100"
                      : "text-muted hover:bg-white-chocolate-hover/70 hover:text-ink after:scale-x-0 hover:after:scale-x-100"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              aria-label={t.common.help}
              title={t.common.help}
              className="ml-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] border border-transparent text-muted transition-all duration-150 hover:border-white-chocolate-border hover:bg-white-chocolate-hover hover:text-ink cursor-pointer lg:h-10 lg:w-10"
            >
              <HelpCircle className="h-[18px] w-[18px] lg:h-[19px] lg:w-[19px]" />
            </button>
            {user && (
              <button
                type="button"
                onClick={() => void handleSignOut()}
                disabled={signingOut}
                title={t.common.signOut}
                className="ml-1 inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[6px] border border-white-chocolate-border bg-canvas/80 px-2.5 py-1.5 text-[13px] font-semibold text-ink transition-all duration-150 hover:border-error/40 hover:bg-error-soft hover:text-error disabled:opacity-50 cursor-pointer whitespace-nowrap lg:h-[38px] lg:px-3 lg:text-[14px]"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span className="hidden lg:inline">{signingOut ? "..." : t.common.signOut}</span>
              </button>
            )}
          </nav>

          {/* Compact phone top controls */}
          <div className="flex shrink-0 items-center gap-1 md:hidden">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="inline-flex h-9 items-center gap-1.5 rounded-[6px] border border-white-chocolate-border bg-canvas/85 px-2.5 text-[13px] font-semibold text-ink transition-colors duration-150 hover:bg-white-chocolate-hover cursor-pointer"
            >
              <Menu className="h-4 w-4" />
              <span>Menu</span>
            </button>
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              aria-label={t.common.help}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] text-muted transition-colors duration-150 hover:bg-white-chocolate-hover hover:text-ink cursor-pointer"
            >
              <HelpCircle className="h-[18px] w-[18px]" />
            </button>
            {user && (
              <button
                type="button"
                onClick={() => void handleSignOut()}
                disabled={signingOut}
                aria-label={t.common.signOut}
                title={t.common.signOut}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] border border-white-chocolate-border bg-canvas/80 text-ink transition-colors duration-150 hover:bg-error-soft hover:text-error disabled:opacity-50 cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        key={pathname}
        className="animate-page-enter mx-auto w-full min-w-0 max-w-[1200px] flex-1 overflow-x-clip px-3.5 pb-12 pt-6 sm:px-8 sm:pt-10 lg:px-14"
      >
        {children}
      </main>

      {/* Quiet Lineage Footer — matches header */}
      <footer className="no-print mt-auto w-full border-t border-white-chocolate-border bg-white-chocolate">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 px-4 pb-24 pt-5 text-[13px] text-muted sm:px-8 sm:text-[14px] md:min-h-[64px] md:py-4 lg:px-14">
          <p className="font-serif text-[15px] font-semibold text-ink">
            Roots · Trunk · Branches · Leaves
          </p>
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/guide" className="text-muted transition-colors hover:text-ink hover:underline">
              Step-by-step guide
            </Link>
            <Link href="/related" className="text-muted transition-colors hover:text-ink hover:underline">
              {t.nav.related}
            </Link>
            <Link href="/account#privacy" className="text-muted transition-colors hover:text-ink hover:underline">
              Privacy & fam notice
            </Link>
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              className="text-muted transition-colors hover:text-ink hover:underline cursor-pointer"
            >
              {t.common.help}
            </button>
          </div>
        </div>
      </footer>

      {floatingWhatsApp}

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile"
        className="no-print fixed bottom-0 left-0 right-0 z-40 w-full overflow-hidden border-t border-white-chocolate-border bg-white-chocolate md:hidden"
      >
        <div className="mx-auto flex h-[64px] max-w-[640px] items-center justify-between px-1 sm:px-2">
          {mobileNav.map((item) => {
            const Icon = item.icon;
            const active = item.match(pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative flex min-h-[48px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-[6px] px-1 text-[11px] transition-colors duration-150 sm:text-[12px] ${
                  active ? "font-semibold text-forest" : "text-muted hover:text-ink"
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 left-3 right-3 h-[2px] bg-forest"
                  />
                )}
                <Icon className="h-5 w-5" strokeWidth={active ? 2.2 : 1.75} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Mobile Full Navigation Menu Drawer */}
      <Dialog
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        title={familyTitle}
      >
        <nav aria-label="Full mobile menu" className="space-y-1.5">
          {[
            ...navItems,
            ...(user?.role === "ADMIN" || user?.role === "EDITOR"
              ? [
                  { href: "/add-member", label: "Add a person", match: (p: string) => p.startsWith("/add-member") },
                  { href: "/upload", label: t.nav.addPhotos, match: (p: string) => p.startsWith("/upload") },
                ]
              : []),
            { href: "/guide", label: "Step-by-step guide", match: (p: string) => p.startsWith("/guide") },
          ].map((item) => {
            const active = item.match(pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className={`block rounded-[6px] px-4 py-3 text-[16px] transition-colors ${
                  active
                    ? "bg-forest font-semibold text-[#FAF8F5]"
                    : "bg-linen text-ink hover:bg-linen-deep"
                }`}
              >
                {item.label}
              </Link>
            );
          })}

          {user?.role === "ADMIN" && (
            <div className="mt-3 space-y-1.5 border-t border-border-soft pt-3">
              <p className="px-2 text-[13px] font-semibold text-muted">Admin Stewardship</p>
              {[
                { href: "/admin/review", label: "Waiting for review" },
                { href: "/admin/invites", label: "Invites & Admin delegation" },
                { href: "/admin/audit-log", label: "Audit log" },
                { href: "/admin/export", label: "Export, Backup & GEDCOM" },
              ].map((adm) => (
                <Link
                  key={adm.href}
                  href={adm.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`block rounded-[6px] px-4 py-2.5 text-[15px] ${
                    pathname === adm.href
                      ? "bg-forest font-semibold text-[#FAF8F5]"
                      : "bg-white-chocolate text-ink hover:bg-white-chocolate-hover"
                  }`}
                >
                  {adm.label}
                </Link>
              ))}
            </div>
          )}

          {user && (
            <div className="pt-3 border-t border-border-soft">
              <Button
                variant="destructive"
                className="w-full"
                disabled={signingOut}
                onClick={() => {
                  setMobileMenuOpen(false);
                  void handleSignOut();
                }}
              >
                <LogOut className="h-4 w-4" />
                <span>{signingOut ? "..." : t.common.signOut}</span>
              </Button>
            </div>
          )}
        </nav>
      </Dialog>

      {/* Quiet Help Drawer / Dialog */}
      <Dialog open={helpOpen} onClose={() => setHelpOpen(false)} title={t.quickGuide.title}>
        <div className="space-y-3.5 text-[16px] leading-relaxed text-ink">
          <div className="rounded-[6px] border border-border-soft/70 bg-linen p-4">
            <p className="font-serif text-[16px] font-semibold text-forest">1.</p>
            <p className="mt-1">{t.quickGuide.step1}</p>
          </div>
          <div className="rounded-[6px] border border-border-soft/70 bg-linen p-4">
            <p className="font-serif text-[16px] font-semibold text-forest">2.</p>
            <p className="mt-1">{t.quickGuide.step2}</p>
          </div>
          <div className="rounded-[6px] border border-border-soft/70 bg-linen p-4">
            <p className="font-serif text-[16px] font-semibold text-forest">3.</p>
            <p className="mt-1">{t.quickGuide.step3}</p>
          </div>
          <div className="rounded-[6px] border border-white-chocolate-border bg-white-chocolate p-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[14px] font-semibold text-ink">Need help from a fam steward?</p>
            <div className="flex items-center gap-2.5">
              <a
                href="https://wa.me/250790741424"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="WhatsApp"
                title="WhatsApp"
                className="inline-flex h-11 w-11 items-center justify-center rounded-[6px] border border-border-soft bg-canvas text-[#25D366] transition-all duration-150 hover:border-forest/50 hover:bg-linen-deep"
              >
                <WhatsAppIcon className="h-5 w-5" />
              </a>
              <a
                href="mailto:shaniamutesi01@gmail.com"
                aria-label="Email"
                title="Email"
                className="inline-flex h-11 w-11 items-center justify-center rounded-[6px] border border-border-soft bg-canvas text-forest transition-all duration-150 hover:border-forest/50 hover:bg-linen-deep"
              >
                <Mail className="h-5 w-5" />
              </a>
            </div>
          </div>
          <div className="flex flex-wrap justify-between gap-3 pt-2">
            <div className="flex flex-wrap gap-4">
              <Link
                href="/guide"
                onClick={() => setHelpOpen(false)}
                className="inline-flex min-h-[44px] items-center text-[15px] font-semibold text-forest hover:underline"
              >
                Full step-by-step guide
              </Link>
              <Link
                href="/account#privacy"
                onClick={() => setHelpOpen(false)}
                className="inline-flex min-h-[44px] items-center text-[15px] font-semibold text-muted hover:text-ink hover:underline"
              >
                Privacy & fam notice
              </Link>
            </div>
            <Button variant="quiet" onClick={() => setHelpOpen(false)}>
              {t.common.close}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
