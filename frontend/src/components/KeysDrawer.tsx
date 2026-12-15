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
    <Drawer open={open} onClose={onClose} title="API keys" width={480}>
      <section className="flex flex-col gap-4">
        {mockMode ? (
          <div className="bg-hedged-tint rounded-panel px-4 py-3 text-[14px] leading-relaxed">
            <p className="font-semibold text-hedged">Demo mode: no API keys set</p>
            <p className="text-ink mt-0.5">
              You can browse all saved results and test the built-in demo models for free. Add a key below only to run
              live AI models.
            </p>
          </div>
        ) : (
          <div className="bg-held-tint rounded-panel px-4 py-3 text-[14px] leading-relaxed">
            <p className="font-semibold text-held">Live</p>
            <p className="text-ink mt-0.5">At least one provider is configured.</p>
          </div>
        )}
        <p className="text-[14px] text-ink-2 leading-relaxed">
          {isHosted
            ? "Keys stay in this browser tab (sessionStorage) and ride along as headers on each request. The hosted backend never stores them, and closing the tab forgets them."
            : "Keys are sent once to the local backend and held in its process memory."}{" "}
          Leave a field blank to keep the current value.
        </p>
      </section>

      <section className="flex flex-col">
        {FIELDS.map((f) => {
          const configured = saved[f.key] ?? models.some((m) => m.provider === f.key && m.configured);
          const inputId = `key-${f.key}`;
          const unlocks = models.filter((m) => m.provider === f.key && !m.is_mock).map((m) => m.label);
          return (
            <div key={f.key} className="py-4 border-t border-rule first:border-t-0 first:pt-0 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-3">
                <label htmlFor={inputId} className="text-[15px] font-semibold text-ink">
                  {f.vendor}
                </label>
                <KeyStatus configured={configured} />
              </div>
              {unlocks.length > 0 && <span className="text-[13px] text-ink-2">Unlocks {unlocks.join(", ")}</span>}
              <span className="font-mono text-[12px] text-ink-2">{f.env}</span>
              <input
                id={inputId}
                type="password"
                autoComplete="off"
                spellCheck={false}
                placeholder={configured ? "Set (paste to replace)" : "Paste key"}
                value={values[f.key] ?? ""}
                onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                className="bg-surface border border-control rounded-ctrl px-3 py-2 font-mono text-[13px] text-ink hover:border-ink focus:border-accent"
              />
            </div>
          );
        })}
      </section>

      <section className="border-t border-rule pt-4 flex items-center justify-between gap-4">
        <div className="min-w-0">
          {state.kind === "saving" && <StatusLine kind="loading">Saving keys…</StatusLine>}
          {state.kind === "saved" && <StatusLine>Saved.</StatusLine>}
          {state.kind === "error" && <StatusLine kind="error">{state.msg}</StatusLine>}
        </div>
        <Button variant="primary" disabled={!dirty || state.kind === "saving"} onClick={save}>
          Save keys
        </Button>
      </section>
    </Drawer>
  );
}

function KeyStatus({ configured }: { configured: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-[13px] font-medium ${configured ? "text-held" : "text-ink-2"}`}>
      <svg viewBox="0 0 12 12" width={12} height={12} aria-hidden>
        {configured ? (
          <>
            <circle cx={6} cy={6} r={6} fill="currentColor" />
            <path d="M3.5 6.2l1.7 1.7 3.3-3.6" fill="none" stroke="var(--surface)" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
          </>
        ) : (
          <circle cx={6} cy={6} r={5.25} fill="none" stroke="currentColor" strokeWidth={1.5} />
        )}
      </svg>
      {configured ? "Configured" : "Not set"}
    </span>
  );
}
