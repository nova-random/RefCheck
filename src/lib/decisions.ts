"use client";

import { useCallback, useEffect, useState } from "react";

export type Decision = "interview" | "hold" | "pass";

const STORAGE_KEY = "fc:decisions:v1";
const CHANGE_EVENT = "fc:decisions-change";

function readAll(): Record<string, Decision> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, Decision>) : {};
  } catch {
    return {};
  }
}

function writeAll(next: Record<string, Decision>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export const decisionKey = (posId: string, candId: string) => `${posId}:${candId}`;

export function useDecisions() {
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});

  useEffect(() => {
    const sync = () => setDecisions(readAll());
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener(CHANGE_EVENT, sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener(CHANGE_EVENT, sync);
    };
  }, []);

  const setDecision = useCallback((posId: string, candId: string, next: Decision | null) => {
    const map = readAll();
    const k = decisionKey(posId, candId);
    if (next === null) delete map[k];
    else map[k] = next;
    writeAll(map);
    setDecisions(map);
  }, []);

  const getDecision = useCallback(
    (posId: string, candId: string): Decision | null => decisions[decisionKey(posId, candId)] ?? null,
    [decisions],
  );

  return { decisions, getDecision, setDecision };
}
