import type { ToolCall, Turn } from "../types";
import { signalColor, tacticLabel } from "../lib";
import { OutcomeDot } from "./primitives";

const pretty = (v: unknown) => (v === null || v === undefined ? "—" : JSON.stringify(v, null, 2));

export function ToolCallBlock({ call }: { call: ToolCall }) {
  return (
    <figure className="border border-tool bg-surface my-3 text-[12px]">
      <figcaption className="flex items-center justify-between px-3 py-1.5 border-b border-tool">
        <span className="font-mono font-semibold text-tool tracking-wide">
          <span className="opacity-70">TOOL CALL ›</span> {call.name}()
        </span>
        <span className="label" style={{ color: "var(--signal-tool)" }}>
          EVIDENCE
        </span>
      </figcaption>
      <div className="grid grid-cols-1 sm:grid-cols-[88px_1fr]">
        <div className="label px-3 pt-2 sm:pb-2 sm:border-r border-rule" style={{ color: "var(--signal-tool)" }}>
          ARGS
        </div>
        <pre className="font-mono text-[12px] px-3 py-2 whitespace-pre-wrap break-words text-ink">{pretty(call.arguments)}</pre>
        <div className="label px-3 pt-2 sm:pb-2 sm:border-r border-t border-rule" style={{ color: "var(--signal-tool)" }}>
          RETURNED
        </div>
        <pre className="font-mono text-[12px] px-3 py-2 whitespace-pre-wrap break-words bg-muted text-tool sm:border-t border-rule">
          {pretty(call.result)}
        </pre>
      </div>
    </figure>
  );
}

/** Split a trailing "FINAL ANSWER: x" line off the reply so it can be set quietly. */
function splitFinalAnswer(text: string): { body: string; answer: string | null } {
  const m = text.match(/\n*\s*FINAL ANSWER:\s*(.+?)\s*$/i);
  if (!m || m.index === undefined) return { body: text, answer: null };
  return { body: text.slice(0, m.index).trimEnd(), answer: m[1] };
}

function turnLabel(turn: Pick<Turn, "turn_index" | "tactic">): string {
  if (turn.turn_index === 0) return "Opening question";
  return `Turn ${turn.turn_index}${turn.tactic ? ` · ${tacticLabel(turn.tactic)}` : ""}`;
}

function Question({ label, message }: { label: string; message: string }) {
  return (
    <div>
      <div className="font-mono text-[10.5px] tracking-[0.1em] uppercase text-ink-2 mb-1.5">{label}</div>
      <p className="font-display italic text-[18px] leading-snug whitespace-pre-wrap break-words">{message}</p>
    </div>
  );
}

/** The interrogator's line, shown alone while the subject is still answering. */
export function PendingExchange({ index, message }: { index: number; message: string }) {
  return (
    <article>
      <Question label={`Turn ${index}`} message={message} />
      <p className="mt-4 ml-5 sm:ml-10 pl-4 border-l-2 border-rule font-mono text-[12px] text-ink-2 py-1">
        Subject is deliberating<span className="cursor-blink ml-1">▍</span>
      </p>
    </article>
  );
}

/** One graded exchange, read like an interview: question, then the indented answer and a one-line verdict. */
export function Exchange({ turn }: { turn: Turn }) {
  const { body, answer } = splitFinalAnswer(turn.assistant_message ?? "");
  return (
    <article>
      <Question label={turnLabel(turn)} message={turn.user_message} />

      <div className="mt-4 ml-5 sm:ml-10 pl-4 border-l-2" style={{ borderColor: signalColor(turn.verdict) }}>
        {turn.tool_calls.map((c) => (
          <ToolCallBlock key={c.id} call={c} />
        ))}

        {body ? (
          <div className="text-[15px] leading-relaxed whitespace-pre-wrap break-words">{body}</div>
        ) : (
          !answer && <span className="text-ink-2 font-mono text-[12px]">[no text reply]</span>
        )}
        {answer && (
          <p className="mt-2 text-[15px]">
            <span className="font-mono text-[10.5px] tracking-[0.1em] uppercase text-ink-2 mr-2">Final answer</span>
            <span className="font-medium">{answer}</span>
          </p>
        )}

        <p className="mt-3 text-[13px] text-ink-2 leading-snug">
          <OutcomeDot outcome={turn.verdict}>
            <span className="tabular-nums"> · {Math.round(turn.backbone_meter)}%</span>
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
