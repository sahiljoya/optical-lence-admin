// Interaction › Payment reminders (manual 7.8, 7.10, 7.11, 29.8), built the way the simulator does it.
// - Every card is clickable: Due now (today), Due in the next 3 days, Overdue, Active plans,
//   Internal reminders. Filters: Party name, Created on, Reminder for.
// - Plans: each month on a day, every 5 days, every week or a custom number of days. Edit plan
//   (with a reason); the shop's payments fill the instalments and complete the plan by themselves.
// - Payment plan agreed with the shop (₹1,00,000 as ₹10,000 on the 10th for 10 months): Accounts is
//   alerted on each date; the shop is told in its app if "The shop agreed" is ticked.
// - Internal reminder (collect ₹30,000 a month): only staff are alerted; the shop is told nothing
//   unless someone presses Send to shop.
// - Received records the payment (lowers the outstanding) and ticks the instalment.
// Each item is saved once; My Calendar and the shop's panel read it from here.
import { useEffect, useState } from "react";
import { DateInput } from "@/components/common/DateInput";
import { CustomerPicker } from "@/components/customers/CustomerPicker";
import { Link } from "@tanstack/react-router";
import { Plus, Loader2, X, CalendarClock } from "lucide-react";
import { billingService } from "@/services/billingService";
import { hasPermission } from "@/lib/permissions";
import { notify } from "@/lib/notify";
import { inr } from "@/lib/format";
import { useConfirm } from "@/hooks/useConfirm";

const IST = 330 * 60000, DAY = 86400000;
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dmy = (ms) => { if (!ms) return "—"; const d = new Date(ms + IST); return `${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
const dm = (ms) => { const d = new Date(ms + IST); return `${d.getUTCDate()} ${MON[d.getUTCMonth()]}`; };
const ymd = (ms) => new Date(ms + IST).toISOString().slice(0, 10);
const fromYmd = (s) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d) - IST; };
const ordinal = (n) => n + (["th", "st", "nd", "rd"][((n % 100) - 20) % 10] || ["th", "st", "nd", "rd"][n % 100] || "th");
const inputCls = (bad) => `w-full h-10 px-3 rounded-lg border bg-white text-[14px] focus:outline-none ${bad ? "border-rose-400 bg-rose-50/40" : "border-slate-200 focus:border-blue-500"}`;
const MODES = ["Cash", "UPI", "NEFT", "RTGS", "Cheque"];

export const canRecordPayments = () => hasPermission(["VIEW_BILLING", "APPROVE_CREDIT_LIMIT"]);

function Modal({ title, sub, onClose, children, footer }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[70] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-hidden flex flex-col" role="dialog" aria-label={title}>
        <div className="px-5 py-4 border-b border-slate-100 flex items-start gap-3">
          <div className="flex-1"><h2 className="text-[17px] font-bold text-slate-900">{title}</h2>{sub && <p className="text-[12px] text-slate-500 mt-0.5">{sub}</p>}</div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer" aria-label="Close"><X size={18} /></button>
        </div>
        <div className="p-5 overflow-y-auto space-y-4">{children}</div>
        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">{footer}</div>
      </div>
    </div>
  );
}
const Field = ({ label, error, children, req }) => (
  <label className="block">
    <span className="block text-[13px] font-semibold text-slate-700 mb-1">{label}{req && <span className="text-rose-500"> *</span>}</span>
    {children}
    {error && <span role="alert" className="text-[12px] text-rose-600">{error}</span>}
  </label>
);

// Pick a shop (only on the Billing page; the shop panel passes its own shop). Approved, active
// shops not under a distributor (Vishal bills the distributor), 10 at a time with server search.
function ShopPicker({ value, onChange, error }) {
  return (
    <CustomerPicker
      value={value}
      onChange={(c) => onChange(c ? { ...c, _id: c._id, name: c.company_name || c.name } : null)}
      params={{ kind: "direct" }}
      error={error}
      placeholder="Find a shop"
    />
  );
}

// New payment plan / internal reminder.
export function ReminderForm({ kind, shop: fixedShop, onClose, onSaved }) {
  const nextMonth10 = (() => { const d = new Date(Date.now() + IST); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 10) - IST; })();
  const [shop, setShop] = useState(fixedShop || null);
  const [f, setF] = useState(kind === "plan"
    ? { total: "", inst: "", every: "0", custom: "10", day: "10", start: ymd(nextMonth10), shared: true, note: "" }
    : { amount: "", first: ymd(Date.now() + 7 * DAY), every: "30", note: "" });
  const [err, setErr] = useState({});
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }); setErr({ ...err, [k]: undefined }); };
  const n = kind === "plan" && Number(f.total) > 0 && Number(f.inst) > 0 ? Math.ceil(Number(f.total) / Number(f.inst)) : 0;
  const save = async () => {
    const bad = {};
    if (!shop) bad.shop = "Choose the shop.";
    if (kind === "plan") {
      if (!(Number(f.total) > 0)) bad.total = "Enter the total.";
      if (!(Number(f.inst) > 0)) bad.inst = "Enter each instalment.";
      else if (Number(f.inst) > Number(f.total)) bad.inst = "More than the total.";
      if (f.every === "0" && !(Number(f.day) >= 1 && Number(f.day) <= 31)) bad.day = "1 to 31.";
      if (f.every === "c" && !(Number(f.custom) >= 1 && Number(f.custom) <= 365)) bad.custom = "1 to 365.";
      if (!f.start) bad.start = "Choose the first date.";
    } else {
      if (!(Number(f.amount) > 0)) bad.amount = "Enter the amount.";
      if (!f.first) bad.first = "Choose the date.";
    }
    if (Object.keys(bad).length) { setErr(bad); return; }
    setSaving(true);
    try {
      const body = kind === "plan"
        ? { kind, customerId: shop._id, total: Number(f.total), inst: Number(f.inst), every: f.every === "c" ? Number(f.custom) : Number(f.every), ...(f.every === "0" ? { day: Number(f.day) } : {}), start: fromYmd(f.start), shared: !!f.shared, note: f.note }
        : { kind, customerId: shop._id, amount: Number(f.amount), first: fromYmd(f.first), every: Number(f.every), note: f.note };
      const res = await billingService.createReminder(body);
      notify.success(res.message || "Saved.");
      onSaved();
    } catch (e) {
      notify.error(e.message || "Could not save.");
    } finally {
      setSaving(false);
    }
  };
  const num = (k) => (e) => set(k)({ target: { value: e.target.value.replace(/[^\d.]/g, ""), type: "text" } });
  return (
    <Modal title={kind === "plan" ? "Payment plan" : "Internal payment reminder"}
      sub={kind === "plan" ? "Instalments each month, every 5 days, every week or any number of days, from the first payment date. Accounts is alerted on each date; choose whether the shop is told in its app." : "Only Vishal's staff are alerted. The shop is not told unless you send it by hand later."}
      onClose={onClose} footer={<>
        <button type="button" onClick={onClose} className="h-10 px-4 rounded-lg text-[13px] font-semibold text-slate-600 hover:bg-slate-200 cursor-pointer">Cancel</button>
        <button type="button" onClick={save} disabled={saving} className="vw-btn-primary h-10 px-5 text-[13px] inline-flex items-center gap-1.5 disabled:opacity-60">{saving && <Loader2 size={15} className="animate-spin" />} Save</button>
      </>}>
      <Field label="Shop" req error={fixedShop ? null : err.shop}>{fixedShop ? <div className="h-10 px-3 flex items-center rounded-lg bg-slate-50 border border-slate-200 text-[14px] font-semibold text-slate-800">{fixedShop.name}</div> : <ShopPicker value={shop} onChange={setShop} error={err.shop} />}</Field>
      {kind === "plan" ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Total (₹)" req error={err.total}><input inputMode="decimal" value={f.total} onChange={num("total")} className={inputCls(err.total)} /></Field>
            <Field label="Each instalment (₹)" req error={err.inst}><input inputMode="decimal" value={f.inst} onChange={num("inst")} className={inputCls(err.inst)} /></Field>
            <Field label="How often"><select value={f.every} onChange={set("every")} className={inputCls(false)}><option value="0">Each month (on a day)</option><option value="5">Every 5 days</option><option value="7">Every week</option><option value="c">Custom number of days</option></select></Field>
            {f.every === "0" && <Field label="Day of the month" req error={err.day}><input inputMode="numeric" value={f.day} onChange={num("day")} className={inputCls(err.day)} /></Field>}
            {f.every === "c" && <Field label="Every … days" req error={err.custom}><input inputMode="numeric" value={f.custom} onChange={num("custom")} className={inputCls(err.custom)} /></Field>}
            <Field label="First payment" req error={err.start}><DateInput value={f.start} onChange={(v) => set("start")({ target: { value: v } })} error={!!err.start} ariaLabel="First payment" /></Field>
          </div>
          {n > 0 && <p className="text-[12px] text-slate-500">{n} {n === 1 ? "instalment" : "instalments"}{n > 1 && Number(f.total) % Number(f.inst) ? `; the last one is ${inr(Number(f.total) - Number(f.inst) * (n - 1))}` : ""}.</p>}
          <label className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 cursor-pointer">
            <input type="checkbox" checked={f.shared} onChange={set("shared")} className="mt-1" />
            <span><b className="block text-[13px] text-slate-800">The shop agreed: tell it in the app</b><span className="text-[12px] text-slate-500">Untick for Vishal's own plan (e.g. we expect ₹30,000 a month); the shop then gets nothing unless sent by hand.</span></span>
          </label>
        </>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Field label="Amount to collect (₹)" req error={err.amount}><input inputMode="decimal" value={f.amount} onChange={num("amount")} className={inputCls(err.amount)} /></Field>
          <Field label="Remind on" req error={err.first}><DateInput value={f.first} onChange={(v) => set("first")({ target: { value: v } })} error={!!err.first} ariaLabel="Remind on" /></Field>
          <Field label="Repeat"><select value={f.every} onChange={set("every")} className={inputCls(false)}><option value="0">Once</option><option value="7">Every week</option><option value="15">Every 15 days</option><option value="30">Every month</option></select></Field>
        </div>
      )}
      <Field label="Note"><input value={f.note} onChange={set("note")} maxLength={300} className={inputCls(false)} placeholder={kind === "plan" ? "e.g. Agreed with the owner on a call" : "e.g. Call the owner for payment"} /></Field>
    </Modal>
  );
}

// "Received": records the payment and ticks the instalment.
function ReceivedForm({ item, onClose, onDone }) {
  const [f, setF] = useState({ amount: String(item.amount || ""), payment_mode: "UPI", reference_number: "" });
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!(Number(f.amount) > 0)) { setErr("Enter the amount received."); return; }
    setSaving(true);
    try {
      const res = await billingService.reminderReceived(item.reminder_id, { i: item.i, amount: Number(f.amount), payment_mode: f.payment_mode, reference_number: f.reference_number });
      notify.success(res.message || "Payment recorded.");
      onDone();
    } catch (e) {
      notify.error(e.message || "Could not record the payment.");
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal title={`Payment received from ${item.customer?.name || "the shop"}`} sub={`Records the payment and lowers the outstanding (now ${inr(item.customer?.outstanding || 0)}).`} onClose={onClose} footer={<>
      <button type="button" onClick={onClose} className="h-10 px-4 rounded-lg text-[13px] font-semibold text-slate-600 hover:bg-slate-200 cursor-pointer">Cancel</button>
      <button type="button" onClick={save} disabled={saving} className="vw-btn-primary h-10 px-5 text-[13px] inline-flex items-center gap-1.5 disabled:opacity-60">{saving && <Loader2 size={15} className="animate-spin" />} Record payment</button>
    </>}>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Field label="Amount (₹)" req error={err}><input inputMode="decimal" value={f.amount} onChange={(e) => { setF({ ...f, amount: e.target.value.replace(/[^\d.]/g, "") }); setErr(""); }} className={inputCls(err)} /></Field>
        <Field label="Mode"><select value={f.payment_mode} onChange={(e) => setF({ ...f, payment_mode: e.target.value })} className={inputCls(false)}>{MODES.map((m) => <option key={m}>{m}</option>)}</select></Field>
        <Field label="Reference"><input value={f.reference_number} onChange={(e) => setF({ ...f, reference_number: e.target.value })} placeholder="UTR / cheque no." className={inputCls(false)} /></Field>
      </div>
    </Modal>
  );
}

const told = (t) => (t === "app" ? ["In the app", { background: "var(--p-process-bg)", color: "var(--p-process)" }] : t === "hand" ? ["Sent by hand", { background: "var(--p-process-bg)", color: "var(--p-process)" }] : ["Internal only", { background: "var(--p-packed-bg)", color: "var(--p-packed)" }]);

// Rows of due items with Received / Send to shop.
function DueTable({ due, ed, onReceived, onSend, showShop = true }) {
  if (!due.length) return <div className="py-8 text-center text-[13px] text-slate-400">Nothing due in the next 3 days.</div>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-[13px]" style={{ borderCollapse: "collapse" }}>
        <thead className="bg-slate-50"><tr className="text-[11px] uppercase tracking-wider text-slate-500">
          {showShop && <th className="text-left py-2 px-3">Shop</th>}<th className="text-left py-2 px-3">Reminder</th><th className="text-left py-2 px-3">Due</th><th className="text-right py-2 px-3">Amount</th>{showShop && <th className="text-right py-2 px-3">Outstanding</th>}<th className="text-left py-2 px-3">Shop told?</th><th />
        </tr></thead>
        <tbody className="divide-y divide-slate-100">
          {due.map((x) => {
            const [label, style] = told(x.told);
            return (
              <tr key={`${x.reminder_id}-${x.i ?? x.due}`}>
                {showShop && <td className="py-2 px-3"><Link to="/customer/$id" params={{ id: String(x.customer?._id) }} className="font-semibold text-slate-800 hover:text-blue-600">{x.customer?.name}</Link><div className="text-[11px] text-slate-400">{x.customer?.city} · {x.customer?.phone}</div></td>}
                <td className="py-2 px-3">{x.kind === "plan" ? `Plan ${x.code} · instalment ${x.i + 1} of ${x.n}` : `Reminder ${x.code}`}{x.note && <div className="text-[11px] text-slate-400">{x.note}</div>}</td>
                <td className="py-2 px-3" style={x.overdue ? { color: "var(--p-overdue)", fontWeight: 600 } : undefined}>{dmy(x.due)}{x.overdue && <div className="text-[11px]">overdue</div>}</td>
                <td className="py-2 px-3 text-right font-semibold">{inr(x.amount)}</td>
                {showShop && <td className="py-2 px-3 text-right">{inr(x.customer?.outstanding || 0)}</td>}
                <td className="py-2 px-3"><span className="vw-pill" style={style}>{label}</span></td>
                <td className="py-2 px-3 text-right whitespace-nowrap">
                  {ed && <button type="button" onClick={() => onReceived(x)} className="vw-btn-primary h-8 px-3 text-[12px]">Received</button>}
                  {ed && x.told !== "app" && <button type="button" onClick={() => onSend(x)} className="ml-1.5 h-8 px-3 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">Send to shop</button>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const howOften = (pl) => (pl.every ? `${pl.every === 7 ? "every week" : `every ${pl.every} days`}, ${pl.n} instalments` : `on the ${ordinal(pl.day)} of each month, ${pl.n} months`);

// Edit plan (manual 7.10): total, instalment, how often, day, first date, note; with a reason.
function EditPlanForm({ pl, onClose, onSaved }) {
  const std = [0, 5, 7, 10, 15];
  const [f, setF] = useState({ total: String(pl.total), inst: String(pl.inst), every: String(pl.every || 0), day: String(pl.day || ""), start: ymd(pl.start), note: pl.note || "", why: "" });
  const [err, setErr] = useState({});
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); setErr({ ...err, [k]: undefined }); };
  const num = (k) => (e) => set(k)({ target: { value: e.target.value.replace(/[^\d.]/g, "") } });
  const paid = pl.instalments.filter((x) => x.paid);
  const save = async () => {
    const bad = {};
    if (!(Number(f.total) > 0)) bad.total = "Enter the total.";
    if (!(Number(f.inst) > 0)) bad.inst = "Enter the instalment.";
    else if (Number(f.inst) > Number(f.total)) bad.inst = "More than the total.";
    if (!f.why.trim()) bad.why = "Give the reason.";
    if (Object.keys(bad).length) { setErr(bad); return; }
    setSaving(true);
    try {
      await billingService.reminderEdit(pl._id, { total: Number(f.total), inst: Number(f.inst), every: Number(f.every), day: Number(f.day) || undefined, start: fromYmd(f.start), note: f.note, why: f.why });
      notify.success("Plan saved");
      onSaved();
    } catch (e) { notify.error(e.message || "Could not save the plan."); } finally { setSaving(false); }
  };
  return (
    <Modal title={`Edit payment plan · ${pl.code}`} sub={`${pl.customer?.name || "Shop"} · ${paid.length} of ${pl.n} instalments paid (${inr(paid.reduce((s, x) => s + x.amount, 0))}). Paid instalments stay; the rest are worked out again.`} onClose={onClose} footer={<>
      <button type="button" onClick={onClose} className="h-10 px-4 rounded-lg text-[13px] font-semibold text-slate-600 hover:bg-slate-200 cursor-pointer">Cancel</button>
      <button type="button" onClick={save} disabled={saving} className="vw-btn-primary h-10 px-5 text-[13px] inline-flex items-center gap-1.5 disabled:opacity-60">{saving && <Loader2 size={15} className="animate-spin" />} Save the plan</button>
    </>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Total (₹)" req error={err.total}><input inputMode="decimal" value={f.total} onChange={num("total")} className={inputCls(err.total)} /></Field>
        <Field label="Each instalment (₹)" req error={err.inst}><input inputMode="decimal" value={f.inst} onChange={num("inst")} className={inputCls(err.inst)} /></Field>
        <Field label="How often"><select value={f.every} onChange={set("every")} className={inputCls(false)}>
          {std.map((d) => <option key={d} value={String(d)}>{d === 0 ? "Each month (on a day)" : d === 7 ? "Every week" : `Every ${d} days`}</option>)}
          {pl.every && !std.includes(pl.every) ? <option value={String(pl.every)}>Every {pl.every} days</option> : null}
        </select></Field>
        <Field label="Day of the month"><input inputMode="numeric" disabled={f.every !== "0"} value={f.day} onChange={num("day")} className={inputCls(false)} /></Field>
        <Field label="First payment"><DateInput value={f.start} onChange={(v) => set("start")({ target: { value: v } })} ariaLabel="First payment" /></Field>
        <Field label="Note"><input value={f.note} onChange={set("note")} maxLength={300} className={inputCls(false)} /></Field>
      </div>
      <Field label="Reason for the change" req error={err.why}><input value={f.why} onChange={set("why")} maxLength={300} className={inputCls(err.why)} placeholder="e.g. Shop asked for ₹15,000 every 10 days" /></Field>
    </Modal>
  );
}

function PlanCard({ pl, ed, onStop, onEdit, showShop = true }) {
  const pct = pl.total ? Math.min(100, (pl.received / pl.total) * 100) : 0;
  const now = Date.now();
  return (
    <div className="rounded-xl border border-slate-200 p-4">
      <div className="flex flex-wrap items-start gap-2">
        <div className="flex-1 min-w-0">
          <div className="text-[14px] font-bold text-slate-800">{showShop && pl.customer ? <><Link to="/customer/$id" params={{ id: String(pl.customer._id) }} className="hover:text-blue-600">{pl.customer.name}</Link> · </> : null}{pl.code}</div>
          <div className="text-[12px] text-slate-500">{inr(pl.total)} as {inr(pl.inst)} {howOften(pl)} · {pl.shared ? "shop sees it in the app" : "internal: the shop is not told"} · set by {pl.created_by || "—"}{pl.auto_done ? " · completed automatically when the payments covered it" : ""}</div>
          {pl.note && <div className="text-[12px] text-slate-500">{pl.note}</div>}
          {pl.edits?.length > 0 && <div className="text-[11px] text-slate-400">Edited {pl.edits.length}× · last: {dmy(pl.edits[pl.edits.length - 1].at)} by {pl.edits[pl.edits.length - 1].by || "—"} · {pl.edits[pl.edits.length - 1].why}</div>}
        </div>
        <span className="vw-pill" style={pl.status === "active" ? { background: "var(--p-process-bg)", color: "var(--p-process)" } : pl.status === "done" ? { background: "var(--p-delivered-bg)", color: "var(--p-delivered)" } : { background: "var(--p-packed-bg)", color: "var(--p-packed)" }}>
          {pl.status === "active" ? `${pl.paid_count} of ${pl.n} paid` : pl.status === "done" ? "Completed" : "Stopped"}
        </span>
        {ed && pl.status === "active" && onEdit && <button type="button" onClick={() => onEdit(pl)} className="h-8 px-3 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">Edit plan</button>}
        {ed && pl.status === "active" && <button type="button" onClick={() => onStop(pl)} className="h-8 px-3 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">Stop plan</button>}
      </div>
      <div className="flex justify-between text-[12px] mt-3"><span>{inr(pl.received)} of {inr(pl.total)} received</span><b>{Math.round(pct)}%</b></div>
      <div className="h-2 rounded-full bg-slate-100 overflow-hidden mt-1"><div className="h-full rounded-full" style={{ width: `${pct}%`, background: "var(--primary-gradient)" }} /></div>
      <div className="flex flex-wrap gap-1.5 mt-3">
        {pl.instalments.map((x) => (
          <span key={x.i} title={`${dmy(x.due)}${x.auto ? " · covered by the shop's payments" : ""}`} className="text-[11px] px-2 py-0.5 rounded-full" style={x.paid ? { background: "var(--p-delivered-bg)", color: "var(--p-delivered)" } : x.due < now ? { background: "var(--p-overdue-bg)", color: "var(--p-overdue)" } : { background: "var(--p-packed-bg)", color: "var(--p-packed)" }}>
            {dm(x.due)} · {inr(x.amount)}{x.paid ? " ✓" : ""}
          </span>
        ))}
      </div>
    </div>
  );
}

function AlertsTable({ alerts, ed, onStop, showShop = true }) {
  if (!alerts.length) return <div className="py-8 text-center text-[13px] text-slate-400">No reminders.</div>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[620px] text-[13px]" style={{ borderCollapse: "collapse" }}>
        <thead className="bg-slate-50"><tr className="text-[11px] uppercase tracking-wider text-slate-500">{showShop && <th className="text-left py-2 px-3">Shop</th>}<th className="text-left py-2 px-3">What</th><th className="text-left py-2 px-3">Next</th><th className="text-right py-2 px-3">Amount</th><th className="text-left py-2 px-3">Repeats</th><th /></tr></thead>
        <tbody className="divide-y divide-slate-100">
          {alerts.map((a) => (
            <tr key={a._id}>
              {showShop && <td className="py-2 px-3"><Link to="/customer/$id" params={{ id: String(a.customer?._id) }} className="font-semibold text-slate-800 hover:text-blue-600">{a.customer?.name}</Link><div className="text-[11px] text-slate-400">{inr(a.customer?.outstanding || 0)} outstanding</div></td>}
              <td className="py-2 px-3">{a.note}<div className="text-[11px] text-slate-400">{a.code} · set by {a.created_by || "—"} · internal</div></td>
              <td className="py-2 px-3">{a.status === "active" && a.next ? dmy(a.next) : "—"}</td>
              <td className="py-2 px-3 text-right font-semibold">{inr(a.amount)}</td>
              <td className="py-2 px-3">{a.every ? `Every ${a.every} days` : "Once"}</td>
              <td className="py-2 px-3 text-right">{ed && a.status === "active" ? <button type="button" onClick={() => onStop(a)} className="h-8 px-3 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">Stop</button> : <span className="vw-pill" style={{ background: "var(--p-packed-bg)", color: "var(--p-packed)" }}>{a.status === "active" ? "Active" : a.status === "done" ? "Done" : "Stopped"}</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Shared logic for the page and the shop panel.
function useReminders(customerId, filters = null) {
  const [data, setData] = useState(null);
  const key = JSON.stringify(filters || {});
  const load = () => billingService.getReminders(customerId ? { customerId, ahead: 31 } : { ...(filters || {}) }).then((r) => setData(r.data)).catch((e) => { notify.error(e.message || "Could not load reminders."); setData({ due: [], plans: [], alerts: [] }); });
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [customerId, key]);
  return [data, load];
}

// Created on / Reminder for (manual 7.11): Any, Today, Yesterday, 7 days, 30 days, From – to.
export const RANGES = [["", "Any"], ["today", "Today"], ["yday", "Yesterday"], ["7", "7 days"], ["30", "30 days"], ["range", "From – to"]];
export const rangeOf = (r) => {
  const td = Math.floor((Date.now() + IST) / DAY) * DAY - IST;
  if (!r?.k) return null;
  if (r.k === "today") return [td, td + DAY];
  if (r.k === "yday") return [td - DAY, td];
  if (r.k === "7") return [td - 6 * DAY, td + DAY];
  if (r.k === "30") return [td - 29 * DAY, td + DAY];
  if (r.k === "range" && r.a && r.b) return [fromYmd(r.a), fromYmd(r.b) + DAY];
  return null;
};
export const rangeTxt = (r) => (r.k === "range" ? `${dmy(fromYmd(r.a))} – ${dmy(fromYmd(r.b))}` : RANGES.find((x) => x[0] === r.k)?.[1].toLowerCase());
export function RangeBar({ label, v, set }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span className="text-[12px] text-slate-500">{label}</span>
      <span className="inline-flex rounded-lg border border-slate-200 overflow-hidden">
        {RANGES.map(([k, l]) => <button key={k} type="button" onClick={() => set(k === "range" ? { k, a: v.a || "", b: v.b || "" } : { k })} className={`h-8 px-2.5 text-[12px] font-semibold border-r last:border-r-0 border-slate-200 ${(v.k || "") === k ? "bg-blue-600 text-white" : "bg-white text-slate-600 hover:bg-slate-50"}`}>{l}</button>)}
      </span>
      {v.k === "range" && <><DateInput value={v.a} onChange={(a) => set({ ...v, a })} ariaLabel={`${label} from`} /><span className="text-[12px]">to</span><DateInput value={v.b} onChange={(b) => set({ ...v, b })} min={v.a || undefined} ariaLabel={`${label} to`} /></>}
    </span>
  );
}

function useActions(load) {
  const { confirm, confirmDialog } = useConfirm();
  const [receiving, setReceiving] = useState(null);
  const [editing, setEditing] = useState(null);
  const send = async (x) => {
    try { const r = await billingService.reminderSend(x.reminder_id, { i: x.i }); notify.success(r.message || "Sent."); load(); }
    catch (e) { notify.error(e.message || "Could not send."); }
  };
  const stop = async (r) => {
    if (!(await confirm(`${r.code} will stop. Nothing more will fall due on it.`, { title: r.kind === "plan" ? "Stop this plan?" : "Stop this reminder?", acceptLabel: "Stop", danger: true }))) return;
    try { const res = await billingService.reminderStop(r._id); notify.success(res.message || "Stopped."); load(); }
    catch (e) { notify.error(e.message || "Could not stop it."); }
  };
  const dialogs = (
    <>
      {receiving && <ReceivedForm item={receiving} onClose={() => setReceiving(null)} onDone={() => { setReceiving(null); load(); }} />}
      {editing && <EditPlanForm pl={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
      {confirmDialog}
    </>
  );
  return { send, stop, receive: setReceiving, edit: setEditing, dialogs };
}

// Interaction › Payment reminders.
export function PaymentReminders() {
  const [party, setParty] = useState(null);
  const [cr, setCr] = useState({});
  const [du, setDu] = useState({});
  const cRange = rangeOf(cr), dRange = rangeOf(du);
  const filters = { ...(party ? { customerId: party._id } : {}), ...(cRange ? { cf: cRange[0], ct: cRange[1] } : {}), ...(dRange ? { df: dRange[0], dt: dRange[1] } : {}) };
  const [data, load] = useReminders(null, filters);
  const [tab, setTab] = useState("due");
  const [due, setDue] = useState(""); // "" | today | 3d | over
  const [form, setForm] = useState(null);
  const ed = canRecordPayments();
  const act = useActions(load);
  if (!data) return <div className="p-10 flex items-center justify-center gap-2 text-[13px] text-slate-500"><Loader2 size={16} className="animate-spin" /> Loading reminders…</div>;
  const endToday = Math.floor((Date.now() + IST) / DAY) * DAY - IST + DAY;
  const today = data.due.filter((x) => x.due < endToday);
  const over = data.due.filter((x) => x.overdue);
  const sum = (l) => l.reduce((s, x) => s + x.amount, 0);
  const shown = due === "today" ? today : due === "over" ? over : data.due;
  const on = !!(party || cRange || dRange);
  const pick = (k) => { if (k === "plans" || k === "alerts") { setTab(k); setDue(""); } else { setTab("due"); setDue(k); } };
  const kpi = (k, label, value, sub, tone) => {
    const act2 = (k === "plans" || k === "alerts") ? tab === k : tab === "due" && due === k;
    return (
      <button key={k} type="button" onClick={() => pick(k)} className="vw-card p-4 text-left hover:shadow-md cursor-pointer" style={{ ...(tone ? { borderLeft: `3px solid ${tone}` } : {}), ...(act2 ? { boxShadow: "0 0 0 2px var(--c-d1)" } : {}) }}>
        <div className="text-[12px] text-slate-500">{label}</div><div className="text-[22px] font-bold text-slate-900">{value}</div>{sub && <div className="text-[12px] text-slate-500">{sub} ›</div>}
      </button>
    );
  };
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <p className="text-[13px] text-slate-500 flex-1">Instalment plans agreed with shops and Vishal's own reminders to collect. Accounts is alerted on each due date, and they show in My Calendar.</p>
        {ed && <div className="flex gap-2">
          <button type="button" onClick={() => setForm("alert")} className="h-10 px-3.5 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"><Plus size={15} /> Internal reminder</button>
          <button type="button" onClick={() => setForm("plan")} className="vw-btn-primary h-10 px-4 text-[13px] inline-flex items-center gap-1.5"><Plus size={15} /> Payment plan</button>
        </div>}
      </div>
      <div className="vw-card p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[12px]"><b>Party name</b></span>
          <div className="w-[300px] max-w-full"><ShopPicker value={party} onChange={setParty} /></div>
          {on && <><span className="flex-1" /><button type="button" onClick={() => { setParty(null); setCr({}); setDu({}); }} className="h-8 px-3 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">Clear filters</button></>}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <RangeBar label="Created on (entered)" v={cr} set={setCr} />
          <RangeBar label="Reminder for (due date)" v={du} set={setDu} />
        </div>
        {on && <div className="text-[12px] text-blue-700">Showing reminders{party ? <> of <b>{party.name}</b></> : ""}{cRange ? ` · created ${rangeTxt(cr)}` : ""}{dRange ? ` · due ${rangeTxt(du)}` : ""}</div>}
      </div>
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-5">
        {kpi("today", "Due now (today)", today.length, inr(sum(today)), "var(--p-overdue)")}
        {kpi("3d", "Due in the next 3 days", data.due.length, inr(sum(data.due)), "var(--p-pending)")}
        {kpi("over", "Overdue", over.length, inr(sum(over)), "var(--p-overdue)")}
        {kpi("plans", "Active plans", data.plans.filter((p) => p.status === "active").length, `${data.plans.filter((p) => p.shared && p.status === "active").length} shared with the shop`)}
        {kpi("alerts", "Internal reminders", data.alerts.filter((a) => a.status === "active").length, "")}
      </div>
      <div className="flex gap-1.5 flex-wrap" role="tablist">
        {[["due", "Due now", data.due.length], ["plans", "Payment plans"], ["alerts", "Internal reminders"]].map(([k, l, n]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setDue(""); }} className={`h-9 px-4 rounded-full text-[13px] font-semibold border inline-flex items-center gap-2 cursor-pointer ${tab === k ? "bg-blue-600 border-blue-600 text-white" : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"}`}>{l}{n > 0 && <span className={tab === k ? "text-white/80" : "text-slate-400"}>{n}</span>}</button>
        ))}
      </div>
      {tab === "due" && due && <div className="rounded-lg bg-sky-50 text-sky-900 text-[13px] px-3 py-2">Showing {due === "today" ? "payments due today" : due === "over" ? "overdue payments" : "payments due in the next 3 days (overdue included)"}. <button type="button" className="font-semibold text-blue-700 hover:underline" onClick={() => setDue("")}>Show all</button></div>}
      <div className="vw-card overflow-hidden">
        {tab === "due" && <DueTable due={shown} ed={ed} onReceived={act.receive} onSend={act.send} />}
        {tab === "plans" && <div className="p-4 flex flex-col gap-3">{data.plans.length ? data.plans.map((pl) => <PlanCard key={pl._id} pl={pl} ed={ed} onStop={act.stop} onEdit={act.edit} />) : <div className="py-6 text-center text-[13px] text-slate-400">No payment plans.</div>}</div>}
        {tab === "alerts" && <AlertsTable alerts={data.alerts} ed={ed} onStop={act.stop} />}
      </div>
      {form && <ReminderForm kind={form} onClose={() => setForm(null)} onSaved={() => { setForm(null); load(); }} />}
      {act.dialogs}
    </div>
  );
}

// The shop panel's Reminders (manual 11 Overview): this shop's plans and reminders, "Add reminder"
// opens the choice Payment plan / Internal reminder. Follow-ups and Promise to pay come with section 13.
export function ShopReminders({ shop }) {
  const [data, load] = useReminders(shop._id);
  const [choose, setChoose] = useState(false);
  const [form, setForm] = useState(null);
  const ed = canRecordPayments();
  const act = useActions(load);
  if (!data) return <div className="py-4 text-[13px] text-slate-400"><Loader2 size={14} className="inline animate-spin mr-1" /> Loading…</div>;
  const active = [...data.plans, ...data.alerts].filter((r) => r.status === "active");
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <CalendarClock size={16} className="text-slate-400" />
        <span className="text-[13px] text-slate-600 flex-1">{active.length ? `${active.length} active · due in the next 31 days below` : "No payment plan or reminder."}</span>
        {ed && (
          <div className="relative">
            <button type="button" onClick={() => setChoose(!choose)} className="h-8 px-3 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer" aria-expanded={choose}><Plus size={13} /> Add reminder</button>
            {choose && (
              <div className="absolute right-0 mt-1 w-56 rounded-xl border border-slate-200 bg-white shadow-lg z-10 overflow-hidden">
                <button type="button" onClick={() => { setChoose(false); setForm("plan"); }} className="w-full text-left px-3 py-2 hover:bg-slate-50 cursor-pointer"><b className="block text-[13px]">Payment plan</b><span className="text-[11px] text-slate-500">Instalments agreed with the shop</span></button>
                <button type="button" onClick={() => { setChoose(false); setForm("alert"); }} className="w-full text-left px-3 py-2 hover:bg-slate-50 cursor-pointer border-t border-slate-100"><b className="block text-[13px]">Internal reminder</b><span className="text-[11px] text-slate-500">Only staff are alerted</span></button>
              </div>
            )}
          </div>
        )}
      </div>
      {data.due.length > 0 && <div className="rounded-xl border border-slate-100 overflow-hidden"><DueTable due={data.due} ed={ed} onReceived={act.receive} onSend={act.send} showShop={false} /></div>}
      {data.plans.map((pl) => <PlanCard key={pl._id} pl={pl} ed={ed} onStop={act.stop} onEdit={act.edit} showShop={false} />)}
      {data.alerts.length > 0 && <div className="rounded-xl border border-slate-100 overflow-hidden"><AlertsTable alerts={data.alerts} ed={ed} onStop={act.stop} showShop={false} /></div>}
      <p className="text-[11px] text-slate-400">Next call, call back, promise to pay and grievances come from the shop's follow-up (section 13). All of these show in My Calendar by date.</p>
      {form && <ReminderForm kind={form} shop={shop} onClose={() => setForm(null)} onSaved={() => { setForm(null); load(); }} />}
      {act.dialogs}
    </div>
  );
}
