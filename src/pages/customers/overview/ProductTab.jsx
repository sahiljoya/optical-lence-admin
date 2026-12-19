// Customer Intelligence Dashboard › Sales by Product (manual 10.2, 10.8; simulator n30Prod with its
// later changes: mix filters with OK · Done, narrow Product column in the sub-price list print).
// Pairs everywhere; rates per pair.
import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { customerService } from "@/services/customerService";
import { inr, inrShort, num } from "@/lib/format";
import { ExportButton } from "@/components/common/ExportChooser";
import { Donut } from "@/pages/dashboard/components/Charts";
import { ReportsNote } from "./DashTabs";

const DIMS = [["lens", "Lens type"], ["brand", "Brand"], ["coat", "Coating"], ["base", "Base category"], ["treat", "Base / treatment"], ["rate", "Rate ranges"]];
const FILTER_DIMS = [["lens", "Lens type"], ["brand", "Brand"], ["coat", "Coating"], ["base", "Base category"], ["treat", "Base treatment"], ["rate", "Rate range"]];
const BANDS = ["₹0–50", "₹50–100", "₹100–150", "₹150–200", "₹200–250", "₹250–300", "₹300–350", "₹350–400", "₹400–500", "₹500–600", "₹600–700", "Above ₹700"];
const bandOf = (v) => { const L = [50, 100, 150, 200, 250, 300, 350, 400, 500, 600, 700]; const i = L.findIndex((x) => v < x); return BANDS[i < 0 ? 11 : i]; };
const COLS = ["#3978c8", "#e2a746", "#269b7a", "#9a79bd", "#ce7777", "#8196a8", "#4bb3c8", "#d18b14", "#6b7fd7", "#a0a75a", "#c06c9b", "#5c8a5c"];
const btn = (on) => `h-8 px-3 rounded-lg text-[12px] font-semibold cursor-pointer border ${on ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"}`;
const sel = "h-9 rounded-lg border border-slate-200 bg-white px-2 text-[13px] text-slate-700";
const dmy = (t) => (t ? new Date(t).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" }) : "—");

function Growth({ cur, prev }) {
  if (!prev) return <small className="text-[11px] text-slate-400">N/A · no comparison base</small>;
  const p = ((cur - prev) / prev) * 100, up = p >= 0;
  return <small className={`text-[11px] font-bold ${up ? "text-emerald-600" : "text-rose-600"}`}>{up ? "↑" : "↓"} {Math.abs(p).toFixed(1)}% {up ? "growth" : "decline"}</small>;
}

// One filter drop-down of the product mix: ticks stay open, OK · Done applies them.
function MixFilter({ k, label, values, off, onApply }) {
  const [open, setOpen] = useState(false);
  const [pend, setPend] = useState(off);
  useEffect(() => { if (open) setPend(off); }, [open, off]);
  const on = values.length - off.filter((v) => values.includes(v)).length;
  return (
    <div className="relative">
      <button type="button" className={btn(false)} onClick={() => setOpen((o) => !o)} aria-expanded={open}>{label}: {on === values.length ? "all" : `${on} of ${values.length}`}</button>
      {open && (
        <div className="absolute z-30 mt-1 min-w-[220px] max-h-[280px] overflow-auto vw-card p-2 flex flex-col gap-1 shadow-lg">
          {values.map((v) => (
            <label key={v} className="flex items-center gap-2 text-[12px] text-slate-700">
              <input type="checkbox" checked={!pend.includes(v)} onChange={(e) => setPend((p) => (e.target.checked ? p.filter((x) => x !== v) : [...p, v]))} />{v}
            </label>
          ))}
          {values.length === 0 && <span className="text-[12px] text-slate-400">Nothing bought</span>}
          <div className="flex gap-1.5 sticky bottom-0 bg-white pt-1.5 border-t border-slate-100">
            <button type="button" className={btn(false)} onClick={() => setPend([])}>Select all</button>
            <button type="button" className={btn(false)} onClick={() => setPend([...values])}>Clear</button>
            <span className="flex-1" />
            <button type="button" className={btn(true)} onClick={() => { onApply(k, pend); setOpen(false); }}>OK · Done</button>
          </div>
        </div>
      )}
    </div>
  );
}

function Mix({ d, per }) {
  const [dim, setDim] = useState("lens");
  const [by, setBy] = useState("q");
  const [off, setOff] = useState({});
  const keyOf = (pid, x) => {
    const a = d.attrs[pid] || {};
    return { lens: [a.lens], brand: [a.brand], coat: [a.coat], base: [a.base], treat: a.treat || [], rate: [bandOf(x.q ? x.v / x.q : 0)] };
  };
  const values = useMemo(() => {
    const V = {};
    FILTER_DIMS.forEach(([k]) => (V[k] = new Set()));
    d.mix.forEach((x) => { const K = keyOf(x.p, x); FILTER_DIMS.forEach(([k]) => (k === "treat" ? (K.treat.length ? K.treat : ["—"]) : K[k]).forEach((v) => V[k].add(v))); });
    return Object.fromEntries(Object.entries(V).map(([k, s]) => [k, k === "rate" ? BANDS.filter((b) => s.has(b)) : [...s].sort()]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d]);
  const keep = (x) => { const K = keyOf(x.p, x); return FILTER_DIMS.every(([k]) => { const o = off[k] || []; if (!o.length) return true; const vals = k === "treat" ? (K.treat.length ? K.treat : ["—"]) : K[k]; return !vals.some((v) => o.includes(v)); }); };
  const filtered = Object.values(off).some((o) => o.length);
  let rows;
  if (dim === "rate" && !filtered) rows = d.rate.map((r) => [r.band, r]);
  else {
    const m = {};
    d.mix.filter(keep).forEach((x) => keyOf(x.p, x)[dim].forEach((k) => { const o = (m[k] = m[k] || { q: 0, v: 0, pq: 0, pv: 0 }); o.q += x.q; o.v += x.v; o.pq += x.pq; o.pv += x.pv; }));
    rows = Object.entries(m).filter(([, o]) => o.q || o.v);
    rows.sort(dim === "rate" ? (a, b) => BANDS.indexOf(a[0]) - BANDS.indexOf(b[0]) : (a, b) => b[1][by] - a[1][by]);
  }
  rows = rows.filter(([, o]) => o.q || o.v);
  const tot = rows.reduce((s, [, o]) => s + o[by], 0) || 1;
  const overlap = dim === "treat";
  return (
    <div className="vw-card p-4 flex flex-col gap-3">
      <b className="text-[14px] text-slate-800">Product mix charts · {per.lbl} vs {per.clbl}</b>
      <div className="flex flex-wrap gap-1.5">
        {FILTER_DIMS.map(([k, l]) => <MixFilter key={k} k={k} label={l} values={values[k] || []} off={off[k] || []} onApply={(kk, v) => setOff((o) => ({ ...o, [kk]: v }))} />)}
        <button type="button" className={btn(false)} onClick={() => setOff({})}>Select all</button>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {DIMS.map(([k, l]) => <button key={k} type="button" className={btn(dim === k)} onClick={() => setDim(k)}>{l}</button>)}
        <span className="flex-1" />
        <button type="button" className={btn(by === "q")} onClick={() => setBy("q")}>Share by pairs</button>
        <button type="button" className={btn(by === "v")} onClick={() => setBy("v")}>Share by sales value</button>
      </div>
      {overlap ? (
        <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-[12px] text-blue-800">These are attributes that can overlap (a lens can be photochromic and progressive), so they are shown as a table, not as shares of 100%. Pairs are not double-counted in any total.</div>
      ) : (
        <Donut parts={rows.slice(0, 12).map(([name, o]) => ({ name, value: o[by] }))} center={by === "q" ? num(Math.round(tot)) : inrShort(tot)} sub={by === "q" ? "pairs" : "sales"} />
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-[12px]">
          <thead><tr className="text-left text-slate-500 border-b border-slate-200">
            <th className="py-2 px-2">{dim === "rate" ? "Rate band (per pair, before GST)" : "Category"}</th>
            {!overlap && <th className="py-2 px-2 text-right">Share</th>}
            <th className="py-2 px-2 text-right">Pairs</th><th className="py-2 px-2 text-right">Sales value</th><th className="py-2 px-2 text-right">Growth / decline</th>
          </tr></thead>
          <tbody>
            {rows.map(([k, o], i) => (
              <tr key={k} className="border-b border-slate-100">
                <td className="py-2 px-2"><i className="inline-block w-2.5 h-2.5 rounded-sm mr-1.5 align-middle" style={{ background: COLS[i % COLS.length] }} />{k}</td>
                {!overlap && <td className="py-2 px-2 text-right tabular-nums">{((o[by] / tot) * 100).toFixed(1)}%</td>}
                <td className="py-2 px-2 text-right tabular-nums">{num(Math.round(o.q * 2) / 2)}</td>
                <td className="py-2 px-2 text-right tabular-nums">{inrShort(o.v)}</td>
                <td className="py-2 px-2 text-right"><Growth cur={by === "q" ? o.q : o.v} prev={by === "q" ? o.pq : o.pv} /></td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={5} className="py-6 text-center text-slate-400">No purchases in this period</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function SubList({ c, d }) {
  const [f, setF] = useState({ q: "", mn: "", mx: "", b: "", co: "", bs: "", ty: "" });
  const [lim, setLim] = useState(60);
  const set = (k, v) => { setF((o) => ({ ...o, [k]: v })); setLim(60); };
  const opts = (k) => [...new Set(d.sub_list.map((x) => x[k]).filter(Boolean))].sort();
  const SL = useMemo(() => {
    const q = f.q.trim().toLowerCase();
    const L = d.sub_list.filter((x) => (!q || `${x.name} ${x.code} ${x.range_id} ${x.range}`.toLowerCase().includes(q)) && (!f.b || x.brand === f.b) && (!f.co || x.coat === f.co) && (!f.bs || x.base === f.bs) && (!f.ty || (f.ty === "sp" ? x.special : !x.special)) && (!f.mn || (x.rate || 0) >= +f.mn) && (!f.mx || (x.rate || 0) <= +f.mx));
    // Every power range under its product group; groups with special prices first, then by pairs.
    const G = {};
    L.forEach((x) => { const g = (G[x.group] = G[x.group] || { name: x.name, sb: 0, tq: 0, pq: 0, n: 0, m: Array(12).fill(0) }); g.sb += x.special ? 1 : 0; g.tq += x.tq; g.pq += x.pq; g.n++; x.m.forEach((v, i) => (g.m[i] += v)); });
    return L.map((x) => ({ ...x, g: G[x.group] })).sort((a, b) => !!b.g.sb - !!a.g.sb || b.g.tq - a.g.tq || String(a.group).localeCompare(String(b.group)) || !!b.special - !!a.special || b.tq - a.tq);
  }, [d, f]);
  const special = d.sub_list.filter((x) => x.special).length;
  const desc = (x) => `${x.brand} · index ${x.index} · ${x.range || "—"} · ${x.coat} · ${x.base}`;
  const diff = (x) => (x.special && x.main ? x.rate - x.main : null);
  const rate = (v) => (v ? inr(v) : "On request");
  return (
    <div className="vw-card">
      <div className="p-4 flex flex-wrap items-center gap-2 border-b border-slate-200">
        <b className="text-[14px] text-slate-800">Complete customer sub-price list</b>
        <small className="text-[12px] text-slate-500">{SL.length} of {d.sub_list.length} ranges · {special} special</small>
        <span className="flex-1" />
        <ExportButton title={`Complete customer sub price list · ${c.company_name || c.name}`} label="Excel · PDF · Print"
          build={() => ({ head: ["Product (brand · index · coating · base · range)", "Customer rate", "Main rate", "Diff.", ...d.months, "Total", "Type"], rows: SL.map((x) => [`${x.name}\n${x.brand} · ${x.index} · ${x.coat} · ${x.base}\n${x.range}`, x.rate || "On request", x.main || "On request", diff(x) ?? "", ...x.m.map((v) => v || ""), x.tq, x.special ? "Special" : "Standard"]), landscape: true, sub: `${c.city || ""} · pairs bought each month (last 12 months)` })} />
      </div>
      <div className="p-3 flex flex-wrap gap-2 border-b border-slate-200">
        <input className={`${sel} w-52`} value={f.q} onChange={(e) => set("q", e.target.value)} placeholder="Product name / code / range" aria-label="Search the sub-price list" />
        <input className={`${sel} w-24`} type="number" value={f.mn} onChange={(e) => set("mn", e.target.value)} placeholder="Min ₹" aria-label="Minimum rate" />
        <input className={`${sel} w-24`} type="number" value={f.mx} onChange={(e) => set("mx", e.target.value)} placeholder="Max ₹" aria-label="Maximum rate" />
        <select className={sel} value={f.b} onChange={(e) => set("b", e.target.value)} aria-label="Brand"><option value="">All brands</option>{opts("brand").map((v) => <option key={v}>{v}</option>)}</select>
        <select className={sel} value={f.co} onChange={(e) => set("co", e.target.value)} aria-label="Coating"><option value="">All coatings</option>{opts("coat").map((v) => <option key={v}>{v}</option>)}</select>
        <select className={sel} value={f.bs} onChange={(e) => set("bs", e.target.value)} aria-label="Base"><option value="">All bases</option>{opts("base").map((v) => <option key={v}>{v}</option>)}</select>
        <select className={sel} value={f.ty} onChange={(e) => set("ty", e.target.value)} aria-label="Price type"><option value="">All price types</option><option value="sp">Special only</option><option value="st">Standard</option></select>
      </div>
      <div className="overflow-x-auto">
        <table className="text-[12px] min-w-[1180px] w-full">
          <thead><tr className="text-left text-slate-500 border-b border-slate-200">
            <th className="py-2 px-2 min-w-[190px]">Product (brand · index · coating · base)</th><th className="py-2 px-2 text-right">Customer rate</th><th className="py-2 px-2 text-right">Main price list rate</th><th className="py-2 px-2 text-right">Difference</th>
            {d.months.map((m, i) => <th key={i} className="py-2 px-1.5 text-right">{m}</th>)}
            <th className="py-2 px-2 text-right">Total</th><th className="py-2 px-2 text-right">vs last year</th><th className="py-2 px-2">Price type</th>
          </tr></thead>
          <tbody>
            {SL.slice(0, lim).map((x, i, A) => (
              <FragmentRow key={x._id} first={i === 0 || A[i - 1].group !== x.group} x={x} desc={desc(x)} diff={diff(x)} rate={rate} />
            ))}
            {SL.length === 0 && <tr><td colSpan={19} className="py-6 text-center text-slate-400">No ranges match</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="p-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[12px] text-slate-500">Showing {Math.min(lim, SL.length)} of {SL.length}. Each power range sits under its product group (grey row = group total); groups with special prices (light blue) come first. Every configured range is in the list.</span>
        {SL.length > lim && <button type="button" className={btn(false)} onClick={() => setLim((l) => l + 60)}>Show 60 more</button>}
      </div>
    </div>
  );
}
function FragmentRow({ first, x, desc, diff, rate }) {
  return (
    <>
      {first && (
        <tr className="bg-slate-100 border-b border-slate-200">
          <td className="py-2 px-2"><b className="text-slate-800">{x.g.name}</b> <small className="text-slate-500">product group · {x.g.n} {x.g.n === 1 ? "range" : "ranges"}{x.g.sb ? ` · ${x.g.sb} special` : ""}</small></td>
          <td /><td /><td />
          {x.g.m.map((v, i) => <td key={i} className="py-2 px-1.5 text-right tabular-nums font-bold">{v || ""}</td>)}
          <td className="py-2 px-2 text-right tabular-nums font-bold">{num(x.g.tq)}</td>
          <td className="py-2 px-2 text-right"><Growth cur={x.g.tq} prev={x.g.pq} /></td>
          <td className="py-2 px-2 text-slate-400">Group total</td>
        </tr>
      )}
      <tr className="border-b border-slate-100" style={x.special ? { background: "color-mix(in srgb, #3b82f6 12%, transparent)" } : undefined}>
        <td className="py-2 px-2 max-w-[220px]"><b className="block text-slate-800">{x.name}</b><small className="block text-slate-600 leading-tight">{desc}</small><small className="block text-slate-400">{[x.code, x.range_id].filter(Boolean).join(" · ")}</small></td>
        <td className="py-2 px-2 text-right tabular-nums font-bold">{rate(x.rate)}</td>
        <td className="py-2 px-2 text-right tabular-nums">{rate(x.main)}</td>
        <td className="py-2 px-2 text-right tabular-nums">{diff != null ? <>{diff > 0 ? "+" : ""}{inr(diff)} <small>{((diff / x.main) * 100).toFixed(1)}%</small></> : "—"}</td>
        {x.m.map((v, i) => <td key={i} className="py-2 px-1.5 text-right tabular-nums">{v || ""}</td>)}
        <td className="py-2 px-2 text-right tabular-nums font-bold">{num(x.tq)}</td>
        <td className="py-2 px-2 text-right"><Growth cur={x.tq} prev={x.pq} /></td>
        <td className="py-2 px-2">{x.special ? <span className="vw-pill" style={{ background: "var(--t-blue-bg)", color: "var(--t-blue-ic)" }}>SPECIAL PRICE</span> : <span className="text-slate-400">Standard</span>}</td>
      </tr>
    </>
  );
}

export function ProductTab({ c, per }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    let alive = true;
    setD(null); setErr("");
    customerService.dashProduct(c._id, { per: per.per, cmp: per.cmp, from: per.from || "", to: per.to || "" })
      .then((r) => { if (!alive) return; if (r?.error) setErr(r.message || "Could not load."); else setD(r.data || null); })
      .catch((e) => alive && setErr(e?.message || "Could not load."));
    return () => { alive = false; };
  }, [c._id, per.per, per.cmp, per.from, per.to]);
  if (err) return <div className="vw-card p-6 text-[13px] text-rose-600">{err}</div>;
  if (!d) return <div className="vw-card p-8 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div>;
  if (!d.money) return <div className="vw-card p-6 text-[13px] text-amber-700 bg-amber-50">Money figures are hidden for your login.</div>;
  const K = d.kpis;
  return (
    <div className="flex flex-col gap-3">
      <ReportsNote k="prod" />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[["Product categories", K.categories], ["Brands purchased", K.brands], ["Special prices", K.special], ["Monopoly products", K.monopoly]].map(([l, v]) => (
          <div key={l} className="vw-card p-3"><span className="block text-[12px] text-slate-500">{l}</span><b className="block text-[18px] text-slate-900">{num(v)}</b></div>
        ))}
      </div>
      <Mix d={d} per={d.period} />
      <div className="grid md:grid-cols-2 gap-3">
        <div className="vw-card">
          <div className="p-4 border-b border-slate-200 flex items-baseline gap-2"><b className="text-[14px] text-slate-800">Monopoly product list</b><small className="text-slate-500">exclusive to this customer</small></div>
          <table className="w-full text-[12px]">
            <thead><tr className="text-left text-slate-500 border-b border-slate-200"><th className="py-2 px-3">Product</th><th className="py-2 px-3">City</th><th className="py-2 px-3">Allocation</th><th className="py-2 px-3">Since</th></tr></thead>
            <tbody>
              {d.monopoly.map((r, i) => <tr key={i} className="border-b border-slate-100"><td className="py-2 px-3">{r.product}</td><td className="py-2 px-3">{r.city}</td><td className="py-2 px-3">{r.shared_with.length ? `Shared with ${r.shared_with.join(", ")}` : "Exclusive to this customer"}</td><td className="py-2 px-3">{dmy(r.since)}</td></tr>)}
              {d.monopoly.length === 0 && <tr><td colSpan={4} className="py-6 text-center text-slate-400">No monopoly products</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="vw-card">
          <div className="p-4 border-b border-slate-200"><b className="text-[14px] text-slate-800">Restricted products list</b></div>
          <table className="w-full text-[12px]">
            <thead><tr className="text-left text-slate-500 border-b border-slate-200"><th className="py-2 px-3">Product</th><th className="py-2 px-3">Restricted because of</th><th className="py-2 px-3">City</th><th className="py-2 px-3">Since</th></tr></thead>
            <tbody>
              {d.restricted.map((r, i) => <tr key={i} className="border-b border-slate-100"><td className="py-2 px-3">{r.product}</td><td className="py-2 px-3">Allocated exclusively to <b>{r.holders.join(", ") || "a shop"}</b>{r.other_business ? ` (+${r.other_business} of the other business)` : ""}</td><td className="py-2 px-3">{r.city}</td><td className="py-2 px-3">{dmy(r.since)}</td></tr>)}
              {d.restricted.length === 0 && <tr><td colSpan={4} className="py-6 text-center text-slate-400">No restricted products</td></tr>}
            </tbody>
          </table>
          <div className="px-4 py-2 text-[11px] text-slate-400">Restricted for this customer because the product is allocated exclusively to the other customer(s) named, in this city.</div>
        </div>
      </div>
      <SubList c={c} d={d} />
    </div>
  );
}
