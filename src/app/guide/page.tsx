"use client";

import React from "react";
import Link from "next/link";
import { LinkButton } from "@/components/ui/Button";
import { useApp } from "@/components/AppProvider";

export default function GuidePage() {
  const { user } = useApp();
  const isAdmin = user?.role === "ADMIN";
  const canEdit = user?.role === "ADMIN" || user?.role === "EDITOR";

  return (
    <div className="surface-card mx-auto max-w-[820px] space-y-8 p-5 sm:p-8">
      <div className="space-y-3">
        <h1 className="font-serif text-[32px] font-semibold leading-10 text-ink sm:text-[40px] sm:leading-[48px]">
          How to use Fam Lineage & Union
        </h1>
        <p className="max-w-[64ch] text-[16px] leading-relaxed text-muted">
          A simple, step-by-step guide for every relative—whether you are viewing the tree, adding
          people and photos, or helping manage the fam archive.
        </p>
      </div>

      {/* Step 1: Signing in & Account */}
      <section className="space-y-3 rounded-[6px] border border-border-soft/80 bg-linen p-6">
        <h2 className="font-serif text-[22px] font-semibold text-ink">
          Step 1 · Sign in & set your reading preferences
        </h2>
        <ol className="list-decimal space-y-2 pl-5 text-[15px] leading-relaxed text-ink">
          <li>
            Open the invitation link sent by your fam steward, enter your name, email, and a password
            (at least 10 characters). Use the eye icon to verify your password as you type.
          </li>
          <li>
            Once signed in, open{" "}
            <Link href="/account" className="font-semibold text-forest hover:underline">
              Account
            </Link>{" "}
            to switch language (<strong>English</strong>, <strong>Kinyarwanda</strong>, or{" "}
            <strong>Français</strong>), turn on <strong>Bigger text</strong> for easier reading, or
            enable <strong>Offline reading</strong> on weak connections.
          </li>
          <li>
            To leave safely on any shared device, tap the <strong>Sign out</strong> button in the top
            header bar at any time.
          </li>
        </ol>
      </section>

      {/* Step 2: Understanding Branches */}
      <section className="space-y-3 rounded-[6px] border border-border-soft/80 bg-linen p-6">
        <h2 className="font-serif text-[22px] font-semibold text-ink">
          Step 2 · Understand Branches (Households & Lines)
        </h2>
        <p className="text-[15px] leading-relaxed text-ink">
          In Rwandan fam naming, siblings often have different individual names instead of sharing a
          single surname. A <strong>Branch</strong> is simply the household or line a person belongs
          to (for example: <em>Main fam line</em>, <em>Kigali household</em>, or an elder’s line).
        </p>
        <p className="text-[15px] leading-relaxed text-muted">
          Visit{" "}
          <Link href="/branches" className="font-semibold text-forest hover:underline">
            Branches
          </Link>{" "}
          to read each branch’s story and see everyone in that line.
        </p>
      </section>

      {/* Step 3: Exploring the Tree & Directory */}
      <section className="space-y-3 rounded-[6px] border border-border-soft/80 bg-linen p-6">
        <h2 className="font-serif text-[22px] font-semibold text-ink">
          Step 3 · Explore the Tree, Profiles & Relationship Finder
        </h2>
        <ol className="list-decimal space-y-2 pl-5 text-[15px] leading-relaxed text-ink">
          <li>
            Open{" "}
            <Link href="/tree" className="font-semibold text-forest hover:underline">
              Tree
            </Link>{" "}
            to see generations from <strong>Roots</strong> (earliest ancestors) down to{" "}
            <strong>Leaves</strong>. Click any person to highlight their direct line in green and
            see their partner, parents, and children. On phones, tap any relative to move the focus
            to them, or switch to <strong>List view</strong>.
          </li>
          <li>
            Open{" "}
            <Link href="/members" className="font-semibold text-forest hover:underline">
              Directory
            </Link>{" "}
            to search by any name (including maiden names or nicknames) and see whether each person
            is living or an ancestor, along with their partner and home place.
          </li>
          <li>
            Open{" "}
            <Link href="/related" className="font-semibold text-forest hover:underline">
              Related
            </Link>{" "}
            and pick any two people to see how they connect in English, French, and Kinyarwanda
            (<em>masenge</em>, <em>marume</em>, <em>mubyara</em>, and more).
          </li>
        </ol>
      </section>

      {/* Step 4: Adding People & Photos */}
      <section className="space-y-3 rounded-[6px] border border-border-soft/80 bg-linen p-6">
        <h2 className="font-serif text-[22px] font-semibold text-ink">
          Step 4 · Add Relatives, Partners & Photos
        </h2>
        <ol className="list-decimal space-y-2 pl-5 text-[15px] leading-relaxed text-ink">
          <li>
            Tap{" "}
            <Link href="/add-member" className="font-semibold text-forest hover:underline">
              Add a person
            </Link>
            . Only <strong>Display name</strong> and <strong>Branch</strong> are required—add a
            profile photo, partner, parents, home place, or life story whenever you know them.
          </li>
          <li>
            To upload many event photos at once, open{" "}
            <Link href="/upload" className="font-semibold text-forest hover:underline">
              Add photos
            </Link>
            , name the event once, select your pictures, and wait for <em>“photos are safe”</em>.
            Location metadata is stripped automatically for privacy.
          </li>
          <li>
            On{" "}
            <Link href="/photos" className="font-semibold text-forest hover:underline">
              Photos
            </Link>
            , check the <strong>Who is this?</strong> tab to help tag unnamed relatives, or select
            photos to download as a ZIP file.
          </li>
        </ol>
        {!canEdit && (
          <p className="text-[14px] text-muted">
            Note: Your account is currently <strong>View-only</strong>. Ask a fam steward via the
            WhatsApp button if you would like Editor access to add relatives or photos.
          </p>
        )}
      </section>

      {/* Step 5: For Admins / Stewards */}
      {isAdmin && (
        <section className="space-y-3 rounded-[6px] border border-white-chocolate-border bg-white-chocolate p-6">
          <h2 className="font-serif text-[22px] font-semibold text-ink">
            Step 5 · Fam Steward (Admin) Guide
          </h2>
          <ol className="list-decimal space-y-2 pl-5 text-[15px] leading-relaxed text-ink">
            <li>
              <strong>Invite & Delegate:</strong> Go to{" "}
              <Link href="/admin/invites" className="font-semibold text-forest hover:underline">
                Admin → Invites and roles
              </Link>{" "}
              to create single-use invite links (valid 3 days), promote a trusted relative with{" "}
              <strong>Delegate Admin</strong>, or suspend/delete an account so it can no longer log
              in.
            </li>
            <li>
              <strong>Review & Merge:</strong> Go to{" "}
              <Link href="/admin/review" className="font-semibold text-forest hover:underline">
                Admin → Waiting for review
              </Link>{" "}
              to compare editor proposals side by side, approve photo batches in one click, or merge
              duplicate records safely.
            </li>
            <li>
              <strong>Backup & GEDCOM:</strong> Go to{" "}
              <Link href="/admin/export" className="font-semibold text-forest hover:underline">
                Admin → Export and backup
              </Link>{" "}
              to download GEDCOM 7.0, CSV spreadsheets, media ZIPs, or a printable fam book PDF, or
              import an existing GEDCOM file.
            </li>
          </ol>
        </section>
      )}

      <div className="flex flex-wrap gap-3">
        <LinkButton href="/" variant="primary">
          Back to Home
        </LinkButton>
        <LinkButton href="/tree" variant="quiet">
          Open Lineage Tree
        </LinkButton>
      </div>
    </div>
  );
}
