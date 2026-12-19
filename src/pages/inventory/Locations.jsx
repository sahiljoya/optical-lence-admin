import { Link } from "@tanstack/react-router";
import { ChevronRight, Loader2 } from "lucide-react";
import { inventoryApi } from "@/services/inventoryApi";
import { num } from "@/lib/format";
import { hasPermission } from "@/lib/permissions";
import { ErrorNote, Kpi, PageHead, Tabs, useFilters, useList } from "./shared";

// Locations (manual 23.9): the racks of floors 1–3 with how full their shelves are, and which range
// sits on which shelves of the chosen rack.
const ACCENTS = ["blue", "green", "purple"];

export function Locations() {
  const [f, set] = useFilters("/inventory/locations", ["floor", "rack"]);
  const floor = f.floor || "1";
  const { data, loading, error } = useList(() => inventoryApi.locations({ floor, rack: f.rack }), [floor, f.rack]);
  const racks = data && String(data.floor) === floor ? data.racks : null;
  const rack = data?.rack && data.rack.rack === f.rack ? data.rack : null;
  const canOpen = hasPermission("VIEW_PRODUCTS");
  const line = (x) => <span className="flex-1 min-w-0"><span className="block text-[14px] font-semibold text-slate-900">Shelves {x.from}–{x.to}</span><span className="block text-[12.5px] text-slate-500">{x.name} · {x.range}</span></span>;

  return (
    <>
      <PageHead back={false} title="Locations" subtitle="Where every range lives. Running stock sits on racks on floors 1–3, a block of shelves per range; reserve stock is in the two godowns." />
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-4">
        {[1, 2, 3].map((n, i) => { const x = data?.floors.find((y) => y.floor === n); return <Kpi key={n} label={`Floor ${n}`} value={x ? `${num(x.racks)} racks` : "…"} hint={x?.note} accent={ACCENTS[i]} />; })}
        <Kpi label="Godown 1 · 4th floor" value={data ? num(data.godown1_ranges) : "…"} hint="ranges in reserve" accent="orange" />
        <Kpi label="Godown 2 · ground floor" value={data ? num(data.godown2_ranges) : "…"} hint="ranges in reserve" accent="teal" />
      </div>
      <div className="mb-3"><Tabs label="Floors" value={floor} onChange={(v) => set({ floor: v === "1" ? "" : v, rack: "" })} items={[["1", "Floor 1"], ["2", "Floor 2"], ["3", "Floor 3"]]} /></div>
      <div className="grid grid-cols-1 lg:grid-cols-[2fr_1fr] gap-4 items-start">
        <div className="vw-card p-4">
          {!racks ? <p className="py-10 text-center text-[13px] text-slate-400">{loading ? <><Loader2 size={15} className="inline animate-spin mr-1.5" />Loading…</> : "Nothing here"}</p>
            : racks.length === 0 ? <p className="py-10 text-center text-[13px] text-slate-500">No racks on this floor yet. Give a range its rack in <Link to="/inventory/placements" className="text-blue-700 font-semibold hover:underline">Placements</Link>.</p> : (
              <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))" }}>
                {racks.map((r) => (
                  <button key={r.rack} type="button" aria-pressed={f.rack === r.rack} onClick={() => set({ rack: r.rack })} className={`text-left rounded-xl border border-slate-200 bg-white px-3.5 py-3 cursor-pointer hover:bg-slate-50 ${f.rack === r.rack ? "ring-2 ring-blue-500" : ""}`}>
                    <span className="block text-[12px] font-semibold text-slate-500">Rack {r.rack}{r.type ? ` · ${r.type}` : ""}</span>
                    <b className="block text-[17px] text-slate-900 my-0.5">{num(r.ranges)} ranges</b>
                    <span className="block h-1.5 rounded-full bg-slate-100 overflow-hidden my-1"><i className={`block h-full rounded-full ${r.used > r.shelves ? "bg-rose-500" : "bg-blue-600"}`} style={{ width: `${r.shelves ? Math.min(100, (r.used / r.shelves) * 100) : 0}%` }} /></span>
                    <small className="block text-[12px] text-slate-500">{num(r.used)} of {num(r.shelves)} shelves</small>
                  </button>
                ))}
              </div>
            )}
        </div>
        <div className="vw-card overflow-hidden" style={{ padding: 0 }}>
          {!f.rack ? <div className="py-10 px-4 text-center"><b className="block text-[14px] text-slate-800">Choose a rack</b><span className="text-[12.5px] text-slate-500">See which ranges sit on which shelves.</span></div> : (
            <>
              <h2 className="px-4 py-3.5 text-[15px] font-bold text-slate-900 border-b border-slate-100">Rack {f.rack}</h2>
              {rack?.ranges.length ? (
                <div className="divide-y divide-slate-100">
                  {rack.ranges.map((x) => (canOpen
                    ? <Link key={x._id} to="/products/$id" params={{ id: String(x._id) }} className="flex items-center gap-2 px-4 py-3 hover:bg-slate-50">{line(x)}<ChevronRight size={16} className="text-slate-300 shrink-0" /></Link>
                    : <div key={x._id} className="flex px-4 py-3">{line(x)}</div>))}
                </div>
              ) : <p className="py-10 text-center text-[13px] text-slate-500">{loading ? "Loading…" : "Empty rack"}</p>}
            </>
          )}
        </div>
      </div>
    </>
  );
}
