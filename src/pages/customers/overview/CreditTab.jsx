// Customer Intelligence Dashboard › Credit & Receivables of one shop (manual 10, 10.11, 10.12; simulator
// n30Cred with its 1.26 changes): Total Outstanding (+ Customer ledger ›), Credit Limit, Free Credit,
// Overdue beyond terms, Credit utilisation, Payment discipline (own period), Receivables ageing,
// Monthly Sales vs Payments Received (period beside the graph) and the read-only order mode.
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { customerService } from "@/services/customerService";
import { inr, inrShort } from "@/lib/format";
import { hasPermission } from "@/lib/permissions";
import { currentUser } from "@/lib/roles";
import { ExportButton } from "@/components/common/ExportChooser";
import { GroupBars } from "@/pages/dashboard/components/Charts";
import { DateInput } from "@/components/common/DateInput";
import { ReportsNote, useLoad, Loading, qOf } from "./DashTabs";
import { ORDER_MODE, PERIODS } from "./CustomerDashboard";

const PAY_DAYS = [30, 60, 90, 180, 365];
const AGE_TONE = ["bg-blue-500", "bg-amber-400", "bg-orange-500", "bg-rose-500"];
const sel = "h-8 rounded-lg border border-slate-200 bg-white px-2 text-[12px] text-slate-700";

// "Customer ledger ›": the details panel's Ledger tab for owners, Accounts and account managers (as on
// Customer Details), else Billing for staff with the billing right. Salespeople get no link yet.
function LedgerLink({ c, onOpenPanel }) {
  const cls = "text-[12px] font-semibold text-blue-600 hover:underline cursor-pointer";
  if (onOpenPanel && ["admin", "accounts", "account_manager"].includes(currentUser()?.role?.name)) {
    return <button type="button" onClick={() => onOpenPanel("ledger")} className={cls}>Customer ledger ›</button>;
  }
  if (hasPermission("VIEW_BILLING")) return <Link to="/billing" search={{ ledger: String(c._id) }} className={cls}>Customer ledger ›</Link>;
  return null;
}

function Box({ label, tone = "", children }) {
  return (
    <div className={`vw-card p-3 ${tone}`}>
      <div className="text-[12px] text-slate-500 flex items-center justify-between gap-2">{label}</div>
      {children}
    </div>
  );
}

export function CreditTab({ c, per, setP, onOpenPanel }) {
  const [pd, setPd] = useState(() => +(sessionStorage.getItem("voc_cdash_pd") || 90));
  const setDays = (v) => { setPd(v); sessionStorage.setItem("voc_cdash_pd", String(v)); };
  const [d, err] = useLoad(() => customerService.dashCredit(c._id, { ...qOf(per), pd }), [c._id, per.per, per.from, per.to, pd]);
  if (err) return <div className="vw-card p-6 text-[13px] text-rose-600">{err}</div>;
  if (!d) return <Loading />;
  if (!d.money) return <div className="vw-card p-6 text-[13px] text-amber-700 bg-amber-50">Money figures are hidden for your login.</div>;
  const mode = ORDER_MODE[d.order_mode] || ORDER_MODE.Review;
  const modeCard = (
    <div className="vw-card p-4">
      <b className="text-[14px] text-slate-800">Current customer order acceptance mode</b>
      <div className="flex flex-wrap items-center gap-3 mt-2">
        <span className="vw-pill" style={mode.style}>{mode.label.toUpperCase()}</span>
        <span className="text-[12px] text-slate-500">Read-only. Changes are made in Customer Details › Order settings.</span>
      </div>
    </div>
  );
  if (d.sub) {
    return (
      <div className="flex flex-col gap-3">
        <div className="vw-card p-6 text-[13px] text-slate-600">This shop buys through its distributor. Vishal gives it no credit, so there is no outstanding, limit or ageing here.</div>
        {modeCard}
      </div>
    );
  }
  const ageTotal = d.ageing.reduce((s, a) => s + a.amount, 0) || 1;
  const P = d.period;
  return (
    <div className="flex flex-col gap-3">
      <ReportsNote k="cred" />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Box label={<><span>Total Outstanding</span><LedgerLink c={c} onOpenPanel={onOpenPanel} /></>}>
          <b className="block text-[18px] text-slate-900">{inr(d.outstanding)}</b>
          <small className="block text-[11px] font-semibold text-rose-600">{inr(d.overdue)} overdue</small>
        </Box>
        <Box label="Credit Limit"><b className="block text-[18px] text-slate-900">{d.credit_limit ? inr(d.credit_limit) : "—"}</b></Box>
        <Box label="Free Credit" tone="bg-emerald-50/60">
          <b className="block text-[18px] text-emerald-700">{d.free_credit != null ? inr(d.free_credit) : "—"}</b>
          <small className="block text-[11px] text-slate-500">Limit − outstanding − open orders{d.open_orders ? ` (${inr(d.open_orders)})` : ""}</small>
        </Box>
        <Box label={`Overdue beyond terms (${d.credit_days} days)`} tone="bg-rose-50/60">
          <b className="block text-[18px] text-rose-700">{inr(d.overdue)}</b>
          <small className="block text-[11px] text-slate-500">Days from the {d.credit_days_from}</small>
        </Box>
      </div>

      <div className="grid md:grid-cols-2 gap-3">
        <div className="vw-card p-4">
          <b className="text-[14px] text-slate-800">Credit utilisation</b>
          <div className="text-[24px] font-bold text-slate-900 my-1.5">{d.used_pct != null ? `${d.used_pct.toFixed(0)}%` : "—"}</div>
          <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden"><i className="block h-full bg-blue-600" style={{ width: `${d.used_pct || 0}%` }} /></div>
          <div className="text-[12px] text-slate-500 mt-1.5">{inr(d.outstanding)} used of {d.credit_limit ? inr(d.credit_limit) : "no"} limit</div>
        </div>
        <div className="vw-card p-4">
          <div className="flex items-center justify-between gap-2">
            <b className="text-[14px] text-slate-800">Payment discipline</b>
            <select className={sel} value={pd} onChange={(e) => setDays(+e.target.value)} aria-label="Payment discipline period">
              {PAY_DAYS.map((x) => <option key={x} value={x}>Last {x} days</option>)}
            </select>
          </div>
          <div className="text-[24px] font-bold text-slate-900 my-1.5">{d.discipline.pay_days == null ? "—" : `${d.discipline.pay_days} days`}</div>
          <div className="text-[12px] text-slate-500">Average collection period over the last {d.discipline.days} days of sales · terms: {d.payment_terms || "—"} · payment record: {d.payment_record}</div>
        </div>
      </div>

      <div className="vw-card p-4">
        <b className="text-[14px] text-slate-800">Receivables ageing</b>
        <div className="mt-2 flex flex-col gap-2">
          {d.ageing.map((a, i) => (
            <div key={a.label} className="flex items-center gap-3">
              <span className="w-28 text-[12px] text-slate-600">{a.label}</span>
              <div className="flex-1 h-2.5 rounded-full bg-slate-100 overflow-hidden"><i className={`block h-full ${AGE_TONE[i]}`} style={{ width: `${(a.amount / ageTotal) * 100}%` }} /></div>
              <b className="w-28 text-right text-[13px] tabular-nums text-slate-800">{inr(a.amount)}</b>
            </div>
          ))}
        </div>
        <div className="text-[11px] text-slate-400 mt-2">By bill date; payments clear the oldest bills first.</div>
      </div>

      <div className="vw-card p-4">
        {/* Manual 10.11: the Period box also sits beside this graph, so it changes without scrolling up. */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
          <b className="text-[14px] text-slate-800">Monthly Sales vs Payments Received</b>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[12px] text-slate-500">Period</span>
            <select className={sel} value={per.per} onChange={(e) => setP({ per: e.target.value })} aria-label="Period beside the graph">
              {PERIODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            {per.per === "custom" && (
              <>
                <span className="w-36"><DateInput value={per.from} onChange={(v) => setP({ from: v })} ariaLabel="From" /></span>
                <span className="text-[12px] text-slate-500">to</span>
                <span className="w-36"><DateInput value={per.to} onChange={(v) => setP({ to: v })} ariaLabel="To" /></span>
              </>
            )}
            <ExportButton title={`${c.company_name || c.name} · Monthly sales vs payments received · ${P.lbl}`} build={() => ({ head: ["Month", "Sales", "Payments received"], rows: d.monthly.map((m) => [m.label, inr(m.sales), inr(m.payments)]) })} />
          </div>
        </div>
        <div className="text-[12px] text-slate-500 mb-2">Standing bars for the months of {P.lbl}. Sales = order value before GST (as in Sales by Number); payments as entered on the ledger.</div>
        <div className="overflow-x-auto"><div style={{ minWidth: Math.max(560, d.monthly.length * 70) }}>
          <GroupBars data={d.monthly} series={[{ key: "sales", name: "Sales", tone: "c-d1" }, { key: "payments", name: "Payments received", tone: "c-d2" }]} fmt={inr} short={inrShort} height={240} strong />
        </div></div>
        <div className="text-[12px] text-slate-600 mt-1">Sales {inr(d.monthly.reduce((s, m) => s + m.sales, 0))} · Payments received {inr(d.monthly.reduce((s, m) => s + m.payments, 0))}</div>
      </div>

      {modeCard}
    </div>
  );
}
