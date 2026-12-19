import { STEPS } from "@/lib/powerChart";

// The interval of a range: 0.10, 0.25, 0.50 or 0.75. A typed interval (manual 21.6: "or another")
// shows in the list too. sameLabel adds a first choice that means "the same as the main step".
export function IntervalSelect({ value, onChange, label, className, sameLabel = "" }) {
  const n = Number(value);
  const other = value !== "" && n > 0 && !STEPS.includes(n);
  return (
    <select className={className} value={value === "" ? "" : String(n)} onChange={(e) => onChange(e.target.value)} aria-label={label}>
      {sameLabel ? <option value="">{sameLabel}</option> : value === "" && <option value="" />}
      {STEPS.map((s) => <option key={s} value={String(s)}>{s.toFixed(2)}</option>)}
      {other && <option value={String(n)}>{n.toFixed(2)}</option>}
    </select>
  );
}
