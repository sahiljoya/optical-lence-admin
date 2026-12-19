import { useEffect, useState } from "react";
import { Link, useParams } from "@tanstack/react-router";
import {
  ArrowLeft,
  AlertTriangle,
  Clock,
  Check,
  Loader2,
  Printer,
  X,
  FileText,
  Info,
} from "lucide-react";
import { orderApi } from "@/services/orderApi";
import { customerService } from "@/services/customerService";
import { downloadFileAuth } from "@/config/apiClient";
import { useConfirm } from "@/hooks/useConfirm";
import { hasPermission } from "@/lib/permissions";
import { notify } from "@/lib/notify";
import { lensTypeLabel } from "@/lib/terms";
import { signedPower } from "@/lib/power";
import { CancelOrderModal } from "@/components/orders/OrderModals";
import { ChangePriceModal, PriceConfirmationCard, SpecialStar } from "@/components/orders/PriceConfirmation";
import { CartonCard, DisputedNote, DisputeModal, ProgressiveCard } from "@/components/orders/OrderExtras";
import { RxLabControl } from "./OrderDetails";
import { printOrder } from "./printOrder";
import "@/styles/veriwide.css";

// The order (manual 17.1): the five steps, who placed it, how and when; why staff must look and
// until when the shop can change it; the lines with Stock now (Pick from once confirmed); the
// customer and its credit; delivery; history; activity log; and Confirm / Approve over-limit /
// Cancel / Change a price / Invoice; a Stock order has its Price confirmation card (17.6). Opens as a drawer over the Orders list (simulator design,
// decision 30 Nov 2026) and as its own page at /orders/:id (links from notifications and search).
// Manual 16 (1.34): Received (Waiting for Sales) → Accepted → Picking → Packed → Dispatched.
const STEPS = ["Received", "Accepted", "Picking", "Packed", "Dispatched (handed to courier)"];
const STATUS_PILL = {
  PLACED: ["Waiting for Sales", "bg-amber-50 text-amber-800 border-amber-200"],
  RECEIVED: ["Waiting for Sales", "bg-amber-50 text-amber-800 border-amber-200"],
  AWAITING_STOCK: ["Waiting for Sales", "bg-amber-50 text-amber-800 border-amber-200"],
  AVAILABILITY_CHECKED: ["Waiting for Sales", "bg-amber-50 text-amber-800 border-amber-200"],
  CONFIRMED: ["Accepted", "bg-blue-50 text-blue-700 border-blue-200"],
  PICKING: ["Picking", "bg-blue-50 text-blue-700 border-blue-200"],
  PACKING: ["Packed", "bg-purple-50 text-purple-700 border-purple-200"],
  DISPATCHED: ["Dispatched", "bg-emerald-50 text-emerald-700 border-emerald-200"],
  DELIVERED: ["Dispatched", "bg-emerald-50 text-emerald-700 border-emerald-200"],
  CANCELLED: ["Cancelled", "bg-rose-50 text-rose-700 border-rose-200"],
};
const ACTION = {
  received: "Received",
  confirmed: "Confirmed",
  picked: "Picked",
  packed: "Packed",
  handed_to_courier: "Handed to courier",
  cancelled: "Cancelled",
  line_removed: "Line removed",
  line_reduced: "Line reduced",
  short_at_pick: "Short at pick",
  proforma_sent: "Proforma Invoice sent to the shop",
  proforma_change_asked: "Shop asked to change the prices",
  prices_confirmed: "Prices confirmed by the shop",
  price_skipped: "Price confirmation skipped",
  checkout: "Checkout",
  quantity_accepted: "Unusual quantity accepted",
  price_changed: "Price changed",
  disputed: "Moved to Disputed",
  dispute_out: "Moved out of Disputed",
  carton_charge_removed: "Carton charge removed from the bill",
  discount: "Discount given",
  discount_asked: "Discount asked of Accounts",
  discount_approved: "Discount approved",
  discount_declined: "Discount declined",
  changed_by_shop: "Changed by the shop",
  rx_sent: "RX sent to the lab",
  rx_received: "RX received from the lab",
  rx_repackaged: "RX repackaged",
};
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const when = (v) => {
  const d = new Date(Number(v) || v);
  return Number.isNaN(d.getTime())
    ? ""
    : `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}, ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};
const hm = (v) => {
  const d = new Date(Number(v) || v);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};
const ago = (v) => {
  const m = Math.floor((Date.now() - new Date(Number(v) || v).getTime()) / 60000);
  return m < 1
    ? "just now"
    : m < 60
      ? `${m} min ago`
      : m < 1440
        ? `${Math.floor(m / 60)} h ago`
        : `on ${when(v)}`;
};
const money = (n) => `₹${(Math.round((Number(n) || 0) * 100) / 100).toLocaleString("en-IN")}`;
const pw = (it) =>
  `${signedPower(it.sph)}${it.cyl ? ` / ${signedPower(it.cyl)}${it.axis ? ` × ${it.axis}°` : ""}` : " / 0.00"}${it.add ? ` · ADD ${signedPower(it.add)}` : ""}`;
const btn =
  "h-10 px-4 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60";
const Card = ({ title, right, children }) => (
  <div className="vw-card p-4 sm:p-5">
    {(title || right) && (
      <div className="flex items-center justify-between gap-3 mb-3">
        <h3 className="font-bold text-[15px] text-slate-800">{title}</h3>
        {right}
      </div>
    )}
    {children}
  </div>
);
const KV = ({ rows }) => (
  <dl className="text-[13px] space-y-1.5">
    {rows.map(([k, v]) => (
      <div key={k} className="grid grid-cols-[110px_1fr] gap-2">
        <dt className="text-slate-500">{k}</dt>
        <dd className="text-slate-800 min-w-0 break-words">{v ?? "—"}</dd>
      </div>
    ))}
  </dl>
);

const STATUS_TONE = {
  Credit: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Cash: "bg-sky-50 text-sky-700 border-sky-200",
  Review: "bg-indigo-50 text-indigo-700 border-indigo-200",
  Short: "bg-amber-50 text-amber-800 border-amber-200",
  Hold: "bg-rose-50 text-rose-700 border-rose-200",
};
const qtyText = (it) => {
  const n = Number(it.requested_quantity) || 0;
  if (it.eye === "R" || it.eye === "L")
    return [n, `${it.eye === "R" ? "right" : "left"} lens${n === 1 ? "" : "es"}`];
  const p = n / 2;
  return [p, `pair${p === 1 ? "" : "s"}`];
};

// The route /orders/:id — the same view as a full page.
export function OrderPage() {
  const { id } = useParams({ strict: false });
  return <OrderView id={id} />;
}

/** The order. `drawer`: shown over the Orders list (close with X); `onChanged`: reload the list. */
export function OrderView({ id, drawer = false, onClose, onChanged }) {
  const [o, setO] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [pricing, setPricing] = useState(false);
  const [disputing, setDisputing] = useState(false);
  const { confirm, confirmDialog } = useConfirm();

  const load = () =>
    orderApi
      .getOrderPage(id)
      .then((r) => {
        setO(r.data);
        setErr("");
      })
      .catch((e) => setErr(e.message || "Could not load the order."));
  useEffect(() => {
    setO(null);
    load();
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  const changed = async () => {
    await load();
    onChanged?.();
  };
  const run = async (fn, okMsg) => {
    setBusy(true);
    try {
      const r = await fn();
      notify.success(r?.message || okMsg);
      await changed();
    } catch (e) {
      notify.error(e.message || "Could not do that.");
    } finally {
      setBusy(false);
    }
  };

  const shell = (body, footer) =>
    drawer ? (
      <div className="flex flex-col h-full min-h-0">
        {body}
        {footer}
      </div>
    ) : (
      <div className="pb-24">
        {body}
        {footer}
      </div>
    );

  if (err)
    return shell(
      <div className="vw-card p-6 text-rose-600 m-4">
        {err}
        {drawer && (
          <button type="button" onClick={onClose} className={`${btn} ml-3`}>
            Close
          </button>
        )}
      </div>,
    );
  if (!o)
    return shell(
      <div className="py-16 text-center text-slate-400">
        <Loader2 className="inline animate-spin mr-2" size={16} />
        Loading the order…
      </div>,
    );

  const cur = o.status === "CANCELLED" ? -1 : (o.step || 1) - 1;
  const pill = STATUS_PILL[o.status] || [o.status, "bg-slate-50 text-slate-600 border-slate-200"];
  const waiting = ["PLACED", "RECEIVED", "AWAITING_STOCK", "AVAILABILITY_CHECKED"].includes(
    o.status,
  );
  const creditBlock =
    o.credit_approval?.status === "PENDING"
      ? "Waiting for Accounts to approve the over-limit amount"
      : o.credit_approval?.status === "DECLINED"
        ? "Accounts declined the over-limit amount: take a payment or cancel"
        : o.customer_card.status === "Hold"
          ? "Account on Hold"
          : null;
  // Stock order (manual 17.6): accepted only after the shop confirms the prices, or Sales skips it.
  const priceBlock = waiting && o.price_card && !["confirmed", "skipped"].includes(o.price_card.state)
    ? "Stock order: the shop confirms the prices first, or skip price confirmation"
    : null;
  const dr = o.discount_request;
  const rxOrder = { dbId: o._id, status: o.status };
  const seesMoney = hasPermission("VIEW_PRICES");
  const confirmed = !waiting && o.status !== "CANCELLED";
  const shortLines = waiting ? o.items.filter((it) => !it.is_rx && it.stock_now?.short > 0) : [];

  // Decision 3B (30 Nov): short lines are cancelled at confirmation (section 16); say which first.
  const doConfirm = async () => {
    // Manual 18.6: an order on Auto Hold (unusual quantity) is accepted by a person, with its quantity.
    if (o.qty_check?.level === "Critical" && !o.qty_check.approved_at) {
      const okQty = await confirm(
        `This order is on Auto Hold for an unusual quantity${o.qty_check.reason ? ` (reason: ${o.qty_check.reason})` : ""}. Accepting the order accepts the quantity, with your name on it.`,
        { title: "Accept the unusual quantity?", acceptLabel: "Accept the quantity" },
      );
      if (!okQty) return;
    }
    if (shortLines.length) {
      const ok = await confirm(
        <div className="text-left">
          <p>
            These lines are short. Confirming sends what is in stock and cancels the rest (the shop
            is told):
          </p>
          <ul className="list-disc pl-5 mt-2 space-y-0.5">
            {shortLines.map((it) => (
              <li key={it._id}>
                <b>{it.product_name_text}</b> <span className="font-mono">{pw(it)}</span>:{" "}
                {it.stock_now.available
                  ? `${it.stock_now.available} of ${it.requested_quantity} pcs go, ${it.stock_now.short} cancelled`
                  : `all ${it.requested_quantity} pcs cancelled`}
              </li>
            ))}
          </ul>
        </div>,
        { title: "Confirm with short lines?", acceptLabel: "Confirm order" },
      );
      if (!ok) return;
    }
    run(() => orderApi.confirmOrder(o._id), "Order confirmed");
  };
  const approveOver = () =>
    run(() => customerService.decideOverLimit(o._id, "APPROVE", ""), "Over-limit approved");
  const invoicePdf = async () => {
    try {
      await downloadFileAuth(o.invoice.pdf, `Invoice-${o.invoice.number}.pdf`);
    } catch (e) {
      notify.error(e.message || "Could not download the invoice.");
    }
  };

  const header = (
    <div
      className={
        drawer
          ? "flex items-start gap-3 px-5 pt-4 pb-3 border-b border-slate-200 bg-white"
          : "flex flex-col sm:flex-row sm:items-start justify-between gap-3 mt-2 mb-4"
      }
    >
      <div className="flex items-start gap-3 min-w-0 flex-1">
        {!drawer && (
          <Link
            to="/orders"
            className="p-2 bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-600 shrink-0"
            aria-label="Back to orders"
          >
            <ArrowLeft size={18} />
          </Link>
        )}
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1
              className={`${drawer ? "text-lg sm:text-xl" : "text-xl sm:text-2xl"} font-bold text-slate-900`}
            >
              {o.order_number}
            </h1>
            {o.customer_card.company_code && (
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200" title={`Company code of ${o.customer_card.business}`}>
                {o.customer_card.company_code}
              </span>
            )}
            <span
              className={`text-[12px] font-semibold px-2.5 py-0.5 rounded-full border ${pill[1]}`}
            >
              ● {pill[0]}
            </span>
            {o.disputed && <span className="text-[12px] font-semibold px-2.5 py-0.5 rounded-full border bg-rose-50 text-rose-700 border-rose-200">● Disputed</span>}
          </div>
          <p className="text-[13px] text-slate-500 mt-1">
            {o.customer_card.name}
            {o.customer_card.city ? `, ${o.customer_card.city}` : ""} ·{" "}
            {o.order_type === "parcel" ? "Parcel" : "Stock"} order ·{" "}
            <span className="inline-flex px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-100 text-[11px] font-semibold">
              {o.channel_label}
            </span>{" "}
            placed by {o.placed_by_name || "—"} · {when(o.createdAt)}
          </p>
        </div>
      </div>
      {/* Manual 17.8: every order can be printed, whatever its stage. */}
      <button
        type="button"
        onClick={() => printOrder(o, { seesMoney, stage: pill[0] })}
        className={`${btn} inline-flex items-center gap-1.5 self-start shrink-0`}
        title="Print the order itself (not an invoice)"
      >
        <Printer size={15} /> Print order
      </button>
      {drawer && (
        <button
          type="button"
          onClick={onClose}
          className="p-2 rounded-lg hover:bg-slate-100 text-slate-500 shrink-0"
          aria-label="Close"
        >
          <X size={18} />
        </button>
      )}
    </div>
  );

  const body = (
    <div
      className={
        drawer
          ? "flex-1 min-h-0 overflow-y-auto px-5 py-4 flex flex-col gap-3.5 bg-slate-50/60"
          : "flex flex-col gap-4"
      }
    >
      {o.order_note && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-[13px] text-blue-900">
          <b className="block mb-0.5">Note for this order</b>
          <div className="whitespace-pre-wrap">{o.order_note}</div>
        </div>
      )}
      <DisputedNote order={o} onDone={changed} />
      {o.can?.am_note && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-[13px] text-blue-800">
          {o.status === "PACKING" ? "This order is packed." : "This order has gone out."} Account managers do not change orders: for a
          change, contact the Owner or the Sales Reviewer.
        </div>
      )}
      {o.status !== "CANCELLED" ? (
        <div className="vw-card p-4 ">
          <ol className="flex items-start justify-between min-w-[520px]">
            {STEPS.map((s, i) => (
              <li key={s} className="flex-1 flex flex-col items-center text-center relative">
                {i > 0 && (
                  <span
                    className={`absolute top-3 right-1/2 w-full h-0.5 ${i <= cur ? "bg-blue-500" : "bg-slate-200"}`}
                  />
                )}
                <span
                  className={`relative z-10 w-6 h-6 rounded-full border-2 flex items-center justify-center ${i < cur ? "bg-blue-600 border-blue-600 text-white" : i === cur ? "bg-white border-blue-600 ring-4 ring-blue-100" : "bg-white border-slate-200"}`}
                >
                  {i < cur && <Check size={12} />}
                </span>
                <span
                  className={`mt-1.5 text-[12px] ${i === cur ? "font-semibold text-slate-900" : "text-slate-500"}`}
                >
                  {s}
                </span>
              </li>
            ))}
          </ol>
        </div>
      ) : (
        // Simulator: "Cancelled 5 min ago by X. note" (grey note).
        <div className="rounded-xl p-3.5 bg-slate-100 text-[13px] text-slate-700 flex gap-2">
          <X size={16} className="shrink-0 mt-0.5 text-slate-500" />
          <span>
            Cancelled {o.cancelled_at ? ago(o.cancelled_at) : ""}
            {o.cancelled_by_name ? ` by ${o.cancelled_by_name}` : ""}
            {o.cancel_reason
              ? `. ${o.cancel_reason}${o.cancel_note ? ` (${o.cancel_note})` : ""}`
              : ""}
            . The shop sees “{o.cancel_label}”.
          </span>
        </div>
      )}

      {waiting && o.reasons.length > 0 && (
        <div className="rounded-xl p-3.5 bg-amber-50 border border-amber-200 text-[13px] text-amber-900 flex gap-2">
          <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-600" />
          <div>
            <b>Why staff must look at this order</b>
            <ul className="list-disc pl-5 mt-1 space-y-0.5">
              {o.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
            {o.over_limit && (
              <div className="text-[12px] mt-1.5">
                An over-limit request
                {o.over_limit.over_by ? ` (${money(o.over_limit.over_by)} over)` : ""} is with{" "}
                {o.over_limit.accounts.length ? o.over_limit.accounts.join(", ") : "Accounts"}{" "}
                (Accounts). Account managers cannot approve it themselves.
              </div>
            )}
          </div>
        </div>
      )}
      {o.can_change && (
        <div className="rounded-xl p-3.5 bg-sky-50 border border-sky-100 text-[13px] text-sky-900 flex gap-2">
          <Clock size={16} className="shrink-0 mt-0.5" />
          <span>
            The shop can still change or cancel this order in the app until{" "}
            <b>{hm(o.change_until)}</b>. After that, changes go through Vishal.
          </span>
        </div>
      )}
      {o.customer_card.status && o.customer_card.status !== "Credit" && (
        <div
          className={`rounded-xl p-3 text-[13px] flex gap-2 items-start ${o.customer_card.status === "Hold" ? "bg-rose-50 text-rose-900" : "bg-amber-50/70 text-slate-800"}`}
        >
          <Info size={16} className="shrink-0 mt-0.5 opacity-70" />
          <span>
            <span
              className={`inline-flex text-[11px] font-semibold px-2 py-0.5 rounded-full border mr-1.5 ${STATUS_TONE[o.customer_card.status] || ""}`}
            >
              {o.customer_card.status}
            </span>
            {o.status_rule}
          </span>
        </div>
      )}
      {dr?.status === "PENDING" && (
        <div className="rounded-xl p-3.5 bg-slate-100 text-[13px] text-slate-700">
          An old discount request by <b>{dr.requested_by?.name || "staff"}</b> was never decided
          {seesMoney && dr.value_after ? ` (${money(dr.value_before)} → ${money(dr.value_after)})` : ""}. It was not applied; discounts on
          an order are not given any more.
        </div>
      )}
      {o.special_advice ? (
        <div className="rounded-xl p-3.5 bg-amber-50 border border-amber-200 text-[13px] text-amber-900 flex gap-2">
          <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-600" />
          <span>
            <b>Recommendation for Sales:</b> {o.special_advice.lines} line{o.special_advice.lines === 1 ? " uses a special price" : "s use special prices"}, and{" "}
            {o.customer_card.name}&apos;s sales are going down
            {o.special_advice.current !== undefined ? `: ${money(o.special_advice.current)} in the last 90 days against ${money(o.special_advice.previous)} in the 90 days before` : ""}{" "}
            (<b>{o.special_advice.pct}%</b>). Review whether these special prices should stay. Nothing changes by itself.{" "}
            <Link to={`/customer/${o.customer_card._id}`} className="text-blue-700 underline">Open the customer</Link>
          </span>
        </div>
      ) : null}
      {/* Manual 18.6: the checkout window — where it goes, and an unusual parcel quantity (Auto Hold). */}
      {o.dispatch_to?.kind === "new" && (
        <div className="rounded-xl p-3.5 bg-sky-50 border border-sky-200 text-[13px] text-sky-900">
          <b>Dispatch to:</b> new address for this order · {o.dispatch_to.name}, {o.dispatch_to.text}
          {o.dispatch_to.phone ? ` · ${o.dispatch_to.phone}` : ""} · {o.delivery_partner || "courier not set"} · by {o.courier_mode || "Surface"}
        </div>
      )}
      {o.qty_check?.lines?.length > 0 && (
        <div
          className={`rounded-xl p-3.5 border text-[13px] ${
            o.qty_check.level === "Critical" && !o.qty_check.approved_at ? "bg-rose-50 border-rose-200 text-rose-900" : "bg-amber-50 border-amber-200 text-amber-900"
          }`}
        >
          <b>Unusual quantity:</b>{" "}
          {o.qty_check.lines.map((l) => `${l.name}${l.range ? " " + l.range : ""} ${l.pairs} pairs (usual ${l.usual}, most ${l.most}) · ${l.level}`).join("; ")}
          {o.qty_check.reason ? ` · reason: ${o.qty_check.reason}` : ""}
          {o.qty_check.approved_at
            ? ` · accepted by ${o.qty_check.approved_by_name} ${when(o.qty_check.approved_at)}`
            : o.qty_check.level === "Critical"
              ? " · on Auto Hold until a person accepts the order"
              : ""}
        </div>
      )}
      <PriceConfirmationCard order={o} busy={busy} blocked={creditBlock} shortLines={shortLines} onDone={changed} />

      <Card
        title="Lines"
        right={
          <span className="text-[12px] text-slate-500">
            {o.pairs} pairs
            {seesMoney && o.value
              ? ` · ${money(o.value.before_gst)} before GST${o.value.line_discount + o.value.order_discount > 0 ? ` (after ${money(o.value.line_discount + o.value.order_discount)} discount)` : ""}`
              : ""}
          </span>
        }
      >
        <div className="overflow-x-auto -mx-1">
          <table className="w-full min-w-[680px] text-[13px]">
            <thead>
              <tr className="text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-100">
                <th className="text-left py-2 px-1">Lens and range</th>
                <th className="text-left py-2 px-1">Power</th>
                <th className="text-right py-2 px-1">Qty</th>
                {seesMoney && <th className="text-right py-2 px-1">Price / pair</th>}
                <th className="text-left py-2 px-2">Stock now</th>
                <th className="text-left py-2 px-1">{confirmed ? "Pick from" : ""}</th>
              </tr>
            </thead>
            <tbody>
              {o.items.map((it) => {
                const short = it.stock_now?.short > 0;
                const [q, qLabel] = qtyText(it);
                const img = it.product_id?.brand_image;
                return (
                  <tr key={it._id} className="border-b border-slate-50 align-top">
                    <td className="py-2.5 px-1">
                      <div className="flex items-start gap-2.5">
                        {img ? (
                          <img
                            src={img}
                            alt=""
                            className="w-9 h-9 rounded-md object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <span className="w-9 h-9 rounded-md bg-slate-100 border border-slate-200 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <span className="text-slate-800">
                            {it.product_name_text}
                            {it.range_text ? ` · ${it.range_text}` : ""}
                          </span>
                          <div className="text-[11px] text-slate-500">
                            {[
                              it.product_id?.product_code,
                              lensTypeLabel(it.product_id?.lens_type, ""),
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </div>
                          {it.is_rx && (
                            <RxLabControl
                              order={rxOrder}
                              item={{
                                rawItemId: it._id,
                                labStatus: it.lab_status,
                                labExpected: it.lab_expected_at,
                                eye: it.eye,
                              }}
                              onDone={changed}
                            />
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-1 font-mono whitespace-nowrap">
                      {pw(it)}
                      {it.eye && (
                        <div className="text-[11px] text-slate-500 font-sans">
                          {it.eye === "R" ? "Right eye only" : "Left eye only"}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-1 text-right">
                      {q}
                      <div className="text-[11px] text-slate-500">{qLabel}</div>
                    </td>
                    {seesMoney && (
                      <td className="py-2.5 px-1 text-right">
                        {it.normal_pair_price > it.pair_price && (
                          <del className="text-[11px] text-slate-400 block">
                            {money(it.normal_pair_price)}
                          </del>
                        )}
                        {it.single_lens ? (
                          <>
                            {money(it.single_lens.rate)} <span className="text-[11px] text-slate-500">/ lens</span>
                            <div className="text-[11px] text-slate-500 whitespace-nowrap">½ pair {money(it.single_lens.half_price)} + premium {money(it.single_lens.lens_premium)}</div>
                          </>
                        ) : money(it.pair_price)}
                        {it.special && (
                          <div>
                            <SpecialStar special={it.special} price={it.pair_price} />
                          </div>
                        )}
                      </td>
                    )}
                    <td className="py-2.5 px-2">
                      <span
                        className={`inline-flex text-[11px] font-semibold px-2 py-0.5 rounded-full border ${it.is_rx ? "bg-purple-50 text-purple-700 border-purple-200" : short ? "bg-rose-50 text-rose-700 border-rose-200" : "bg-emerald-50 text-emerald-700 border-emerald-200"}`}
                      >
                        ● {it.stock_now?.label}
                      </span>
                    </td>
                    <td className="py-2.5 px-1 text-[12px] text-slate-600">
                      {/* Waiting: only a short line can be sent as available or removed (simulator). */}
                      {o.can.remove_line && !it.is_rx && short && (
                        <button
                          disabled={busy}
                          className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          onClick={() =>
                            run(
                              () => orderApi.reduceLine(o._id, it._id, it.stock_now.available || 0),
                              "Line updated",
                            )
                          }
                        >
                          {it.stock_now.available
                            ? `Send ${it.stock_now.available} pcs`
                            : "Remove line"}
                        </button>
                      )}
                      {confirmed && (it.is_rx ? "Lab" : it.pick_from || "—")}
                      {o.can.short_at_pick && !it.is_rx && (
                        <div className="mt-1">
                          <button
                            disabled={busy}
                            className="h-7 px-2 rounded-lg border border-amber-200 bg-white text-[11px] font-semibold text-amber-700 hover:bg-amber-50"
                            onClick={() => {
                              const v = window.prompt(
                                `How many pieces are short on the rack? (ordered ${it.requested_quantity} pcs)`,
                              );
                              const n = Math.floor(Number(v));
                              if (n > 0)
                                run(() => orderApi.shortAtPick(o._id, it._id, n), "Marked short");
                            }}
                          >
                            Short at pick
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
              {seesMoney && (o.different_power || []).map((c) => (
                <tr key={`${c.name}${c.group}`} className="border-b border-slate-50 align-top bg-slate-50/60">
                  <td className="py-2.5 px-1 text-slate-800">Different power charge<div className="text-[11px] text-slate-500">{c.name} · Group {c.group}</div></td>
                  <td className="py-2.5 px-1 text-[12px] text-slate-500">Right and left differ</td>
                  <td className="py-2.5 px-1 text-right">{c.pairs}<div className="text-[11px] text-slate-500">pair{c.pairs === 1 ? "" : "s"}</div></td>
                  <td className="py-2.5 px-1 text-right">{money(c.charge)}<div className="text-[11px] text-slate-500">= {money(c.amount)}</div></td>
                  <td /><td />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {o.cancelled_lines?.length > 0 && (
          <div className="mt-3 pt-3 border-t border-slate-100">
            <div className="text-[12px] font-semibold text-slate-600 mb-1">Cancelled lines</div>
            <ul className="text-[12px] text-slate-600 space-y-0.5">
              {o.cancelled_lines.map((l, i) => (
                <li key={i}>
                  <span className="font-mono">
                    {signedPower(l.sph)}
                    {l.cyl ? ` / ${signedPower(l.cyl)}` : ""}
                  </span>{" "}
                  · {l.quantity} pcs ·{" "}
                  <span className="text-rose-600 font-semibold">{l.reason}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      <ProgressiveCard order={o} />
      <CartonCard order={o} onDone={changed} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        <Card title="Customer">
          <KV
            rows={[
              [
                "Shop",
                <Link
                  key="s"
                  to={`/customer/${o.customer_card._id}`}
                  className="text-blue-600 hover:underline"
                >
                  {o.customer_card.name}
                </Link>,
              ],
              [
                "Status",
                <span
                  key="st"
                  className={`inline-flex text-[11px] font-semibold px-2 py-0.5 rounded-full border ${STATUS_TONE[o.customer_card.status] || "bg-slate-50 text-slate-600 border-slate-200"}`}
                >
                  ● {o.customer_card.status}
                </span>,
              ],
              ...(seesMoney
                ? [
                    [
                      "Credit",
                      <span key="c">
                        {money(o.customer_card.used)} of {money(o.customer_card.credit_limit)} used
                        · <b>{money(o.customer_card.free)}</b> free
                        <div className="text-[11px] text-slate-500">
                          {money(o.customer_card.billed)} billed +{" "}
                          {money(o.customer_card.open_orders)} in open orders
                        </div>
                      </span>,
                    ],
                  ]
                : []),
              ["Courier", `${o.customer_card.courier || "—"} · by ${o.customer_card.courier_mode || "Surface"}`],
              ...(o.business_owner ? [["Business", `${o.business_owner}'s business`]] : []),
              ...(o.customer_ref ? [["Their reference", o.customer_ref]] : []),
            ]}
          />
        </Card>
        <Card title="Delivery">
          <KV
            rows={[
              ["Boxes", o.cartons_count ? `${o.cartons_count}` : "—"],
              ["Courier", `${o.delivery_partner || "—"} · by ${o.courier_mode || "Surface"}`],
              ...(o.dispatch_to?.kind === "new" ? [["Dispatch to", `${o.dispatch_to.name}, ${o.dispatch_to.text}`]] : []),
              ...(o.freight
                ? [["Freight (receipt)", `${money(o.freight.amount)} · ${o.freight.basis}`]]
                : []),
              [
                "Tracking",
                o.tracking_number ? (
                  <span key="t" className="font-mono">
                    {o.tracking_number}
                  </span>
                ) : (
                  "—"
                ),
              ],
              [
                "Receipt photo",
                o.receipt_image_url ? (
                  <a
                    key="r"
                    href={o.receipt_image_url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-blue-600 hover:underline"
                  >
                    View
                  </a>
                ) : (
                  "—"
                ),
              ],
            ]}
          />
        </Card>
      </div>

      <Card title="History">
        <ul className="space-y-2.5">
          {o.history.map((h, i) => (
            <li key={i} className="flex gap-2.5 text-[13px]">
              <span className="w-2 h-2 rounded-full bg-blue-500 mt-1.5 shrink-0" />
              <div>
                <b className="text-slate-800 font-semibold">{ACTION[h.action] || h.action}</b>
                {h.note ? <span className="text-slate-600"> · {h.note}</span> : null}
                <div className="text-[11px] text-slate-500">
                  {[h.by, when(h.at)].filter(Boolean).join(" · ")}
                </div>
              </div>
            </li>
          ))}
        </ul>
      </Card>

      {o.activity && (
        <Card
          title="Activity log"
          right={
            <span className="text-[12px] text-slate-500">Who did what, from the server clock</span>
          }
        >
          {o.activity.length ? (
            <ul className="divide-y divide-slate-100">
              {o.activity.map((a, i) => (
                <li key={i} className="py-2 text-[13px]">
                  <div className="text-slate-800">{a.text}</div>
                  <div className="text-[11px] text-slate-500">
                    {[a.by, when(a.at)].filter(Boolean).join(" · ")}
                    {(a.changes || []).slice(0, 3).map((c, k) => (
                      <span key={k} className="ml-2">
                        {c.field}:{" "}
                        {c.old != null && <del className="text-rose-500">{String(c.old)}</del>}{" "}
                        {c.new != null && (
                          <ins className="text-emerald-600 no-underline">{String(c.new)}</ins>
                        )}
                      </span>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[13px] text-slate-500">Nothing logged on this order yet.</p>
          )}
        </Card>
      )}
    </div>
  );

  const anyAction =
    o.can.confirm || o.can.cancel || o.can.price_change || o.can.dispute_in || o.over_limit?.can_approve || o.invoice;
  const footer = anyAction ? (
    <div
      className={
        drawer
          ? "px-5 py-3 border-t border-slate-200 bg-white flex flex-wrap justify-end gap-2 print:hidden"
          : "fixed bottom-0 right-0 left-0 lg:left-auto lg:w-[calc(100%-260px)] bg-white/95 backdrop-blur border-t border-slate-200 px-4 py-3 flex flex-wrap justify-end gap-2 z-30 print:hidden"
      }
    >
      {o.can.confirm && (
        <button
          disabled={busy || !!creditBlock || !!priceBlock}
          title={creditBlock || priceBlock || "Reserve the stock and send it to the warehouse"}
          onClick={doConfirm}
          className="vw-btn-primary h-10 px-4 text-[13px] font-semibold rounded-lg inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={15} />} Accept order
          &amp; send for picking
        </button>
      )}
      {o.over_limit?.can_approve && waiting && (
        <button
          disabled={busy}
          onClick={approveOver}
          className="h-10 px-4 rounded-lg bg-emerald-600 text-white text-[13px] font-semibold hover:bg-emerald-700"
        >
          Approve over-limit
        </button>
      )}
      {o.can.cancel && (
        <button
          disabled={busy}
          onClick={() => setCancelling(true)}
          className="h-10 px-4 rounded-lg border border-rose-200 bg-rose-50 text-[13px] font-semibold text-rose-700 hover:bg-rose-100"
        >
          Cancel order
        </button>
      )}
      {o.can.dispute_in && (
        <button disabled={busy} onClick={() => setDisputing(true)} className={btn}>
          Move to Disputed
        </button>
      )}
      {o.can.price_change && (
        <button disabled={busy} onClick={() => setPricing(true)} className={btn}>
          Change a price
        </button>
      )}
      {o.invoice && (
        <button
          type="button"
          onClick={invoicePdf}
          className={`${btn} inline-flex items-center gap-1.5`}
        >
          <FileText size={15} /> Invoice {o.invoice.number}
        </button>
      )}
    </div>
  ) : null;

  return (
    <>
      {shell(
        <>
          {header}
          {body}
        </>,
        footer,
      )}
      {cancelling && (
        <CancelOrderModal order={o} onClose={() => setCancelling(false)} onDone={changed} />
      )}
      {pricing && <ChangePriceModal order={o} onClose={() => setPricing(false)} onDone={changed} />}
      {disputing && <DisputeModal order={o} onClose={() => setDisputing(false)} onDone={changed} />}
      {confirmDialog}
    </>
  );
}
