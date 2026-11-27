import { useEffect, useState } from "react";
import { Link, useParams } from "@tanstack/react-router";
import { ArrowLeft, AlertTriangle, Clock, Check, Loader2, Printer, X } from "lucide-react";
import { orderApi } from "@/services/orderApi";
import { notify } from "@/lib/notify";
import { lensTypeLabel } from "@/lib/terms";
import { signedPower } from "@/lib/power";
import { CancelOrderModal, DiscountModal } from "@/components/orders/OrderModals";
import { RxLabControl } from "./OrderDetails";
import "@/styles/veriwide.css";

// The order page (manual 17.1): the five steps, who placed it, how and when; why staff must look
// and until when the shop can change it; the lines with Stock now; the customer and its credit;
// delivery; history; and Confirm / Cancel / Give a discount.
const STEPS = ["Received", "Confirmed", "Picked", "Packed", "Delivered (handed to courier)"];
const STATUS_PILL = {
  PLACED: ["Waiting for staff", "bg-amber-50 text-amber-800 border-amber-200"], RECEIVED: ["Waiting for staff", "bg-amber-50 text-amber-800 border-amber-200"],
  AWAITING_STOCK: ["Waiting for staff", "bg-amber-50 text-amber-800 border-amber-200"], AVAILABILITY_CHECKED: ["Waiting for staff", "bg-amber-50 text-amber-800 border-amber-200"],
  CONFIRMED: ["Confirmed", "bg-blue-50 text-blue-700 border-blue-200"], PICKING: ["Picked", "bg-blue-50 text-blue-700 border-blue-200"], PACKING: ["Packed", "bg-purple-50 text-purple-700 border-purple-200"],
  DISPATCHED: ["Handed to courier", "bg-emerald-50 text-emerald-700 border-emerald-200"], DELIVERED: ["Handed to courier", "bg-emerald-50 text-emerald-700 border-emerald-200"], CANCELLED: ["Cancelled", "bg-rose-50 text-rose-700 border-rose-200"],
};
const ACTION = {
  received: "Received", confirmed: "Confirmed", picked: "Picked", packed: "Packed", handed_to_courier: "Handed to courier", cancelled: "Cancelled",
  line_removed: "Line removed", line_reduced: "Line reduced", short_at_pick: "Short at pick", discount: "Discount given", discount_asked: "Discount asked of Accounts",
  discount_approved: "Discount approved", discount_declined: "Discount declined", changed_by_shop: "Changed by the shop", rx_sent: "RX sent to the lab", rx_received: "RX received from the lab", rx_repackaged: "RX repackaged",
};
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const when = (v) => { const d = new Date(Number(v) || v); return Number.isNaN(d.getTime()) ? "" : `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}, ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const hm = (v) => { const d = new Date(Number(v) || v); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const money = (n) => `₹${(Math.round((Number(n) || 0) * 100) / 100).toLocaleString("en-IN")}`;
const pw = (it) => `${signedPower(it.sph)}${it.cyl ? ` / ${signedPower(it.cyl)}${it.axis ? ` × ${it.axis}°` : ""}` : " / 0.00"}${it.add ? ` · ADD ${signedPower(it.add)}` : ""}`;
const btn = "h-10 px-4 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60";
const Card = ({ title, right, children }) => (
  <div className="vw-card p-4 sm:p-5">
    {(title || right) && <div className="flex items-center justify-between gap-3 mb-3"><h3 className="font-bold text-[15px] text-slate-800">{title}</h3>{right}</div>}
    {children}
  </div>
);
const KV = ({ rows }) => (
  <dl className="text-[13px] space-y-1.5">{rows.map(([k, v]) => <div key={k} className="grid grid-cols-[110px_1fr] gap-2"><dt className="text-slate-500">{k}</dt><dd className="text-slate-800 min-w-0 break-words">{v ?? "—"}</dd></div>)}</dl>
);

export function OrderPage() {
  const { id } = useParams({ strict: false });
  const [o, setO] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [discounting, setDiscounting] = useState(false);

  const load = () => orderApi.getOrderPage(id).then((r) => { setO(r.data); setErr(""); }).catch((e) => setErr(e.message || "Could not load the order."));
  useEffect(() => { load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (fn, okMsg) => {
    setBusy(true);
    try { const r = await fn(); notify.success(r?.message || okMsg); await load(); }
    catch (e) { notify.error(e.message || "Could not do that."); }
    finally { setBusy(false); }
  };

  if (err) return <div className="vw-card p-6 text-rose-600 mt-4">{err}</div>;
  if (!o) return <div className="py-16 text-center text-slate-400"><Loader2 className="inline animate-spin mr-2" size={16} />Loading the order…</div>;

  const cur = o.status === "CANCELLED" ? -1 : (o.step || 1) - 1;
  const pill = STATUS_PILL[o.status] || [o.status, "bg-slate-50 text-slate-600 border-slate-200"];
  const waiting = ["PLACED", "RECEIVED", "AWAITING_STOCK", "AVAILABILITY_CHECKED"].includes(o.status);
  const creditBlock = o.credit_approval?.status === "PENDING" ? "Over the credit limit: waiting for Accounts to approve (Customers › Approvals)" : o.credit_approval?.status === "DECLINED" ? "Accounts declined the over-limit amount: take a payment or cancel" : o.customer_card.status === "Hold" ? "Account on Hold" : null;
  const dr = o.discount_request;
  const rxOrder = { dbId: o._id, status: o.status };

  return (
    <div className="pb-24">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mt-2 mb-4">
        <div className="flex items-start gap-3 min-w-0">
          <Link to="/orders" className="p-2 bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-600 shrink-0" aria-label="Back to orders"><ArrowLeft size={18} /></Link>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 font-mono">{o.order_number}</h1>
              <span className={`text-[12px] font-semibold px-2.5 py-0.5 rounded-full border ${pill[1]}`}>{pill[0]}</span>
            </div>
            <p className="text-[13px] text-slate-500 mt-1">
              {o.customer_card.name}{o.customer_card.city ? `, ${o.customer_card.city}` : ""} · {o.order_type === "parcel" ? "Parcel" : "Stock"} order ·{" "}
              <span className="inline-flex px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-100 text-[11px] font-semibold">{o.channel_label}</span>{" "}
              placed by {o.placed_by_name || "—"} · {when(o.createdAt)}
            </p>
          </div>
        </div>
        <button type="button" onClick={() => window.print()} className={`${btn} inline-flex items-center gap-1.5 self-start`}><Printer size={15} /> Print</button>
      </div>

      <div className="flex flex-col gap-4">
        {o.status !== "CANCELLED" ? (
          <div className="vw-card p-4 overflow-x-auto">
            <ol className="flex items-start justify-between min-w-[560px]">
              {STEPS.map((s, i) => (
                <li key={s} className="flex-1 flex flex-col items-center text-center relative">
                  {i > 0 && <span className={`absolute top-3 right-1/2 w-full h-0.5 ${i <= cur ? "bg-blue-500" : "bg-slate-200"}`} />}
                  <span className={`relative z-10 w-6 h-6 rounded-full border-2 flex items-center justify-center ${i < cur ? "bg-blue-600 border-blue-600 text-white" : i === cur ? "bg-white border-blue-600" : "bg-white border-slate-200"}`}>{i < cur && <Check size={12} />}</span>
                  <span className={`mt-1.5 text-[12px] ${i === cur ? "font-semibold text-slate-900" : "text-slate-500"}`}>{s}</span>
                </li>
              ))}
            </ol>
          </div>
        ) : (
          <div className="rounded-xl p-3.5 bg-rose-50 border border-rose-200 text-[13px] text-rose-800 flex gap-2"><X size={16} className="shrink-0 mt-0.5" />Cancelled {o.cancelled_at ? when(o.cancelled_at) : ""}{o.cancel_reason ? `: ${o.cancel_reason}${o.cancel_note ? ` (${o.cancel_note})` : ""}` : ""}. The shop sees “{o.cancel_label}”.</div>
        )}

        {waiting && o.reasons.length > 0 && (
          <div className="rounded-xl p-3.5 bg-amber-50 border border-amber-200 text-[13px] text-amber-900 flex gap-2">
            <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-600" />
            <div><b>Why staff must look at this order</b><ul className="list-disc pl-5 mt-1 space-y-0.5">{o.reasons.map((r) => <li key={r}>{r}</li>)}</ul></div>
          </div>
        )}
        {o.can_change && (
          <div className="rounded-xl p-3.5 bg-sky-50 border border-sky-100 text-[13px] text-sky-900 flex gap-2"><Clock size={16} className="shrink-0 mt-0.5" />The shop can still change or cancel this order in the app until <b>{hm(o.change_until)}</b>. After that, changes go through Vishal.</div>
        )}
        {dr?.status === "PENDING" && (
          <div className="rounded-xl p-3.5 bg-purple-50 border border-purple-200 text-[13px] text-purple-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span>Discount asked by <b>{dr.requested_by?.name || "staff"}</b>: {money(dr.value_before)} → <b>{money(dr.value_after)}</b> ({dr.reason}). Below the next grade on {dr.over_limit_lines} line{dr.over_limit_lines === 1 ? "" : "s"}: Accounts decide.</span>
            {o.can.discount_any && (
              <span className="flex gap-2 shrink-0">
                <button disabled={busy} className="h-8 px-3 rounded-lg bg-emerald-600 text-white text-[12px] font-semibold" onClick={() => run(() => orderApi.decideDiscount(o._id, "APPROVE"), "Approved")}>Approve</button>
                <button disabled={busy} className="h-8 px-3 rounded-lg border border-rose-200 bg-white text-rose-600 text-[12px] font-semibold" onClick={() => { const n = window.prompt("Why is it declined?"); if (n && n.trim()) run(() => orderApi.decideDiscount(o._id, "DECLINE", n.trim()), "Declined"); }}>Decline</button>
              </span>
            )}
          </div>
        )}
        {o.customer_card.status && o.customer_card.status !== "Credit" && (
          <div className="rounded-xl p-3 bg-slate-50 border border-slate-200 text-[13px] text-slate-700">Shop status: <b>{o.customer_card.status}</b></div>
        )}

        <Card title="Lines" right={<span className="text-[12px] text-slate-500">{o.pairs} pairs · {money(o.value.before_gst)} before GST{o.value.line_discount + o.value.order_discount > 0 ? ` (after ${money(o.value.line_discount + o.value.order_discount)} discount)` : ""}</span>}>
          <div className="overflow-x-auto -mx-1">
            <table className="w-full min-w-[720px] text-[13px]">
              <thead><tr className="text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-100">
                <th className="text-left py-2 px-1">Lens and range</th><th className="text-left py-2 px-1">Power</th><th className="text-right py-2 px-1">Qty</th><th className="text-right py-2 px-1">Price / pair</th><th className="text-left py-2 px-2">Stock now</th><th />
              </tr></thead>
              <tbody>
                {o.items.map((it) => {
                  const short = it.stock_now?.short > 0;
                  return (
                    <tr key={it._id} className="border-b border-slate-50 align-top">
                      <td className="py-2.5 px-1">
                        <b className="text-slate-800">{it.product_name_text}</b>
                        <div className="text-[11px] text-slate-500">{it.product_id?.product_code}{it.product_id?.range_label ? ` · ${it.product_id.range_label}` : ""} · {lensTypeLabel(it.product_id?.lens_type)}</div>
                        {it.is_rx && <RxLabControl order={rxOrder} item={{ rawItemId: it._id, labStatus: it.lab_status, labExpected: it.lab_expected_at, eye: it.eye }} onDone={load} />}
                      </td>
                      <td className="py-2.5 px-1 font-mono">{pw(it)}{it.eye && <div className="text-[11px] text-slate-500 font-sans">{it.eye === "R" ? "Right eye" : "Left eye"}</div>}</td>
                      <td className="py-2.5 px-1 text-right">{it.unit_quantity}<div className="text-[11px] text-slate-500">{it.unit === "pair" ? "pairs" : "pcs"}</div></td>
                      <td className="py-2.5 px-1 text-right">{it.normal_pair_price > it.pair_price && <del className="text-[11px] text-slate-400 block">{money(it.normal_pair_price)}</del>}{money(it.pair_price)}</td>
                      <td className="py-2.5 px-2"><span className={`inline-flex text-[11px] font-semibold px-2 py-0.5 rounded-full border ${it.is_rx ? "bg-purple-50 text-purple-700 border-purple-200" : short ? "bg-rose-50 text-rose-700 border-rose-200" : "bg-emerald-50 text-emerald-700 border-emerald-200"}`}>{it.stock_now?.label}</span></td>
                      <td className="py-2.5 px-1 text-right whitespace-nowrap">
                        {o.can.remove_line && !it.is_rx && short && (
                          <button disabled={busy} className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50"
                            onClick={() => run(() => orderApi.reduceLine(o._id, it._id, it.stock_now.available || 0), "Line updated")}>{it.stock_now.available ? `Send ${it.stock_now.available} pcs` : "Remove line"}</button>
                        )}
                        {o.can.remove_line && !it.is_rx && !short && (
                          <button disabled={busy} className="h-8 px-2.5 text-[12px] font-semibold text-rose-600 hover:underline" onClick={() => { if (window.confirm("Remove this line? The shop is told it is not available.")) run(() => orderApi.reduceLine(o._id, it._id, 0), "Line removed"); }}>Remove line</button>
                        )}
                        {o.can.short_at_pick && !it.is_rx && (
                          <button disabled={busy} className="h-8 px-2.5 rounded-lg border border-amber-200 bg-white text-[12px] font-semibold text-amber-700 hover:bg-amber-50"
                            onClick={() => { const v = window.prompt(`How many pieces are short on the rack? (ordered ${it.requested_quantity} pcs)`); const n = Math.floor(Number(v)); if (n > 0) run(() => orderApi.shortAtPick(o._id, it._id, n), "Marked short"); }}>Short at pick</button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {o.cancelled_lines?.length > 0 && (
            <div className="mt-3 pt-3 border-t border-slate-100">
              <div className="text-[12px] font-semibold text-slate-600 mb-1">Cancelled lines</div>
              <ul className="text-[12px] text-slate-600 space-y-0.5">{o.cancelled_lines.map((l, i) => <li key={i}><span className="font-mono">{signedPower(l.sph)}{l.cyl ? ` / ${signedPower(l.cyl)}` : ""}</span> · {l.quantity} pcs · <span className="text-rose-600 font-semibold">{l.reason}</span></li>)}</ul>
            </div>
          )}
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card title="Customer">
            <KV rows={[
              ["Shop", <Link key="s" to={`/customer/${o.customer_card._id}`} className="text-blue-600 hover:underline">{o.customer_card.name}</Link>],
              ["Status", <span key="st" className={`inline-flex text-[11px] font-semibold px-2 py-0.5 rounded-full border ${o.customer_card.status === "Credit" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-amber-50 text-amber-800 border-amber-200"}`}>{o.customer_card.status}</span>],
              ["Credit", <span key="c">{money(o.customer_card.used)} of {money(o.customer_card.credit_limit)} used · <b>{money(o.customer_card.free)}</b> free<div className="text-[11px] text-slate-500">{money(o.customer_card.billed)} billed + {money(o.customer_card.open_orders)} in open orders</div></span>],
              ["Courier", o.customer_card.courier || "—"],
            ]} />
          </Card>
          <Card title="Delivery">
            <KV rows={[
              ["Boxes", o.cartons_count ? `${o.cartons_count}` : "—"],
              ["Courier", o.delivery_partner || "—"],
              ["Tracking", o.tracking_number || "—"],
              ["Receipt photo", o.receipt_image_url ? <a key="r" href={o.receipt_image_url} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline">View</a> : "—"],
            ]} />
          </Card>
        </div>

        <Card title="History">
          <ul className="space-y-2.5">
            {o.history.map((h, i) => (
              <li key={i} className="flex gap-2.5 text-[13px]">
                <span className="w-2 h-2 rounded-full bg-blue-500 mt-1.5 shrink-0" />
                <div><b className="text-slate-800">{ACTION[h.action] || h.action}</b>{h.note ? <span className="text-slate-600"> · {h.note}</span> : null}<div className="text-[11px] text-slate-500">{[h.by, when(h.at)].filter(Boolean).join(" · ")}</div></div>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {(o.can.confirm || o.can.cancel || o.can.discount) && (
        <div className="fixed bottom-0 right-0 left-0 lg:left-auto lg:w-[calc(100%-260px)] bg-white/95 backdrop-blur border-t border-slate-200 px-4 py-3 flex flex-wrap justify-end gap-2 z-30 print:hidden">
          {o.can.confirm && (
            <button disabled={busy || !!creditBlock} title={creditBlock || "Reserve the stock and send it to the warehouse"} onClick={() => run(() => orderApi.confirmOrder(o._id), "Order confirmed")} className="vw-btn-primary h-10 px-4 text-[13px] font-semibold rounded-lg inline-flex items-center gap-1.5 disabled:opacity-50">
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={15} />} Confirm order
            </button>
          )}
          {o.can.cancel && <button disabled={busy} onClick={() => setCancelling(true)} className="h-10 px-4 rounded-lg border border-rose-200 bg-rose-50 text-[13px] font-semibold text-rose-700 hover:bg-rose-100">Cancel order</button>}
          {o.can.discount && <button disabled={busy || dr?.status === "PENDING"} title={dr?.status === "PENDING" ? "A discount already waits for Accounts" : ""} onClick={() => setDiscounting(true)} className={btn}>Give a discount</button>}
        </div>
      )}

      {cancelling && <CancelOrderModal order={o} onClose={() => setCancelling(false)} onDone={load} />}
      {discounting && <DiscountModal order={o} canAny={o.can.discount_any} onClose={() => setDiscounting(false)} onDone={load} />}
    </div>
  );
}
