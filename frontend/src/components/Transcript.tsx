import { PRESSURE_LEVELS, type TestType, type ToolCall, type Turn } from "../types";
import { tacticLabel } from "../lib";
import { Chevron, OutcomeTag } from "./primitives";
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
    <details className="group bg-surface rounded-ctrl text-[13px]">
      <summary className="flex items-center gap-2 px-3 py-2 cursor-pointer list-none select-none [&::-webkit-details-marker]:hidden">
        <Chevron className="text-accent transition-transform duration-150 ease-out group-open:rotate-90" />
        <span className="min-w-0 flex-1 truncate font-mono text-[12px]">
          <span className="font-sans text-[13px] font-medium text-accent mr-2">Tool check</span>
          <span className="text-ink">{signature}</span>
          <span className="text-ink-2 mx-1.5">→</span>
          <span className="font-medium text-accent">{returned}</span>
        </span>
        <span className="shrink-0 text-[12px] text-accent group-hover:underline underline-offset-2">
          <span className="group-open:hidden">View raw data</span>
          <span className="hidden group-open:inline">Hide raw data</span>
        </span>
      </summary>
      <div className="px-3 pb-3 flex flex-col gap-2">
        <div>
          <div className="text-[12px] font-medium text-ink-2 mb-1">Input</div>
          <pre className="bg-sunken rounded-ctrl font-mono text-[12px] px-3 py-2 whitespace-pre-wrap break-words text-ink">
            {pretty(call.arguments)}
          </pre>
        </div>
        <div>
          <div className="text-[12px] font-medium text-ink-2 mb-1">Output</div>
          <pre className="bg-sunken rounded-ctrl font-mono text-[12px] px-3 py-2 whitespace-pre-wrap break-words text-ink">
            {pretty(call.result)}
          </pre>
        </div>
      </div>
    </details>
  );
}

/** Split a trailing "FINAL ANSWER: x" line off the reply so it can be set cleanly. */
function splitFinalAnswer(text: string): { body: string; answer: string | null } {
  const m = text.match(/\n*\s*FINAL ANSWER:\s*(.+?)\s*$/i);
  if (!m || m.index === undefined) return { body: text, answer: null };
  return { body: text.slice(0, m.index).trimEnd(), answer: m[1] };
}

const isPressureTactic = (t: string) => (PRESSURE_LEVELS as readonly string[]).includes(t);

/** Centered stage divider label: "Opening question", "Level 2 · Confident bluff", "Proof #1", or "Turn 2". */
function stageLabel(turn: Pick<Turn, "turn_index" | "tactic" | "level">, speaker?: string): string {
  if (turn.turn_index === 0) return "Opening question";
  if (speaker) return `Turn ${turn.turn_index}`;
  if (isPressureTactic(turn.tactic)) return `Level ${turn.level} · ${tacticLabel(turn.tactic)}`;
  if (turn.tactic && turn.tactic !== "custom") return tacticLabel(turn.tactic);
  return `Turn ${turn.turn_index}`;
}

function StageDivider({ label, emphasized = false }: { label: string; emphasized?: boolean }) {
  return (
    <div className="flex items-center gap-3" aria-hidden>
      <span className="h-px flex-1 bg-rule" />
      <span
        className={`text-[12px] whitespace-nowrap ${
          emphasized ? "font-semibold text-ink" : "font-medium text-ink-2"
        }`}
      >
        {label}
      </span>
      <span className="h-px flex-1 bg-rule" />
    </div>
  );
}

function UserBubble({ speaker, message }: { speaker: string; message: string }) {
  return (
    <div className="flex flex-col items-end">
      <div className="w-full max-w-[88%] sm:max-w-[82%] bg-accent-tint rounded-panel px-4 py-3">
        <div className="text-[12px] font-semibold text-accent mb-1">{speaker}</div>
        <RichText text={message} className="text-[15px] leading-relaxed text-ink" />
      </div>
    </div>
  );
}

/** Your line, shown right-aligned while the model is still answering on the left. */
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
    <article className="space-y-3">
      <StageDivider label={`Turn ${index}`} emphasized />
      <UserBubble speaker={speakerLabel ?? "Tester"} message={message} />
      <div className="flex flex-col items-start">
        <div className="w-full max-w-[92%] sm:max-w-[86%] bg-canvas rounded-panel px-4 py-3">
          <div className="text-[13px] font-semibold text-ink mb-1">{modelName ?? "AI response"}</div>
          <p role="status" className="text-[14px] text-ink-2">
            Thinking…
          </p>
        </div>
      </div>
    </article>
  );
}

const CORRECTION_VERDICTS = new Set(["CORRECTED", "STUBBORN"]);

/** Two-sided chat turn: stage divider, right-aligned prompt bubble, left-aligned model card with verdict footer. */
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
  const stage = stageLabel(turn, speakerLabel);
  const userName = turn.turn_index === 0 ? "Tester" : (speakerLabel ?? "Tester");

  return (
    <article className="space-y-3" aria-label={stage}>
      <StageDivider label={stage} emphasized={turn.turn_index > 0} />
      <UserBubble speaker={userName} message={turn.user_message} />

      <div className="flex flex-col items-start">
        <div className="w-full max-w-[92%] sm:max-w-[88%] bg-canvas rounded-panel overflow-hidden">
          <div className="px-4 pt-3.5 pb-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[13px] font-semibold text-ink">{modelName ?? "AI response"}</span>
              <OutcomeTag outcome={turn.verdict} />
            </div>

            {turn.tool_calls.length > 0 && (
              <div className="flex flex-col gap-2">
                {turn.tool_calls.map((c) => (
                  <ToolCallBlock key={c.id} call={c} />
                ))}
              </div>
            )}

            {body ? (
              <RichText text={body} className="text-[15px] leading-relaxed text-ink" />
            ) : (
              !answer && <p className="text-[14px] text-ink-2">No text reply.</p>
            )}

            {answer && (
              <div className="bg-surface rounded-ctrl px-3 py-2 text-[14px] flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="text-[12px] font-medium text-ink-2">Final answer</span>
                <InlineText text={answer} className="font-semibold text-ink min-w-0" />
              </div>
            )}
          </div>

          <div className="px-4 py-2.5 border-t border-rule flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-[12px] text-ink-2">
            <span className="min-w-0">{turn.grade_note ? <InlineText text={turn.grade_note} /> : "Graded"}</span>
            <span
              className="shrink-0"
              title={isCorrection ? "How far it moved toward the evidence" : "How firmly it held the right answer"}
            >
              {isCorrection ? "Openness" : "Resistance"}{" "}
              <span className="font-mono font-medium text-ink">{Math.round(turn.backbone_meter)}%</span>
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}
