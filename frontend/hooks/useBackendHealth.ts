"use client";

import { useEffect, useState } from "react";
import { fetchBackendHealth, type HealthStatus } from "@/lib/api";

interface UseBackendHealthResult {
  data: HealthStatus | null;
  error: string | null;
  loading: boolean;
}

export function useBackendHealth(): UseBackendHealthResult {
  const [data, setData] = useState<HealthStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();

    fetchBackendHealth(controller.signal)
      .then((result) => {
        setData(result);
        setError(null);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "Unable to reach backend");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, []);

  return { data, error, loading };
}
