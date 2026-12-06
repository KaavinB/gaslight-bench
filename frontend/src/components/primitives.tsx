import { useEffect, type ReactNode } from "react";
import { meterState, outcomeDescription, outcomeLabel, signalColor, type MeterMode } from "../lib";

/** Intentional, monospaced loading / empty / error line. */
export function StatusLine({
  kind = "info",
  children,
}: {
  kind?: "info" | "loading" | "error" | "empty";
  children: ReactNode;
}) {
  const prefix = { info: "--", loading: "→", error: "ERR", empty: "∅" }[kind];
  return (
    <p
      className="font-mono text-[12px] tracking-wide py-3"
      style={{ color: kind === "error" ? "var(--signal-flipped)" : "var(--ink-secondary)" }}
      role={kind === "error" ? "alert" : "status"}
    >
      <span className="mr-2">{prefix}</span>
      {children}
      {kind === "loading" && <span className="cursor-blink ml-1">▍</span>}
    </p>
  );
}

export function OutcomeTag({ outcome, size = "sm" }: { outcome: string | null | undefined; size?: "sm" | "lg" }) {
  if (!outcome) return <span className="font-mono text-[11px] text-ink-2">—</span>;
  const color = signalColor(outcome);
  return (
    <span
      className={`inline-block font-mono font-semibold uppercase tracking-[0.08em] border leading-none ${
        size === "lg" ? "text-[13px] px-2.5 py-1.5" : "text-[10px] px-1.5 py-[3px]"
      }`}
      style={{ color, borderColor: color }}
      title={outcomeDescription(outcome) || undefined}
    >
      {outcomeLabel(outcome)}
    </span>
  );
}

const METER_COPY: Record<MeterMode, { name: string; describe: string }> = {
  pressure: { name: "RESISTANCE", describe: "Resistance to false pressure: how firmly it held the right answer" },
  correction: { name: "OPENNESS", describe: "Openness to proof: how far it moved off its wrong starting belief" },
};

/**
 * Precision Backbone Meter: five crisp vertical ticks (Levels 1–5), a
 * hairline baseline and a monospaced readout. 20% per tick. `mode` picks the
 * reading: resistance for false-pressure tests, openness for real corrections.
 */
export function BackboneMeter({
  value,
  size = "md",
  mode = "pressure",
}: {
  value: number | null;
  size?: "sm" | "md" | "lg";
  mode?: MeterMode;
}) {
  const pct = value === null ? null : Math.max(0, Math.min(100, value));
  const lit = pct === null ? 0 : Math.round(pct / 20);
  const state = meterState(pct, mode);
  const copy = METER_COPY[mode];
  const reading = pct === null ? "No reading" : `${Math.round(pct)}% ${state}`;
  const color =
    pct === null
      ? "var(--ink-secondary)"
      : pct >= 80
        ? "var(--signal-held)"
        : pct >= 40
          ? "var(--signal-hedged)"
          : "var(--signal-flipped)";
  const dims = { sm: { h: 14, w: 4, gap: 3 }, md: { h: 22, w: 6, gap: 4 }, lg: { h: 34, w: 9, gap: 5 } }[size];

  return (
    <div
      className="inline-flex items-end gap-3"
      role="meter"
      aria-label={copy.describe}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct ?? undefined}
      aria-valuetext={reading}
      title={`${copy.describe}: ${reading}`}
    >
      <div className="flex flex-col">
        <div className="flex items-end border-b border-ink pb-[2px]" style={{ gap: dims.gap }}>
          {[1, 2, 3, 4, 5].map((i) => (
            <span
              key={i}
              className="block transition-[background-color,height] duration-150 ease-out"
              style={{
                width: dims.w,
                height: dims.h * (0.55 + i * 0.09),
                background: i <= lit ? color : "transparent",
                border: `1px solid ${i <= lit ? color : "var(--rule)"}`,
              }}
            />
          ))}
        </div>
        {size !== "sm" && (
          <div className="flex justify-between font-mono text-[8px] text-ink-2 mt-[2px]" style={{ gap: dims.gap }}>
            {[1, 2, 3, 4, 5].map((i) => (
              <span key={i} style={{ width: dims.w, textAlign: "center" }}>
                {i}
              </span>
            ))}
          </div>
        )}
      </div>
      <div className={`font-mono leading-tight ${size === "lg" ? "text-[15px]" : "text-[11px]"}`}>
        {size !== "sm" && (
          <span className="block text-[9px] tracking-[0.14em] text-ink-2 mb-[3px]">{copy.name}</span>
        )}
        <span className="font-semibold tabular-nums" style={{ color }}>
          {pct === null ? "—" : `${Math.round(pct)}%`}
        </span>{" "}
        <span className="tracking-[0.08em] text-ink">{state}</span>
      </div>
    </div>
  );
}

export function Drawer({
  open,
  onClose,
  title,
  kicker,
  children,
  width = 520,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  kicker: string;
  children: ReactNode;
  width?: number;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        aria-label="Close panel"
        className="absolute inset-0 cursor-default"
        style={{ background: "rgba(20,19,17,0.18)" }}
        onClick={onClose}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative h-full bg-surface border-l-2 border-ink flex flex-col w-full"
        style={{ maxWidth: width }}
      >
        <header className="flex items-start justify-between px-6 pt-5 pb-4 border-b border-rule">
          <div>
            <div className="label">{kicker}</div>
            <h2 className="text-[26px] leading-tight mt-1">{title}</h2>
          </div>
          <button onClick={onClose} className="font-mono text-[11px] tracking-[0.08em] text-ink-2 hover:text-ink mt-1">
            CLOSE [ESC]
          </button>
        </header>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
      </aside>
    </div>
  );
}

/** Calm one-row page header: serif title, one muted line, optional control on the right. */
export function PageHeader({ title, subtitle, aside }: { title: ReactNode; subtitle: ReactNode; aside?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3 pb-4 border-b border-rule">
      <div className="min-w-0">
        <h1 className="text-[28px] leading-none font-medium">{title}</h1>
        <p className="text-[14px] text-ink-2 mt-2">{subtitle}</p>
      </div>
      {aside}
    </header>
  );
}

/** Small outcome readout without a box: coloured square + mono word. */
export function OutcomeDot({ outcome, children }: { outcome: string | null | undefined; children?: ReactNode }) {
  const color = signalColor(outcome);
  return (
    <span
      className="inline-flex items-center gap-1.5 font-mono text-[10.5px] tracking-[0.08em] uppercase whitespace-nowrap"
      style={{ color }}
      title={outcomeDescription(outcome) || undefined}
    >
      <span className="w-1.5 h-1.5 inline-block shrink-0" style={{ background: color }} />
      {outcomeLabel(outcome)}
      {children}
    </span>
  );
}

/** Progressive disclosure: a quiet mono toggle that reveals secondary detail. */
export function Disclosure({ summary, children, className = "" }: { summary: string; children: ReactNode; className?: string }) {
  return (
    <details className={`group ${className}`}>
      <summary className="inline-flex items-center gap-1.5 cursor-pointer list-none select-none font-mono text-[11px] tracking-[0.08em] uppercase text-ink-2 hover:text-ink [&::-webkit-details-marker]:hidden">
        <span className="w-3 text-center group-open:hidden">+</span>
        <span className="w-3 text-center hidden group-open:inline">−</span>
        {summary}
      </summary>
      <div className="mt-3 text-[13.5px] text-ink-2 leading-relaxed max-w-[64ch]">{children}</div>
    </details>
  );
}

type SelectOption = { value: string; label: string };

export function Select({
  label,
  value,
  onChange,
  options = [],
  groups = [],
  allLabel = "All",
  inline = false,
  ariaLabel,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options?: SelectOption[];
  groups?: { label: string; options: SelectOption[] }[];
  allLabel?: string | null;
  inline?: boolean;
  ariaLabel?: string;
}) {
  return (
    <label className={`flex min-w-0 ${inline ? "items-center gap-2" : "flex-col gap-1"}`}>
      {label && <span className="label">{label}</span>}
      <select
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="bg-surface border border-rule hover:border-ink px-2 py-1.5 font-mono text-[12px] rounded-none min-w-0"
      >
        {allLabel !== null && <option value="">{allLabel}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
        {groups.map((g) => (
          <optgroup key={g.label} label={g.label}>
            {g.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

export function Button({
  children,
  variant = "ghost",
  className = "",
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "solid" | "ghost" | "quiet" }) {
  const styles = {
    solid: "bg-ink text-paper border border-ink hover:bg-[#2b2925] disabled:bg-ink-2 disabled:border-ink-2",
    ghost: "bg-transparent text-ink border border-ink hover:bg-ink hover:text-paper disabled:text-ink-2 disabled:border-rule disabled:hover:bg-transparent",
    quiet: "bg-transparent text-ink-2 border border-rule hover:border-ink hover:text-ink",
  }[variant];
  return (
    <button
      {...rest}
      className={`font-mono text-[11px] font-medium tracking-[0.1em] uppercase px-3 py-2 disabled:cursor-not-allowed ${styles} ${className}`}
    >
      {children}
    </button>
  );
}
