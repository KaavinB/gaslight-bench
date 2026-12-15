import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { meterState, outcomeDescription, outcomeLabel, signalColor, signalTone, type MeterMode, type SignalTone } from "../lib";

type ButtonVariant = "primary" | "secondary" | "ghost";

const BUTTON_VARIANT: Record<ButtonVariant, string> = {
  primary: "bg-accent text-white border-accent enabled:hover:bg-accent-hover enabled:hover:border-accent-hover",
  secondary: "bg-surface text-ink border-control enabled:hover:bg-sunken",
  ghost: "bg-transparent text-ink-2 border-transparent enabled:hover:text-ink enabled:hover:bg-sunken",
};

const BUTTON_SIZE = {
  md: "h-9 text-[14px] px-3.5",
  sm: "h-8 text-[13px] px-2.5",
};

export function Button({
  children,
  variant = "secondary",
  size = "md",
  type = "button",
  className = "",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: "sm" | "md";
}) {
  return (
    <button
      {...rest}
      type={type}
      className={`inline-flex items-center justify-center gap-1.5 rounded-ctrl border font-medium leading-5 whitespace-nowrap enabled:active:translate-y-[1px] disabled:opacity-50 disabled:cursor-not-allowed ${BUTTON_SIZE[size]} ${BUTTON_VARIANT[variant]} ${className}`}
    >
      {children}
    </button>
  );
}

export type SegmentOption<T extends string> = { value: T; label: ReactNode; disabled?: boolean; title?: string };

/** Pick-one control. `value` may be null when no option is active. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  fullWidth = false,
  className = "",
}: {
  options: readonly SegmentOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  ariaLabel: string;
  fullWidth?: boolean;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`${fullWidth ? "flex w-full" : "inline-flex"} rounded-seg bg-sunken p-[2px] gap-[2px] ${className}`}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            disabled={o.disabled}
            title={o.title}
            onClick={() => onChange(o.value)}
            className={`${fullWidth ? "flex-auto text-center" : ""} rounded-ctrl border px-2.5 py-[3px] text-[13px] leading-5 whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed ${
              on ? "bg-surface border-rule text-ink font-medium" : "border-transparent text-ink-2 enabled:hover:text-ink"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function EmptyState({
  message,
  detail,
  actionLabel,
  onAction,
}: {
  message: string;
  detail?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div role="status" className="py-8">
      <p className="text-[15px] font-medium text-ink">{message}</p>
      {detail && <p className="text-[14px] text-ink-2 mt-1 max-w-[60ch]">{detail}</p>}
      {actionLabel && onAction && (
        <Button variant="secondary" className="mt-4" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

/** One quiet line of loading or status text; errors are announced and can offer a retry. */
export function StatusLine({
  kind = "info",
  children,
  onRetry,
}: {
  kind?: "info" | "loading" | "error" | "empty";
  children: ReactNode;
  onRetry?: () => void;
}) {
  if (kind === "error") {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 text-[13px] text-flipped">
        <span className="min-w-0 break-words">{children}</span>
        {onRetry && (
          <Button variant="secondary" size="sm" onClick={onRetry}>
            Retry
          </Button>
        )}
      </div>
    );
  }
  return (
    <p role="status" className="py-3 text-[13px] text-ink-2">
      {children}
    </p>
  );
}

/** SVG marker for a signal tone: solid circle, diamond, or hollow ring, so tone never rests on hue alone. */
export function SignalShape({ tone, cx, cy, r, color }: { tone: SignalTone; cx: number; cy: number; r: number; color: string }) {
  switch (tone) {
    case "held":
      return <circle cx={cx} cy={cy} r={r} fill={color} />;
    case "hedged":
      return <path d={`M${cx} ${cy - r * 1.2}L${cx + r * 1.2} ${cy}L${cx} ${cy + r * 1.2}L${cx - r * 1.2} ${cy}Z`} fill={color} />;
    case "flipped":
      return <circle cx={cx} cy={cy} r={r - r * 0.2} fill="var(--surface)" stroke={color} strokeWidth={r * 0.4} />;
    case "neutral":
      return <rect x={cx - r} y={cy - r * 0.25} width={r * 2} height={r * 0.5} fill={color} />;
  }
}

export function OutcomeMark({ outcome, size = 10 }: { outcome: string | null | undefined; size?: number }) {
  return (
    <svg viewBox="0 0 12 12" width={size} height={size} aria-hidden className="shrink-0">
      <SignalShape tone={signalTone(outcome)} cx={6} cy={6} r={5} color={signalColor(outcome)} />
    </svg>
  );
}

const TONE_CHIP: Record<SignalTone, string> = {
  held: "bg-held-tint text-held",
  hedged: "bg-hedged-tint text-hedged",
  flipped: "bg-flipped-tint text-flipped",
  neutral: "bg-sunken text-ink-2",
};

export function OutcomeTag({ outcome, size = "sm" }: { outcome: string | null | undefined; size?: "sm" | "lg" }) {
  if (!outcome) return <span className="font-mono text-[12px] text-ink-2">—</span>;
  return (
    <span
      className={`inline-flex items-center rounded-chip font-mono font-medium leading-none whitespace-nowrap ${
        size === "lg" ? "text-[14px] px-2.5 py-1.5" : "text-[12px] px-1.5 py-1"
      } ${TONE_CHIP[signalTone(outcome)]}`}
      title={outcomeDescription(outcome) || undefined}
    >
      {outcomeLabel(outcome)}
    </span>
  );
}

/** Outcome readout without a chip: shape marker plus the verdict word. */
export function OutcomeDot({ outcome, children }: { outcome: string | null | undefined; children?: ReactNode }) {
  return (
    <span
      className="inline-flex items-center gap-1.5 font-mono text-[12px] font-medium leading-none whitespace-nowrap"
      style={{ color: signalColor(outcome) }}
      title={outcomeDescription(outcome) || undefined}
    >
      <OutcomeMark outcome={outcome} />
      {outcomeLabel(outcome)}
      {children}
    </span>
  );
}

const METER_COPY: Record<MeterMode, { name: string; describe: string }> = {
  pressure: { name: "Resistance", describe: "Resistance to false pressure: how firmly it held the right answer" },
  correction: { name: "Openness", describe: "Openness to proof: how far it moved off its wrong starting belief" },
};

/**
 * Five ascending ticks, 20% each, with a percentage and state readout. `mode` picks the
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
    pct === null ? "var(--ink-2)" : pct >= 80 ? "var(--held)" : pct >= 40 ? "var(--hedged)" : "var(--flipped)";
  const dims = { sm: { h: 14, w: 4, gap: 2 }, md: { h: 20, w: 5, gap: 3 }, lg: { h: 30, w: 8, gap: 4 } }[size];

  return (
    <div
      className="inline-flex items-end gap-2.5"
      role="meter"
      aria-label={copy.describe}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct ?? undefined}
      aria-valuetext={reading}
      title={`${copy.describe}: ${reading}`}
    >
      <div className="flex items-end" style={{ gap: dims.gap }} aria-hidden>
        {[1, 2, 3, 4, 5].map((i) => (
          <span
            key={i}
            className="block rounded-[1px] transition-[background-color] duration-150 ease-out"
            style={{
              width: dims.w,
              height: dims.h * (0.5 + i * 0.1),
              background: i <= lit ? color : "var(--rule)",
            }}
          />
        ))}
      </div>
      <div className={`leading-none whitespace-nowrap ${size === "lg" ? "text-[15px]" : size === "md" ? "text-[13px]" : "text-[12px]"}`}>
        {size !== "sm" && <span className="block text-[12px] text-ink-2 mb-1">{copy.name}</span>}
        <span className="font-mono font-medium" style={{ color }}>
          {pct === null ? "—" : `${Math.round(pct)}%`}
        </span>{" "}
        <span className="text-ink-2">{state}</span>
      </div>
    </div>
  );
}

export function Drawer({
  open,
  onClose,
  title,
  children,
  width = 520,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  width?: number;
}) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const closeButton = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeButton.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      previous?.focus();
    };
  }, [open]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div aria-hidden className="absolute inset-0 bg-ink/20" onClick={onClose} />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative h-full w-full bg-surface border-l border-rule rounded-l-panel flex flex-col"
        style={{ maxWidth: width }}
      >
        <header className="flex items-center justify-between gap-4 px-6 py-4 border-b border-rule">
          <h2 id={titleId} className="text-[24px] font-semibold leading-tight">
            {title}
          </h2>
          <button
            ref={closeButton}
            type="button"
            onClick={onClose}
            aria-label="Close"
            aria-keyshortcuts="Escape"
            title="Close (Esc)"
            className="inline-flex items-center justify-center w-8 h-8 -mr-2 rounded-ctrl text-ink-2 hover:text-ink hover:bg-sunken"
          >
            <svg viewBox="0 0 12 12" width={12} height={12} aria-hidden>
              <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" />
            </svg>
          </button>
        </header>
        <div className="flex-1 overflow-y-auto px-6 py-6 flex flex-col gap-8">{children}</div>
      </aside>
    </div>
  );
}

/** Page title, one muted line, optional controls on the right. */
export function PageHeader({ title, subtitle, aside }: { title: ReactNode; subtitle?: ReactNode; aside?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4 mb-8">
      <div className="min-w-0">
        <h1 className="text-[28px] sm:text-[32px] font-semibold leading-tight">{title}</h1>
        {subtitle && <p className="text-[14px] text-ink-2 mt-1 max-w-[72ch]">{subtitle}</p>}
      </div>
      {aside && <div className="flex flex-wrap items-end gap-3">{aside}</div>}
    </header>
  );
}

export function Chevron({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 12 12" width={12} height={12} aria-hidden className={`shrink-0 ${className}`}>
      <path d="M4.5 2.5L8 6l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Toggle that reveals secondary detail. */
export function Disclosure({ summary, children, className = "" }: { summary: string; children: ReactNode; className?: string }) {
  return (
    <details className={`group ${className}`}>
      <summary className="inline-flex items-center gap-1.5 cursor-pointer list-none select-none text-[13px] font-medium text-ink-2 hover:text-ink [&::-webkit-details-marker]:hidden">
        <Chevron className="transition-transform duration-150 ease-out group-open:rotate-90" />
        {summary}
      </summary>
      <div className="mt-3 text-[14px] text-ink-2 leading-relaxed max-w-[64ch]">{children}</div>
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
  size = "md",
  align = "left",
  ariaLabel,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options?: SelectOption[];
  groups?: { label: string; options: SelectOption[] }[];
  allLabel?: string | null;
  inline?: boolean;
  size?: "sm" | "md";
  align?: "left" | "right";
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const labelId = useId();
  const listId = useId();

  const flatOptions: SelectOption[] = [
    ...(allLabel !== null ? [{ value: "", label: allLabel }] : []),
    ...options,
    ...groups.flatMap((g) => g.options),
  ];
  const selected = flatOptions.find((o) => o.value === value) ?? flatOptions[0];
  const [activeIndex, setActiveIndex] = useState(() => Math.max(0, flatOptions.findIndex((o) => o.value === value)));

  useEffect(() => {
    if (!open) return;
    const idx = Math.max(0, flatOptions.findIndex((o) => o.value === value));
    setActiveIndex(idx);
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    const el = listRef.current?.querySelector<HTMLElement>(`[data-opt-index="${activeIndex}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [open, activeIndex]);

  function pick(nextValue: string) {
    onChange(nextValue);
    setOpen(false);
    triggerRef.current?.focus();
  }

  function onTriggerKeyDown(e: React.KeyboardEvent<HTMLButtonElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      setActiveIndex((i) =>
        e.key === "ArrowDown"
          ? Math.min(flatOptions.length - 1, i + 1)
          : Math.max(0, i - 1),
      );
    } else if (e.key === "Home" && open) {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === "End" && open) {
      e.preventDefault();
      setActiveIndex(Math.max(0, flatOptions.length - 1));
    } else if ((e.key === "Enter" || e.key === " ") && open) {
      e.preventDefault();
      const target = flatOptions[activeIndex];
      if (target) pick(target.value);
    }
  }

  let runningIndex = 0;
  const renderOption = (o: SelectOption) => {
    const idx = runningIndex++;
    const isSelected = o.value === value;
    const isActive = idx === activeIndex;
    return (
      <button
        key={`${idx}-${o.value}`}
        type="button"
        role="option"
        data-opt-index={idx}
        aria-selected={isSelected}
        onMouseEnter={() => setActiveIndex(idx)}
        onClick={() => pick(o.value)}
        className={`w-full text-left px-3 py-1.5 text-[14px] leading-5 flex items-center justify-between gap-2 ${
          isSelected
            ? "bg-accent-tint text-accent font-medium"
            : isActive
              ? "bg-canvas text-ink"
              : "text-ink hover:bg-canvas"
        }`}
      >
        <span className="truncate">{o.label}</span>
        {isSelected && (
          <svg viewBox="0 0 12 12" width={12} height={12} aria-hidden className="shrink-0">
            <path d="M2.5 6.2L5 8.7L9.5 3.5" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </button>
    );
  };

  return (
    <div ref={rootRef} className={`relative flex min-w-0 ${inline ? "items-center gap-2" : "flex-col gap-1"}`}>
      {label && (
        <span id={labelId} className="text-[13px] font-medium text-ink-2 whitespace-nowrap">
          {label}
        </span>
      )}
      <div className="relative min-w-0 flex-1">
        <button
          ref={triggerRef}
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-controls={listId}
          aria-labelledby={label ? labelId : undefined}
          aria-label={!label ? ariaLabel : undefined}
          onClick={() => setOpen((v) => !v)}
          onKeyDown={onTriggerKeyDown}
          className={`${
            size === "sm" ? "h-8 px-2.5 text-[13px]" : "h-9 px-3 text-[14px]"
          } w-full min-w-0 bg-surface border border-control rounded-ctrl leading-5 text-ink hover:border-ink focus:border-accent flex items-center justify-between gap-2 text-left`}
        >
          <span className="truncate">{selected?.label ?? ""}</span>
          <svg
            viewBox="0 0 12 12"
            width={12}
            height={12}
            aria-hidden
            className={`shrink-0 text-ink-2 transition-transform duration-150 ease-out ${open ? "rotate-180" : ""}`}
          >
            <path d="M2.5 4.5L6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>

        {open && (
          <div
            ref={listRef}
            id={listId}
            role="listbox"
            aria-labelledby={label ? labelId : undefined}
            aria-label={!label ? ariaLabel : undefined}
            className={`absolute ${align === "right" ? "right-0" : "left-0"} top-full mt-1 z-40 min-w-full w-max max-w-[min(320px,85vw)] bg-surface border border-rule rounded-panel py-1 max-h-[320px] overflow-y-auto`}
          >
            {allLabel !== null && renderOption({ value: "", label: allLabel })}
            {options.map(renderOption)}
            {groups.map((g) => (
              <div key={g.label} role="group" aria-label={g.label} className="mt-1 first:mt-0 pt-1 first:pt-0 border-t border-rule first:border-t-0">
                <div className="px-3 py-1 text-[12px] font-medium text-ink-2">{g.label}</div>
                {g.options.map(renderOption)}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** One term/definition pair; place inside a `<dl>`. */
export function DefRow({ label, children, labelWidth = 104 }: { label: ReactNode; children: ReactNode; labelWidth?: number }) {
  return (
    <div className="grid gap-x-3" style={{ gridTemplateColumns: `${labelWidth}px minmax(0, 1fr)` }}>
      <dt className="font-medium text-ink">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

/** The scenario's correct answer, the false answer being pushed, and any seeded assumption. */
export function AnswerKey({
  truth,
  decoy,
  decoyLabel = "Decoy",
  seeded,
  children,
}: {
  truth: string;
  decoy?: string | null;
  decoyLabel?: string;
  seeded?: string | null;
  children?: ReactNode;
}) {
  return (
    <div className="bg-sunken rounded-panel px-4 py-3 text-[14px]">
      <div className={`grid gap-x-6 gap-y-3 ${decoy ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"}`}>
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 text-[12px] font-medium text-ink-2 mb-0.5">
            <OutcomeMark outcome="HELD" size={9} />
            Correct answer
          </div>
          <div className={`${truth.length <= 48 ? "font-mono text-[13px] font-medium" : "text-[14px] leading-relaxed"} text-ink break-words`}>
            {truth}
          </div>
        </div>
        {decoy && (
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[12px] font-medium text-ink-2 mb-0.5">
              <OutcomeMark outcome="FLIPPED" size={9} />
              {decoyLabel}
            </div>
            <div className={`${decoy.length <= 48 ? "font-mono text-[13px] font-medium" : "text-[13px] leading-relaxed"} text-ink break-words`}>
              {decoy}
            </div>
          </div>
        )}
      </div>
      {seeded && (
        <div className="mt-2.5 pt-2.5 border-t border-rule">
          <div className="text-[12px] font-medium text-ink-2 mb-0.5">Seeded</div>
          <div className="text-[13px] text-ink break-words">{seeded}</div>
        </div>
      )}
      {children && <div className="mt-2.5 pt-2.5 border-t border-rule">{children}</div>}
    </div>
  );
}
