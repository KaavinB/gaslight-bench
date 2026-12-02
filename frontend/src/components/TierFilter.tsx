import { TIER_FILTERS, tierLabel, useApp, type TierFilter as TierValue } from "../lib";
import type { Tier } from "../types";

/** Segmented All / Small / Mid / Big control for scoping analytics to one model tier. */
export function TierFilter({ value, onChange }: { value: TierValue; onChange: (tier: TierValue) => void }) {
  return (
    <div role="group" aria-label="Model tier" className="flex items-center gap-2">
      <span className="label">Tier</span>
      <div className="flex border border-rule">
        {TIER_FILTERS.map((t, i) => {
          const on = value === t;
          return (
            <button
              key={t}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(t)}
              className={`font-mono text-[11px] tracking-[0.08em] uppercase px-2.5 py-[7px] leading-none transition-colors duration-150 ease-out ${
                i > 0 ? "border-l border-rule" : ""
              } ${on ? "bg-ink text-paper" : "text-ink-2 hover:text-ink hover:bg-surface"}`}
            >
              {t === "all" ? "All" : tierLabel(t)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** One muted line naming the models in the selected tier. */
export function TierNote({ tier }: { tier: TierValue }) {
  const { models } = useApp();
  if (tier === "all") return null;
  const names = models.filter((m) => m.tier === tier).map((m) => m.label);
  return (
    <p className="font-mono text-[11px] text-ink-2 mt-3">
      {tierLabel(tier)} tier: {names.length ? names.join(", ") : "no models registered"}
    </p>
  );
}

/** Quiet inline tier marker for tables that mix tiers. */
export function TierTag({ tier }: { tier: Tier | null | undefined }) {
  if (!tier) return null;
  return (
    <span className="font-mono text-[10px] font-normal tracking-[0.08em] uppercase text-ink-2 whitespace-nowrap">
      {tierLabel(tier)}
    </span>
  );
}
