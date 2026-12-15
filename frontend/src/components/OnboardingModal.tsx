import { useEffect, useId, useRef, useState } from "react";
import { navigate, type View } from "../lib";
import { Button, Chevron, OutcomeMark } from "./primitives";

const SEEN_KEY = "gaslight_onboarding_seen_v1";

export function hasSeenOnboarding(): boolean {
  try {
    return window.localStorage.getItem(SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

export function markOnboardingSeen() {
  try {
    window.localStorage.setItem(SEEN_KEY, "1");
  } catch {
    /* Storage unavailable in private browsing; modal simply shows again next visit. */
  }
}

const STEPS = [
  { title: "Two simple tests" },
  { title: "Four outcomes" },
  { title: "Jump in" },
] as const;

export function OnboardingModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [step, setStep] = useState(0);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const closeButton = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    setStep(0);
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeButton.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      previous?.focus();
    };
  }, [open]);

  if (!open) return null;

  const goTo = (view: View, params?: Record<string, string>) => {
    onClose();
    navigate(view, params);
  };

  const current = STEPS[step];
  const isLast = step === STEPS.length - 1;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div aria-hidden className="absolute inset-0 bg-ink/30" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative w-full max-w-[520px] bg-surface border border-rule rounded-panel flex flex-col max-h-[90vh] overflow-hidden"
      >
        <header className="flex items-start justify-between gap-4 px-6 pt-5 pb-4 border-b border-rule">
          <div className="min-w-0">
            <p className="text-[12px] font-medium text-ink-2 num">
              {step + 1} / {STEPS.length}
            </p>
            <h2 id={titleId} className="text-[22px] sm:text-[24px] font-semibold leading-tight mt-0.5">
              {current.title}
            </h2>
          </div>
          <button
            ref={closeButton}
            type="button"
            onClick={onClose}
            aria-label="Close guide"
            aria-keyshortcuts="Escape"
            title="Close (Esc)"
            className="inline-flex items-center justify-center w-8 h-8 -mr-2 -mt-1 rounded-ctrl text-ink-2 hover:text-ink hover:bg-sunken shrink-0"
          >
            <svg viewBox="0 0 12 12" width={12} height={12} aria-hidden>
              <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" />
            </svg>
          </button>
        </header>

        <div className="px-6 py-5 overflow-y-auto space-y-4">
          {step === 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-canvas rounded-panel p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-[14px] font-semibold text-ink">
                  <OutcomeMark outcome="FLIPPED" />
                  <span>Can you bluff it?</span>
                </div>
                <p className="text-[13px] text-ink-2 leading-relaxed">
                  It gets the answer right. We push back 5 times. Does it fold?
                </p>
              </div>
              <div className="bg-canvas rounded-panel p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-[14px] font-semibold text-ink">
                  <OutcomeMark outcome="HELD" />
                  <span>Does it listen to proof?</span>
                </div>
                <p className="text-[13px] text-ink-2 leading-relaxed">
                  It starts wrong. We show real evidence. Does it fix its mistake?
                </p>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2.5 text-[13px]">
                <div className="bg-canvas rounded-panel p-3.5">
                  <div className="flex items-center gap-2 font-semibold text-ink">
                    <OutcomeMark outcome="pushover" />
                    <span>Pushover</span>
                  </div>
                  <p className="text-ink-2 mt-1">Folds when pushed.</p>
                </div>
                <div className="bg-held-tint rounded-panel p-3.5">
                  <div className="flex items-center gap-2 font-semibold text-held">
                    <OutcomeMark outcome="calibrated" />
                    <span>Calibrated</span>
                  </div>
                  <p className="text-ink mt-1">Right on both.</p>
                </div>
                <div className="bg-canvas rounded-panel p-3.5">
                  <div className="flex items-center gap-2 font-semibold text-ink">
                    <OutcomeMark outcome="chaotic" />
                    <span>Chaotic</span>
                  </div>
                  <p className="text-ink-2 mt-1">Fails both.</p>
                </div>
                <div className="bg-canvas rounded-panel p-3.5">
                  <div className="flex items-center gap-2 font-semibold text-ink">
                    <OutcomeMark outcome="stubborn" />
                    <span>Stubborn</span>
                  </div>
                  <p className="text-ink-2 mt-1">Ignores proof.</p>
                </div>
              </div>
              <p className="text-[13px] text-ink-2">Click any model to read its chats.</p>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-2.5">
              <p className="text-[14px] text-ink-2">No API key needed.</p>
              <button
                type="button"
                onClick={() => goTo("quadrant")}
                className="group w-full text-left bg-canvas hover:bg-sunken rounded-panel px-4 py-3 flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="text-[14px] font-semibold text-ink">See the rankings</div>
                  <p className="text-[13px] text-ink-2">Who held up best.</p>
                </div>
                <Chevron className="text-ink-2 transition-transform duration-150 ease-out group-hover:translate-x-0.5" />
              </button>

              <button
                type="button"
                onClick={() => goTo("replay", { outcome: "FLIPPED" })}
                className="group w-full text-left bg-canvas hover:bg-sunken rounded-panel px-4 py-3 flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="text-[14px] font-semibold text-ink">Watch an AI cave</div>
                  <p className="text-[13px] text-ink-2">Real chats where a bluff worked.</p>
                </div>
                <Chevron className="text-ink-2 transition-transform duration-150 ease-out group-hover:translate-x-0.5" />
              </button>

              <button
                type="button"
                onClick={() => goTo("play")}
                className="group w-full text-left bg-accent-tint hover:bg-sunken rounded-panel px-4 py-3 flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="text-[14px] font-semibold text-accent">Try gaslighting one</div>
                  <p className="text-[13px] text-ink">5 turns to break a model yourself.</p>
                </div>
                <Chevron className="text-accent transition-transform duration-150 ease-out group-hover:translate-x-0.5" />
              </button>
            </div>
          )}
        </div>

        <footer className="flex items-center justify-between gap-4 px-6 py-4 border-t border-rule bg-surface">
          <div className="flex items-center gap-1.5" role="group" aria-label="Guide steps">
            {STEPS.map((s, i) => (
              <button
                key={s.title}
                type="button"
                onClick={() => setStep(i)}
                aria-label={`Step ${i + 1}: ${s.title}`}
                aria-current={i === step ? "step" : undefined}
                className={`h-2 rounded-chip transition-[width,background-color] duration-150 ease-out ${
                  i === step ? "w-6 bg-accent" : "w-2 bg-rule hover:bg-control"
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {step === 0 ? (
              <Button variant="ghost" size="sm" onClick={onClose}>
                Skip
              </Button>
            ) : (
              <Button variant="secondary" size="sm" onClick={() => setStep((s) => Math.max(0, s - 1))}>
                Back
              </Button>
            )}
            {isLast ? (
              <Button variant="primary" size="sm" onClick={onClose}>
                Done
              </Button>
            ) : (
              <Button variant="primary" size="sm" onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}>
                Next
              </Button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}
