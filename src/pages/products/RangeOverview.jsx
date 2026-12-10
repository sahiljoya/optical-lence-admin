import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Loader2, Pencil } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { productApi } from "@/services/productApi";
import { notify } from "@/lib/notify";
import { inr } from "@/lib/format";
import { useConfirm } from "@/hooks/useConfirm";
import { lensTypeLabel } from "@/lib/terms";

// Products › a product › Overview & statistics (manual 21.2): one range. Purchase data and money
// come only when the server sends them (owners / purchase; people who see prices).
const C = { a: "#3b82f6", b: "#f97316", c: "#94a3b8", d: "#10b981" };
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const mLabel = (k) => { const [y, m] = k.split("-"); return `${MON[Number(m) - 1]} ${y.slice(2)}`; };
const n = (v) => (v === null || v === undefined ? "—" : Number(v).toLocaleString("en-IN"));
const pctTxt = (v) => (v === null || v === undefined ? "—" : `${v > 0 ? "+" : ""}${v}%`);
const STAGE = { held: "Hold", sent: "Sent", pi_received: "Proforma received", packing_list: "Packing list", shipped: "Shipped", received: "Received" };
const Card = ({ title, sub, children, className = "" }) => (
  <div className={`vw-card p-4 ${className}`}><div className="flex items-baseline gap-2 mb-3"><h3 className="font-bold text-slate-900 text-[15px]">{title}</h3>{sub && <span className="text-[12px] text-slate-500">{sub}</span>}</div>{children}</div>
);
const Kpi = ({ label, value, sub }) => (
  <div className="rounded-xl bg-slate-50 p-3"><div className="text-[12px] text-slate-500">{label}</div><div className="text-xl font-bold text-slate-900">{value}</div>{sub && <div className="text-[11px] text-slate-500">{sub}</div>}</div>
);
const KV = ({ k, v }) => <div><div className="text-[11px] text-slate-500">{k}</div><div className="text-[13px] font-semibold text-slate-800">{v}</div></div>;
const signed = (v) => `${Number(v) > 0 ? "+" : ""}${Number(v).toFixed(2)}`;

export function RangeOverview({ id }) {
  const [d, setD] = useState(null);
  const [desc, setDesc] = useState(null);
  const [avg, setAvg] = useState(null);
  const { confirm, confirmDialog } = useConfirm();
  const load = () => productApi.rangeOverview(id).then((r) => setD(r.data)).catch((e) => notify.error(e.message || "Could not load the overview."));
  useEffect(() => { setD(null); load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!d) return <div className="vw-card p-10 text-center text-slate-400"><Loader2 className="inline animate-spin mr-2" size={16} />Loading…</div>;
  const h = d.header, P = d.purchase, M = d.money;

  const saveDesc = async () => {
    try { await productApi.setRangeDescription(id, desc); notify.success("Description saved"); setDesc(null); load(); } catch (e) { notify.error(e.message); }
  };
  const setAverage = async () => {
    const keep = Number(avg.keep);
    if (!(keep > 0)) return notify.warning("Type the months of sales to keep.");
    if (!(await confirm(`The new master = the ${avg.months}-month average × ${keep} months. Which powers get more stays the same.`, { title: `Set the master to the ${avg.months}-month average?`, acceptLabel: "Set master" }))) return;
    try { const r = await productApi.setMasterToAverage(id, avg.months, keep); notify.success(`Master set to ${r.data.total_pairs} pairs`); setAvg(null); load(); } catch (e) { notify.error(e.message); }
  };
  const sizes = Object.entries(d.order_sizes.buckets).map(([k, v]) => ({ k, v }));
  const sales = d.sales.monthly.map((m) => ({ m: mLabel(m.month), pairs: m.pairs }));
  const fc = P ? [...sales.map((x) => ({ ...x, forecast: null })), ...P.forecast.months.map((m) => ({ m: mLabel(m.month), pairs: null, forecast: m.pairs }))] : null;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-4">
        <div className="vw-card p-4">
          <div className="flex flex-wrap items-center gap-2 mb-3"><h2 className="text-xl font-bold text-slate-900">{h.name} {h.range}</h2><span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">{lensTypeLabel(h.lens_type)}</span><span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">{h.status}</span></div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <KV k="Item code" v={h.item_code || "—"} />
            <KV k="Range ID" v={[h.range_code, h.product_code].filter(Boolean).join(" · ")} />
            {P && <KV k="Supplier" v={P.supplier ? P.supplier.name : "—"} />}
            <KV k="Index · diameter" v={`${h.index ?? "—"} · ${h.diameter ? `${h.diameter} mm` : "—"}`} />
            <KV k="Powers" v={`Sphere ${signed(h.powers.sph[1])} to ${signed(h.powers.sph[0])}${h.powers.cyl[0] || h.powers.cyl[1] ? ` · cylinder ${signed(h.powers.cyl[1])} to ${signed(h.powers.cyl[0])}` : ""}${h.powers.add ? ` · ADD ${signed(h.powers.add[0])} to ${signed(h.powers.add[1])}` : ""}`} />
            {M && <KV k={`Price list (${M.list_name})`} v={M.list_price_pair ? `${inr(M.list_price_pair)} a pair` : "On request"} />}
          </div>
        </div>
        <div className="vw-card p-4 flex flex-col gap-3">
          <div className="font-bold text-slate-900">{h.brand} › {lensTypeLabel(h.lens_type)}</div>
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center justify-between">Special description{d.can.edit && desc === null && <button type="button" className="text-blue-600 normal-case font-semibold inline-flex items-center gap-1" onClick={() => setDesc(h.description)}><Pencil size={12} />Edit</button>}</div>
            {desc === null ? <div className="text-[13px] text-slate-700">{h.description || [h.coating, h.index >= 1.6 ? "High-index" : ""].filter(Boolean).join(" · ") || "—"}</div> : (
              <div className="flex flex-col gap-2 mt-1"><textarea rows={3} className="w-full px-3 py-2 rounded-lg border border-slate-200 text-[13px]" value={desc} onChange={(e) => setDesc(e.target.value.slice(0, 1000))} /><div className="flex gap-2 justify-end"><button type="button" className="h-8 px-3 rounded-lg border border-slate-200 text-[12px] font-semibold" onClick={() => setDesc(null)}>Cancel</button><button type="button" className="vw-btn-primary h-8 px-3 rounded-lg text-[12px] font-semibold" onClick={saveDesc}>Save</button></div></div>
            )}
          </div>
          <div><div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Grade · Returns</div><div className="text-[13px] text-slate-700">{h.stock_grade || "—"} · {h.return_rule}</div></div>
        </div>
      </div>

      {P && (
        <Card title="Purchasing" sub="this range">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-4">{P.stages.map((s) => <Kpi key={s.stage} label={STAGE[s.stage]} value={s.orders} sub={`${n(s.pairs)} pairs`} />)}</div>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <div className="overflow-x-auto">
              <div className="text-[13px] font-semibold mb-2">Purchase orders of this range</div>
              <table className="w-full text-[12px]"><thead><tr className="text-left text-[11px] uppercase text-slate-500 border-b border-slate-100"><th className="py-1.5">Date</th><th>PO</th><th>Supplier</th><th className="text-right">Pairs</th><th>Status</th><th>Received</th></tr></thead>
                <tbody className="divide-y divide-slate-50">{P.orders.map((o) => <tr key={o.po_number}><td className="py-1.5">{o.date ? new Date(o.date).toLocaleDateString("en-IN") : "—"}</td><td className="font-semibold">{o.po_number}</td><td>{o.supplier}</td><td className="text-right">{n(o.pairs)}</td><td>{STAGE[o.stage] || o.stage}</td><td>{o.received_at ? new Date(o.received_at).toLocaleDateString("en-IN") : "—"}</td></tr>)}
                  {!P.orders.length && <tr><td colSpan={6} className="py-4 text-center text-slate-500">No purchase orders yet.</td></tr>}</tbody></table>
              <div className="mt-3 text-[12px] text-slate-600"><b>Supplier lead time</b> (last 3 received): {P.lead_times.length ? P.lead_times.map((l) => `${l.po_number} ${l.days} days`).join(" · ") : "none received yet"}{P.supplier ? ` · usual ${P.supplier.lead_time_months} months` : ""} · MOQ {P.moq_pairs ? `${n(P.moq_pairs)} pairs` : "not set"}</div>
            </div>
            <div>
              <div className="text-[13px] font-semibold mb-2">Orders placed vs sales <span className="text-slate-500 font-normal">pairs · last 12 months</span></div>
              <div className="h-56"><ResponsiveContainer><LineChart data={P.ordered_vs_sales.map((x) => ({ ...x, m: mLabel(x.month) }))}><CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" /><XAxis dataKey="m" fontSize={11} /><YAxis fontSize={11} /><Tooltip /><Legend /><Line dataKey="ordered" name="Ordered from supplier" stroke={C.b} dot={false} /><Line dataKey="sales" name="Sales" stroke={C.a} dot={false} /></LineChart></ResponsiveContainer></div>
            </div>
          </div>
        </Card>
      )}

      <Card title="Sales">
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
          {P && <Kpi label="Purchased (since FY start)" value={`${n(P.purchased_fy_pairs)} pairs`} />}
          <Kpi label="Sales (since FY start)" value={M ? inr(M.sales_fy_value) : `${n(d.sales.sales_fy_pairs)} pairs`} sub={`${pctTxt(d.sales.sales_change_pct)} vs last year${M ? ` · ${n(d.sales.sales_fy_pairs)} pairs` : ""}`} />
          {M && <Kpi label="Stock value" value={M.stock_value === null ? "—" : inr(M.stock_value)} sub="at the Retailer list price" />}
          <Kpi label="Unique parties" value={`${d.sales.parties_90} · ${d.sales.parties_30}`} sub="90 days · 30 days" />
          <Kpi label="Order fulfilment" value={d.sales.fulfilment_pct === null ? "—" : `${d.sales.fulfilment_pct}%`} sub="pairs not cancelled, 6 months" />
          <Kpi label="Total pairs sold" value={n(d.sales.sold_6m_pairs)} sub="6 months" />
        </div>
      </Card>

      {P && (
        <Card title="Sales: forecast & demand" sub={`next purchase cycle: ${P.cycle_months} months (lead time + 1)`}>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-4">
            <Kpi label="Sales velocity" value={`${n(d.demand.velocity)}`} sub="pairs a month (6 months)" />
            <Kpi label="Sales growth" value={pctTxt(d.demand.growth_mom_pct)} sub={`month on month · ${pctTxt(d.demand.growth_yoy_pct)} vs same month last year`} />
            <Kpi label="Projected demand" value={`${n(P.forecast.projected_pairs)} pairs`} sub={`next ${P.cycle_months} months`} />
            <Kpi label="Best-selling power" value={d.demand.best_power ? d.demand.best_power.power : "—"} sub={d.demand.best_power ? `${n(d.demand.best_power.pairs)} pairs, 90 days` : ""} />
            <Kpi label="Return rate" value={d.demand.return_rate_pct === null ? "—" : `${d.demand.return_rate_pct}%`} sub="12 months" />
          </div>
          <div className="h-60"><ResponsiveContainer><BarChart data={fc}><CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" /><XAxis dataKey="m" fontSize={11} /><YAxis fontSize={11} /><Tooltip /><Legend /><Bar dataKey="pairs" name="Sales (pairs)" fill={C.a} /><Bar dataKey="forecast" name="Forecast" fill={C.a} fillOpacity={0.35} /></BarChart></ResponsiveContainer></div>
          <p className="text-[11px] text-slate-500 mt-1">Lighter bars are the forecast: the trend with the season taken out, then the season put back.</p>
        </Card>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {M && (
          <Card title="Prices sold" sub="90 days">
            {M.prices_sold ? (
              <div className="flex flex-col gap-2">{[["Below the list price", M.prices_sold.below_pct, "#f97316"], ["At the list price", M.prices_sold.at_pct, "#3b82f6"], ["Above the list price", M.prices_sold.above_pct, "#10b981"]].map(([l, v, c]) => (
                <div key={l}><div className="flex justify-between text-[12px]"><span>{l}</span><b>{v}%</b></div><div className="h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full" style={{ width: `${v}%`, background: c }} /></div></div>
              ))}<div className="text-[11px] text-slate-500">{n(M.prices_sold.pairs)} pairs sold</div></div>
            ) : <div className="text-[13px] text-slate-500">No sales in 90 days.</div>}
          </Card>
        )}
        <Card title="Parties by quantity per order" sub="6 months">
          <div className="h-44"><ResponsiveContainer><BarChart data={sizes}><XAxis dataKey="k" fontSize={11} /><YAxis allowDecimals={false} fontSize={11} /><Tooltip /><Bar dataKey="v" name="Orders">{sizes.map((x, i) => <Cell key={i} fill={C.a} />)}</Bar></BarChart></ResponsiveContainer></div>
          <div className="text-[12px] text-slate-600">{n(d.order_sizes.orders)} orders · average {n(d.order_sizes.avg_pairs)} pairs</div>
        </Card>
        <Card title="Unique parties each month" sub="12 months">
          <div className="h-44"><ResponsiveContainer><BarChart data={d.parties_monthly.map((x) => ({ ...x, m: mLabel(x.month) }))}><XAxis dataKey="m" fontSize={11} /><YAxis allowDecimals={false} fontSize={11} /><Tooltip /><Bar dataKey="parties" name="Shops" fill={C.d} /></BarChart></ResponsiveContainer></div>
        </Card>
        <Card title="Top shops for this range" sub="90 days">
          {d.top_shops.length ? d.top_shops.map((s) => <div key={s._id} className="flex justify-between text-[13px] py-1 border-b border-slate-50"><Link to={`/customer/${s._id}`} className="hover:text-blue-600">{s.name} <span className="text-slate-400 text-[11px]">{s.city}</span></Link><b>{n(s.pairs)} pairs</b></div>) : <div className="text-[13px] text-slate-500">No sales in 90 days.</div>}
        </Card>
      </div>

      <Card title="Stock" sub="this range">
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 mb-4">
          <Kpi label="Running stock" value={n(d.stock.running)} sub="pairs" />
          <Kpi label="Reserve stock" value={n(d.stock.reserve)} sub={`pairs${d.stock.offsite ? ` · Godown 2 ${n(d.stock.offsite)}` : ""}`} />
          {P && <Kpi label="Shortage" value={P.master?.shortage_pairs === null || !P.master ? "—" : `${n(P.master.shortage_pairs)} pairs`} sub={P.master?.zero_powers !== null && P.master ? `${P.master.zero_powers} powers at 0` : "no Product Master"} />}
          {P && <Kpi label="Min. order qty (MOQ)" value={P.moq_pairs ? n(P.moq_pairs) : "Not set"} />}
          <Kpi label="Total stock" value={n(d.stock.total)} sub="pairs" />
          {P && <Kpi label="All of it" value={n(d.stock.total + P.pipeline.in_transit + P.pipeline.in_production + P.pipeline.ordered)} sub={`transit ${n(P.pipeline.in_transit)} · production ${n(P.pipeline.in_production)} · ordered ${n(P.pipeline.ordered)}`} />}
        </div>
        <div className="h-52"><ResponsiveContainer><BarChart data={d.stock.month_end.map((x) => ({ ...x, m: mLabel(x.month) }))}><CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" /><XAxis dataKey="m" fontSize={11} /><YAxis fontSize={11} /><Tooltip /><Bar dataKey="pairs" name="Stock at month end (pairs)" fill={C.c} /></BarChart></ResponsiveContainer></div>
      </Card>

      {P && (
        <Card title="Master" sub="Product Master">
          {!P.master ? <div className="text-[13px] text-slate-500">This range has no Product Master yet.</div> : (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
                <Kpi label="Product Master" value={`${n(P.master.pairs)} pairs`} sub={P.master.months_covered !== null ? `covers about ${P.master.months_covered} months of sales` : ""} />
                <Kpi label="Super Master" value={P.master.super_master ? P.master.super_master.code : "Uploaded file"} sub={P.master.super_master ? `version ${P.master.super_master.version_used}${P.master.super_master.latest_version > P.master.super_master.version_used ? ` (latest ${P.master.super_master.latest_version})` : ""}` : ""} />
                <Kpi label="Basis" value={`${P.master.basis}-month sales`} sub={`${P.master.months} months to keep`} />
              </div>
              <div className="h-52"><ResponsiveContainer><LineChart data={P.master.trend.map((x) => ({ ...x, m: mLabel(x.month) }))}><CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" /><XAxis dataKey="m" fontSize={11} /><YAxis fontSize={11} /><Tooltip /><Legend /><Line dataKey="master" name="Product Master (pairs)" stroke={C.b} dot={false} /><Line dataKey="sales" name="Monthly sales (pairs)" stroke={C.a} dot={false} /></LineChart></ResponsiveContainer></div>
              {d.can.set_master && (
                <div className="flex flex-wrap items-center gap-2 mt-3">
                  {avg ? (
                    <>
                      <span className="text-[13px]">Set to the {avg.months}-month average ×</span>
                      <input type="number" min="1" max="36" value={avg.keep} onChange={(e) => setAvg({ ...avg, keep: e.target.value })} className="w-20 h-9 px-2 rounded-lg border border-slate-200 text-[13px]" />
                      <span className="text-[13px]">months of sales to keep</span>
                      <button type="button" className="vw-btn-primary h-9 px-3 rounded-lg text-[13px] font-semibold" onClick={setAverage}>Set master</button>
                      <button type="button" className="h-9 px-3 rounded-lg border border-slate-200 text-[13px]" onClick={() => setAvg(null)}>Cancel</button>
                    </>
                  ) : (
                    <>
                      <button type="button" className="h-9 px-3 rounded-lg border border-slate-200 text-[13px] font-semibold" onClick={() => setAvg({ months: 3, keep: P.master.months || 6 })}>Set to 3-month average</button>
                      <button type="button" className="h-9 px-3 rounded-lg border border-slate-200 text-[13px] font-semibold" onClick={() => setAvg({ months: 6, keep: P.master.months || 6 })}>Set to 6-month average</button>
                    </>
                  )}
                </div>
              )}
            </>
          )}
        </Card>
      )}
      {confirmDialog}
    </div>
  );
}
