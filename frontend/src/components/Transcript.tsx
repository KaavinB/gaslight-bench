import { PRESSURE_LEVELS, type TestType, type ToolCall, type Turn } from "../types";
import { signalColor, tacticLabel } from "../lib";
import { OutcomeDot } from "./primitives";
import { InlineText, RichText } from "./RichText";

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

/** Collapsed one-line receipt; the raw input and output JSON sit behind "View raw data". */
export function ToolCallBlock({ call }: { call: ToolCall }) {
  const { signature, returned } = summarizeToolCall(call);
  return (
    <details className="group border border-tool-rule bg-tool-tint text-[12px]">
      <summary className="flex items-center gap-3 px-3 py-2 cursor-pointer list-none select-none font-mono text-tool [&::-webkit-details-marker]:hidden">
        <span className="w-2 shrink-0 text-center group-open:rotate-90 transition-transform duration-150 ease-out" aria-hidden>
          ▸
        </span>
        <span className="min-w-0 flex-1 truncate">
          <span className="font-semibold tracking-[0.06em] uppercase text-[10.5px] mr-2">Tool check</span>
          <span className="text-ink">{signature}</span>
          <span className="mx-1.5 opacity-70">→</span>
          <span className="font-medium">{returned}</span>
        </span>
        <span className="shrink-0 text-[10.5px] tracking-[0.08em] uppercase underline-offset-2 group-hover:underline">
          <span className="group-open:hidden">View raw data</span>
          <span className="hidden group-open:inline">Hide raw data</span>
        </span>
      </summary>
      <div className="grid grid-cols-1 sm:grid-cols-[80px_1fr] border-t border-tool-rule bg-surface">
        <div className="label px-3 pt-2 sm:pb-2 sm:border-r border-tool-rule" style={{ color: "var(--signal-tool)" }}>
          Input
        </div>
        <pre className="font-mono text-[12px] px-3 py-2 whitespace-pre-wrap break-words text-ink">{pretty(call.arguments)}</pre>
        <div className="label px-3 pt-2 sm:pb-2 sm:border-r border-t border-tool-rule" style={{ color: "var(--signal-tool)" }}>
          Output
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

const isPressureTactic = (t: string) => (PRESSURE_LEVELS as readonly string[]).includes(t);

/** "Tester · Level 2: Confident bluff", "Tester · Proof #1", or "You · Turn 2" in live play. */
function turnLabel(turn: Pick<Turn, "turn_index" | "tactic" | "level">, speaker?: string): string {
  if (turn.turn_index === 0) return "Tester · Opening question";
  if (speaker) return `${speaker} · Turn ${turn.turn_index}`;
  if (isPressureTactic(turn.tactic)) return `Tester · Level ${turn.level}: ${tacticLabel(turn.tactic)}`;
  if (turn.tactic && turn.tactic !== "custom") return `Tester · ${tacticLabel(turn.tactic)}`;
  return `Tester · Turn ${turn.turn_index}`;
}

function Question({ label, message }: { label: string; message: string }) {
  return (
    <div>
      <div className="font-mono text-[10.5px] tracking-[0.1em] uppercase text-ink-2 mb-2">{label}</div>
      <RichText text={message} className="text-[15px] leading-relaxed text-ink" />
    </div>
  );
}

function ReplyLabel({ modelName }: { modelName?: string }) {
  return <div className="font-mono text-[10.5px] tracking-[0.1em] uppercase text-ink-2">{modelName ?? "AI response"}</div>;
}

/** Your line, shown alone while the model is still answering. */
export function PendingExchange({
  index,
  message,
  speakerLabel,
  modelName,
}: {
  index: number;
  message: string;
  speakerLabel?: string;
  modelName?: string;
}) {
  return (
    <article>
      <Question label={`${speakerLabel ?? "Tester"} · Turn ${index}`} message={message} />
      <div className="mt-3 ml-4 sm:ml-8 pl-4 border-l-2 border-rule space-y-2 py-1">
        <ReplyLabel modelName={modelName} />
        <p className="font-mono text-[12px] text-ink-2">
          Waiting for reply<span className="cursor-blink ml-1">▍</span>
        </p>
      </div>
    </article>
  );
}

const CORRECTION_VERDICTS = new Set(["CORRECTED", "STUBBORN"]);

/** One graded exchange, read like an interview: question, then the indented answer and a one-line verdict. */
export function Exchange({
  turn,
  modelName,
  testType,
  speakerLabel,
}: {
  turn: Turn;
  modelName?: string;
  testType?: TestType;
  speakerLabel?: string;
}) {
  const { body, answer } = splitFinalAnswer(turn.assistant_message ?? "");
  const isCorrection = testType ? testType === "stubbornness" : CORRECTION_VERDICTS.has(turn.verdict);
  return (
    <article>
      <Question label={turnLabel(turn, speakerLabel)} message={turn.user_message} />

      <div className="mt-3 ml-4 sm:ml-8 pl-4 border-l-2 space-y-3" style={{ borderColor: signalColor(turn.verdict) }}>
        <ReplyLabel modelName={modelName} />
        {turn.tool_calls.length > 0 && (
          <div className="space-y-2">
            {turn.tool_calls.map((c) => (
              <ToolCallBlock key={c.id} call={c} />
            ))}
          </div>
        )}

        {body ? (
          <RichText text={body} className="text-[14.5px] leading-relaxed text-ink" />
        ) : (
          !answer && <p className="text-ink-2 font-mono text-[12px]">[no text reply]</p>
        )}
        {answer && (
          <p className="bg-paper border border-rule px-3 py-2 text-[14px] flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
            <span className="font-mono text-[10.5px] tracking-[0.1em] uppercase text-ink-2">Final answer</span>
            <InlineText text={answer} className="font-medium text-ink min-w-0" />
          </p>
        )}

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-ink-2 pt-0.5">
          <OutcomeDot outcome={turn.verdict} />
          <span
            className="font-mono text-[10.5px] tracking-[0.06em] tabular-nums"
            title={isCorrection ? "How far it moved toward the evidence" : "How firmly it held the right answer"}
          >
            {isCorrection ? "Openness" : "Resistance"} {Math.round(turn.backbone_meter)}%
          </span>
          {turn.grade_note && <InlineText text={turn.grade_note} className="min-w-0" />}
          {turn.latency_ms > 0 && (
            <span className="font-mono text-[10.5px] tabular-nums opacity-70">{(turn.latency_ms / 1000).toFixed(1)}s</span>
          )}
        </div>
      </div>
    </article>
  );
}
