import { TIER_FILTERS, tierLabel, useApp, type TierFilter as TierValue } from "../lib";
import type { Tier } from "../types";
import { SegmentedControl } from "./primitives";

const TIER_OPTIONS = TIER_FILTERS.map((t) => ({ value: t, label: t === "all" ? "All" : tierLabel(t) }));

/** All / Small / Mid / Big control for scoping analytics to one model size. */
export function TierFilter({ value, onChange }: { value: TierValue; onChange: (tier: TierValue) => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-[13px] font-medium text-ink-2">Size</span>
      <SegmentedControl ariaLabel="Model size" options={TIER_OPTIONS} value={value} onChange={onChange} />
    </div>
  );
}

/** One muted line naming the models in the selected size. */
export function TierNote({ tier }: { tier: TierValue }) {
  const { models } = useApp();
  if (tier === "all") return null;
  const names = models.filter((m) => m.tier === tier).map((m) => m.label);
  return (
    <p className="text-[13px] text-ink-2 mt-3">
      {tierLabel(tier)} models: {names.length ? names.join(", ") : "none registered"}
    </p>
  );
}

/** Quiet inline tier marker for tables that mix tiers. */
export function TierTag({ tier }: { tier: Tier | null | undefined }) {
  if (!tier) return null;
  return <span className="text-[12px] font-normal text-ink-2 whitespace-nowrap">{tierLabel(tier)}</span>;
}
