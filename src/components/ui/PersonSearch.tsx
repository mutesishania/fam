"use client";

import React, { useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import { inputClass } from "./Field";

export interface PersonOption {
  id: string;
  fullName: string;
  birthYear: number | null;
  branchName?: string;
}

export function PersonSearch({
  options,
  value,
  onChange,
  placeholder = "Type a name to find someone",
  excludeIds = [],
  id,
}: {
  options: PersonOption[];
  value: string;
  onChange: (memberId: string) => void;
  placeholder?: string;
  excludeIds?: string[];
  id?: string;
}) {
  const selected = options.find((o) => o.id === value) || null;
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return options
      .filter((o) => !excludeIds.includes(o.id))
      .filter((o) => {
        if (!q) return true;
        return (
          o.fullName.toLowerCase().includes(q) ||
          (o.branchName || "").toLowerCase().includes(q) ||
          (o.birthYear ? String(o.birthYear).includes(q) : false)
        );
      })
      .slice(0, 8);
  }, [options, query, excludeIds]);

  return (
    <div className="relative">
      <div className="flex gap-2">
        <input
          id={id}
          type="text"
          value={open ? query : selected ? selected.fullName : query}
          placeholder={placeholder}
          onFocus={() => {
            setOpen(true);
            setQuery("");
          }}
          onBlur={() => {
            setTimeout(() => setOpen(false), 180);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          className={inputClass}
          autoComplete="off"
        />
        {value && (
          <button
            type="button"
            onClick={() => {
              onChange("");
              setQuery("");
            }}
            className="min-h-[44px] rounded-[6px] border border-transparent bg-linen px-3 text-[14px] font-semibold text-ink transition-colors duration-150 hover:border-border-soft hover:bg-linen-deep cursor-pointer"
          >
            Clear
          </button>
        )}
      </div>
      {open && (
        <ul
          role="listbox"
          className="animate-dialog-enter absolute z-30 mt-1.5 max-h-64 w-full divide-y divide-border-soft/50 overflow-y-auto rounded-[6px] border border-outline bg-canvas"
        >
          {filtered.length === 0 ? (
            <li className="px-3.5 py-3 text-[14px] text-muted">No matching person found.</li>
          ) : (
            filtered.map((opt) => (
              <li key={opt.id}>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onChange(opt.id);
                    setQuery("");
                    setOpen(false);
                  }}
                  className="group flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors duration-150 hover:bg-linen cursor-pointer"
                >
                  <span className="flex flex-col items-start min-w-0">
                    <span className="font-serif text-[16px] font-semibold text-ink group-hover:text-forest transition-colors truncate">
                      {opt.fullName}
                    </span>
                    <span className="text-[13px] text-muted tabular-nums truncate">
                      {[opt.birthYear ? `Born ${opt.birthYear}` : null, opt.branchName || null]
                        .filter(Boolean)
                        .join(" · ") || "Family member"}
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted opacity-0 transition-all duration-150 group-hover:translate-x-0.5 group-hover:opacity-100" />
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
