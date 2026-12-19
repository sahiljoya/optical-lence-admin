// The account manager's Customer Details › Performance (manual 10.11, release 1.18; simulator
// amCustOverview): Total sale · Total payment (FY), Total orders (FY), Avg. order value, Last payment
// date (amount and mode), Payment growth, and the Sale & payment trend (3M / 6M / 12M / Custom) as one
// bar graph with the period totals under it. Sale = invoices (bills on the ledger); payment = payments.
import { useState } from "react";
import { customerService } from "@/services/customerService";
import { inr, inrShort, num } from "@/lib/format";
import { GroupBars } from "@/pages/dashboard/components/Charts";
import { DateInput } from "@/components/common/DateInput";
import { useLoad, Loading } from "./DashTabs";

const dmy = (t) => (t ? new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "—");
const MODE = { Order_Bill: "Bill", NEFT: "NEFT", RTGS: "RTGS", UPI: "UPI", Cash: "Cash", Cheque: "Cheque", Adjustment: "Adjustment" };

function Card({ title, value, sub }) {
  return (
    <div className="vw-card p-4">
      <div className="text-[12px] font-semibold text-slate-500">{title}</div>
      <div className="text-[20px] font-bold text-slate-900 mt-1">{value}</div>
      <div className="text-[12px] text-slate-500 mt-0.5">{sub}</div>
    </div>
  );
}

export function AmPerformance({ c }) {
  const [tr, setTr] = useState(() => { try { return JSON.parse(sessionStorage.getItem("voc_am_tr") || "null") || { tr: "6" }; } catch { return { tr: "6" }; } });
  const setT = (p) => setTr((o) => { const n = { ...o, ...p }; sessionStorage.setItem("voc_am_tr", JSON.stringify(n)); return n; });
  const q = tr.tr === "c" ? { tr: "c", ta: tr.ta || "", tb: tr.tb || "" } : { tr: tr.tr };
  const [d, err] = useLoad(() => customerService.dashAm(c._id, q), [c._id, tr.tr, tr.ta, tr.tb]);
  const head = (
    <div className="flex items-baseline gap-2">
      <h2 className="text-[16px] font-bold text-slate-900">Performance · sale and payment</h2>
    </div>
  );
  if (err) return <div className="flex flex-col gap-3">{head}<div className="vw-card p-6 text-[13px] text-rose-600">{err}</div></div>;
  if (!d) return <div className="flex flex-col gap-3">{head}<Loading /></div>;
  if (!d.money) return <div className="flex flex-col gap-3">{head}<div className="vw-card p-6 text-[13px] text-amber-700 bg-amber-50">Money figures are hidden for your login.</div></div>;
  const g = d.payment_growth;
  const T = d.trend;
  const seg = (v, l) => (
    <button key={v} type="button" onClick={() => setT({ tr: v })} className={`h-8 px-3 text-[12px] font-semibold border-r last:border-r-0 border-slate-200 cursor-pointer ${tr.tr === v ? "bg-blue-600 text-white" : "bg-white text-slate-600 hover:bg-slate-50"}`}>{l}</button>
  );
  return (
    <div className="flex flex-col gap-3">
      {head}
      <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 xl:grid-cols-5">
        <Card title={`Total sale · Total payment (${d.fy})`} value={<>{inrShort(d.sale)} <span className="text-slate-400 text-[14px]">·</span> <span className="text-emerald-600">{inrShort(d.payment)}</span></>} sub={d.sale ? `payment = ${Math.round((d.payment / d.sale) * 100)}% of the sale` : "no sale this year"} />
        <Card title="Total orders (FY)" value={num(d.orders)} sub="not cancelled" />
        <Card title="Avg. order value" value={inr(d.aov)} sub="this financial year" />
        <Card title="Last payment date" value={d.last_payment ? dmy(d.last_payment.at) : "—"} sub={d.last_payment ? `${inr(d.last_payment.amount)} · ${MODE[d.last_payment.mode] || d.last_payment.mode}` : "no payment yet"} />
        <Card title="Payment growth" value={g == null ? "—" : <span className={g >= 0 ? "text-emerald-600" : "text-rose-600"}>{g >= 0 ? "↑" : "↓"} {Math.abs(Math.round(g))}%</span>} sub="last 3 months vs the 3 before" />
      </div>
      <div className="vw-card p-4">
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <b className="text-[14px] text-slate-800 flex-1">Sale &amp; payment trend <span className="text-[12px] font-normal text-slate-500">{tr.tr === "c" ? `${tr.ta ? dmy(new Date(`${tr.ta}T00:00:00+05:30`).getTime()) : "…"} to ${tr.tb ? dmy(new Date(`${tr.tb}T00:00:00+05:30`).getTime()) : "today"}` : `last ${T.months.length} months`}</span></b>
          <span className="inline-flex rounded-lg border border-slate-200 overflow-hidden">{seg("3", "3M")}{seg("6", "6M")}{seg("12", "12M")}{seg("c", "Custom")}</span>
          {tr.tr === "c" && (
            <>
              <span className="w-36"><DateInput value={tr.ta || ""} onChange={(v) => setT({ ta: v })} ariaLabel="From" /></span>
              <span className="text-[12px] text-slate-500">to</span>
              <span className="w-36"><DateInput value={tr.tb || ""} onChange={(v) => setT({ tb: v })} ariaLabel="To" /></span>
            </>
          )}
        </div>
        <div className="overflow-x-auto"><div style={{ minWidth: Math.max(520, T.months.length * 64) }}>
          <GroupBars data={T.months} series={[{ key: "sale", name: "Sale", tone: "c-d1" }, { key: "payment", name: "Payment", tone: "c-d2" }]} fmt={inr} short={inrShort} height={240} strong />
        </div></div>
        <p className="text-[12px] text-slate-600 mt-1">Sale {inr(T.sale)} · Payment {inr(T.payment)}{tr.tr !== "c" ? " · * this month so far" : ""}</p>
      </div>
    </div>
  );
}
