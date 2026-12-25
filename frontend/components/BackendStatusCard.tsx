"use client";

import { useBackendHealth } from "@/hooks/useBackendHealth";
import { API_BASE_URL } from "@/lib/config";

export function BackendStatusCard() {
  const { data, error, loading } = useBackendHealth();

  return (
    <section className="rounded-2xl border border-[var(--border)] bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wide text-[var(--muted)]">
            Backend Connection
          </h2>
          <p className="mt-1 font-mono text-xs text-[var(--muted)]">{API_BASE_URL}</p>
        </div>
        <span
          className={
            loading
              ? "rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-800"
              : error
                ? "rounded-full bg-red-100 px-3 py-1 text-xs font-medium text-red-800"
                : data?.database === "ok"
                  ? "rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-800"
                  : "rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-800"
          }
        >
          {loading
            ? "Checking..."
            : error
              ? "Offline"
              : data?.database === "ok"
                ? "Connected"
                : "Degraded"}
        </span>
      </div>

      {data && (
        <dl className="mt-4 grid grid-cols-3 gap-4 border-t border-[var(--border)] pt-4 text-sm">
          <div>
            <dt className="text-xs text-[var(--muted)]">API Status</dt>
            <dd className="font-medium">{data.status}</dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--muted)]">Database</dt>
            <dd className="font-medium">{data.database}</dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--muted)]">MCP Endpoint</dt>
            <dd className="font-mono font-medium">{data.mcp_endpoint}</dd>
          </div>
        </dl>
      )}

      {error && (
        <p className="mt-4 border-t border-[var(--border)] pt-4 text-xs text-red-700">
          {error}. Start the FastAPI server on {API_BASE_URL} to verify live connectivity.
        </p>
      )}
    </section>
  );
}
