import { useState } from "react";
import { api, isHosted } from "../api";
import type { KeysUpdate, ModelInfo } from "../types";
import { Button, Drawer, StatusLine } from "./primitives";

const FIELDS: { key: keyof KeysUpdate; env: string; vendor: string }[] = [
  { key: "anthropic", env: "ANTHROPIC_API_KEY", vendor: "Claude" },
  { key: "openai", env: "OPENAI_API_KEY", vendor: "GPT" },
  { key: "gemini", env: "GEMINI_API_KEY", vendor: "Gemini" },
];

export function KeysDrawer({
  open,
  onClose,
  models,
  mockMode,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  models: ModelInfo[];
  mockMode: boolean;
  onSaved: () => void;
}) {
  const [values, setValues] = useState<KeysUpdate>({});
  const [saved, setSaved] = useState<Record<string, boolean>>({});
  const [state, setState] = useState<{ kind: "idle" | "saving" | "saved" | "error"; msg?: string }>({ kind: "idle" });

  const dirty = Object.values(values).some((v) => v && v.trim());

  async function save() {
    const payload: KeysUpdate = {};
    for (const f of FIELDS) {
      const v = values[f.key]?.trim();
      if (v) payload[f.key] = v;
    }
    setState({ kind: "saving" });
    try {
      const status = await api.saveKeys(payload);
      setSaved(status.configured);
      setValues({});
      setState({ kind: "saved" });
      onSaved();
    } catch (e) {
      setState({ kind: "error", msg: e instanceof Error ? e.message : String(e) });
    }
  }

  return (
    <Drawer open={open} onClose={onClose} kicker="Settings" title="API keys" width={480}>
      <div
        className="border px-4 py-3 mb-6 font-mono text-[12px] flex items-baseline gap-3"
        style={{
          borderColor: mockMode ? "var(--signal-hedged)" : "var(--signal-held)",
          color: mockMode ? "var(--signal-hedged)" : "var(--signal-held)",
        }}
      >
        <span
          aria-hidden
          className="inline-block w-2 h-2 shrink-0"
          style={{ background: mockMode ? "var(--signal-hedged)" : "var(--signal-held)" }}
        />
        {mockMode ? (
          <span>
            <b className="tracking-[0.08em]">DEMO MODE — No API keys set.</b>
            <span className="block font-sans text-[13px] text-ink-2 mt-1 leading-relaxed">
              You can browse all saved results and test the built-in demo models for free. Add a key below only to run
              live AI models.
            </span>
          </span>
        ) : (
          <b className="tracking-[0.08em]">LIVE — at least one provider configured</b>
        )}
      </div>

      <p className="text-[14px] text-ink-2 mb-6 leading-relaxed">
        {isHosted
          ? "Keys stay in this browser tab (sessionStorage) and ride along as headers on each request; the hosted backend never stores them. Closing the tab forgets them."
          : "Keys are sent once to the local backend and held in its process memory."}{" "}
        Leave a field blank to keep the current value.
      </p>

      <div className="flex flex-col">
        {FIELDS.map((f) => {
          const configured = saved[f.key] ?? models.some((m) => m.provider === f.key && m.configured);
          const unlocks = models.filter((m) => m.provider === f.key && !m.is_mock).map((m) => m.label);
          return (
            <label key={f.key} className="py-4 border-t border-rule flex flex-col gap-2">
              <div className="flex items-baseline justify-between">
                <span className="font-display text-[20px]">{f.vendor}</span>
                <span
                  className="font-mono text-[10px] tracking-[0.08em]"
                  style={{ color: configured ? "var(--signal-held)" : "var(--ink-secondary)" }}
                >
                  {configured ? "● CONFIGURED" : "○ NOT SET"}
                </span>
              </div>
              {unlocks.length > 0 && (
                <span className="text-[12.5px] text-ink-2">Unlocks {unlocks.join(", ")}</span>
              )}
              <span className="label">{f.env}</span>
              <input
                type="password"
                autoComplete="off"
                spellCheck={false}
                placeholder={configured ? "•••••••• (set)" : "paste key"}
                value={values[f.key] ?? ""}
                onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                className="bg-paper border border-rule focus:border-ink px-3 py-2 font-mono text-[13px] outline-none"
              />
            </label>
          );
        })}
      </div>

      <div className="border-t border-ink pt-4 flex items-center justify-between gap-4">
        <div className="min-w-0">
          {state.kind === "saving" && <StatusLine kind="loading">Saving keys</StatusLine>}
          {state.kind === "saved" && <StatusLine>Saved.</StatusLine>}
          {state.kind === "error" && <StatusLine kind="error">{state.msg}</StatusLine>}
        </div>
        <Button variant="solid" disabled={!dirty || state.kind === "saving"} onClick={save}>
          Save keys
        </Button>
      </div>
    </Drawer>
  );
}
