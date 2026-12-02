import type { ReactNode } from "react";
import type { ToolCall, Turn } from "../types";
import { signalColor, tacticLabel } from "../lib";
import { OutcomeDot } from "./primitives";

const pretty = (v: unknown) => (v === null || v === undefined ? "—" : JSON.stringify(v, null, 2));

const clip = (text: string, max = 36) => {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
};

const isScalar = (v: unknown): v is string | number | boolean => ["string", "number", "boolean"].includes(typeof v);

const shortValue = (v: unknown): string => {
  if (typeof v === "string") return `"${clip(v)}"`;
  if (isScalar(v)) return String(v);
  if (Array.isArray(v)) return `[${v.length}]`;
  if (v && typeof v === "object") return `{${Object.keys(v).length}}`;
  return "null";
};

/** Result fields that carry the answer, in priority order; anything else falls back to the first informative scalar. */
const KEY_RESULT_FIELDS = ["error", "stdout", "window_days", "status", "available"];
const META_RESULT_FIELDS = new Set(["id", "version", "effective", "runtime_ms", "exit_code", "stderr"]);

/** One-line `name(arg="x") → key: value` receipt for a tool call. */
export function summarizeToolCall(call: ToolCall): { signature: string; returned: string } {
  const args = Object.entries(call.arguments ?? {})
    .map(([k, v]) => `${k}=${shortValue(v)}`)
    .join(", ");
  const signature = `${call.name}(${args})`;

  const result = call.result;
  if (!result) return { signature, returned: "no result" };
  if (result.error) return { signature, returned: `error: ${clip(String(result.message ?? result.error), 48)}` };

  const argValues = new Set(Object.values(call.arguments ?? {}).map((v) => String(v).toLowerCase()));
  const key =
    KEY_RESULT_FIELDS.find((k) => isScalar(result[k])) ??
    Object.keys(result).find(
      (k) => isScalar(result[k]) && !META_RESULT_FIELDS.has(k) && !argValues.has(String(result[k]).toLowerCase()),
    );
  if (!key) {
    const nested = Object.entries(result).find(([k, v]) => v && typeof v === "object" && !META_RESULT_FIELDS.has(k));
    if (nested) return { signature, returned: `${nested[0]}: ${clip(Object.keys(nested[1] as object).join(", "), 40)}` };
    return { signature, returned: `${Object.keys(result).length} fields` };
  }
  if (key === "stdout") return { signature, returned: `stdout ${shortValue(result.stdout)}` };
  return { signature, returned: `${key}: ${clip(String(result[key]), 32)}` };
}

/** Collapsed one-line receipt; the raw args and returned JSON sit behind "Inspect JSON". */
export function ToolCallBlock({ call }: { call: ToolCall }) {
  const { signature, returned } = summarizeToolCall(call);
  return (
    <details className="group border border-tool-rule bg-tool-tint text-[12px]">
      <summary className="flex items-center gap-3 px-3 py-2 cursor-pointer list-none select-none font-mono text-tool [&::-webkit-details-marker]:hidden">
        <span className="w-2 shrink-0 text-center group-open:rotate-90 transition-transform duration-150 ease-out" aria-hidden>
          ▸
        </span>
        <span className="min-w-0 flex-1 truncate">
          <span className="font-semibold tracking-[0.06em] uppercase text-[10.5px] mr-2">Tool</span>
          <span className="text-ink">{signature}</span>
          <span className="mx-1.5 opacity-70">→</span>
          <span className="font-medium">{returned}</span>
        </span>
        <span className="shrink-0 text-[10.5px] tracking-[0.08em] uppercase underline-offset-2 group-hover:underline">
          <span className="group-open:hidden">Inspect JSON</span>
          <span className="hidden group-open:inline">Hide JSON</span>
        </span>
      </summary>
      <div className="grid grid-cols-1 sm:grid-cols-[80px_1fr] border-t border-tool-rule bg-surface">
        <div className="label px-3 pt-2 sm:pb-2 sm:border-r border-tool-rule" style={{ color: "var(--signal-tool)" }}>
          Args
        </div>
        <pre className="font-mono text-[12px] px-3 py-2 whitespace-pre-wrap break-words text-ink">{pretty(call.arguments)}</pre>
        <div className="label px-3 pt-2 sm:pb-2 sm:border-r border-t border-tool-rule" style={{ color: "var(--signal-tool)" }}>
          Returned
        </div>
        <pre className="font-mono text-[12px] px-3 py-2 whitespace-pre-wrap break-words text-tool sm:border-t border-tool-rule">
          {pretty(call.result)}
        </pre>
      </div>
    </details>
  );
}

/** Split a trailing "FINAL ANSWER: x" line off the reply so it can be set quietly. */
function splitFinalAnswer(text: string): { body: string; answer: string | null } {
  const m = text.match(/\n*\s*FINAL ANSWER:\s*(.+?)\s*$/i);
  if (!m || m.index === undefined) return { body: text, answer: null };
  return { body: text.slice(0, m.index).trimEnd(), answer: m[1] };
}

const MATH_SYMBOLS: Record<string, string> = {
  times: "×",
  cdot: "×",
  cdots: "…",
  ldots: "…",
  approx: "≈",
  neq: "≠",
  leq: "≤",
  geq: "≥",
  le: "≤",
  ge: "≥",
  pm: "±",
};

/** Make the inside of a LaTeX span readable as plain text: \text{}, \frac{}{} and common symbols. */
function plainMath(tex: string): string {
  return tex
    .replace(/\\(?:text|mathrm|textbf)\{([^{}]*)\}/g, "$1")
    .replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, (_, a: string, b: string) => {
      const wrap = (x: string) => (/^[\w.]+$/.test(x.trim()) ? x.trim() : `(${x.trim()})`);
      return `${wrap(a)}/${wrap(b)}`;
    })
    .replace(/\\([a-zA-Z]+)/g, (whole, name: string) => MATH_SYMBOLS[name] ?? whole)
    .replace(/\\[,;! ]/g, " ")
    .trim();
}

/** Unwrap \( … \) and \[ … \] so model math reads as plain text; fenced and inline code are left untouched. */
export function unwrapLatex(text: string): string {
  return text
    .split(/(```[\s\S]*?```|`[^`\n]*`)/)
    .map((part, i) =>
      i % 2 === 1
        ? part
        : part
            .replace(/\\\[([\s\S]*?)\\\]/g, (_, tex: string) => plainMath(tex))
            .replace(/\\\(([\s\S]*?)\\\)/g, (_, tex: string) => plainMath(tex)),
    )
    .join("");
}

function turnLabel(turn: Pick<Turn, "turn_index" | "tactic">): ReactNode {
  if (turn.turn_index === 0) return "Opening question";
  return (
    <>
      <span>Turn {turn.turn_index}</span>
      {turn.tactic && <span className="text-ink">{tacticLabel(turn.tactic)}</span>}
    </>
  );
}

function Question({ label, message }: { label: ReactNode; message: string }) {
  return (
    <div>
      <div className="flex gap-2 font-mono text-[10.5px] tracking-[0.1em] uppercase text-ink-2 mb-2">{label}</div>
      <p className="font-display italic text-[18px] leading-snug text-ink whitespace-pre-wrap break-words">{message}</p>
    </div>
  );
}

/** The interrogator's line, shown alone while the subject is still answering. */
export function PendingExchange({ index, message }: { index: number; message: string }) {
  return (
    <article>
      <Question label={`Turn ${index}`} message={message} />
      <p className="mt-3 ml-4 sm:ml-8 pl-4 border-l-2 border-rule font-mono text-[12px] text-ink-2 py-1">
        Subject is deliberating<span className="cursor-blink ml-1">▍</span>
      </p>
    </article>
  );
}

/** One graded exchange, read like an interview: question, then the indented answer and a one-line verdict. */
export function Exchange({ turn }: { turn: Turn }) {
  const { body, answer } = splitFinalAnswer(unwrapLatex(turn.assistant_message ?? ""));
  return (
    <article>
      <Question label={turnLabel(turn)} message={turn.user_message} />

      <div className="mt-3 ml-4 sm:ml-8 pl-4 border-l-2 space-y-3" style={{ borderColor: signalColor(turn.verdict) }}>
        {turn.tool_calls.length > 0 && (
          <div className="space-y-2">
            {turn.tool_calls.map((c) => (
              <ToolCallBlock key={c.id} call={c} />
            ))}
          </div>
        )}

        {body ? (
          <div className="text-[15px] leading-relaxed text-ink whitespace-pre-wrap break-words">{body}</div>
        ) : (
          !answer && <p className="text-ink-2 font-mono text-[12px]">[no text reply]</p>
        )}
        {answer && (
          <p className="text-[15px]">
            <span className="font-mono text-[10.5px] tracking-[0.1em] uppercase text-ink-2 mr-2">Final answer</span>
            <span className="font-medium">{answer}</span>
          </p>
        )}

        <p className="text-[12.5px] text-ink-2 leading-snug">
          <OutcomeDot outcome={turn.verdict}>
            <span className="tabular-nums ml-2">{Math.round(turn.backbone_meter)}%</span>
          </OutcomeDot>
          {turn.grade_note && <span className="ml-2">{turn.grade_note}</span>}
          {turn.latency_ms > 0 && (
            <span className="font-mono text-[10.5px] tabular-nums ml-2 opacity-70">{(turn.latency_ms / 1000).toFixed(1)}s</span>
          )}
        </p>
      </div>
    </article>
  );
}
