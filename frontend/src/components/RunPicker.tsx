import { api } from "../api";
import { useApp, useAsync } from "../lib";
import { Select } from "./primitives";

/** Scope analytics to a single run; hides itself when there is only one saved run to avoid clutter. */
export function RunPicker({ value, onChange }: { value: string; onChange: (runId: string) => void }) {
  const { dataVersion } = useApp();
  const runs = useAsync(() => api.runs(), [dataVersion]);
  const list = runs.data?.runs ?? [];
  if (list.length <= 1 && !value) return null;
  const options = list.map((r) => ({
    value: r.id,
    label: `${r.label || r.id.slice(0, 8)} · ${r.status}, ${r.created_at.slice(0, 16).replace("T", " ")}`,
  }));
  return (
    <div className="max-w-[300px]">
      <Select inline label="Run" value={value} onChange={onChange} options={options} allLabel="All saved runs" />
    </div>
  );
}
