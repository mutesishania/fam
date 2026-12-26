"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { Button } from "@/components/ui/Button";
import { inputClass } from "@/components/ui/Field";

interface ReviewPayload {
  requests: Array<{
    id: string;
    entityType: string;
    entityId: string | null;
    payload: Record<string, unknown>;
    status: string;
    baseVersion: number | null;
    hasConflict: boolean;
    createdAt: string;
    submittedBy: { name: string; email: string };
    currentMember: Record<string, unknown> | null;
  }>;
  photoBatches: Array<{
    batchId: string;
    albumTitle: string | null;
    count: number;
    sampleIds: string[];
  }>;
  duplicates: Array<{
    a: { id: string; fullName: string; birthYear: number | null };
    b: { id: string; fullName: string; birthYear: number | null };
    reason: string;
    score: number;
  }>;
  mergedRecords: Array<{
    id: string;
    fullName: string;
    mergedInto: { fullName: string } | null;
  }>;
}

const COMPARE_FIELDS = [
  { key: "fullName", label: "Name" },
  { key: "birthYear", label: "Birth year" },
  { key: "originPlace", label: "Birthplace" },
  { key: "currentPlace", label: "Current place" },
  { key: "bio", label: "Life story" },
];

export default function AdminReviewPage() {
  const [data, setData] = useState<ReviewPayload | null>(null);
  const [noteById, setNoteById] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/admin/reviews");
    if (res.ok) setData(await res.json());
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (body: Record<string, unknown>, message: string) => {
    const res = await fetch("/api/admin/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) {
      setMsg(message);
      load();
    }
  };

  const pending = data?.requests.filter((r) => r.status === "PENDING") ?? [];

  return (
    <AdminShell>
      <div className="space-y-10">
        <div>
          <h1 className="font-serif text-[30px] font-semibold leading-9 text-ink">
            Waiting for review
          </h1>
          <p className="mt-1 text-[15px] text-muted">
            Nothing reaches the published tree until a steward approves it.
          </p>
        </div>

        {msg && (
          <p role="status" className="rounded-[6px] bg-forest-soft px-4 py-3 text-[15px] text-forest">
            {msg}
          </p>
        )}

        {loading ? (
          <div className="h-32 rounded-[6px] bg-linen" />
        ) : (
          <>
            {/* Change requests */}
            <section className="space-y-6">
              {pending.length === 0 ? (
                <div className="rounded-[6px] bg-linen p-6 text-[15px] text-muted">
                  All caught up. No pending edits waiting for review.
                </div>
              ) : (
                pending.map((req) => (
                  <div key={req.id} className="space-y-4 border-b border-border-soft pb-8">
                    <div>
                      <h2 className="font-serif text-[22px] font-semibold text-ink">
                        {String(req.payload.fullName || req.currentMember?.fullName || "Family record")}
                      </h2>
                      <p className="text-[14px] text-muted">
                        {req.entityType === "CREATE_MEMBER" ? "New person proposed" : "Edit proposed"} by{" "}
                        {req.submittedBy.name} · {new Date(req.createdAt).toLocaleDateString()}
                      </p>
                      {req.hasConflict && (
                        <p className="mt-2 rounded-[6px] bg-caution-soft px-3 py-2 text-[14px] text-caution">
                          This record changed after the edit started. Compare the values carefully before approving.
                        </p>
                      )}
                    </div>

                    <div className="overflow-x-auto rounded-[6px] bg-linen">
                      <table className="w-full text-left text-[15px]">
                        <thead>
                          <tr className="border-b border-border-soft">
                            <th className="px-4 py-3 font-semibold text-ink">Field</th>
                            <th className="px-4 py-3 font-semibold text-ink">Published now</th>
                            <th className="px-4 py-3 font-semibold text-ink">Proposed</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border-soft/60">
                          {COMPARE_FIELDS.map((f) => {
                            const oldVal = req.currentMember?.[f.key];
                            const newVal = req.payload[f.key];
                            if (req.entityType === "UPDATE_MEMBER" && String(oldVal ?? "") === String(newVal ?? "")) {
                              return null;
                            }
                            if (req.entityType === "CREATE_MEMBER" && !newVal) return null;
                            return (
                              <tr key={f.key}>
                                <td className="px-4 py-3 text-muted">{f.label}</td>
                                <td className="px-4 py-3 text-ink">{String(oldVal ?? "—")}</td>
                                <td className="px-4 py-3 font-semibold text-forest">{String(newVal ?? "—")}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <Button onClick={() => act({ action: "APPROVE", id: req.id, note: noteById[req.id] }, "Change approved and published.")}>
                        Approve change
                      </Button>
                      <input
                        placeholder="Optional note when returning"
                        value={noteById[req.id] || ""}
                        onChange={(e) => setNoteById((p) => ({ ...p, [req.id]: e.target.value }))}
                        className={`${inputClass} w-full sm:w-64`}
                      />
                      <Button
                        variant="quiet"
                        onClick={() => act({ action: "REJECT", id: req.id, note: noteById[req.id] }, "Change returned with note.")}
                      >
                        Send back with a note
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </section>

            {/* Photo batch approvals */}
            {data && data.photoBatches.length > 0 && (
              <section className="space-y-4">
                <h2 className="font-serif text-[24px] font-semibold text-ink">Photo batches awaiting approval</h2>
                <div className="space-y-3">
                  {data.photoBatches.map((batch) => (
                    <div
                      key={batch.batchId}
                      className="flex flex-wrap items-center justify-between gap-4 rounded-[6px] bg-linen p-4"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex gap-1">
                          {batch.sampleIds.map((sid) => (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              key={sid}
                              src={`/api/media/${sid}?size=160`}
                              alt="Pending photo"
                              className="h-12 w-12 rounded-[4px] object-cover"
                            />
                          ))}
                        </div>
                        <div>
                          <p className="font-semibold text-ink">{batch.albumTitle}</p>
                          <p className="text-[14px] text-muted tabular-nums">
                            {batch.count} {batch.count === 1 ? "photo" : "photos"}
                          </p>
                        </div>
                      </div>
                      <Button
                        onClick={() =>
                          act({ action: "APPROVE_BATCH", batchId: batch.batchId }, "Photo batch approved.")
                        }
                      >
                        Approve whole batch
                      </Button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Possible duplicates */}
            <section className="space-y-4 border-t border-border-soft pt-8">
              <h2 className="font-serif text-[24px] font-semibold text-ink">Possible duplicates</h2>
              {!data || data.duplicates.length === 0 ? (
                <p className="text-[15px] text-muted">No likely duplicate entries detected right now.</p>
              ) : (
                <div className="space-y-3">
                  {data.duplicates.map((pair) => (
                    <div
                      key={`${pair.a.id}-${pair.b.id}`}
                      className="flex flex-wrap items-center justify-between gap-4 rounded-[6px] bg-linen p-4"
                    >
                      <div>
                        <p className="font-serif text-[18px] font-semibold text-ink">
                          {pair.a.fullName} {pair.a.birthYear ? `(${pair.a.birthYear})` : ""} ·{" "}
                          {pair.b.fullName} {pair.b.birthYear ? `(${pair.b.birthYear})` : ""}
                        </p>
                        <p className="text-[14px] text-muted">{pair.reason}</p>
                      </div>
                      <Button
                        variant="quiet"
                        onClick={() =>
                          act(
                            { action: "MERGE", survivorId: pair.a.id, loserId: pair.b.id },
                            `Merged into ${pair.a.fullName}. History was kept and can be undone.`
                          )
                        }
                      >
                        Keep {pair.a.fullName}
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              {data && data.mergedRecords.length > 0 && (
                <div className="pt-4 space-y-2">
                  <p className="text-[14px] font-semibold text-muted">Previously merged (reversible)</p>
                  {data.mergedRecords.map((m) => (
                    <div key={m.id} className="flex items-center justify-between rounded-[6px] bg-canvas border border-border-soft px-4 py-2 text-[14px]">
                      <span>
                        {m.fullName} merged into {m.mergedInto?.fullName}
                      </span>
                      <button
                        type="button"
                        onClick={() => act({ action: "UNDO_MERGE", loserId: m.id }, "Merge undone.")}
                        className="font-semibold text-forest hover:underline cursor-pointer"
                      >
                        Undo merge
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </AdminShell>
  );
}
