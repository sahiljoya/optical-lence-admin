import { useEffect, useState } from "react";
import { Layers, ArrowUp, ArrowDown, Trash2, Plus, Loader2 } from "lucide-react";
import { notify } from "@/lib/notify";
import { useConfirm } from "@/hooks/useConfirm";
import { settingsService } from "@/services/settingsService";

// Settings › Stock grades and the refill alert level (manual sections 2.2 and 35).
// - Stock grades: Vishal's own grouping of products, in order. Each product has one grade and each
//   shop may order only its allowed grades. A shop on Short status gets only the FIRST grade.
// - Refill alert at: a running-stock power at or below this many pieces shows as low.
export function StockRulesCard() {
  const { confirm, confirmDialog } = useConfirm();
  const [grades, setGrades] = useState([]);
  const [usage, setUsage] = useState({});
  const [alertAt, setAlertAt] = useState(5);
  const [newCode, setNewCode] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await settingsService.getPlatformSettings();
      if (res.error === false) {
        setGrades((res.data?.stock_grades || []).map((g) => ({ code: g.code, name: g.name || g.code, note: g.note || "" })));
        setUsage(res.data?.stock_grade_usage || {});
        setAlertAt(res.data?.low_stock_alert_at ?? 5);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const move = (i, dir) => {
    const j = i + dir;
    if (j < 0 || j >= grades.length) return;
    const next = [...grades];
    [next[i], next[j]] = [next[j], next[i]];
    setGrades(next);
  };

  const update = (i, field, value) => setGrades(grades.map((g, k) => (k === i ? { ...g, [field]: value } : g)));

  const remove = async (i) => {
    const g = grades[i];
    const used = usage[g.code];
    if (used && (used.products || used.customers)) {
      notify.warning(`Grade ${g.code} is used by ${used.products || 0} products and ${used.customers || 0} customers. Move them to another grade first.`);
      return;
    }
    const ok = await confirm(`Remove stock grade ${g.code}? It is removed when you press Save.`, {
      title: "Remove stock grade",
      acceptLabel: "Remove grade",
      rejectLabel: "No, keep it",
      danger: true,
    });
    if (ok) setGrades(grades.filter((_, k) => k !== i));
  };

  const add = () => {
    const code = newCode.trim().toUpperCase();
    if (!/^[A-Z0-9-]{1,12}$/.test(code)) return notify.warning("A grade code is 1 to 12 letters, numbers or dashes.");
    if (grades.some((g) => g.code === code)) return notify.warning(`Grade ${code} already exists.`);
    setGrades([...grades, { code, name: code, note: "" }]);
    setNewCode("");
  };

  const save = async () => {
    if (!grades.length) return notify.warning("Keep at least one stock grade.");
    const n = Number(alertAt);
    if (!Number.isInteger(n) || n < 0) return notify.warning("Refill alert must be a whole number, 0 or more.");
    setSaving(true);
    try {
      const res = await settingsService.updatePlatformSettings({
        stock_grades: grades.map((g) => ({ code: g.code, name: g.name.trim() || g.code, note: g.note.trim() })),
        low_stock_alert_at: n,
      });
      if (res.error === false) {
        notify.success("Stock grades and refill alert saved.");
        await load();
      } else {
        notify.error(res.message || "Could not save.");
      }
    } catch (err) {
      notify.error(err.message || "Could not save.");
    } finally {
      setSaving(false);
    }
  };

  const inputCls = "h-9 px-2.5 bg-white border border-slate-200 rounded-lg text-[13px] focus:outline-none focus:border-blue-500";

  return (
    <div className="vw-card overflow-hidden h-fit">
      <div className="p-5 border-b border-slate-100 bg-slate-50/50">
        <h3 className="font-black text-[15px] text-slate-800 flex items-center gap-2">
          <Layers size={18} className="text-violet-600" /> Stock grades & refill alert
        </h3>
        <p className="text-[12px] text-slate-500 mt-1">
          Stock grades group products. Each shop orders only the grades allowed on its account. A shop on <strong>Short</strong> status gets only the
          first grade in this list.
        </p>
      </div>
      {loading ? (
        <div className="p-10 text-center text-slate-500 text-[13px] flex items-center justify-center gap-2">
          <Loader2 size={16} className="animate-spin" /> Loading...
        </div>
      ) : (
        <div className="p-5 space-y-4">
          <div className="space-y-2">
            {grades.map((g, i) => {
              const used = usage[g.code] || {};
              return (
                <div key={g.code} className="flex flex-wrap items-center gap-2 p-2.5 border border-slate-200 rounded-xl">
                  <span className="w-12 text-center font-mono font-bold text-[13px] text-slate-800">{g.code}</span>
                  <input aria-label={`Name of grade ${g.code}`} value={g.name} onChange={(e) => update(i, "name", e.target.value)} placeholder="Name" className={`${inputCls} w-28`} />
                  <input aria-label={`Note for grade ${g.code}`} value={g.note} onChange={(e) => update(i, "note", e.target.value)} placeholder="Note (optional)" className={`${inputCls} flex-1 min-w-[120px]`} />
                  <span className="text-[11px] text-slate-500 whitespace-nowrap">
                    {used.products || 0} products · {used.customers || 0} customers
                    {i === 0 && <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 font-semibold">Short gets this</span>}
                  </span>
                  <div className="flex items-center gap-1 ml-auto">
                    <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move grade ${g.code} up`} title={`Move grade ${g.code} up`} className="p-1.5 text-slate-500 hover:text-blue-600 disabled:opacity-30">
                      <ArrowUp size={14} />
                    </button>
                    <button type="button" onClick={() => move(i, 1)} disabled={i === grades.length - 1} aria-label={`Move grade ${g.code} down`} title={`Move grade ${g.code} down`} className="p-1.5 text-slate-500 hover:text-blue-600 disabled:opacity-30">
                      <ArrowDown size={14} />
                    </button>
                    <button type="button" onClick={() => remove(i)} aria-label={`Remove grade ${g.code}`} title={`Remove grade ${g.code}`} className="p-1.5 text-slate-500 hover:text-rose-600">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <input aria-label="New grade code" value={newCode} onChange={(e) => setNewCode(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), add())} placeholder="New grade code, e.g. E" className={`${inputCls} w-48`} />
            <button type="button" onClick={add} className="h-9 px-3 flex items-center gap-1.5 text-[12px] font-semibold text-blue-700 bg-blue-50 border border-blue-100 rounded-lg hover:bg-blue-100">
              <Plus size={14} /> Add grade
            </button>
          </div>

          <div className="pt-4 border-t border-slate-100">
            <label className="block text-[12px] font-semibold text-slate-700 mb-1">Refill alert at (pieces)</label>
            <input type="number" min="0" step="1" value={alertAt} onChange={(e) => setAlertAt(e.target.value)} className={`${inputCls} w-32 font-semibold`} />
            <p className="text-[11px] text-slate-500 mt-1">A running-stock power at or below this many pieces shows as low and is listed for refilling. Shops never see it. N/A powers never alert.</p>
          </div>

          <button type="button" onClick={save} disabled={saving} className="vw-btn-primary h-10 w-full disabled:opacity-50 flex items-center justify-center gap-2">
            {saving ? <Loader2 size={16} className="animate-spin" /> : "Save stock grades & refill alert"}
          </button>
        </div>
      )}
      {confirmDialog}
    </div>
  );
}
