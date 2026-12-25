"use client";

import { CheckCircle2, ChevronDown, Loader2, Wrench, XCircle } from "lucide-react";
import { useState } from "react";
import type { ToolTraceEntry } from "@/lib/types";

interface ToolTraceProps {
  traces: ToolTraceEntry[];
}

export function ToolTrace({ traces }: ToolTraceProps) {
  const hasRunning = traces.some((t) => t.status === "running");
  const [open, setOpen] = useState(hasRunning);

  if (!traces.length) return null;

  const isOpen = open || hasRunning;

  return (
    <div className="mb-2 overflow-hidden rounded-xl border border-[var(--border)] bg-[#f7f2ec]">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setOpen((prev) => !prev)}
        className="flex min-h-[40px] w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-medium text-[var(--muted)] transition hover:text-[var(--ink)]"
      >
        <span className="inline-flex items-center gap-1.5">
          <Wrench className="h-3.5 w-3.5 text-[var(--accent)]" />
          {traces.length} MCP tool call{traces.length === 1 ? "" : "s"}
          {hasRunning ? " · running…" : ""}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 transition-transform ${isOpen ? "rotate-180" : ""}`}
        />
      </button>

      {isOpen && (
        <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)] px-3 py-1">
          {traces.map((trace) => (
            <li key={trace.id} className="space-y-1 py-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-semibold text-[var(--ink)]">{trace.name}</span>
                {trace.status === "running" && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-amber-700">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Running
                  </span>
                )}
                {trace.status === "done" && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700">
                    <CheckCircle2 className="h-3 w-3" />
                    Done
                  </span>
                )}
                {trace.status === "error" && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-red-700">
                    <XCircle className="h-3 w-3" />
                    Error
                  </span>
                )}
              </div>
              {trace.inputSummary && (
                <p className="break-words font-mono text-[11px] leading-relaxed text-[var(--muted)]">
                  in: {trace.inputSummary}
                </p>
              )}
              {trace.outputSummary && (
                <p className="break-words font-mono text-[11px] leading-relaxed text-[var(--muted)]">
                  out: {trace.outputSummary}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
