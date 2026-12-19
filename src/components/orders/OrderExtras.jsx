import { useState } from "react";
import { Loader2, Package, ShieldAlert } from "lucide-react";
import { orderApi } from "@/services/orderApi";
import { useConfirm } from "@/hooks/useConfirm";
import { notify } from "@/lib/notify";
import { Shell, btn, input, label } from "./OrderModals";

// Order page parts of manual 17.2–17.4: Disputed, the carton charge, the different power charge.
const inr = (n) => `₹${(Math.round((Number(n) || 0) * 100) / 100).toLocaleString("en-IN")}`;
const day = (v) => new Date(v).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const s = (n) => (Number(n) === 1 ? "" : "s");
const small = "h-8 px-3 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60";
const primary = "vw-btn-primary h-9 px-4 text-[13px] font-semibold rounded-lg inline-flex items-center gap-1.5 disabled:opacity-60";

const KINDS = [["payment", "Customer has not paid"], ["transport", "Transport / courier choice problem"], ["customer", "Other customer or order issue"]];

/** Move a picked or packed order to Disputed. */
export function DisputeModal({ order, onClose, onDone }) {
  const [kind, setKind] = useState("payment");
  const [reason, setReason] = useState("Shop has not paid and has not confirmed dispatch");
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (!reason.trim()) return notify.warning("Write the reason.");
    setBusy(true);
    try { const r = await orderApi.disputeOrder(order._id, { kind, reason: reason.trim() }); notify.success(r?.message || "Moved to Disputed"); onDone?.(); onClose(); }
    catch (e) { notify.error(e.message || "Could not move it to Disputed."); }
    finally { setBusy(false); }
  };
  return (
    <Shell title={`Move ${order.order_number} to Disputed`} sub="The goods stay in the warehouse. You are reminded every day until the order is moved out." onClose={onClose}
      footer={<><button type="button" className={btn} onClick={onClose}>Not now</button><button type="button" className={primary} disabled={busy} onClick={go}>{busy && <Loader2 size={13} className="animate-spin" />}Move to Disputed</button></>}>
      <label className="block"><span className={label}>Kind of dispute *</span>
        <select className={`${input} bg-white`} value={kind} onChange={(e) => setKind(e.target.value)}>{KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      <label className="block"><span className={label}>Reason *</span>
        <input className={input} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} /></label>
      <p className="text-[11px] text-slate-500">The shop does not see the word Disputed or this reason.</p>
    </Shell>
  );
}

/** The red line while the order is Disputed. */
export function DisputedNote({ order, onDone }) {
  const [busy, setBusy] = useState(false);
  const { confirm, confirmDialog } = useConfirm();
  const d = order.disputed;
  if (!d) return null;
  const out = async (how) => {
    const ok = how === "stock"
      ? await confirm(`${order.order_number} is cancelled and its stock is free to sell again. The shop is told to call Accounts.`, { title: "Return the goods to stock?", acceptLabel: "Return to stock", danger: true })
      : await confirm("The order goes ahead from where it was: the warehouse can pack it and hand it to the courier.", { title: "Dispatch this order?", acceptLabel: "Dispatch" });
    if (!ok) return;
    setBusy(true);
    try { const r = await orderApi.undisputeOrder(order._id, how); notify.success(r?.message || "Moved out of Disputed"); await onDone?.(); }
    catch (e) { notify.error(e.message || "Could not do that."); }
    finally { setBusy(false); }
  };
  return (
    <div className="rounded-xl p-3.5 bg-rose-50 border border-rose-200 text-[13px] text-rose-900 flex gap-2">
      <ShieldAlert size={16} className="shrink-0 mt-0.5 text-rose-600" />
      <div className="min-w-0 flex-1">
        <div><b>Disputed since {day(d.at)} by {d.by_name || "staff"}:</b> {d.reason}. The goods stay in the warehouse.</div>
        <div className="text-[12px] mt-0.5 text-rose-800">{d.kind_label}{d.days ? ` · ${d.days} day${s(d.days)}` : ""}</div>
        {order.can.dispute_out && (
          <div className="flex flex-wrap gap-2 mt-2.5">
            <button type="button" className={small} disabled={busy} onClick={() => out("dispatch")}>Dispatch</button>
            <button type="button" className="h-8 px-3 rounded-lg border border-rose-300 bg-white text-[12px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60" disabled={busy} onClick={() => out("stock")}>Return to stock</button>
          </div>
        )}
      </div>
      {confirmDialog}
    </div>
  );
}

/** Stock orders: cartons × the charge per carton, before and after the bill is made. */
export function CartonCard({ order, onDone }) {
  const c = order.carton;
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [n, setN] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  if (!c) return null;
  const run = async (fn, close) => {
    setBusy(true);
    try { const r = await fn(); notify.success(r?.message || "Saved"); close(); await onDone?.(); }
    catch (e) { notify.error(e.message || "Could not do that."); }
    finally { setBusy(false); }
  };
  const money = c.amount !== undefined;
  const sum = `${c.cartons} carton${s(c.cartons)}${money ? (c.rate != null ? ` × ${inr(c.rate)} = ${inr(c.amount)}` : ` · ${inr(c.amount)}`) : ""}`;
  return (
    <div className="vw-card p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="flex gap-2.5 min-w-0">
          <Package size={17} className="text-slate-500 shrink-0 mt-0.5" />
          <div className="text-[13px]">
            <h3 className="font-bold text-[15px] text-slate-800">{c.billed ? "Other lines on this bill" : "Carton charge"}</h3>
            {c.removed ? (
              <p className="text-slate-600 mt-0.5">Carton charge: <del className="text-slate-400">{sum}</del> · removed from the bill by {c.removed.by_name || "staff"} on {day(c.removed.at)}: {c.removed.reason}</p>
            ) : c.cartons ? (
              <p className="text-slate-700 mt-0.5">{c.billed ? "Carton charge: " : ""}<b>{sum}</b>{c.billed ? " · on the bill, above the total" : " · added to the bill at handover"}</p>
            ) : (
              <p className="text-slate-600 mt-0.5">The warehouse has not typed the cartons yet{money ? `. Each carton adds ${inr(c.rate)} to the bill.` : "."}</p>
            )}
          </div>
        </div>
        {c.can_enter && <button type="button" className={small} onClick={() => { setN(c.cartons || ""); setEditing(true); }}>{c.cartons ? "Change cartons" : "Enter cartons"}</button>}
        {c.can_remove && <button type="button" className={small} onClick={() => { setReason(""); setRemoving(true); }}>Remove carton charge</button>}
      </div>
      {editing && (
        <Shell title={`Cartons of ${order.order_number}`} sub="How many cartons were packed. The bill adds the carton charge for each." onClose={() => setEditing(false)}
          footer={<><button type="button" className={btn} onClick={() => setEditing(false)}>Not now</button><button type="button" className={primary} disabled={busy || !(Number(n) >= 1)} onClick={() => run(() => orderApi.setCartons(order._id, Number(n)), () => setEditing(false))}>{busy && <Loader2 size={13} className="animate-spin" />}Save cartons</button></>}>
          <label className="block"><span className={label}>Cartons *</span><input className={input} type="number" min="1" step="1" autoFocus value={n} onChange={(e) => setN(e.target.value)} /></label>
          {money && Number(n) >= 1 && <p className="text-[13px] text-slate-700">{n} × {inr(c.rate)} = <b>{inr(Number(n) * c.rate)}</b></p>}
        </Shell>
      )}
      {removing && (
        <Shell title="Remove carton charge" sub={`${order.order_number}: the bill and the shop's outstanding go down by ${inr(c.amount)}. This cannot be undone.`} onClose={() => setRemoving(false)}
          footer={<><button type="button" className={btn} onClick={() => setRemoving(false)}>Keep it</button><button type="button" className={primary} disabled={busy || !reason.trim()} onClick={() => run(() => orderApi.removeCartonCharge(order._id, reason.trim()), () => setRemoving(false))}>{busy && <Loader2 size={13} className="animate-spin" />}Remove {inr(c.amount)}</button></>}>
          <label className="block"><span className={label}>Reason *</span><input className={input} autoFocus maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why is it taken off?" /></label>
        </Shell>
      )}
    </div>
  );
}

/** Progressive lenses: pieces whose right and left powers differ, per group (manual 17.4). */
export function ProgressiveCard({ order }) {
  const p = order.progressive;
  if (!p) return null;
  const money = p.total !== undefined;
  const th = "text-right py-2 px-1 whitespace-nowrap";
  return (
    <div className="vw-card p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3 mb-2">
        <h3 className="font-bold text-[15px] text-slate-800">Progressive lenses · different power charge</h3>
        {money && p.groups.length > 0 && <span className="text-[13px] text-slate-600">Total additional charges <b className="text-slate-900">{inr(p.total)}</b></span>}
      </div>
      {p.groups.length > 0 && (
        <div className="overflow-x-auto -mx-1">
          <table className="w-full min-w-[560px] text-[13px]">
            <thead><tr className="text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-100"><th className="text-left py-2 px-1">Group</th><th className={th}>Progressive pieces</th><th className={th}>Matching pairs</th><th className={th}>Different-power pairs</th><th className={th}>No pair</th>{money && <><th className={th}>Charge each</th><th className={th}>Amount</th></>}</tr></thead>
            <tbody>{p.groups.map((g) => (
              <tr key={g.key} className="border-b border-slate-50"><td className="py-2 px-1 font-semibold text-slate-800">{g.name}</td><td className="text-right px-1">{g.total}</td><td className="text-right px-1">{g.match}</td><td className="text-right px-1 font-semibold">{g.diff}</td><td className="text-right px-1">{[["R", g.left_r], ["L", g.left_l]].filter(([, n]) => n).map(([e, n]) => `${n} ${e} lens${n === 1 ? "" : "es"} with no pair`).join(", ") || "—"}</td>{money && <><td className="text-right px-1">{inr(g.charge)}</td><td className="text-right px-1 font-semibold">{inr(g.amount)}</td></>}</tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <ul className="text-[12px] text-slate-500 mt-2 space-y-0.5">
        {p.groups.length > 0 && <li>Right and left of the same lens with the same power and addition make a matching pair: no charge. {p.billed ? "The charge is its own line on the bill and the Proforma, with the GST of the lenses. A lens with no pair pays the single-lens premium instead, inside its price." : "This order was placed before the charge was billed: it is only shown here."}</li>}
        {p.no_group > 0 && <li className="text-amber-700">{p.no_group} progressive lens{p.no_group === 1 ? " is" : "es are"} of a product with no group (Price List Management › Different power charge), so it has no different power charge.</li>}
        {p.no_side > 0 && <li>{p.no_side} single lens{p.no_side === 1 ? " has" : "es have"} no right or left marked, so not counted.</li>}
      </ul>
    </div>
  );
}

