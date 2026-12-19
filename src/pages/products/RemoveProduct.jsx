import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import { productApi } from "@/services/productApi";
import { notify } from "@/lib/notify";
import { Modal } from "@/pages/tasks/Tasks";

// Products › Remove product (manual 21.4). An owner removes the whole product (every range of its
// item code) with a reason and the owner's password; the purchase reviewer sends a request that an
// owner decides in Approvals › Product removals. The server checks both.
const inp = "w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-[13px] focus:outline-none focus:border-blue-500";
const btn = "h-9 px-4 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50";
const n = (v) => Number(v || 0).toLocaleString("en-IN");

function Note({ good, children }) {
  return (
    <div className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-[12.5px] ${good ? "bg-emerald-50 border-emerald-100 text-emerald-800" : "bg-amber-50 border-amber-200 text-amber-900"}`}>
      {good ? <CheckCircle2 size={15} className="shrink-0 mt-0.5" /> : <AlertTriangle size={15} className="shrink-0 mt-0.5" />}
      <span>{children}</span>
    </div>
  );
}

const firstSix = (list) => `${list.slice(0, 6).join(", ")}${list.length > 6 ? "…" : ""}`;

export function RemoveProduct({ productId, onClose, onDone }) {
  const [info, setInfo] = useState(null);
  const [reason, setReason] = useState("");
  const [password, setPassword] = useState("");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    productApi
      .productRemoval(productId)
      .then((r) => setInfo(r.data))
      .catch((e) => {
        notify.error(e.message || "Could not check the product.");
        onClose();
      });
  }, [productId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!info) {
    return (
      <Modal title="Remove product" onClose={onClose}>
        <div className="p-10 text-center text-slate-400"><Loader2 className="inline animate-spin mr-2" size={16} />Loading…</div>
      </Modal>
    );
  }

  const asOwner = info.right === "remove";
  const c = info.checks;

  const submit = async () => {
    setTried(true);
    if (!reason.trim() || (asOwner && !password)) {
      notify.error(reason.trim() ? "Type the owner's password." : "Give the reason.");
      return;
    }
    setBusy(true);
    try {
      const res = asOwner
        ? await productApi.removeProduct(productId, { reason: reason.trim(), password })
        : await productApi.requestRemoval(productId, reason.trim());
      notify.success(res.message);
      onDone();
    } catch (e) {
      notify.error(e.message || "Could not save.");
    } finally {
      setBusy(false);
    }
  };

  const reasonField = (
    <label className="block">
      <span className="block text-[13px] font-semibold text-slate-700 mb-1">{asOwner ? "Why" : "Reason"} <span className="text-rose-500">*</span></span>
      <input autoFocus className={`${inp} ${tried && !reason.trim() ? "border-rose-400" : ""}`} value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Discontinued by the supplier" />
    </label>
  );

  if (!asOwner) {
    return (
      <Modal
        title={`Request removal · ${info.name}`}
        sub="Goes to the owner in Approvals. The owner approves with the owner's password, or declines with a reason."
        onClose={onClose}
        footer={<><button type="button" className={btn} onClick={onClose}>Cancel</button><button type="button" className="vw-btn-primary h-9 px-4 rounded-lg text-[13px] font-semibold disabled:opacity-50" disabled={busy || !!info.pending} onClick={submit}>Send request</button></>}
      >
        <div className="p-5 flex flex-col gap-3">
          {info.pending && <Note>{info.pending.by_name || "Someone"} already asked to remove this product: {info.pending.reason}. It waits for an owner.</Note>}
          {reasonField}
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      title={`Remove ${info.name}?`}
      sub={`${info.item_code || "No item code yet"} · ${info.ranges} ${info.ranges === 1 ? "range" : "ranges"}. The product is marked inactive: it leaves the apps, New Order and purchasing. Its item code and range IDs are never reused. A removed product cannot be brought back.`}
      onClose={onClose}
      footer={<><button type="button" className={btn} onClick={onClose}>Cancel</button><button type="button" className="h-9 px-4 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[13px] font-semibold disabled:opacity-50" disabled={busy} onClick={submit}>Remove product</button></>}
    >
      <div className="p-5 flex flex-col gap-2.5">
        {info.pending && <Note>{info.pending.by_name || "The purchase reviewer"} asked to remove it: {info.pending.reason}. Removing it here settles that request.</Note>}
        {c.pairs > 0 ? <Note><b>{n(c.pairs)} pairs</b> are still in stock (running and reserve). Sell, return or correct them first, or they stay in the count as an inactive product.</Note> : <Note good>No stock.</Note>}
        {c.orders.length ? <Note><b>{c.orders.length}</b> open {c.orders.length === 1 ? "order has" : "orders have"} this product: {firstSix(c.orders)}. They can still be supplied.</Note> : <Note good>No open orders.</Note>}
        {c.purchase_orders.length ? <Note><b>{c.purchase_orders.length}</b> purchase {c.purchase_orders.length === 1 ? "order is" : "orders are"} open: {firstSix(c.purchase_orders)}.</Note> : <Note good>No open purchase orders.</Note>}
        {c.has_product_master && <Note>A Product Master is in use for this product. Purchase will stop planning it.</Note>}
        {reasonField}
        <label className="block">
          <span className="block text-[13px] font-semibold text-slate-700 mb-1">Owner&apos;s password <span className="text-rose-500">*</span></span>
          <input type="password" autoComplete="current-password" className={`${inp} ${tried && !password ? "border-rose-400" : ""}`} value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
          <span className="block text-[11px] text-slate-500 mt-1">Your own sign-in password.</span>
        </label>
      </div>
    </Modal>
  );
}
