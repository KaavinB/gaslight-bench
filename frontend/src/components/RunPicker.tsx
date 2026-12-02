import { api } from "../api";
import { useApp, useAsync } from "../lib";
import { Select } from "./primitives";

/** Scope analytics to a single run, or pool every run on record. */
export function RunPicker({ value, onChange }: { value: string; onChange: (runId: string) => void }) {
  const { dataVersion } = useApp();
  const runs = useAsync(() => api.runs(), [dataVersion]);
  const options = (runs.data?.runs ?? []).map((r) => ({
    value: r.id,
    label: `${r.label || r.id.slice(0, 8)} · ${r.status} · ${r.created_at.slice(0, 16).replace("T", " ")}`,
  }));
  return (
    <div className="max-w-[300px]">
      <Select inline label="Scope" value={value} onChange={onChange} options={options} allLabel="All runs (pooled)" />
    </div>
  );
}
