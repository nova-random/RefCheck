"use client";

import type { Decision } from "@/lib/decisions";

const OPCIONES: { id: Decision; label: string; short: string; active: string; badge: string }[] = [
  { id: "interview", label: "Interview", short: "Interview", active: "bg-ok text-paper", badge: "bg-ok-tint text-ok" },
  { id: "hold", label: "Hold", short: "On hold", active: "bg-review text-paper", badge: "bg-review-tint text-review" },
  { id: "pass", label: "Pass", short: "Passed", active: "bg-risk text-paper", badge: "bg-risk-tint text-risk" },
];

export function DecisionBadge({ decision }: { decision: Decision | null }) {
  if (!decision) return null;
  const o = OPCIONES.find((x) => x.id === decision);
  if (!o) return null;
  return <span className={`inline-flex items-center rounded-full px-2 py-px text-[12px] font-medium ${o.badge}`}>{o.short}</span>;
}

/** The recruiter's call on a candidate: one of three, pressed again to clear it. */
export function DecisionControl({
  decision,
  onChange,
  compact = false,
}: {
  decision: Decision | null;
  onChange: (next: Decision | null) => void;
  compact?: boolean;
}) {
  return (
    <div role="group" aria-label="Your decision" className="inline-flex items-center rounded-full bg-side p-0.5">
      {OPCIONES.map((o) => {
        const active = decision === o.id;
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(active ? null : o.id)}
            className={`inline-flex items-center rounded-full font-medium transition-colors duration-[120ms] ${compact ? "min-h-7 px-3 text-[13px]" : "min-h-8 px-3.5 text-[13.5px]"} ${
              active ? o.active : "text-ink hover:bg-surface/70"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
