// The customer detail panel (manual section 11): the settings of a shop, in a panel that slides
// in from the right. Opened by Edit details, View ledger →, Prices, All orders and other links on
// the customer page. Tabs: Overview, Credit & status, Switches & logins, Prices, Retailers /
// Distributor, Orders, Ledger, Notes, Activity. Each appears only for the roles that may use it.
//
// Older blocks of the customer page (KYC photos, staff logins, devices, special prices, request
// histories, the cart) are passed in as `slots` and shown in their tab unchanged.
import { useEffect, useState } from "react";
import { CustomerPicker } from "@/components/customers/CustomerPicker";
import { Link, useNavigate } from "@tanstack/react-router";
import { X, Eye, Loader2, Lock, Plus, ArrowRightLeft, Phone, ShieldCheck, ChevronDown, ChevronRight } from "lucide-react";
import { customerService } from "@/services/customerService";
import { hasPermission } from "@/lib/permissions";
import { currentUser, businessLabel } from "@/lib/roles";
import { notify } from "@/lib/notify";
import { inr } from "@/lib/format";
import { priceGradeLabel } from "@/lib/terms";
import { OrderBadge } from "@/pages/dashboard/parts";
import { ACCOUNT_STATUS_PILL } from "../Customers";
import { ShopReminders } from "@/pages/billing/PaymentReminders";
import { canOpenPaymentReminders } from "@/lib/roles";
import { ShowMore, useShowMore } from "@/components/common/ShowMore";

const IST = 330 * 60000;
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const toMs = (v) => (typeof v === "number" ? v : v ? new Date(v).getTime() : 0);
const dmy = (v) => { const ms = toMs(v); if (!ms) return "—"; const d = new Date(ms + IST); return `${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
const dmyhm = (v) => { const ms = toMs(v); if (!ms) return "—"; const d = new Date(ms + IST); return `${dmy(ms)}, ${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`; };

// The five account statuses (manual 9.3) and what the shop sees with each (manual 11).
export const STATUSES = [
  ["Credit", "Normal. The shop can order up to its credit limit.", "normal ordering."],
  ["Cash", "Pay first, then goods. No credit; staff collect payment before dispatch.", "“Pay before dispatch” on every order."],
  ["Short", "Only lenses of the first stock grade are supplied.", "every lens outside the first stock grade as “Not available”."],
  ["Review", "Staff decide every order by hand.", "“Your account is being updated. Please call Vishal Optical.” when it orders."],
  ["Hold", "No orders are taken.", "“Your account is being updated. Please call Vishal Optical.”"],
];
export const customerSees = (s) => (STATUSES.find((x) => x[0] === s) || STATUSES[0])[2];

const TERMS = { "1_month": "1 month", cash: "Cash", credit_on_bills: "Credit on a few bills", "1_week": "1 week", adjustment: "Adjustment", one_time: "One time" };
const role = () => currentUser()?.role?.name;
const isOwner = () => role() === "admin";
const isAccounts = () => role() === "accounts";

function Card({ title, note, right, children, tone }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-start gap-2 mb-3">
        <div className="flex-1"><h3 className="text-[14px] font-bold text-slate-800">{title}</h3>{note && <p className="text-[12px] text-slate-500">{note}</p>}</div>
        {tone && <span className="vw-pill" style={tone[1]}>{tone[0]}</span>}
        {right}
      </div>
      {children}
    </section>
  );
}
const Row = ({ k, v, action }) => (
  <div className="flex items-start justify-between gap-3 py-2 border-b border-slate-100 last:border-0 text-[13px]">
    <dt className="text-slate-500 shrink-0">{k}</dt>
    <dd className="text-right font-semibold text-slate-800 break-words min-w-0">{v}{action}</dd>
  </div>
);
const ChangeBtn = ({ onClick, label = "Change" }) => <button type="button" onClick={onClick} className="ml-2 text-[12px] font-semibold text-blue-600 hover:underline cursor-pointer">{label}</button>;
const kycTone = (ok) => (ok ? { background: "var(--p-delivered-bg)", color: "var(--p-delivered)" } : { background: "var(--p-overdue-bg)", color: "var(--p-overdue)" });

// ---------- Overview ----------
function FromShop({ c }) {
  const [aadhaar, setAadhaar] = useState(null);
  const canSee = isOwner() || isAccounts();
  const show = async () => {
    try { const r = await customerService.revealAadhaar(c._id); setAadhaar(r.data?.adhar_number || "—"); }
    catch (e) { notify.error(e.message || "Could not load the number."); }
  };
  const docs = [["GST certificate", c.gst_image], ["PAN", c.pan_image], ["Aadhaar", c.adhar_image], ["Owner photo", c.profilePic || c.visiting_card]];
  return (
    <Card title="From the shop" note="What the shop told Vishal. Kept apart from what staff decide." tone={["Shop-provided", { background: "var(--p-process-bg)", color: "var(--p-process)" }]}>
      <dl>
        <Row k="Owner" v={c.name || "—"} />
        <Row k="Mobile (login)" v={c.phone || "—"} />
        <Row k="Email" v={c.email || "—"} />
        <Row k="GSTIN" v={c.gst_no || "—"} />
        <Row k="PAN" v={c.pan_number || "—"} />
        <Row k="Aadhaar" v={<>{aadhaar || c.adhar_number || "—"} {!aadhaar && <span className="vw-pill ml-1" style={{ background: "var(--p-packed-bg)", color: "var(--p-packed)" }}>masked</span>}</>}
          action={canSee && c.adhar_number && !aadhaar ? <button type="button" onClick={show} className="ml-2 text-[12px] font-semibold text-blue-600 hover:underline cursor-pointer inline-flex items-center gap-1"><Eye size={12} /> Show</button> : null} />
        <Row k="Shop premises" v={c.premises === "own" ? "Own" : c.premises === "rented" ? "Rented" : "—"} />
        <Row k="Address" v={[c.address, c.city, c.state, c.pincode].filter(Boolean).join(", ") || "—"} />
      </dl>
      <div className="flex flex-wrap gap-1.5 mt-3">{docs.map(([k, v]) => <span key={k} className="vw-pill" style={kycTone(!!v)}>{k}</span>)}</div>
      {aadhaar && <p className="text-[11px] text-slate-400 mt-2">Seeing the full number is written to the activity log.</p>}
    </Card>
  );
}

function SetByVishal({ c, salespeople, onEdit, onGst, onDistributor }) {
  const ed = hasPermission("EDIT_CUSTOMER");
  const sp = c.assigned_salesperson?.name || salespeople.find((u) => String(u._id) === String(c.assigned_salesperson))?.name;
  const type = c.distributor_id ? "Sub-customer" : c.is_distributor ? "Distributor" : "Direct customer";
  const canMark = (isOwner() || isAccounts()) && !c.distributor_id;
  return (
    <Card title="Set by Vishal" note="Only staff can see or change these." tone={["Staff-entered", { background: "var(--p-packed-bg)", color: "var(--p-packed)" }]}>
      <dl>
        <Row k="Business" v={c.entity ? businessLabel(c.entity) : "—"} />
        <Row k="Customer type" v={type} action={canMark ? <ChangeBtn onClick={onDistributor} label={c.is_distributor ? "Unmark distributor" : "Mark as distributor"} /> : null} />
        <Row k="Price grade" v={<>{priceGradeLabel(c.pricing_tier)} <span className="text-[11px] font-normal text-slate-400">(never shown to the shop)</span></>} action={ed ? <ChangeBtn onClick={onEdit} /> : null} />
        <Row k="Stock grades" v={(c.allowed_stock_grades || []).join(", ") || "All grades"} action={ed ? <ChangeBtn onClick={onEdit} /> : null} />
        <Row k="Payment grade" v={c.payment_grade || "Good"} action={ed ? <ChangeBtn onClick={onEdit} /> : null} />
        <Row k="Payment term" v={TERMS[c.payment_term] || c.payment_term || "—"} action={ed ? <ChangeBtn onClick={onEdit} /> : null} />
        <Row k="GST rate" v={`${c.negotiated_gst_rate ?? 5}%`} action={hasPermission("EDIT_CUSTOMER") && onGst ? <ChangeBtn onClick={onGst} /> : null} />
        <Row k="Salesperson" v={sp || "—"} action={ed ? <ChangeBtn onClick={onEdit} /> : null} />
        <Row k="Preferred courier" v={`${c.preferred_courier || "—"} · by ${c.courier_mode || "Surface"}`} action={ed ? <ChangeBtn onClick={onEdit} /> : null} />
        <Row k="Invoice" v="Printed and stuck on every parcel; PDF in the app" />
        <Row k="Blank cheque on file" v={c.blank_cheque ? "Yes" : "No"} action={ed ? <ChangeBtn onClick={onEdit} /> : null} />
        {hasPermission("VIEW_PRICES") && <Row k="Monthly target" v={c.monthly_target ? inr(c.monthly_target) : "—"} action={ed ? <ChangeBtn onClick={onEdit} /> : null} />}
      </dl>
    </Card>
  );
}

// Reminders › Order follow-up (manual 11, simulator custOverview reminders card): every N days without
// an order, the next date (red "call now" when due). Owners and account managers set the days (13.4).
function OrderFollowUp({ c }) {
  const [ctx, setCtx] = useState(null);
  const [edit, setEdit] = useState(null);
  const [saving, setSaving] = useState(false);
  const load = () => customerService.getCallContext(c._id).then((r) => setCtx(r.data?.schedule || {})).catch(() => setCtx({}));
  useEffect(() => { load(); }, [c._id]); // eslint-disable-line react-hooks/exhaustive-deps
  const can = ["admin", "account_manager"].includes(role());
  const save = async () => {
    const days = String(edit).trim() === "" ? null : Math.round(Number(edit));
    if (days !== null && !(days >= 1 && days <= 365)) return notify.warning("Type days between 1 and 365, or leave it empty for Off.");
    setSaving(true);
    try { const r = await customerService.setFollowDays(c._id, days); notify.success(r.message || "Saved"); setEdit(null); load(); }
    catch (e) { notify.error(e.message || "Could not save."); } finally { setSaving(false); }
  };
  if (!ctx) return <Loader2 size={14} className="animate-spin text-slate-400" />;
  const due = ctx.next_at && ctx.next_at <= Date.now();
  return (
    <div className="flex flex-wrap items-center gap-2 text-[13px]">
      <span className="text-slate-500 w-32">Order follow-up</span>
      {edit === null ? (
        <>
          <b className="text-slate-800">{ctx.follow_days ? <>Every {ctx.follow_days} days · {due ? <span className="text-rose-600">call now</span> : ctx.next_at ? `next ${dmy(ctx.next_at)}` : "—"}</> : <span className="font-normal text-slate-400">Off</span>}</b>
          {ctx.next_at && ctx.kind && ctx.kind !== "follow" && <span className="text-[12px] text-slate-500">· booked call: {ctx.why} {dmy(ctx.next_at)}</span>}
          {can && <button type="button" onClick={() => setEdit(ctx.follow_days ? String(ctx.follow_days) : "")} className="ml-auto h-8 px-3 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">Order follow-up</button>}
        </>
      ) : (
        <>
          <input autoFocus inputMode="numeric" value={edit} onChange={(e) => setEdit(e.target.value.replace(/[^\d]/g, ""))} placeholder="Off" aria-label="Follow-up every (days)" className="h-8 w-20 rounded-lg border border-slate-200 px-2 text-[13px]" />
          <span className="text-[12px] text-slate-500">days without an order (empty = Off)</span>
          <button type="button" disabled={saving} onClick={save} className="vw-btn-primary h-8 px-3 text-[12px] rounded-lg disabled:opacity-60">Save</button>
          <button type="button" onClick={() => setEdit(null)} className="h-8 px-3 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 cursor-pointer">Cancel</button>
        </>
      )}
    </div>
  );
}

// ---------- Credit & status ----------
// Payment type (manual 9.4): Cash or Credit customer; Change sets it and it flows to new bills.
// Not set = read from the status and terms. Being a cash customer never means the money was collected.
const payTypeOf = (c) => c.payment_type || (c.account_status === "Cash" || c.payment_term === "cash" ? "Cash" : "Credit");
function PaymentType({ c }) {
  const [pt, setPt] = useState({ v: payTypeOf(c), set: !!c.payment_type });
  const [edit, setEdit] = useState(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => { setPt({ v: payTypeOf(c), set: !!c.payment_type }); }, [c]);
  const can = isOwner() || hasPermission("EDIT_CUSTOMER");
  const save = async () => {
    setSaving(true);
    try { await customerService.setPaymentType(c._id, edit); setPt({ v: edit, set: true }); setEdit(null); notify.success("Saved"); }
    catch (err) { notify.error(err.message || "Could not save the payment type."); }
    finally { setSaving(false); }
  };
  return (
    <Card title="Payment type" right={can && edit === null ? <button type="button" onClick={() => setEdit(pt.v)} className="h-8 px-3 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">Change</button> : null}>
      {edit !== null ? (
        <div className="flex flex-wrap items-center gap-2">
          <select value={edit} onChange={(e) => setEdit(e.target.value)} aria-label="Payment type" className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-[13px]">
            <option>Cash</option><option>Credit</option>
          </select>
          <button type="button" onClick={() => setEdit(null)} className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">Cancel</button>
          <button type="button" onClick={save} disabled={saving} className="vw-btn-primary h-9 px-4 text-[13px] disabled:opacity-60">{saving ? "Saving…" : "Save"}</button>
          <span className="text-[12px] text-slate-500">Flows to new orders and bills. Logged.</span>
        </div>
      ) : (
        <div className="text-[13px] space-y-1">
          <div><span className="text-slate-500">Payment type: </span><b className="text-slate-800">{pt.v}</b>{!pt.set && <span className="text-[12px] text-slate-400"> (from the account status and terms)</span>}</div>
          <div><span className="text-slate-500">On new bills: </span>{pt.v === "Cash" ? "Each bill shows Cash Pending until the money is recorded against it" : "Credit: the bill goes to the ledger"}</div>
        </div>
      )}
      <p className="text-[12px] text-slate-500 mt-2">Cash customer does not mean the money is collected: each bill keeps its own Cash Pending / Received status.</p>
    </Card>
  );
}

// Credit time & GST billing (manual 10.1, release 1.25): a bill is overdue only when older than the
// shop's credit time; without one the payment term decides. Change: owners, reviewers, account
// managers — days, GST billing % and a reason.
function CreditTimeCard({ c }) {
  const [info, setInfo] = useState(null);
  const [edit, setEdit] = useState(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => { customerService.getCreditTime(c._id).then((r) => setInfo(r.data)).catch(() => setInfo(null)); }, [c._id]);
  const can = isOwner() || hasPermission("EDIT_CUSTOMER");
  const save = async () => {
    const days = String(edit.days).trim() === "" ? null : Math.round(Number(edit.days));
    if (days !== null && !(days >= 1 && days <= 365)) return notify.warning("Credit time is 1 to 365 days, or empty.");
    const pct = Number(edit.pct);
    if (String(edit.pct).trim() === "" || !(pct >= 0 && pct <= 100)) return notify.warning("GST billing is 0 to 100%.");
    if (edit.reason.trim().length < 3) return notify.warning("Say why.");
    setSaving(true);
    try { const r = await customerService.setCreditTime(c._id, { credit_days: days, gst_billing_pct: pct, reason: edit.reason.trim() }); setInfo(r.data); setEdit(null); notify.success("Saved"); }
    catch (e) { notify.error(e.message || "Could not save."); }
    finally { setSaving(false); }
  };
  const inp = "h-9 px-3 rounded-lg border border-slate-200 text-[13px] bg-white";
  return (
    <Card title="Credit time & GST billing" note="A bill becomes overdue only when it is older than this shop's credit time."
      right={can && info && !edit ? <button type="button" onClick={() => setEdit({ days: info.credit_days ?? "", pct: info.gst_billing_pct ?? 100, reason: "" })} className="h-8 px-3 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">Change</button> : null}>
      {!info ? <div className="text-[13px] text-slate-400"><Loader2 size={14} className="inline animate-spin mr-1" />Loading…</div> : edit ? (
        <div className="flex flex-col gap-2">
          <label className="text-[12px] text-slate-600">Credit time (days) <span className="text-slate-400">— empty = from the payment term</span>
            <input inputMode="numeric" value={edit.days} onChange={(e) => setEdit({ ...edit, days: e.target.value })} className={`${inp} block w-32 mt-1`} /></label>
          <label className="text-[12px] text-slate-600">GST billing (% of order value) <span className="text-slate-400">— 100 = a GST bill on the whole order</span>
            <input inputMode="decimal" value={edit.pct} onChange={(e) => setEdit({ ...edit, pct: e.target.value })} className={`${inp} block w-32 mt-1`} /></label>
          <label className="text-[12px] text-slate-600">Reason
            <input value={edit.reason} maxLength={500} onChange={(e) => setEdit({ ...edit, reason: e.target.value })} className={`${inp} block w-full mt-1`} placeholder="Why the change" /></label>
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => setEdit(null)} className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 cursor-pointer">Cancel</button>
            <button type="button" disabled={saving} onClick={save} className="vw-btn-primary h-9 px-4 text-[13px] disabled:opacity-60">{saving ? "Saving…" : "Save"}</button>
          </div>
        </div>
      ) : (
        <dl className="text-[13px] grid grid-cols-3 gap-3">
          <div><dt className="text-[12px] text-slate-500">Credit time</dt><dd className="font-semibold text-slate-800">{info.effective_days} days{info.from === "payment term" ? <span className="block text-[11px] font-normal text-slate-400">from the payment term</span> : null}</dd></div>
          <div><dt className="text-[12px] text-slate-500">Overdue</dt><dd className="font-semibold" style={{ color: info.overdue > 0 ? "var(--p-overdue)" : "inherit" }}>{inr(info.overdue)}</dd></div>
          <div><dt className="text-[12px] text-slate-500">GST billing</dt><dd className="font-semibold text-slate-800">{info.gst_billing_pct}%</dd></div>
          {info.reason && <div className="col-span-3 text-[12px] text-slate-500">Last reason: <b className="text-slate-700">{info.reason}</b></div>}
        </dl>
      )}
    </Card>
  );
}

// Credit limit requests of this shop (manual 11): a waiting request is shown with who asked and the new
// limit (simulator custCredit); no second request while one waits. Older requests are listed below.
function LimitRequests({ list = [] }) {
  if (!list.length) return null;
  const to = (r) => (r.change_type === "DECREASE" ? Math.max(0, (r.current_limit || 0) - (r.requested_amount || 0)) : (r.current_limit || 0) + (r.requested_amount || 0));
  const ST = { PENDING: ["Waiting", "var(--p-pending-bg)", "var(--p-pending)"], APPROVED: ["Approved", "var(--p-delivered-bg)", "var(--p-delivered)"], REJECTED: ["Declined", "var(--p-overdue-bg)", "var(--p-overdue)"] };
  return (
    <ul className="divide-y divide-slate-100 text-[13px] mt-2">
      {list.slice(0, 10).map((r) => {
        const st = ST[r.status] || ST.PENDING;
        return (
          <li key={r._id} className="py-2 flex flex-wrap items-center gap-2">
            <span className="vw-pill" style={{ background: st[1], color: st[2] }}>{st[0]}</span>
            <span className="text-slate-700">{inr(r.current_limit || 0)} → <b>{inr(to(r))}</b></span>
            <span className="text-[12px] text-slate-500 flex-1 min-w-0 truncate">{r.reason || ""}</span>
            <span className="text-[11px] text-slate-400">{r.requested_by?.name || "Shop"} · {dmy(r.createdAt)}{r.approved_by?.name ? ` · ${st[0].toLowerCase()} by ${r.approved_by.name}` : ""}</span>
          </li>
        );
      })}
    </ul>
  );
}

function CreditStatus({ c, onRequestLimit, onStatus, limitRequests = [] }) {
  const isSub = !!c.distributor_id;
  const money = hasPermission("VIEW_PRICES");
  const canStatus = isOwner() || hasPermission("APPROVE_CUSTOMER");
  const out = Number(c.used_balance) || 0, limit = Number(c.credit_limit) || 0, open = Number(c.open_orders_value) || 0;
  // Free to order = limit − billed − open orders (ledger decision B), as on the customer page.
  const free = limit - out - open;
  const pend = limitRequests.find((r) => r.status === "PENDING");
  const me = String(currentUser()?._id || currentUser()?.id || "");
  const canAsk = hasPermission(["REQUEST_CREDIT_LIMIT", "APPROVE_CREDIT_LIMIT"]) || isOwner();
  const canReview = pend && (hasPermission("APPROVE_CREDIT_LIMIT") || isOwner()) && String(pend.requested_by?._id || pend.requested_by || "") !== me;
  const k = (label, value, sub, bad) => (
    <div className="rounded-xl border border-slate-200 p-3"><div className="text-[12px] text-slate-500">{label}</div><div className={`text-[18px] font-bold ${bad ? "text-rose-600" : "text-slate-900"}`}>{value}</div>{sub && <div className="text-[11px] text-slate-400">{sub}</div>}</div>
  );
  return (
    <div className="flex flex-col gap-4">
      {isSub ? (
        <div className="rounded-xl p-3 text-[13px]" style={{ background: "var(--p-process-bg)", color: "var(--p-process)" }}>Vishal never gives credit to a sub-customer. Its distributor bills it and gives it credit outside the system.</div>
      ) : money && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {k("Credit limit", inr(limit))}
            {k("Outstanding", inr(out), "billed, not yet paid", out > limit)}
            {k("Free to order", inr(free), open ? `limit − outstanding − open orders (${inr(open)})` : "at the limit billing stops", free < 0)}
            {k("Cheques waiting", "—", "with Billing (section 29); counted only when cleared")}
          </div>
          <PaymentType c={c} />
          <CreditTimeCard c={c} />
          <Card title="Credit limit" note="Account managers ask for a change; Accounts decides after checking the account. Nobody approves their own request."
            right={canAsk && !pend ? <button type="button" onClick={onRequestLimit} className="h-8 px-3 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">Request a change</button> : null}>
            {pend && (
              <div className="rounded-xl px-3 py-2 text-[13px]" style={{ background: "var(--p-pending-bg)", color: "var(--p-pending)" }}>
                {pend.requested_by?.name || "The shop"} asked to change the limit to <b>{inr(pend.change_type === "DECREASE" ? Math.max(0, (pend.current_limit || 0) - (pend.requested_amount || 0)) : (pend.current_limit || 0) + (pend.requested_amount || 0))}</b> on {dmy(pend.createdAt)}. Waiting for Accounts.
                {canReview && <Link to="/approvals" className="ml-2 font-semibold underline">Review it</Link>}
              </div>
            )}
            <LimitRequests list={limitRequests} />
          </Card>
        </>
      )}
      <Card title="Account status" note={canStatus ? "Choose a status and say why. The reason stays inside Vishal." : "Only Accounts or an owner can change the status."}>
        <ul className="rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
          {STATUSES.map(([s, what]) => {
            const on = (c.account_status || "Credit") === s;
            return (
              <li key={s}>
                <button type="button" disabled={!canStatus || on} onClick={() => onStatus(s)} className={`w-full flex items-center gap-3 px-3 py-2.5 text-left ${on ? "bg-blue-50" : canStatus ? "hover:bg-slate-50 cursor-pointer" : "cursor-default"}`}>
                  <span className="vw-pill shrink-0" style={ACCOUNT_STATUS_PILL[s]}>{s}</span>
                  <span className="flex-1 text-[12px] text-slate-600">{what}</span>
                  {on && <ShieldCheck size={16} className="text-blue-600" />}
                </button>
              </li>
            );
          })}
        </ul>
        <p className="text-[12px] text-slate-500 mt-2">Customer sees: {customerSees(c.account_status || "Credit")}</p>
        {c.status_reason && <p className="text-[12px] text-slate-500">Last reason: <b className="text-slate-700">{c.status_reason}</b></p>}
      </Card>
    </div>
  );
}

// ---------- Switches & logins ----------
const SWITCHES = [["prices", "Show prices"], ["availability", "Show availability"], ["cart", "Add to cart"], ["order", "Place order"]];
function Toggle({ on, disabled, onChange, label }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}
      className={`relative w-10 h-6 rounded-full transition-colors shrink-0 ${on ? "bg-emerald-500" : "bg-slate-300"} ${disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}>
      <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${on ? "left-[18px]" : "left-0.5"}`} />
    </button>
  );
}
function AccountSwitches({ c, onSaved }) {
  const edit = isOwner();
  const [sw, setSw] = useState({ prices: true, availability: true, cart: true, order: true, ...(c.switches || {}) });
  const [busy, setBusy] = useState(null);
  const flip = async (k, v) => {
    setBusy(k);
    try { const r = await customerService.setSwitches(c._id, { [k]: v }); setSw({ ...sw, ...(r.data?.switches || { [k]: v }) }); notify.success(`${SWITCHES.find((x) => x[0] === k)[1]} ${v ? "on" : "off"}.`); onSaved?.(); }
    catch (e) { notify.error(e.message || "Could not save."); }
    finally { setBusy(null); }
  };
  return (
    <Card title="Account switches" note={`Set only by Vishal. ${c.distributor_id ? "A sub-customer shown prices sees its own Vishal price." : "With Place order off the shop cannot order (section 19 turns the cart into a request to Vishal)."}`}
      right={!edit ? <span className="text-[11px] text-slate-400 inline-flex items-center gap-1"><Lock size={12} /> Owners only</span> : null}>
      <ul className="divide-y divide-slate-100">
        {SWITCHES.map(([k, label]) => (
          <li key={k} className="flex items-center justify-between py-2.5">
            <span className="text-[13px] font-semibold text-slate-800">{label}</span>
            {busy === k ? <Loader2 size={16} className="animate-spin text-slate-400" /> : <Toggle on={sw[k] !== false} disabled={!edit} onChange={(v) => flip(k, v)} label={label} />}
          </li>
        ))}
      </ul>
      <p className="text-[11px] text-slate-400 mt-2">Takes effect at the shop's next tap in the app and is written to the activity log. A login never has more than its shop: a switch that is off here is off for every login.</p>
    </Card>
  );
}

// ---------- Retailers / Distributor ----------
function Network({ c }) {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [moving, setMoving] = useState(null);
  // The distributor to move to: one shop box (CustomerPicker), distributors of this business only.
  const [toShop, setToShop] = useState(null);
  const to = toShop ? String(toShop._id) : "";
  const setTo = (v) => { if (!v) setToShop(null); };
  const load = () => customerService.getRetailers(c.distributor_id ? c.distributor_id._id || c.distributor_id : c._id).then((r) => setData(r.data)).catch(() => setData({ list: [], distributors: [] }));
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [c._id]);
  const move = async () => {
    if (!to) return;
    try { const r = await customerService.moveRetailer(moving._id, to); notify.success(r.message || "Moved."); setMoving(null); setTo(""); load(); }
    catch (e) { notify.error(e.message || "Could not move."); }
  };
  if (c.distributor_id) {
    const d = c.distributor_id;
    return (
      <Card title="Distributor" note="This shop is a sub-customer. Its distributor bills it and gives it credit outside the system.">
        <Link to="/customer/$id" params={{ id: String(d._id || d) }} className="text-[14px] font-semibold text-blue-600 hover:underline">{d.company_name || d.name || "Open the distributor"}</Link>
        {isOwner() && data && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <div className="w-full sm:w-72"><CustomerPicker value={toShop} onChange={setToShop} placeholder="Move to another distributor…" params={{ kind: "dist", entity: c.entity, exclude: [String(d._id || d)] }} /></div>
            <button type="button" disabled={!to} onClick={() => { setMoving(c); }} className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer">Move</button>
          </div>
        )}
        {moving && <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[13px]">Move {c.company_name || c.name} to {toShop?.company_name || toShop?.name}? <button type="button" onClick={move} className="ml-2 font-semibold text-blue-700 cursor-pointer">Yes, move</button> <button type="button" onClick={() => setMoving(null)} className="ml-2 text-slate-600 cursor-pointer">No, keep it</button></div>}
      </Card>
    );
  }
  return (
    <Card title="Retailers" note="Shops under this distributor (one level, same business). A new retailer is approved like any new shop."
      right={hasPermission("CREATE_CUSTOMER") ? <button type="button" onClick={() => navigate({ to: "/customer-onboard", search: { distributor: String(c._id) } })} className="h-8 px-3 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"><Plus size={13} /> Add retailer</button> : null}>
      {!data ? <Loader2 size={16} className="animate-spin text-slate-400" /> : data.list.length === 0 ? <p className="text-[13px] text-slate-400">No retailers yet.</p> : (
        <ul className="divide-y divide-slate-100">
          {data.list.map((r) => (
            <li key={r._id} className="py-2.5 flex flex-wrap items-center gap-2">
              <div className="flex-1 min-w-0">
                <Link to="/customer/$id" params={{ id: String(r._id) }} className="text-[13px] font-semibold text-slate-800 hover:text-blue-600">{r.company_name || r.name}</Link>
                <div className="text-[11px] text-slate-500">{[r.customer_code, r.city, r.phone].filter(Boolean).join(" · ")}{r.approval_status !== "APPROVED" ? " · waiting for approval" : ""}</div>
              </div>
              <span className="vw-pill" style={ACCOUNT_STATUS_PILL[r.account_status] || ACCOUNT_STATUS_PILL.Credit}>{r.account_status || "Credit"}</span>
              {isOwner() && (moving?._id === r._id ? (
                <span className="flex items-center gap-1.5">
                  <span className="w-64"><CustomerPicker value={toShop} onChange={setToShop} placeholder="Choose a distributor" params={{ kind: "dist", entity: c.entity, exclude: [String(c._id)] }} /></span>
                  <button type="button" disabled={!to} onClick={move} className="vw-btn-primary h-8 px-3 text-[12px] disabled:opacity-50">Move</button>
                  <button type="button" onClick={() => { setMoving(null); setTo(""); }} className="text-[12px] text-slate-500 cursor-pointer">Cancel</button>
                </span>
              ) : <button type="button" onClick={() => { setMoving(r); setTo(""); }} className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"><ArrowRightLeft size={12} /> Move</button>)}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

// ---------- Orders ----------
function OrdersTab({ c, cart }) {
  const [data, setData] = useState(null);
  const pager = useShowMore([c._id]);
  const money = hasPermission("VIEW_PRICES");
  useEffect(() => {
    customerService.getRecentOrders(c._id, { page: 1, limit: Math.min(pager.limit, 100) }).then((r) => {
      const d = r.data;
      setData(Array.isArray(d) ? { list: d, total: d.length } : { list: d?.list || d?.orders || [], total: d?.total ?? (d?.list || d?.orders || []).length });
    }).catch(() => setData({ list: [], total: 0 })).finally(() => pager.done());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c._id, pager.limit]);
  return (
    <div className="flex flex-col gap-4">
      {cart}
      <Card title="Orders" note="Every order of the shop, newest first.">
        {!data ? <Loader2 size={16} className="animate-spin text-slate-400" /> : data.list.length === 0 ? <p className="text-[13px] text-slate-400">No orders yet.</p> : (
          <ul className="divide-y divide-slate-100">
            {data.list.map((o) => (
              <li key={o._id}>
                <Link to="/orders/$id" params={{ id: String(o._id) }} className="flex items-center gap-3 py-2 px-1 rounded-lg hover:bg-slate-50">
                  <div className="flex-1 min-w-0"><div className="text-[13px] font-semibold text-slate-800">{o.order_number}</div><div className="text-[11px] text-slate-400">{dmy(o.createdAt)} · {o.order_type === "parcel" ? "Parcel" : "Stock"} · {(o.items || []).length} lines</div></div>
                  {money && o.total_amount !== undefined && <span className="text-[13px] font-semibold text-slate-700">{inr(o.total_amount)}</span>}
                  <OrderBadge status={o.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
        {data && data.total > 100 && data.list.length >= 100 && <p className="text-[11px] text-slate-400 mt-2">Showing the latest 100. Open Orders to see older ones.</p>}
        {data && data.total <= 100 && <ShowMore shown={data.list.length} total={data.total} loading={pager.growing} onMore={pager.more} onAll={() => pager.all(Math.min(100, data.total))} noun="orders" />}
      </Card>
    </div>
  );
}

// ---------- Ledger ----------
function LedgerTab({ c, onPayment }) {
  const [data, setData] = useState(null);
  const canPay = hasPermission(["VIEW_BILLING", "APPROVE_CREDIT_LIMIT"]);
  useEffect(() => {
    customerService.getCustomerLedger(c._id, { page: 1, limit: 100 }).then((r) => setData(r.data)).catch(() => setData({ passbook: [] }));
  }, [c._id, c.used_balance]);
  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-xl px-4 py-3 flex items-center justify-between" style={{ background: "var(--t-blue-bg)" }}><span className="text-[14px] text-slate-700">Outstanding today</span><b className="text-[20px] text-slate-900">{inr(c.used_balance || 0)}</b></div>
      <div className="flex flex-wrap gap-2">
        {canPay && <button type="button" onClick={onPayment} className="vw-btn-primary h-9 px-3.5 text-[13px]">Payment received</button>}
        <span className="text-[12px] text-slate-400 self-center">Credit note, Debit note, usual payment mode and Collector come with Billing (section 29).</span>
      </div>
      <Card title="Ledger" note="Bills (debit), payments and credit notes (credit).">
        {!data ? <Loader2 size={16} className="animate-spin text-slate-400" /> : (data.passbook || []).length === 0 ? <p className="text-[13px] text-slate-400">No entries yet.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-[13px]" style={{ borderCollapse: "collapse" }}>
              <thead className="bg-slate-50"><tr className="text-[11px] uppercase tracking-wider text-slate-500"><th className="text-left py-2 px-2">Date</th><th className="text-left py-2 px-2">Entry</th><th className="text-right py-2 px-2">Debit</th><th className="text-right py-2 px-2">Credit</th><th className="text-right py-2 px-2">Outstanding</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.passbook.map((e) => (
                  <tr key={e._id}>
                    <td className="py-2 px-2 whitespace-nowrap">{dmy(e.payment_date || e.created_at)}</td>
                    <td className="py-2 px-2">{e.title || (e.type === "DEBIT" ? "Bill" : "Payment")}<div className="text-[11px] text-slate-400">{[e.payment_mode, e.reference_number, e.remarks, e.staff_id?.name].filter(Boolean).join(" · ")}</div></td>
                    <td className="py-2 px-2 text-right">{e.type === "DEBIT" ? inr(e.amount) : ""}</td>
                    <td className="py-2 px-2 text-right">{e.type === "CREDIT" ? inr(e.amount) : ""}</td>
                    <td className="py-2 px-2 text-right">{e.outstanding !== null && e.outstanding !== undefined ? inr(e.outstanding) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

// ---------- City-exclusive (manual 14) ----------
function ShopExclusives({ c }) {
  const [list, setList] = useState(null);
  const [hidden, setHidden] = useState(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    customerService.getShopExclusives(c._id).then((r) => setList(r.data?.list || [])).catch(() => setList([]));
    customerService.getShopHiddenProducts(c._id).then((r) => setHidden(r.data || null)).catch(() => setHidden(null));
  }, [c._id]);
  return (
    <>
      {list && list.length > 0 && (
        <Card title="City-exclusive" note={`Products this shop may see in ${list[0].city} while other shops there do not. Managed in Customers › City Exclusives.`}>
          <ul className="divide-y divide-slate-100">
            {list.map((x) => (
              <li key={x._id} className="py-2 flex justify-between gap-3 text-[13px]">
                <span><b className="text-slate-800">{x.product?.name}</b>{x.product?.code ? <span className="text-slate-400"> · {x.product.code}</span> : null}{x.shops > 1 ? <span className="text-slate-400"> · shared with {x.shops - 1} other shop{x.shops > 2 ? "s" : ""}</span> : null}</span>
                <span className="text-[12px] text-slate-500 text-right">{x.city} · {x.at ? `${x.given}, ${dmy(x.at)}` : x.given}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {hidden && hidden.count > 0 && (
        <div className="text-[13px] text-slate-600 px-1">
          <button type="button" className="font-semibold text-blue-600 hover:underline" onClick={() => setOpen((o) => !o)}>{hidden.count} product{hidden.count === 1 ? "" : "s"} hidden in this city (City Exclusives)</button>
          <span className="text-[12px] text-slate-400"> · staff only; the shop does not see them</span>
          {open && (
            <ul className="mt-1.5 space-y-0.5 text-[12px]">
              {hidden.list.map((h, i) => (
                <li key={i}><b className="text-slate-700">{h.product}</b>{h.code ? ` · ${h.code}` : ""} · {h.city}{h.holders.length ? ` · held by ${h.holders.join(", ")}` : ""}{h.holders_other_business ? ` · ${h.holders.length ? "and " : ""}${h.holders_other_business} shop${h.holders_other_business === 1 ? "" : "s"} of the other business` : ""}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  );
}

// ---------- Notes ----------
// The case notes (manual 13): notes typed by hand and every call, merged by date. Calls carry a
// Call tag, grievances a Grievance tag. Nothing is copied: calls are read from the call log.
const TAG_STYLE = { Call: ["var(--p-process-bg)", "var(--p-process)"], Grievance: ["var(--p-overdue-bg)", "var(--p-overdue)"], Visit: ["var(--p-pending-bg)", "var(--p-pending)"], Note: ["var(--soft-bg)", "var(--ink)"] };
function NotesTab({ c, onLog, reloadKey }) {
  const [f, setF] = useState("all");
  const [data, setData] = useState(null);
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const load = () => customerService.getCaseNotes(c._id).then((r) => setData(r.data)).catch(() => setData({ list: [], counts: {} }));
  useEffect(() => { load(); }, [c._id, reloadKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const add = async () => {
    if (!text.trim()) return notify.warning("Write the note first.");
    setSaving(true);
    try { await customerService.createCustomerNote(c._id, { type: "Other", note: text.trim() }); setText(""); notify.success("Note added."); load(); }
    catch (e) { notify.error(e.message || "Could not save the note."); }
    finally { setSaving(false); }
  };
  const kinds = [["all", "Everything", data?.counts?.all], ["grievance", "Grievances", data?.counts?.grievance], ["call", "Calls", data?.counts?.call], ["note", "Notes", data?.counts?.note]];
  const list = (data?.list || []).filter((n) => f === "all" || n.kind === f);
  return (
    <Card title="Case notes" note="A running record of conversations: every call and every grievance is written here, so anyone can pick up where the last person left off.">
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={2000} placeholder="What did the shop say?" className="w-full p-2.5 border border-slate-200 rounded-lg text-[13px] focus:outline-none focus:border-blue-500" />
      <div className="flex flex-wrap gap-2 mt-2 mb-3">
        <button type="button" disabled={saving} onClick={add} className="vw-btn-primary h-8 px-3 text-[12px] font-semibold rounded-lg disabled:opacity-60">Add note</button>
        <button type="button" onClick={onLog} className="h-8 px-3 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"><Phone size={13} /> Log a call or grievance</button>
      </div>
      <div className="flex flex-wrap gap-1.5 mb-3">
        {kinds.map(([k, l, n]) => (
          <button key={k} type="button" aria-pressed={f === k} onClick={() => setF(k)} className={`h-7 px-2.5 rounded-full text-[12px] font-semibold border cursor-pointer ${f === k ? "bg-blue-600 border-blue-600 text-white" : "bg-white border-slate-200 text-slate-600"}`}>
            {l} <span className={f === k ? "text-white/80" : "text-slate-400"}>{n ?? 0}</span>
          </button>
        ))}
      </div>
      {!data ? <Loader2 size={16} className="animate-spin text-slate-400" /> : list.length === 0 ? <p className="text-[13px] text-slate-400">Nothing here yet.</p> : (
        <ul className="divide-y divide-slate-100">
          {list.map((n) => {
            const [bg, fg] = TAG_STYLE[n.tag] || TAG_STYLE.Note;
            return (
              <li key={n._id} className="py-2.5">
                <div className="flex items-center gap-2"><span className="vw-pill" style={{ background: bg, color: fg }}>{n.tag}</span><span className="text-[12px] font-semibold text-slate-700">{n.by}</span><span className="text-[11px] text-slate-400 ml-auto">{dmyhm(n.at)}</span></div>
                <p className="text-[13px] text-slate-700 mt-1 break-words">{n.text}</p>
                {n.next_call_date && <div className="text-[11px] text-amber-700 font-medium mt-1">Next call: {dmy(n.next_call_date)}</div>}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

// ---------- Activity ----------
function ActivityTab({ c }) {
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(null);
  const [limit, setLimit] = useState(50);
  useEffect(() => {
    customerService.getActivity(c._id, { limit }).then((r) => setData(r.data)).catch(() => setData({ list: [], total: 0 }));
  }, [c._id, limit]);
  if (!data) return <Loader2 size={16} className="animate-spin text-slate-400" />;
  return (
    <Card title="Activity" note="Everything done on this shop and its logins, with who and when. Field changes show the old and new value.">
      {data.list.length === 0 ? <p className="text-[13px] text-slate-400">Nothing yet.</p> : (
        <ul className="divide-y divide-slate-100">
          {data.list.map((l) => {
            const changes = l.metadata?.changes || [];
            const isOpen = open === l._id;
            return (
              <li key={l._id} className="py-2.5">
                <button type="button" onClick={() => changes.length && setOpen(isOpen ? null : l._id)} className={`w-full text-left flex items-start gap-2 ${changes.length ? "cursor-pointer" : "cursor-default"}`} aria-expanded={changes.length ? isOpen : undefined}>
                  {changes.length ? (isOpen ? <ChevronDown size={15} className="mt-0.5 text-slate-400" /> : <ChevronRight size={15} className="mt-0.5 text-slate-400" />) : <span className="w-[15px]" />}
                  <span className="flex-1 min-w-0"><span className="block text-[13px] text-slate-800 break-words">{l.description}</span><span className="text-[11px] text-slate-400">{l.actor_name} · {dmyhm(l.created_at)}</span></span>
                </button>
                {isOpen && (
                  <table className="ml-6 mt-2 text-[12px]">
                    <thead><tr className="text-slate-400"><th className="text-left pr-4 font-medium">Field</th><th className="text-left pr-4 font-medium">Old</th><th className="text-left font-medium">New</th></tr></thead>
                    <tbody>{changes.map((ch, i) => <tr key={i}><td className="pr-4 py-0.5 text-slate-600">{String(ch.field).replace(/_/g, " ")}</td><td className="pr-4 text-slate-500">{ch.old ?? "—"}</td><td className="font-semibold text-slate-800">{ch.new ?? "—"}</td></tr>)}</tbody>
                  </table>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {data.total > data.list.length && <button type="button" onClick={() => setLimit(limit + 50)} className="mt-2 text-[12px] font-semibold text-blue-600 cursor-pointer">Show 50 more ({data.total - data.list.length} left)</button>}
    </Card>
  );
}

// ---------- The panel ----------
export function panelTabs(c) {
  const money = hasPermission("VIEW_PRICES");
  const isSub = !!c.distributor_id;
  const r = role();
  return [
    ["overview", "Overview"],
    ["credit", isSub ? "Status" : "Credit & status"],
    ["access", "Switches & logins"],
    ...(!isSub && money ? [["prices", "Prices"]] : []),
    ...(c.is_distributor ? [["network", "Retailers"]] : isSub ? [["network", "Distributor"]] : []),
    ["orders", "Orders"],
    ...(!isSub && (r === "admin" || r === "accounts" || r === "account_manager") ? [["ledger", "Ledger"]] : []),
    ["notes", "Notes"],
    ...(hasPermission("VIEW_AUDIT_LOG") ? [["activity", "Activity"]] : []),
  ];
}

export function CustomerPanel({ c, tab, setTab, onClose, salespeople = [], notes = [], slots = {}, actions = {} }) {
  const tabs = panelTabs(c);
  const current = tabs.some(([k]) => k === tab) ? tab : "overview";
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [onClose]);
  const isSub = !!c.distributor_id;
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[2px]" onClick={onClose}>
      <aside onClick={(e) => e.stopPropagation()} className="h-full w-full max-w-4xl bg-slate-50 shadow-2xl flex flex-col animate-in slide-in-from-right duration-200" role="dialog" aria-label={`${c.company_name || c.name} details`}>
        <div className="bg-white border-b border-slate-200 px-4 sm:px-5 pt-4">
          <div className="flex items-start gap-3">
            <div className="flex-1 min-w-0">
              <h2 className="text-[18px] font-bold text-slate-900 truncate">{c.company_name || c.name}</h2>
              <p className="text-[12px] text-slate-500 truncate">{[c.customer_code, [c.city, c.state].filter(Boolean).join(", "), c.entity && businessLabel(c.entity), isSub ? `sub-customer of ${c.distributor_id?.company_name || "a distributor"}` : c.is_distributor ? "distributor" : "direct customer", c.createdAt ? `customer since ${MON[new Date(toMs(c.createdAt) + IST).getUTCMonth()]} ${new Date(toMs(c.createdAt) + IST).getUTCFullYear()}` : ""].filter(Boolean).join(" · ")}</p>
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                <span className="vw-pill" style={ACCOUNT_STATUS_PILL[c.account_status] || ACCOUNT_STATUS_PILL.Credit}>{c.account_status || "Credit"}</span>
                <span className="vw-pill" style={{ background: "var(--p-packed-bg)", color: "var(--p-packed)" }}>{priceGradeLabel(c.pricing_tier)}</span>
                <span className="vw-pill" style={{ background: "var(--p-packed-bg)", color: "var(--p-packed)" }}>Payment: {c.payment_grade || "Good"}</span>
                {c.is_active === false && <span className="vw-pill" style={{ background: "var(--p-packed-bg)", color: "var(--p-packed)" }}>Login off</span>}
              </div>
            </div>
            <button type="button" onClick={onClose} className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer" aria-label="Close"><X size={20} /></button>
          </div>
          <nav className="flex gap-1 overflow-x-auto mt-3 -mb-px" role="tablist">
            {tabs.map(([k, l]) => (
              <button key={k} type="button" role="tab" aria-selected={current === k} onClick={() => setTab(k)}
                className={`shrink-0 px-3 py-2 text-[13px] font-semibold border-b-2 cursor-pointer ${current === k ? "border-blue-600 text-blue-700" : "border-transparent text-slate-500 hover:text-slate-800"}`}>{l}</button>
            ))}
          </nav>
        </div>
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 flex flex-col gap-4">
          {current === "overview" && (
            <>
              <div className="grid gap-4 lg:grid-cols-2">
                <FromShop c={c} />
                <SetByVishal c={c} salespeople={salespeople} onEdit={actions.onEdit} onGst={actions.onGst} onDistributor={actions.onDistributor} />
              </div>
              {!isSub && <ShopExclusives c={c} />}
              {slots.kyc}
              {!isSub && (
                <Card title="Reminders" note="The shop's payment plan, internal reminders and order follow-up. They also show in My Calendar." tone={["Staff only", { background: "var(--p-packed-bg)", color: "var(--p-packed)" }]}>
                  <OrderFollowUp c={c} />
                  {/* Payment plans and internal reminders: account managers, Accounts reviewers and owners (4.1, 1.25). */}
                  {canOpenPaymentReminders() && <div className="mt-3 pt-3 border-t border-slate-100"><ShopReminders shop={{ _id: c._id, name: c.company_name || c.name }} /></div>}
                </Card>
              )}
            </>
          )}
          {current === "credit" && <CreditStatus c={c} onRequestLimit={actions.onRequestLimit} onStatus={actions.onStatus} limitRequests={slots.limitRequests} />}
          {current === "access" && (<><AccountSwitches c={c} onSaved={actions.onReload} />{slots.logins}{slots.devices}</>)}
          {current === "prices" && (
            <>
              <div className="rounded-xl p-3 text-[13px]" style={{ background: "var(--p-process-bg)", color: "var(--p-process)" }}>
                Price on an order: the shop's <b>sub price list</b> price if the lens is on it, otherwise the <b>{priceGradeLabel(c.pricing_tier).toLowerCase()}</b> price list. Order discounts never change these lists. The shop never sees its grade. Each change is added to the shop's Rate history.
              </div>
              {slots.prices}
              {slots.discounts}
            </>
          )}
          {current === "network" && <Network c={c} />}
          {current === "orders" && <OrdersTab c={c} cart={slots.cart} />}
          {current === "ledger" && <LedgerTab c={c} onPayment={actions.onPayment} />}
          {current === "notes" && <NotesTab c={c} onLog={actions.onLogCall} reloadKey={actions.notesKey} />}
          {current === "activity" && <ActivityTab c={c} />}
        </div>
      </aside>
    </div>
  );
}
