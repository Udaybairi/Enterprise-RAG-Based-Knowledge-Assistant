"use client";

import { useEffect, useState } from "react";
import { api, ApiError } from "@/services/api";

export type HealthState = "checking" | "ok" | "degraded" | "offline";

/** Polls the public readiness probe (database + vector store round-trip) once a minute. */
export function useHealth(intervalMs = 60_000): HealthState {
  const [state, setState] = useState<HealthState>("checking");
  useEffect(() => {
    let cancelled = false;
    const check = () =>
      api.health()
        .then((r) => !cancelled && setState(r.status === "ok" ? "ok" : "degraded"))
        .catch((e) => !cancelled && setState(e instanceof ApiError && e.status === 503 ? "degraded" : "offline"));
    void check();
    const t = setInterval(check, intervalMs);
    return () => { cancelled = true; clearInterval(t); };
  }, [intervalMs]);
  return state;
}

export const HEALTH_LABEL: Record<HealthState, string> = {
  checking: "Checking status…",
  ok: "All systems operational",
  degraded: "Service degraded",
  offline: "API unreachable",
};
