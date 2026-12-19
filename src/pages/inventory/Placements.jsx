import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { useExport } from "@/components/common/ExportChooser";
import { PAGE_STEP, ShowMore } from "@/components/common/ShowMore";
import { inventoryApi } from "@/services/inventoryApi";
import { num } from "@/lib/format";
import { notify } from "@/lib/notify";
import { Modal } from "@/pages/purchasing/shared";
import { BrandFilter, btnPrimary, btnSm, CoatingFilter, EmptyRow, ErrorNote, ExportBtn, IndexFilter, inputCls, PageHead, RangeFilter, SearchBox, Tabs, tdCls, thCls, useFilters, useList } from "./shared";

// Placements (manual 23.6): floor, rack and shelves from–to of every product range. Two ranges cannot
// share the same shelves on one rack. The warehouse, the stock reviewer and owners edit; every change
// is in the Activity Log with before and after.
const KEYS = ["floor", "range", "brand", "coating", "index", "q"];
const FLOORS = [["", "All floors"], ["1", "Floor 1"], ["2", "Floor 2"], ["3", "Floor 3"]];
const label = "block text-[12px] font-semibold text-slate-600 mb-1";

function PlacementModal({ row, onClose, onSaved }) {
  const [v, setV] = useState({ floor: row.floor || 1, rack: row.rack || "", from: String(row.shelf_from || 1), to: String(row.shelf_to || 1) });
  const [busy, setBusy] = useState(false);
  const put = (k) => (e) => { const { value } = e.target; setV((s) => ({ ...s, [k]: k === "from" || k === "to" ? value.replace(/\D/g, "") : value })); };
  const save = async () => {
    const from = Number(v.from), to = Number(v.to);
    if (!v.rack.trim()) return notify.warning("Type the rack");
    if (!(from > 0) || to < from) return notify.warning("Shelf to must be the same as or after shelf from");
    setBusy(true);
    try {
      await inventoryApi.savePlacement(row._id, { floor: Number(v.floor), rack: v.rack.trim(), shelf_from: from, shelf_to: to });
      notify.success("Placement saved");
      onSaved();
    } catch (e) {
      notify.error(e.message);
      setBusy(false);
    }
  };
  const key = (e) => { if (e.key === "Enter" && !busy) { e.preventDefault(); save(); } if (e.key === "Escape") onClose(); };
  return (
    <Modal title={`Placement · ${row.name} · ${row.range}`} subtitle="Two ranges cannot share the same shelves on one rack." onClose={onClose}
      footer={<><button type="button" className={`${btnSm} h-9`} onClick={onClose}>Cancel</button><button type="button" className={btnPrimary} disabled={busy} onClick={save}>{busy && <Loader2 size={14} className="animate-spin" />}Save</button></>}>
      <div className="grid grid-cols-2 gap-3" onKeyDown={key}>
        <label><span className={label}>Floor *</span><select autoFocus className={`${inputCls} w-full`} value={v.floor} onChange={put("floor")}>{[1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
        <label><span className={label}>Rack *</span><input className={`${inputCls} w-full uppercase placeholder:normal-case`} maxLength={20} placeholder="e.g. A3" value={v.rack} onChange={put("rack")} /></label>
        <label><span className={label}>Shelf from *</span><input inputMode="numeric" maxLength={4} className={`${inputCls} w-full tabular-nums`} value={v.from} onChange={put("from")} /></label>
        <label><span className={label}>Shelf to *</span><input inputMode="numeric" maxLength={4} className={`${inputCls} w-full tabular-nums`} value={v.to} onChange={put("to")} /></label>
      </div>
    </Modal>
  );
}

export function Placements() {
  const [f, set] = useFilters("/inventory/placements", KEYS);
  const exp = useExport();
  const [shown, setShown] = useState(PAGE_STEP);
  const [editing, setEditing] = useState(null);
  const deps = KEYS.map((k) => f[k]);
  const { data, loading, error, reload } = useList(() => inventoryApi.placements(f), deps);
  useEffect(() => { setShown(PAGE_STEP); }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  const list = data?.list || [];
  const load = async () => ({
    head: ["Product", "Range", "Floor", "Rack", "Shelf from", "Shelf to", "Other racks"],
    rows: list.map((r) => [r.name, r.range, r.floor ?? "", r.rack, r.shelf_from ?? "", r.shelf_to ?? "", r.more]),
    sub: [f.floor && `Floor ${f.floor}`, f.range, f.brand, f.coating, f.index, f.q && `"${f.q}"`].filter(Boolean).join(" · "),
  });

  return (
    <>
      <PageHead title="Placements" subtitle="Where each product range lives on the running racks: floor, rack, and shelves from–to. Shown on order slips, refill tasks and lot tables."
        actions={<ExportBtn exp={exp} title="Placements" load={load} disabled={loading || !list.length} />} />
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="vw-card overflow-hidden" style={{ padding: 0 }}>
        <div className="p-4 flex flex-wrap items-center gap-2 border-b border-slate-100">
          <SearchBox value={f.q} onChange={(q) => set({ q })} placeholder="Lens, range or rack" className="w-60" />
          <Tabs label="Floors" value={f.floor} onChange={(floor) => set({ floor })} items={FLOORS} />
          <RangeFilter f={f} set={set} options={data?.options} />
          <BrandFilter f={f} set={set} options={data?.options} />
          <CoatingFilter f={f} set={set} options={data?.options} />
          <IndexFilter f={f} set={set} options={data?.options} />
          <span className="ml-auto text-[12.5px] text-slate-500">{data ? `${num(data.count)} ranges` : ""}</span>
        </div>
        <div className={`overflow-x-auto ${loading && data ? "opacity-60" : ""}`}>
          <table className="w-full text-left">
            <thead className="border-b border-slate-100 bg-slate-50/60"><tr>{["Product and range", "Floor", "Rack", "Shelf from", "Shelf to", ""].map((h) => <th key={h} className={thCls}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {list.slice(0, shown).map((r) => (
                <tr key={r._id} className="hover:bg-slate-50">
                  <td className={`${tdCls} !py-2`}><b className="text-slate-900">{r.name}</b><small className="block text-[12px] text-slate-500">{r.range}</small></td>
                  <td className={`${tdCls} !py-2`}>{r.floor ?? "—"}</td>
                  <td className={`${tdCls} !py-2`}>{r.rack || "—"}</td>
                  <td className={`${tdCls} !py-2 tabular-nums`}>{r.shelf_from ?? "—"}</td>
                  <td className={`${tdCls} !py-2 tabular-nums`}>{r.shelf_to ?? "—"}{r.more && <small className="block text-[12px] text-slate-500 whitespace-nowrap">+ {r.more}</small>}</td>
                  <td className={`${tdCls} !py-2 text-right`}>{r.by_builder ? <small className="text-[12px] text-slate-500" title="Its place comes from its boxes: change it in the Rack Master Builder or the Rack view">Rack Master Builder</small> : data.can_edit && <button type="button" className={btnSm} onClick={() => setEditing(r)}>Edit</button>}</td>
                </tr>
              ))}
              {!list.length && <EmptyRow cols={6} title={loading ? <><Loader2 size={15} className="inline animate-spin mr-1.5" />Loading…</> : "Nothing here"} />}
            </tbody>
          </table>
        </div>
        {list.length > 0 && <ShowMore shown={Math.min(shown, list.length)} total={list.length} onMore={() => setShown((s) => s + PAGE_STEP)} onAll={() => setShown(list.length)} noun="ranges" />}
      </div>
      {editing && <PlacementModal row={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
      {exp.dialog}
    </>
  );
}
