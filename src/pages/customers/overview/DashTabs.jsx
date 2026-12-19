// Customer Intelligence Dashboard: Sales by Number and Sales by Orders of one shop (manual 10.2, 10.12;
// simulator n30Num / n30Ord with its later changes: Target & Achieved in one card, GST says the sales
// it was charged on, the Recent orders list removed on 2 December). Quantities in pairs.
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Loader2, Info } from "lucide-react";
import { customerService } from "@/services/customerService";
import { inr, inrShort, num } from "@/lib/format";
import { ExportButton } from "@/components/common/ExportChooser";
import { BarsChart, GroupBars, Donut } from "@/pages/dashboard/components/Charts";
import { ORDER_MODE } from "./CustomerDashboard";

const REPORTS = {
  num: ["Reports › Sales", "Reports › Customer groups", "Billing › Invoices", "Billing › Customer ledger", "Returns", "Billing › Export for CA (GST)"],
  ord: ["Reports › Sales (orders)", "Orders (all, by status)", "Dispatch", "Shop Requests"],
  prod: ["Reports › Product performance", "Price List Management › All Sub-list Report", "Price List Management › Product-wise Report", "City Exclusives"],
  cred: ["Billing (ageing)", "Billing › Payments", "Billing › Cheques", "Billing › Customer ledger", "Approvals (credit)"],
};
export function ReportsNote({ k }) {
  return (
    <div className="flex gap-2 items-start rounded-lg border border-slate-200 bg-slate-50 p-3 text-[12px] text-slate-600">
      <Info className="w-4 h-4 mt-0.5 shrink-0 text-slate-400" />
      <div><b>Reports available in the software:</b> {REPORTS[k].join(", ")}. To generate or export a report, open the <b>Reports</b> tab (or the screen named) in the menu.</div>
    </div>
  );
}

// ↑ 12.3% growth / ↓ decline; inv = a rise is bad (returns).
export function Growth({ b, inv = false }) {
  if (!b || !b.prev) return <small className="block text-[11px] text-slate-400">N/A · no comparison base</small>;
  const up = b.change >= 0, good = inv ? !up : up;
  return <small className={`block text-[11px] font-bold ${good ? "text-emerald-600" : "text-rose-600"}`}>{up ? "↑" : "↓"} {Math.abs(b.change).toFixed(1)}% {inv ? (up ? "increase" : "decrease") : up ? "growth" : "decline"}</small>;
}
function Kpi({ k, open, onOpen, label, children }) {
  const on = open === k;
  return (
    <button type="button" onClick={() => onOpen(on ? "" : k)}
      className={`vw-card p-3 text-left cursor-pointer hover:bg-slate-50 ${on ? "ring-2 ring-blue-500" : ""}`}>
      <span className="block text-[12px] text-slate-500">{label}</span>
      {children}
    </button>
  );
}
const Big = ({ children }) => <b className="block text-[18px] text-slate-900">{children}</b>;
const Sub = ({ children }) => <small className="block text-[11px] text-slate-500">{children}</small>;
export const Loading = () => <div className="vw-card p-8 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-slate-400" /></div>;
const Empty = ({ children }) => <div className="text-center text-[13px] text-slate-400 py-6">{children}</div>;
export const qOf = (per) => ({ per: per.per, cmp: per.cmp, from: per.from || "", to: per.to || "" });

export function useLoad(fn, deps) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    let alive = true;
    setD(null); setErr("");
    fn().then((r) => { if (!alive) return; if (r?.error) setErr(r.message || "Could not load."); else setD(r.data || null); })
      .catch((e) => alive && setErr(e?.message || "Could not load."));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return [d, err];
}

// ============================================ Sales by Number ============================================
const NUM_LABEL = { sales: "Total Sales", target: "Sales Target", gst: "GST", freight: "Freight", disc: "Discount", other: "Other Charges", pack: "Packaging", ret: "Sales Return", net: "Net Sales" };
const MONEY_COLS = { Goods: 1, GST: 1, Freight: 1, Total: 1, Value: 1, Amount: 1 };

function NumberDetail({ c, per, kind, onClose }) {
  const [d, err] = useLoad(() => customerService.dashNumberDetail(c._id, kind, qOf(per)), [c._id, kind, per.per, per.cmp, per.from, per.to]);
  const L = NUM_LABEL[kind];
  const cell = (h, v) => (MONEY_COLS[h] && typeof v === "number" ? inr(v) : v);
  return (
    <div className="vw-card p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <b className="text-[14px] text-slate-800">{L} · {kind === "other" || kind === "pack" ? "detail" : "monthly trend and records"}</b>
        <div className="flex gap-2">
          {d?.rows?.length > 0 && <ExportButton title={`${c.company_name || c.name} · ${L}`} build={() => ({ head: d.head, rows: d.rows.map((r) => r.map((v, i) => cell(d.head[i], v))) })} />}
          <button type="button" onClick={onClose} className="h-8 px-3 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">Close</button>
        </div>
      </div>
      {err && <p className="text-[13px] text-rose-600">{err}</p>}
      {!d && !err && <Loader2 className="w-5 h-5 animate-spin text-slate-400 mx-auto" />}
      {d && (kind === "other" || kind === "pack") && <p className="text-[13px] text-slate-500">{d.note}</p>}
      {d && d.trend?.length > 0 && <BarsChart data={d.trend} fmt={inr} short={inrShort} height={200} />}
      {d && d.head?.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead><tr className="text-left text-slate-500 border-b border-slate-200">{d.head.map((h) => <th key={h} className={`py-2 px-2 font-semibold ${MONEY_COLS[h] || h === "Pairs" ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
            <tbody>
              {d.rows.map((r, i) => (
                <tr key={i} className="border-b border-slate-100">
                  {r.map((v, j) => (
                    <td key={j} className={`py-2 px-2 ${MONEY_COLS[d.head[j]] || d.head[j] === "Pairs" ? "text-right tabular-nums" : ""}`}>
                      {j === 0 && d.ids?.[i] ? <Link to="/orders/$id" params={{ id: d.ids[i] }} className="font-semibold text-blue-600 hover:underline">{v}</Link> : cell(d.head[j], v)}
                    </td>
                  ))}
                </tr>
              ))}
              {d.rows.length === 0 && <tr><td colSpan={d.head.length}><Empty>{d.note}</Empty></td></tr>}
            </tbody>
          </table>
          {d.rows.length > 0 && <div className="text-[11px] text-slate-400 mt-1">{d.note}</div>}
        </div>
      )}
    </div>
  );
}

export function NumberTab({ c, per }) {
  const [open, setOpen] = useState("");
  const [d, err] = useLoad(() => customerService.dashNumber(c._id, qOf(per)), [c._id, per.per, per.cmp, per.from, per.to]);
  if (err) return <div className="vw-card p-6 text-[13px] text-rose-600">{err}</div>;
  if (!d) return <Loading />;
  if (!d.money) return <div className="vw-card p-6 text-[13px] text-amber-700 bg-amber-50">Money figures are hidden for your login.</div>;
  const B = d.boxes, P = d.period, t = B.target;
  const comp = [["Sales", d.composition.sales], ["GST", d.composition.gst], ["Freight", d.composition.freight], ["Discount", d.composition.disc]].filter(([, v]) => v > 0).map(([name, value]) => ({ name, value }));
  return (
    <div className="flex flex-col gap-3">
      <ReportsNote k="num" />
      <div className="text-[13px] font-bold text-slate-800">Sales by Number · financial breakdown · {P.lbl} vs {P.clbl}</div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Kpi k="sales" open={open} onOpen={setOpen} label="Sales Target & Achieved">
          <Sub>Target</Sub><Big>{t.value ? inrShort(t.value) : "—"}</Big>
          <Sub>Total sales achieved</Sub><b className="block text-[15px] text-slate-900">{inrShort(B.sales.value)}</b>
          {t.value ? <small className={`block text-[11px] font-bold ${t.achieved >= 100 ? "text-emerald-600" : "text-rose-600"}`}>{t.achieved.toFixed(1)}% achieved · gap {inrShort(t.gap)}</small> : <Sub>No target set</Sub>}
          <Growth b={B.sales} />
        </Kpi>
        <Kpi k="gst" open={open} onOpen={setOpen} label={`GST · applied ${B.gst.rate != null ? B.gst.rate + "%" : "—"}`}>
          <Big>{inrShort(B.gst.value)}</Big><Growth b={B.gst} /><Sub>GST charged on this customer’s invoices</Sub><Sub>on total sales <b>{inrShort(B.gst.on_sales)}</b></Sub>
        </Kpi>
        <Kpi k="freight" open={open} onOpen={setOpen} label="Freight"><Big>{inrShort(B.freight.value)}</Big><Growth b={B.freight} /></Kpi>
        <Kpi k="disc" open={open} onOpen={setOpen} label="Discount"><Big>{inrShort(B.disc.value)}</Big><Growth b={B.disc} /><Sub>Credit notes only: ledger credit notes and credit notes against a bill</Sub></Kpi>
        <Kpi k="other" open={open} onOpen={setOpen} label="Other Charges"><Big>—</Big><Sub>Not recorded in the ERP yet</Sub><Sub>Non-GST, non-freight, non-packaging charges</Sub></Kpi>
        <Kpi k="pack" open={open} onOpen={setOpen} label="Packaging"><Big>—</Big><Sub>Not recorded in the ERP yet</Sub></Kpi>
        <Kpi k="ret" open={open} onOpen={setOpen} label="Sales Return"><Big>{inrShort(B.ret.value)}</Big><Growth b={B.ret} inv /></Kpi>
        <Kpi k="net" open={open} onOpen={setOpen} label="Net Sales"><Big>{inrShort(B.net.value)}</Big><Growth b={B.net} /><Sub>Total sales − returns</Sub></Kpi>
      </div>
      {open && <NumberDetail key={open} c={c} per={per} kind={open} onClose={() => setOpen("")} />}
      <div className="vw-card p-4">
        <div className="flex items-center justify-between gap-2 mb-2">
          <b className="text-[14px] text-slate-800">Monthly Sales vs Sales Target</b>
          <ExportButton title={`${c.company_name || c.name} · Monthly sales vs target`} build={() => ({ head: ["Month", "Actual sales", "Sales target"], rows: d.chart.map((m) => [m.label, inr(m.sales), inr(m.target)]) })} />
        </div>
        <GroupBars data={d.chart} series={[{ key: "sales", name: "Actual sales", tone: "c-d1" }, { key: "target", name: "Sales target", tone: "c-d2" }]} fmt={inr} short={inrShort} height={240} strong />
      </div>
      <div className="grid md:grid-cols-2 gap-3">
        <div className="vw-card p-4">
          <b className="text-[14px] text-slate-800">Sales composition</b>
          <div className="mt-2"><Donut parts={comp} center={inrShort(d.composition.sales + d.composition.gst + d.composition.freight)} sub="billed" /></div>
        </div>
        <div className="vw-card p-4">
          <b className="text-[14px] text-slate-800">Sales health</b>
          <dl className="mt-2 text-[13px] divide-y divide-slate-100">
            {[
              ["Sales growth", <Growth key="g" b={B.sales} />],
              ["Target achievement", d.health.achieved != null ? d.health.achieved.toFixed(1) + "%" : "—"],
              ["Return / gross sales", d.health.return_pct != null ? d.health.return_pct.toFixed(2) + "%" : "—"],
              ["Average monthly sales", inr(d.health.avg_month)],
            ].map(([k, v]) => <div key={k} className="flex justify-between py-2"><dt className="text-slate-500">{k}</dt><dd className="font-semibold text-slate-800">{v}</dd></div>)}
          </dl>
        </div>
      </div>
    </div>
  );
}

// ============================================ Sales by Orders ============================================
function OrdersOfType({ c, per, type, monthly, money, onClose }) {
  const [d, err] = useLoad(() => customerService.dashOrdersOfType(c._id, type, qOf(per)), [c._id, type, per.per, per.cmp, per.from, per.to]);
  const name = type === "parcel" ? "courier" : "bulk";
  const cnt = monthly.map((m) => ({ label: m.label, value: m[type] }));
  const val = monthly.map((m) => ({ label: m.label, value: m[`${type}_v`] || 0 }));
  return (
    <div className="vw-card p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <b className="text-[14px] text-slate-800">Monthly {name} orders</b>
        <div className="flex gap-2">
          {d?.list?.length > 0 && <ExportButton title={`${c.company_name || c.name} · ${name} orders`} build={() => ({ head: ["Order", "Date", "Pairs", ...(money ? ["Value"] : []), "Status"], rows: d.list.map((o) => [o.order_number, new Date(o.at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" }), o.pairs, ...(money ? [inr(o.value)] : []), o.status]) })} />}
          <button type="button" onClick={onClose} className="h-8 px-3 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">Close</button>
        </div>
      </div>
      <div className="grid md:grid-cols-2 gap-3">
        <div><BarsChart data={cnt} fmt={num} height={200} /><div className="text-center text-[11px] text-slate-400">Order count</div></div>
        {money && <div><BarsChart data={val} fmt={inr} short={inrShort} height={200} /><div className="text-center text-[11px] text-slate-400">Order value</div></div>}
      </div>
      {err && <p className="text-[13px] text-rose-600">{err}</p>}
      {!d && !err && <Loader2 className="w-5 h-5 animate-spin text-slate-400 mx-auto" />}
      {d && (
        <div className="overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead><tr className="text-left text-slate-500 border-b border-slate-200"><th className="py-2 px-2">Order</th><th className="py-2 px-2">Date</th><th className="py-2 px-2 text-right">Pairs</th>{money && <th className="py-2 px-2 text-right">Value</th>}<th className="py-2 px-2">Status</th></tr></thead>
            <tbody>
              {d.list.map((o) => (
                <tr key={o._id} className="border-b border-slate-100">
                  <td className="py-2 px-2"><Link to="/orders/$id" params={{ id: String(o._id) }} className="font-semibold text-blue-600 hover:underline">{o.order_number}</Link></td>
                  <td className="py-2 px-2">{new Date(o.at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" })}</td>
                  <td className="py-2 px-2 text-right tabular-nums">{o.pairs}</td>
                  {money && <td className="py-2 px-2 text-right tabular-nums">{inr(o.value)}</td>}
                  <td className="py-2 px-2">{o.status}</td>
                </tr>
              ))}
              {d.list.length === 0 && <tr><td colSpan={5}><Empty>No orders of this type in the ERP for the period</Empty></td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function OrdersTab({ c, per }) {
  const [open, setOpen] = useState("");
  const [d, err] = useLoad(() => customerService.dashOrders(c._id, qOf(per)), [c._id, per.per, per.cmp, per.from, per.to]);
  if (err) return <div className="vw-card p-6 text-[13px] text-rose-600">{err}</div>;
  if (!d) return <Loading />;
  const C = d.counts, V = d.values, P = d.period, mode = ORDER_MODE[d.order_mode] || ORDER_MODE.Review;
  return (
    <div className="flex flex-col gap-3">
      <ReportsNote k="ord" />
      <div className="text-[13px] font-bold text-slate-800">Sales by Orders · {P.lbl} vs {P.clbl}</div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="vw-card p-3"><span className="block text-[12px] text-slate-500">Total Orders</span><Big>{num(C.total.value)}</Big><Growth b={C.total} /></div>
        <Kpi k="parcel" open={open} onOpen={setOpen} label="Courier Orders"><Big>{num(C.parcel.value)}</Big><Growth b={C.parcel} /><Sub>Click for monthly graph</Sub></Kpi>
        <Kpi k="bulk" open={open} onOpen={setOpen} label="Bulk Orders"><Big>{num(C.bulk.value)}</Big><Growth b={C.bulk} /><Sub>Click for monthly graph</Sub></Kpi>
        <Kpi k="review" open={open} onOpen={setOpen} label="Review Required"><Big>{num(C.review)}</Big><Sub>{C.review ? `${C.review} orders need attention · click to view queue` : "Nothing waiting"}</Sub></Kpi>
      </div>
      {V && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="vw-card p-3"><span className="block text-[12px] text-slate-500">Courier Order Value</span><Big>{inrShort(V.parcel.value)}</Big><Growth b={V.parcel} /></div>
          <div className="vw-card p-3"><span className="block text-[12px] text-slate-500">Bulk Order Value</span><Big>{inrShort(V.bulk.value)}</Big><Growth b={V.bulk} /></div>
          <div className="vw-card p-3"><span className="block text-[12px] text-slate-500">Total Order Value</span><Big>{inrShort(V.total.value)}</Big><Growth b={V.total} /></div>
        </div>
      )}
      {(open === "parcel" || open === "bulk") && <OrdersOfType key={open} c={c} per={per} type={open} monthly={d.monthly} money={!!V} onClose={() => setOpen("")} />}
      {open === "review" && (
        <div className="vw-card p-4 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <b className="text-[14px] text-slate-800">Orders requiring review</b>
            <button type="button" onClick={() => setOpen("")} className="h-8 px-3 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">Close</button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-[12px]">
              <thead><tr className="text-left text-slate-500 border-b border-slate-200"><th className="py-2 px-2">Order</th><th className="py-2 px-2">Date</th><th className="py-2 px-2">Type</th>{V && <th className="py-2 px-2 text-right">Value</th>}<th className="py-2 px-2">Review reason</th></tr></thead>
              <tbody>
                {d.review.map((o) => (
                  <tr key={o._id} className="border-b border-slate-100">
                    <td className="py-2 px-2"><Link to="/orders/$id" params={{ id: String(o._id) }} className="font-semibold text-blue-600 hover:underline">{o.order_number}</Link></td>
                    <td className="py-2 px-2">{new Date(o.at).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" })}</td>
                    <td className="py-2 px-2">{o.type}</td>
                    {V && <td className="py-2 px-2 text-right tabular-nums">{inr(o.value)}</td>}
                    <td className="py-2 px-2">{o.reason}</td>
                  </tr>
                ))}
                {d.review.length === 0 && <tr><td colSpan={5}><Empty>No orders need review now</Empty></td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <div className="vw-card p-4">
        <b className="text-[14px] text-slate-800">Current customer order acceptance mode</b>
        <div className="flex flex-wrap items-center gap-3 mt-2">
          <span className="vw-pill" style={mode.style}>{mode.label.toUpperCase()}</span>
          <span className="text-[12px] text-slate-500">Read-only. To change it, go to Customer Details › Order settings. This dashboard does not allow edits.</span>
        </div>
      </div>
    </div>
  );
}
