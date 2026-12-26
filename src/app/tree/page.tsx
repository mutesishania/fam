"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ReactFlow,
  Background,
  useNodesState,
  useEdgesState,
  Handle,
  Position,
  useReactFlow,
  ReactFlowProvider,
  type Node,
  type Edge,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useApp } from "@/components/AppProvider";
import { Button, LinkButton } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { inputClass, selectClass } from "@/components/ui/Field";
import { getDirectLine, type LineageRelEdge } from "@/lib/kinship";
import { formatPartialDate } from "@/lib/dates";

interface TreeNodeDTO {
  id: string;
  fullName: string;
  sex: "FEMALE" | "MALE" | "UNKNOWN";
  branchId: string;
  branchName: string;
  generation: number;
  birthYear: number | null;
  birthQualifier: "EXACT" | "ABOUT" | "BEFORE" | "AFTER" | "UNKNOWN";
  deathYear: number | null;
  isDeceased: boolean;
  isRoot: boolean;
  isLeaf: boolean;
  portraitId: string | null;
}

interface TreeEdgeDTO extends LineageRelEdge {
  startYear: number | null;
}

interface PersonCardData extends Record<string, unknown> {
  member: TreeNodeDTO;
  isSelected: boolean;
  isHighlighted: boolean;
  dimmed: boolean;
  rowLabel?: string;
}

function PersonNode({ data }: NodeProps<Node<PersonCardData>>) {
  const { member, isSelected, isHighlighted, dimmed } = data;
  const sub =
    member.birthYear && member.isDeceased && member.deathYear
      ? `${member.birthYear} – ${member.deathYear}`
      : member.birthYear
        ? `Born ${member.birthQualifier === "ABOUT" ? "about " : ""}${member.birthYear} · ${member.branchName}`
        : member.branchName;

  return (
    <div
      className={`w-[216px] rounded-[6px] px-4 py-3 transition-all duration-150 cursor-pointer ${
        isSelected
          ? "bg-forest text-[#FAF8F5] ring-2 ring-forest ring-offset-2 ring-offset-canvas"
          : isHighlighted
            ? "bg-forest-soft border-2 border-forest text-ink"
            : "bg-linen text-ink border border-border-soft/80 hover:border-forest/60 hover:bg-linen-deep/70"
      } ${dimmed ? "opacity-50" : "opacity-100"}`}
    >
      <Handle type="target" position={Position.Top} className="!opacity-0" />
      <Handle type="source" position={Position.Bottom} className="!opacity-0" />
      <Handle type="source" position={Position.Right} id="r" className="!opacity-0" />
      <Handle type="target" position={Position.Left} id="l" className="!opacity-0" />
      <div className="flex items-center justify-between gap-2">
        <p className="font-serif text-[16px] font-semibold leading-5 truncate">
          {member.fullName}
        </p>
        {member.isRoot && (
          <span
            title="Root ancestor"
            className={`h-2 w-2 shrink-0 rounded-full ${
              isSelected ? "bg-[#FAF8F5]" : "bg-clay"
            }`}
          />
        )}
      </div>
      <p
        className={`mt-1 text-[13px] leading-4 tabular-nums truncate ${
          isSelected ? "text-[#FAF8F5]/85" : "text-muted"
        }`}
      >
        {sub}
      </p>
    </div>
  );
}

const nodeTypes = { person: PersonNode };

function rowLabelFor(gen: number, maxGen: number): string {
  if (gen === 1) return "Roots";
  if (gen === maxGen && maxGen >= 3) return "Leaves";
  if (gen === 2 && maxGen >= 3) return "Trunk";
  return `Generation ${gen}`;
}

function TreeCanvasInner({
  members,
  edgesRaw,
  maxGeneration,
  selectedId,
  onSelect,
}: {
  members: TreeNodeDTO[];
  edgesRaw: TreeEdgeDTO[];
  maxGeneration: number;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const { fitView, zoomIn, zoomOut } = useReactFlow();
  const [nodes, setNodes, onNodesChange] = useNodesState<Node<PersonCardData>>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);

  const direct = useMemo(() => {
    if (!selectedId) return null;
    return getDirectLine(selectedId, edgesRaw);
  }, [selectedId, edgesRaw]);

  useEffect(() => {
    // Group by generation row, placing partners next to each other
    const byGen = new Map<number, TreeNodeDTO[]>();
    for (const m of members) {
      const list = byGen.get(m.generation) || [];
      list.push(m);
      byGen.set(m.generation, list);
    }

    const partnerOf = new Map<string, string[]>();
    for (const e of edgesRaw) {
      if (e.type === "SPOUSE") {
        partnerOf.set(e.fromMemberId, [...(partnerOf.get(e.fromMemberId) || []), e.toMemberId]);
        partnerOf.set(e.toMemberId, [...(partnerOf.get(e.toMemberId) || []), e.fromMemberId]);
      }
    }

    const placedNodes: Node<PersonCardData>[] = [];
    const ROW_GAP = 148;
    const COL_GAP = 250;

    const gens = Array.from(byGen.keys()).sort((a, b) => a - b);
    for (const g of gens) {
      const row = byGen.get(g)!.sort((a, b) => (a.birthYear || 9999) - (b.birthYear || 9999));
      // Reorder so partners sit side by side
      const ordered: TreeNodeDTO[] = [];
      const seen = new Set<string>();
      const rowMap = new Map(row.map((m) => [m.id, m]));
      for (const m of row) {
        if (seen.has(m.id)) continue;
        seen.add(m.id);
        ordered.push(m);
        for (const pid of partnerOf.get(m.id) || []) {
          if (!seen.has(pid) && rowMap.has(pid)) {
            seen.add(pid);
            ordered.push(rowMap.get(pid)!);
          }
        }
      }

      const totalWidth = ordered.length * COL_GAP;
      const startX = -totalWidth / 2;
      const y = (g - 1) * ROW_GAP;

      ordered.forEach((m, idx) => {
        const isSelected = selectedId === m.id;
        const isHighlighted = Boolean(
          direct && (direct.ancestors.has(m.id) || direct.descendants.has(m.id))
        );
        const dimmed = Boolean(selectedId && !isSelected && !isHighlighted);

        placedNodes.push({
          id: m.id,
          type: "person",
          position: { x: startX + idx * COL_GAP, y },
          data: {
            member: m,
            isSelected,
            isHighlighted,
            dimmed,
          },
        });
      });
    }

    const placedEdges: Edge[] = edgesRaw.map((r) => {
      const active = Boolean(direct && direct.edgeIds.has(r.id));
      const isSpouse = r.type === "SPOUSE";
      return {
        id: r.id,
        source: r.fromMemberId,
        target: r.toMemberId,
        sourceHandle: isSpouse ? "r" : undefined,
        targetHandle: isSpouse ? "l" : undefined,
        type: isSpouse ? "straight" : "smoothstep",
        style: {
          stroke: active ? "#2C4C3B" : isSpouse ? "#8C6239" : "#7D847F",
          strokeWidth: active ? 3 : isSpouse ? 2 : 1.5,
          opacity: direct && !active && !isSpouse ? 0.35 : 1,
        },
      };
    });

    setNodes(placedNodes);
    setEdges(placedEdges);
    const t = setTimeout(() => fitView({ padding: 0.2, duration: 250 }), 60);
    return () => clearTimeout(t);
  }, [members, edgesRaw, selectedId, direct, setNodes, setEdges, fitView]);

  return (
    <div className="relative h-[560px] w-full overflow-hidden rounded-[6px] border border-border-soft bg-canvas">
      {/* Row labels on left */}
      <div className="pointer-events-none absolute left-4 top-4 z-10 flex flex-col gap-1 text-[13px] text-muted">
        {Array.from({ length: maxGeneration }, (_, i) => i + 1).map((g) => (
          <span key={g}>{rowLabelFor(g, maxGeneration)}</span>
        ))}
      </div>

      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={(_, n) => onSelect(n.id)}
        fitView
        minZoom={0.25}
        maxZoom={1.6}
        nodesDraggable={false}
        nodesConnectable={false}
      >
        <Background color="#DFDAD0" gap={28} size={1} />
      </ReactFlow>

      {/* Clean zoom controls matching Page 21 mockup */}
      <div className="absolute bottom-4 right-4 z-10 flex items-center gap-1 rounded-[6px] bg-linen p-1">
        <button
          type="button"
          onClick={() => zoomOut({ duration: 150 })}
          aria-label="Zoom out"
          className="h-9 w-9 rounded-[6px] text-[18px] font-semibold text-ink hover:bg-linen-deep cursor-pointer"
        >
          −
        </button>
        <button
          type="button"
          onClick={() => fitView({ padding: 0.2, duration: 200 })}
          className="h-9 rounded-[6px] px-3 text-[14px] font-semibold text-ink hover:bg-linen-deep cursor-pointer"
        >
          Fit
        </button>
        <button
          type="button"
          onClick={() => zoomIn({ duration: 150 })}
          aria-label="Zoom in"
          className="h-9 w-9 rounded-[6px] text-[18px] font-semibold text-ink hover:bg-linen-deep cursor-pointer"
        >
          +
        </button>
      </div>
    </div>
  );
}

function TreePageContent() {
  const searchParams = useSearchParams();
  const focusParam = searchParams.get("focus");
  const { user, locale, t } = useApp();

  const [nodes, setNodes] = useState<TreeNodeDTO[]>([]);
  const [edges, setEdges] = useState<TreeEdgeDTO[]>([]);
  const [branches, setBranches] = useState<Array<{ id: string; name: string }>>([]);
  const [maxGeneration, setMaxGeneration] = useState(0);
  const [branchId, setBranchId] = useState("");
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"tree" | "list">("tree");
  const [selectedId, setSelectedId] = useState<string | null>(focusParam);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (bid: string) => {
    setLoading(true);
    const res = await fetch(`/api/tree${bid ? `?branchId=${bid}` : ""}`);
    if (res.ok) {
      const data = await res.json();
      setNodes(data.nodes || []);
      setEdges(data.edges || []);
      setBranches(data.branches || []);
      setMaxGeneration(data.maxGeneration || 0);
      setSelectedId((cur) => cur || data.nodes?.[0]?.id || null);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load(branchId);
  }, [branchId, load]);

  const selected = nodes.find((n) => n.id === selectedId) || null;
  const searchMatches = search.trim()
    ? nodes.filter((n) => n.fullName.toLowerCase().includes(search.trim().toLowerCase())).slice(0, 5)
    : [];

  // Mobile focus view data
  const focusParents = selected
    ? edges
        .filter((e) => e.type === "PARENT_CHILD" && e.toMemberId === selected.id)
        .map((e) => nodes.find((n) => n.id === e.fromMemberId))
        .filter(Boolean) as TreeNodeDTO[]
    : [];
  const focusPartners = selected
    ? edges
        .filter(
          (e) =>
            e.type === "SPOUSE" &&
            (e.fromMemberId === selected.id || e.toMemberId === selected.id)
        )
        .map((e) =>
          nodes.find((n) => n.id === (e.fromMemberId === selected.id ? e.toMemberId : e.fromMemberId))
        )
        .filter(Boolean) as TreeNodeDTO[]
    : [];
  const focusChildren = selected
    ? edges
        .filter((e) => e.type === "PARENT_CHILD" && e.fromMemberId === selected.id)
        .map((e) => nodes.find((n) => n.id === e.toMemberId))
        .filter(Boolean) as TreeNodeDTO[]
    : [];

  if (loading) {
    return <div className="h-[460px] rounded-[6px] bg-linen" />;
  }

  if (nodes.length === 0) {
    return (
      <EmptyState
        title={t.tree.emptyTitle}
        description={t.tree.emptyBody}
        action={
          user?.role === "ADMIN" || user?.role === "EDITOR" ? (
            <LinkButton href="/add-member">{t.home.addFounding}</LinkButton>
          ) : undefined
        }
      />
    );
  }

  return (
    <div className="surface-card space-y-6 p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-serif text-[30px] font-semibold leading-9 text-ink sm:text-[40px] sm:leading-[48px]">
          {t.tree.title}
        </h1>

        <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
          <div className="relative w-full sm:w-auto">
            <input
              type="search"
              placeholder={t.tree.findPerson}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={`${inputClass} w-full sm:w-52`}
            />
            {searchMatches.length > 0 && (
              <ul className="absolute left-0 right-0 z-20 mt-1 w-full rounded-[6px] border border-outline bg-canvas sm:left-auto sm:w-64">
                {searchMatches.map((m) => (
                  <li key={m.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(m.id);
                        setSearch("");
                      }}
                      className="w-full px-3.5 py-2 text-left text-[14px] hover:bg-linen cursor-pointer"
                    >
                      <span className="font-serif font-semibold text-ink">{m.fullName}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <select
            aria-label={t.tree.allBranches}
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className={`${selectClass} w-44`}
          >
            <option value="">{t.tree.allBranches}</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          <Button
            variant="quiet"
            onClick={() => setViewMode((v) => (v === "tree" ? "list" : "tree"))}
          >
            {viewMode === "tree" ? t.tree.listView : t.tree.canvasView}
          </Button>
        </div>
      </div>

      {/* Quiet tree legend */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-[6px] border border-border-soft/70 bg-white-chocolate/70 px-4 py-2 text-[13px] text-muted">
        <span className="inline-flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-clay" />
          <span>{t.tree.roots}</span>
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-3 w-3 rounded-[3px] border-2 border-forest bg-forest-soft" />
          <span>{t.tree.directLineNote}</span>
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-0.5 w-4 bg-clay" />
          <span>Partner union</span>
        </span>
      </div>

      {viewMode === "list" ? (
        <div className="space-y-8">
          {Array.from({ length: maxGeneration }, (_, i) => i + 1).map((g) => {
            const group = nodes.filter((n) => n.generation === g);
            if (group.length === 0) return null;
            return (
              <section key={g} className="space-y-3">
                <h2 className="font-serif text-[22px] font-semibold text-ink">
                  {rowLabelFor(g, maxGeneration)} · {t.common.generation} {g}
                </h2>
                <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {group.map((m) => (
                    <li key={m.id}>
                      <Link
                        href={`/members/${m.id}`}
                        className="group block rounded-[6px] border border-transparent bg-linen px-4 py-3.5 transition-all duration-150 hover:border-border-soft hover:bg-linen-deep"
                      >
                        <p className="font-serif text-[17px] font-semibold text-ink transition-colors group-hover:text-forest">
                          {m.fullName}
                        </p>
                        <p className="mt-0.5 text-[14px] text-muted tabular-nums">
                          {[formatPartialDate({ year: m.birthYear, qualifier: m.birthQualifier }, locale), m.branchName]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      ) : (
        <>
          {/* Phone Focus View matching Page 24 mockup */}
          <div className="space-y-6 md:hidden">
            {focusParents.length > 0 && (
              <div>
                <p className="mb-2 text-[14px] text-muted">Parents</p>
                <div className="grid grid-cols-2 gap-3">
                  {focusParents.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedId(p.id)}
                      className="rounded-[6px] border border-transparent bg-linen p-3.5 text-left transition-all duration-150 hover:border-border-soft hover:bg-linen-deep cursor-pointer"
                    >
                      <p className="font-serif text-[16px] font-semibold text-ink truncate">{p.fullName}</p>
                      <p className="text-[13px] text-muted tabular-nums">
                        {p.birthYear ? `Born ${p.birthYear}` : p.branchName}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {selected && (
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-[6px] bg-forest p-4 text-[#FAF8F5]">
                  <p className="font-serif text-[17px] font-semibold truncate">{selected.fullName}</p>
                  <p className="mt-0.5 text-[13px] text-[#FAF8F5]/85 tabular-nums">
                    {selected.birthYear ? `Born ${selected.birthYear}` : selected.branchName}
                  </p>
                  <Link
                    href={`/members/${selected.id}`}
                    className="mt-2 inline-block text-[13px] font-semibold underline"
                  >
                    {t.common.viewProfile}
                  </Link>
                </div>
                {focusPartners.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedId(p.id)}
                    className="rounded-[6px] border border-transparent bg-linen p-4 text-left transition-all duration-150 hover:border-border-soft hover:bg-linen-deep cursor-pointer"
                  >
                    <p className="font-serif text-[17px] font-semibold text-ink truncate">{p.fullName}</p>
                    <p className="mt-0.5 text-[13px] text-muted tabular-nums">
                      {p.birthYear ? `Born ${p.birthYear}` : p.branchName}
                    </p>
                  </button>
                ))}
              </div>
            )}

            {focusChildren.length > 0 && (
              <div>
                <p className="mb-2 text-[14px] text-muted">Children</p>
                <div className="grid grid-cols-2 gap-3">
                  {focusChildren.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedId(c.id)}
                      className="rounded-[6px] border border-transparent bg-linen p-3.5 text-left transition-all duration-150 hover:border-border-soft hover:bg-linen-deep cursor-pointer"
                    >
                      <p className="font-serif text-[16px] font-semibold text-ink truncate">{c.fullName}</p>
                      <p className="text-[13px] text-muted tabular-nums">
                        {c.birthYear ? `Born ${c.birthYear}` : c.branchName}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <p className="text-center text-[14px] text-muted">{t.tree.tapRelative}</p>
          </div>

          {/* Desktop React Flow Canvas + quiet side detail card */}
          <div className="hidden gap-5 md:grid lg:grid-cols-[1fr_250px]">
            <ReactFlowProvider>
              <TreeCanvasInner
                members={nodes}
                edgesRaw={edges}
                maxGeneration={maxGeneration}
                selectedId={selectedId}
                onSelect={setSelectedId}
              />
            </ReactFlowProvider>

            {selected && (
              <aside className="flex flex-col justify-between rounded-[6px] border border-border-soft/80 bg-linen p-5 h-fit space-y-5">
                <div className="space-y-3">
                  <div>
                    <p className="font-serif text-[20px] font-semibold leading-6 text-ink">
                      {selected.fullName}
                    </p>
                    <p className="mt-1.5 text-[14px] text-muted tabular-nums">
                      {[selected.isDeceased ? t.common.ancestor : t.common.living, selected.branchName, `Gen ${selected.generation}`].join(" · ")}
                    </p>
                  </div>

                  {focusPartners.length > 0 && (
                    <div className="text-[14px]">
                      <p className="text-muted">Partner</p>
                      <div className="mt-0.5 flex flex-wrap gap-2">
                        {focusPartners.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setSelectedId(p.id)}
                            className="font-semibold text-forest hover:underline cursor-pointer"
                          >
                            {p.fullName}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {focusParents.length > 0 && (
                    <div className="text-[14px]">
                      <p className="text-muted">Parents</p>
                      <div className="mt-0.5 flex flex-wrap gap-2">
                        {focusParents.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setSelectedId(p.id)}
                            className="font-semibold text-forest hover:underline cursor-pointer"
                          >
                            {p.fullName}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {focusChildren.length > 0 && (
                    <div className="text-[14px]">
                      <p className="text-muted">Children</p>
                      <div className="mt-0.5 flex flex-wrap gap-2">
                        {focusChildren.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setSelectedId(c.id)}
                            className="font-semibold text-forest hover:underline cursor-pointer"
                          >
                            {c.fullName}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <p className="pt-1 text-[13px] text-forest font-semibold">
                    {t.tree.directLineNote}
                  </p>
                </div>
                <div className="flex flex-col gap-2">
                  <LinkButton href={`/members/${selected.id}`} variant="primary" className="w-full">
                    {t.common.viewProfile}
                  </LinkButton>
                  <LinkButton
                    href={
                      user?.linkedMemberId
                        ? `/related?a=${user.linkedMemberId}&b=${selected.id}`
                        : `/related?b=${selected.id}`
                    }
                    variant="quiet"
                    className="w-full"
                  >
                    {t.nav.related}
                  </LinkButton>
                </div>
              </aside>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export default function TreePage() {
  return (
    <React.Suspense fallback={<div className="h-[460px] rounded-[6px] bg-linen" />}>
      <TreePageContent />
    </React.Suspense>
  );
}
