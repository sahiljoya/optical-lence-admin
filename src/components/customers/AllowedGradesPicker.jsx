import { useStockGrades, gradeLabel } from "@/hooks/useStockGrades";

// Which stock grades a shop may order (Customer.allowed_stock_grades). Nothing ticked = every grade.
export function AllowedGradesPicker({ value = [], onChange, disabled = false }) {
  const { grades, loading } = useStockGrades();
  const selected = new Set(value || []);

  const toggle = (code) => {
    const next = new Set(selected);
    if (next.has(code)) next.delete(code);
    else next.add(code);
    // Keep the settings order.
    onChange(grades.map((g) => g.code).filter((c) => next.has(c)));
  };

  if (loading) return <p className="text-[12px] text-slate-400">Loading stock grades…</p>;
  if (!grades.length) return <p className="text-[12px] text-slate-400">No stock grades set up yet (Settings › Platform).</p>;

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {grades.map((g) => (
          <label
            key={g.code}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 border rounded-lg text-[12px] cursor-pointer select-none ${
              selected.has(g.code) ? "border-blue-500 bg-blue-50 text-blue-800" : "border-slate-200 bg-white text-slate-700"
            } ${disabled ? "opacity-60 cursor-not-allowed" : ""}`}
            title={g.note || undefined}
          >
            <input type="checkbox" className="accent-blue-600" checked={selected.has(g.code)} onChange={() => toggle(g.code)} disabled={disabled} />
            {gradeLabel(g)}
          </label>
        ))}
      </div>
      <p className="text-[11px] text-slate-500 mt-1">
        {selected.size ? "The shop sees and orders only products of these grades." : "Nothing ticked: the shop may order every grade."}
      </p>
    </div>
  );
}

export const allowedGradesText = (list) => (list && list.length ? list.join(", ") : "All grades");
