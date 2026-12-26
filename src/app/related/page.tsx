"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Avatar } from "@/components/ui/Avatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { LinkButton } from "@/components/ui/Button";
import { Field, selectClass } from "@/components/ui/Field";
import { PersonSearch, type PersonOption } from "@/components/ui/PersonSearch";

interface RelatedResult {
  connected: boolean;
  english: string;
  kinyarwanda: string;
  french: string;
  explanation: string;
  viaMarriage: boolean;
  path: Array<{
    memberId: string;
    relationFromPrev: string;
    member: { id: string; fullName: string; portraitId: string | null; birthYear: number | null } | null;
  }>;
}

function RelatedContent() {
  const sp = useSearchParams();
  const { user, t } = useApp();
  const [members, setMembers] = useState<PersonOption[]>([]);
  const [a, setA] = useState(sp.get("a") || user?.linkedMemberId || "");
  const [b, setB] = useState(sp.get("b") || "");
  const [speaker, setSpeaker] = useState<"mine" | "yours" | "theirs">("mine");
  const [result, setResult] = useState<RelatedResult | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const query = new URLSearchParams();
    if (a) query.set("a", a);
    if (b) query.set("b", b);
    query.set("speaker", speaker);
    fetch(`/api/related?${query.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        setMembers(data.members || []);
        setResult(data.result || null);
      })
      .finally(() => setLoaded(true));
  }, [a, b, speaker]);

  if (loaded && members.length < 2) {
    return (
      <EmptyState
        title="Add at least two relatives first"
        description="Once you have recorded parents, partners, or children in the family archive, you can see how any two people are related."
        action={
          user?.role === "ADMIN" || user?.role === "EDITOR" ? (
            <LinkButton href="/add-member">Add a person</LinkButton>
          ) : undefined
        }
      />
    );
  }

  return (
    <div className="surface-card mx-auto max-w-[780px] space-y-8 p-5 sm:p-8">
      <div>
        <h1 className="font-serif text-[30px] font-semibold leading-9 text-ink sm:text-[40px] sm:leading-[48px]">
          {t.related.title}
        </h1>
        <p className="mt-2 max-w-[58ch] text-[16px] text-muted">{t.related.subtitle}</p>
      </div>

      <div className="grid gap-4 rounded-[6px] bg-linen p-6 sm:grid-cols-[1fr_1fr_170px]">
        <Field label={t.related.firstPerson} htmlFor="rel-a">
          <PersonSearch id="rel-a" options={members} value={a} onChange={setA} placeholder="Search person" />
        </Field>
        <Field label={t.related.secondPerson} htmlFor="rel-b">
          <PersonSearch id="rel-b" options={members} value={b} onChange={setB} placeholder="Search relative" />
        </Field>
        <Field label={t.related.perspective} htmlFor="rel-speaker">
          <select
            id="rel-speaker"
            value={speaker}
            onChange={(e) => setSpeaker(e.target.value as "mine" | "yours" | "theirs")}
            className={selectClass}
          >
            <option value="mine">{t.related.mine}</option>
            <option value="yours">{t.related.yours}</option>
            <option value="theirs">{t.related.theirs}</option>
          </select>
        </Field>
      </div>

      {result && (
        <div className="space-y-6 rounded-[6px] border border-border-soft bg-canvas p-6 sm:p-8">
          <div>
            <p className="font-serif text-[28px] font-semibold leading-9 text-forest">
              {result.kinyarwanda}
            </p>
            <p className="mt-1 text-[18px] font-semibold text-ink">
              {result.english} <span className="font-normal text-muted">· {result.french}</span>
            </p>
            <p className="mt-3 max-w-[62ch] text-[16px] leading-relaxed text-muted">
              {result.explanation}
            </p>
          </div>

          {result.path.length > 0 && (
            <div className="space-y-3 border-t border-border-soft pt-5">
              <h2 className="font-serif text-[19px] font-semibold text-ink">{t.related.pathTitle}</h2>
              <div className="flex flex-wrap items-center gap-3">
                {result.path.map((step, idx) => (
                  <React.Fragment key={`${step.memberId}-${idx}`}>
                    {idx > 0 && (
                      <span className="inline-flex items-center gap-1 text-[13px] text-clay font-semibold">
                        <ArrowRight className="h-4 w-4" />
                        {step.relationFromPrev === "PARENT"
                          ? "parent"
                          : step.relationFromPrev === "CHILD"
                            ? "child"
                            : "partner"}
                      </span>
                    )}
                    {step.member && (
                      <Link
                        href={`/members/${step.member.id}`}
                        className="group flex items-center gap-2.5 rounded-[6px] border border-transparent bg-linen px-3 py-2 transition-all duration-150 hover:border-border-soft hover:bg-linen-deep"
                      >
                        <Avatar name={step.member.fullName} portraitId={step.member.portraitId} size="sm" />
                        <span className="font-serif text-[15px] font-semibold text-ink transition-colors group-hover:text-forest">
                          {step.member.fullName}
                        </span>
                      </Link>
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function RelatedPage() {
  return (
    <React.Suspense fallback={<div className="h-48 rounded-[6px] bg-linen" />}>
      <RelatedContent />
    </React.Suspense>
  );
}
