import { useCallback, useEffect, useRef } from "react";
import { api } from "../api";
import type { RunDetail } from "../types";

export function useRunPoller(
  onUpdate: (run: RunDetail) => void,
  onError: (err: unknown) => void,
) {
  const timerRef = useRef<number | null>(null);
  const onUpdateRef = useRef(onUpdate);
  const onErrorRef = useRef(onError);
  onUpdateRef.current = onUpdate;
  onErrorRef.current = onError;

  const stop = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const start = useCallback(
    (runId: string, intervalMs = 2000) => {
      stop();
      timerRef.current = window.setInterval(async () => {
        try {
          const run = await api.run(runId);
          onUpdateRef.current(run);
        } catch (err) {
          stop();
          onErrorRef.current(err);
        }
      }, intervalMs);
    },
    [stop],
  );

  useEffect(() => stop, [stop]);

  return { start, stop };
}
