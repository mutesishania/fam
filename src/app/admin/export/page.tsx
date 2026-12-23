"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AdminShell } from "@/components/AdminShell";
import { Button, LinkButton } from "@/components/ui/Button";
import { Field, inputClass } from "@/components/ui/Field";

interface KinshipTerm {
  key: string;
  mine: string;
  yours: string;
  theirs: string;
  english: string;
  french: string;
}

export default function AdminExportPage() {
  const [gedPreview, setGedPreview] = useState<{
    individualCount: number;
    familyCount: number;
    sampleNames: string[];
  } | null>(null);
  const [gedContent, setGedContent] = useState("");
  const [branchName, setBranchName] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [terms, setTerms] = useState<KinshipTerm[]>([]);
  const [showTerms, setShowTerms] = useState(false);

  useEffect(() => {
    fetch("/api/admin/kinship")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setTerms(d.terms || []));
  }, []);

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr("");
    setMsg("");
    const text = await file.text();
    setGedContent(text);
    const res = await fetch("/api/admin/import/gedcom", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: text, dryRun: true }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || "Could not read this GEDCOM file.");
      setGedPreview(null);
      return;
    }
    setGedPreview(data);
  };

  const handleConfirmImport = async () => {
    setErr("");
    const res = await fetch("/api/admin/import/gedcom", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        content: gedContent,
        branchName: branchName.trim() || undefined,
        dryRun: false,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || "Import failed.");
      return;
    }
    setGedPreview(null);
    setGedContent("");
    setMsg(`Imported ${data.importedPeople} people and ${data.importedLinks} family links.`);
  };

  const handleMediaZip = async () => {
    const res = await fetch("/api/media/download", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ all: true }),
    });
    if (!res.ok) {
      const d = await res.json();
      setErr(d.error || "No media to export yet.");
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "family-media-archive.zip";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveTerm = async (term: KinshipTerm) => {
    const res = await fetch("/api/admin/kinship", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(term),
    });
    if (res.ok) setMsg(`Saved kinship term: ${term.english}`);
  };

  return (
    <AdminShell>
      <div className="min-w-0 w-full space-y-10">
        <div>
          <h1 className="font-serif text-[30px] font-semibold leading-9 text-ink">
            Export and backup
          </h1>
          <p className="mt-1 text-[15px] text-muted">
            Your family archive is portable for life in open formats.
          </p>
        </div>

        {msg && <p role="status" className="rounded-[6px] bg-forest-soft px-4 py-3 text-[15px] text-forest">{msg}</p>}
        {err && <p role="alert" className="rounded-[6px] bg-error-soft px-4 py-3 text-[15px] text-error">{err}</p>}

        {/* Exports */}
        <section className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-[6px] bg-linen p-5 space-y-3">
            <h2 className="font-serif text-[20px] font-semibold text-ink">GEDCOM 7.0 lineage</h2>
            <p className="text-[14px] text-muted">Open standard file that any genealogy program can open.</p>
            <a
              href="/api/admin/export/gedcom"
              className="inline-flex min-h-[44px] items-center rounded-[6px] bg-forest px-5 text-[15px] font-semibold text-[#FAF8F5] hover:bg-forest-dark"
            >
              Download GEDCOM
            </a>
          </div>

          <div className="rounded-[6px] bg-linen p-5 space-y-3">
            <h2 className="font-serif text-[20px] font-semibold text-ink">Names spreadsheet</h2>
            <p className="text-[14px] text-muted">CSV table of every relative, alternate name, branch, and place.</p>
            <a
              href="/api/admin/export/csv"
              className="inline-flex min-h-[44px] items-center rounded-[6px] bg-canvas px-5 text-[15px] font-semibold text-ink hover:bg-linen-deep"
            >
              Download CSV
            </a>
          </div>

          <div className="rounded-[6px] bg-linen p-5 space-y-3">
            <h2 className="font-serif text-[20px] font-semibold text-ink">Media archive (ZIP)</h2>
            <p className="text-[14px] text-muted">Every approved photo and recording with a names index.</p>
            <Button variant="quiet" onClick={handleMediaZip}>
              Download media ZIP
            </Button>
          </div>

          <div className="rounded-[6px] bg-linen p-5 space-y-3">
            <h2 className="font-serif text-[20px] font-semibold text-ink">Printable family book</h2>
            <p className="text-[14px] text-muted">Clean print layout with portraits and stories ready to save as PDF.</p>
            <LinkButton href="/admin/export/book" variant="quiet">
              Open family book
            </LinkButton>
          </div>
        </section>

        {/* GEDCOM Import */}
        <section className="space-y-4 border-t border-border-soft pt-8">
          <h2 className="font-serif text-[24px] font-semibold text-ink">Import a GEDCOM file</h2>
          <p className="text-[15px] text-muted">
            Supports GEDCOM 5.5.1 and 7.0 files. You can preview the count before importing.
          </p>
          <input
            type="file"
            accept=".ged,.txt"
            onChange={handleFilePick}
            className="block w-full text-[15px] text-muted file:mr-4 file:min-h-[44px] file:rounded-[6px] file:border-0 file:bg-linen file:px-4 file:py-2 file:font-semibold file:text-ink hover:file:bg-linen-deep cursor-pointer"
          />

          {gedPreview && (
            <div className="rounded-[6px] bg-linen p-5 space-y-4">
              <p className="text-[16px] text-ink">
                Found <strong className="tabular-nums">{gedPreview.individualCount}</strong> people and{" "}
                <strong className="tabular-nums">{gedPreview.familyCount}</strong> family groups.
              </p>
              {gedPreview.sampleNames.length > 0 && (
                <p className="text-[14px] text-muted">
                  Sample: {gedPreview.sampleNames.join(", ")}
                </p>
              )}
              <Field label="Branch name for imported relatives (optional)" htmlFor="imp-br">
                <input
                  id="imp-br"
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  placeholder="Imported lineage"
                  className={`${inputClass} max-w-sm`}
                />
              </Field>
              <div className="flex gap-3">
                <Button onClick={handleConfirmImport}>Import into archive</Button>
                <Button variant="quiet" onClick={() => setGedPreview(null)}>Cancel</Button>
              </div>
            </div>
          )}
        </section>

        {/* Editable Kinyarwanda kinship terms */}
        <section className="space-y-4 border-t border-border-soft pt-8">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-serif text-[22px] font-semibold text-ink">Kinyarwanda kinship terms</h2>
              <p className="text-[14px] text-muted">Elders can refine any term used by the relationship finder.</p>
            </div>
            <Button variant="quiet" onClick={() => setShowTerms((v) => !v)}>
              {showTerms ? "Hide terms" : "Edit terms"}
            </Button>
          </div>
          {showTerms && (
            <div className="space-y-3">
              {terms.map((term, idx) => (
                <div key={term.key} className="grid gap-2 rounded-[6px] bg-linen p-3 sm:grid-cols-[150px_1fr_1fr_1fr_auto] sm:items-center">
                  <span className="text-[14px] font-semibold text-ink">{term.english}</span>
                  <input
                    value={term.mine}
                    aria-label={`${term.english} (mine)`}
                    onChange={(e) => setTerms((p) => p.map((x, i) => (i === idx ? { ...x, mine: e.target.value } : x)))}
                    className={inputClass}
                  />
                  <input
                    value={term.yours}
                    aria-label={`${term.english} (yours)`}
                    onChange={(e) => setTerms((p) => p.map((x, i) => (i === idx ? { ...x, yours: e.target.value } : x)))}
                    className={inputClass}
                  />
                  <input
                    value={term.theirs}
                    aria-label={`${term.english} (theirs)`}
                    onChange={(e) => setTerms((p) => p.map((x, i) => (i === idx ? { ...x, theirs: e.target.value } : x)))}
                    className={inputClass}
                  />
                  <Button variant="quiet" onClick={() => handleSaveTerm(term)}>Save</Button>
                </div>
              ))}
            </div>
          )}
          <Link href="/" className="sr-only">Home</Link>
        </section>
      </div>
    </AdminShell>
  );
}
