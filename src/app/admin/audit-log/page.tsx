"use client";

import React, { useEffect, useState } from "react";
import { AdminShell } from "@/components/AdminShell";
import { selectClass } from "@/components/ui/Field";

interface LogEntry {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  createdAt: string;
  actor: { id: string; name: string };
  changes: Record<string, unknown>;
}

export default function AdminAuditLogPage() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [actors, setActors] = useState<Array<{ id: string; name: string }>>([]);
  const [entityType, setEntityType] = useState("");
  const [actorId, setActorId] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    const sp = new URLSearchParams();
    if (entityType) sp.set("entityType", entityType);
    if (actorId) sp.set("actorId", actorId);
    fetch(`/api/admin/audit-log?${sp.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setLogs(d.logs || []);
        setActors(d.actors || []);
      });
  }, [entityType, actorId]);

  return (
    <AdminShell>
      <div className="space-y-6">
        <div>
          <h1 className="font-serif text-[30px] font-semibold leading-9 text-ink">
            Audit log
          </h1>
          <p className="mt-1 text-[15px] text-muted">
            Append-only history of every change made to the archive.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <select value={entityType} onChange={(e) => setEntityType(e.target.value)} className={`${selectClass} w-48`}>
            <option value="">All records</option>
            <option value="FamilyMember">People</option>
            <option value="Branch">Branches</option>
            <option value="Relationship">Relationships</option>
            <option value="Media">Photos & audio</option>
            <option value="ChangeRequest">Reviews</option>
            <option value="InviteToken">Invites</option>
            <option value="User">Accounts</option>
            <option value="Archive">Exports & imports</option>
          </select>
          <select value={actorId} onChange={(e) => setActorId(e.target.value)} className={`${selectClass} w-48`}>
            <option value="">Everyone</option>
            {actors.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
        </div>

        <div className="divide-y divide-border-soft rounded-[6px] bg-linen px-4">
          {logs.length === 0 ? (
            <p className="py-6 text-[15px] text-muted">No matching activity recorded.</p>
          ) : (
            logs.map((entry) => (
              <div key={entry.id} className="py-3.5 text-[14px]">
                <button
                  type="button"
                  onClick={() => setExpanded((cur) => (cur === entry.id ? null : entry.id))}
                  className="flex w-full flex-wrap items-center justify-between gap-2 text-left cursor-pointer"
                >
                  <span>
                    <span className="font-semibold text-ink">{entry.action}</span>{" "}
                    <span className="text-muted">on {entry.entityType} by</span>{" "}
                    <span className="font-semibold text-ink">{entry.actor.name}</span>
                  </span>
                  <span className="tabular-nums text-muted">
                    {new Date(entry.createdAt).toLocaleString()}
                  </span>
                </button>
                {expanded === entry.id && (
                  <pre className="mt-3 max-w-full overflow-x-auto whitespace-pre-wrap break-words rounded-[6px] bg-canvas p-3 text-[12px] text-ink">
                    {JSON.stringify(entry.changes, null, 2)}
                  </pre>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </AdminShell>
  );
}
