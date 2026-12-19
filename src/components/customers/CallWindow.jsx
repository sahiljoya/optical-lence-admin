import { useEffect, useState } from "react";
import { DateInput } from "@/components/common/DateInput";
import { useNavigate } from "@tanstack/react-router";
import { X, Loader2, AlertTriangle } from "lucide-react";
import { customerService } from "@/services/customerService";
import { notify } from "@/lib/notify";
import { hasPermission } from "@/lib/permissions";

// The call window (manual 13.3): who and what the shop owes, anything already open, Push / Pitch,
// then "What happened" and the boxes for that outcome. Every outcome but "Order received" sets the
// next date. Opened from Follow-ups, the customer page, My Calendar and the Notes tab.
// Release 1.26: Promise to Purchase (13.6; 1.30: only the date is required) and the outcomes an
// owner adds in Settings (13.7), each asking for its own required fields.
const DAY = 24 * 60 * 60 * 1000;
const IST = 330 * 60 * 1000;
const isoDay = (ms) => new Date(ms + IST).toISOString().slice(0, 10);
const QUICK = [[1, "Tomorrow"], [2, "2 days"], [3, "3 days"], [7, "1 week"], [15, "15 days"], [30, "1 month"]];
const DATE_LABEL = { ptp: "Promised by", callback: "Call back on", neg: "Try again on", griev: "Follow up on", none: "Check again on" };
const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString("en-IN")}`;
const fmt = (ms) => new Date(ms).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });

const chip = (on) => `h-8 px-3 rounded-full text-[12px] font-semibold border transition-colors ${on ? "bg-blue-50 border-blue-500 text-blue-700" : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"}`;
const input = "h-10 px-3 rounded-lg border border-slate-200 bg-white text-[13px] focus:outline-none focus:border-blue-500";

export function CallWindow({ customerId, onClose, onSaved, initial = null }) {
  const navigate = useNavigate();
  const [ctx, setCtx] = useState(null);
  const [err, setErr] = useState("");
  const [outcome, setOutcome] = useState("order");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("11:00");
  const [amount, setAmount] = useState("");
  const [days, setDays] = useState(1);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [item, setItem] = useState("");
  const [pairs, setPairs] = useState("");
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const today = isoDay(Date.now());

  useEffect(() => {
    customerService.getCallContext(customerId)
      .then((r) => { setCtx(r.data); if (r.data?.shop?.owes) setAmount(String(Math.round(r.data.shop.owes))); })
      .catch((e) => setErr(e.message || "Could not open the call window."));
  }, [customerId]);

  const pick = (o) => {
    setOutcome(o);
    setReason("");
    const oc = ctx?.outcomes?.find((x) => x.key === o);
    const def = oc?.default_days;
    if (def) setDate(isoDay(Date.now() + def * DAY));
    else if (oc?.added) setDate(oc.follow || (oc.req || []).includes("date") ? isoDay(Date.now() + 3 * DAY) : "");
  };
  // New follow-up (manual 10.9) opens the window set to Call back.
  useEffect(() => {
    if (ctx && initial) pick(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx, initial]);

  const added = ctx?.outcomes?.find((x) => x.key === outcome && x.added) || null;
  const req = new Set(added ? [...(added.req || []), ...(outcome === "pur" ? ["date"] : [])] : []);
  const askDate = !!added && (added.follow || req.has("date"));

  const save = async (openNewOrder = false) => {
    const body = { outcome, note: note.trim() };
    if (added) {
      if (askDate && !date) return notify.warning(outcome === "pur" ? "Pick the expected purchase date." : "Pick the date.");
      if (date) body.next_date = date;
      const num = (v) => Math.round(Number(String(v).replace(/[^\d.]/g, "")) || 0);
      if (req.has("prod") && !item) return notify.warning("Choose the product.");
      if (req.has("pairs") && !num(pairs)) return notify.warning("Enter the pairs.");
      if (req.has("amt") && !num(amount)) return notify.warning("Enter the amount.");
      if (req.has("note") && !body.note) return notify.warning("Write the note.");
      if (item) body.item = item;
      if (num(pairs)) body.pairs = num(pairs);
      if (outcome === "pur" && num(value)) body.value = num(value);
      if (req.has("amt")) body.amount = num(amount);
    }
    if (["ptp", "callback", "neg", "griev", "none"].includes(outcome)) {
      if (!date) return notify.warning("Pick the date on the calendar.");
      body.next_date = date;
    }
    if (outcome === "callback") body.time = time || "11:00";
    if (outcome === "ptp") {
      const a = Math.round(Number(String(amount).replace(/[^\d.]/g, "")) || 0);
      if (!a) return notify.warning("Enter the amount promised.");
      body.amount = a;
    }
    if (outcome === "unreach") body.retry_days = Math.max(1, Math.round(Number(days) || 1));
    if (outcome === "neg" && !reason) return notify.warning("Pick the reason.");
    if (outcome === "griev") {
      if (!reason) return notify.warning("Pick what the grievance is about.");
      if (!body.note) return notify.warning("Write the grievance (it goes into the case notes).");
    }
    if (outcome === "neg" || outcome === "griev") body.reason = reason;
    setBusy(true);
    try {
      const r = await customerService.logCall(customerId, body);
      notify.success(r?.message || "Call saved");
      onSaved?.(r?.data?.call);
      onClose();
      if (openNewOrder) navigate({ to: "/orders/new", search: { customer: String(customerId) } });
    } catch (e) {
      notify.error(e.message || "Could not save the call.");
    } finally {
      setBusy(false);
    }
  };

  const dateField = (label) => (
    <div>
      <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">{label} *</span>
      <div className="flex flex-wrap items-center gap-1.5">
        <DateInput min={today} value={date} onChange={setDate} className="w-[170px]" ariaLabel="Next date" />
        {QUICK.map(([d, l]) => <button key={d} type="button" onClick={() => setDate(isoDay(Date.now() + d * DAY))} className={chip(date === isoDay(Date.now() + d * DAY))}>{l}</button>)}
      </div>
    </div>
  );

  const shop = ctx?.shop;
  const sched = ctx?.schedule;
  const canOrder = hasPermission("PLACE_ORDER");

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-100">
          <div className="min-w-0">
            <h2 className="text-[16px] font-bold text-slate-900 truncate">Call to {shop?.name || "…"}</h2>
            {shop && (
              <p className="text-[12px] text-slate-500">
                {shop.owner} · <a href={`tel:${shop.phone}`} className="font-mono hover:text-blue-600">{shop.phone}</a>
                {shop.salesperson ? ` · ${shop.salesperson}` : " · Order desk"}
                {shop.owes !== undefined ? ` · owes ${inr(shop.owes)}` : ""}
              </p>
            )}
          </div>
          <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg" aria-label="Close"><X size={18} /></button>
        </div>

        <div className="px-5 py-4 overflow-y-auto space-y-4">
          {err && <div className="text-rose-600 text-[13px]">{err}</div>}
          {!ctx && !err && <div className="py-8 text-center text-slate-400"><Loader2 className="inline animate-spin mr-2" size={16} />Loading…</div>}
          {ctx && (
            <>
              <div className="text-[12px] text-slate-500">Call date: <b className="text-slate-700">{fmt(Date.now())}</b> · saved automatically with the time of saving</div>
              {sched?.open && (
                <div className="flex gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-[12px] text-amber-900">
                  <AlertTriangle size={15} className="shrink-0 mt-0.5 text-amber-600" />
                  <span>Open: {sched.open.why} (set {fmt(sched.open.set_at)} by {sched.open.by}{sched.open.note ? `: “${sched.open.note}”` : ""})</span>
                </div>
              )}
              {ctx.open_grievances?.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[12px] text-amber-900">
                  {ctx.open_grievances.length === 1 ? "1 open grievance" : `${ctx.open_grievances.length} open grievances`}: {ctx.open_grievances.map((g) => `${g.about}${g.note ? ` (“${g.note}”)` : ""}`).join("; ")}
                </div>
              )}
              {(ctx.push.length > 0 || ctx.pitch) && (
                <div className="p-3 rounded-xl bg-blue-50 border border-blue-100 text-[13px] text-slate-800 space-y-0.5">
                  {ctx.push.length > 0 && <div><b>Push:</b> {ctx.push.join(", ")}</div>}
                  {ctx.pitch && <div><b>Pitch:</b> {ctx.pitch}</div>}
                </div>
              )}

              <div>
                <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">What happened</span>
                <div className="flex flex-wrap gap-1.5">
                  {ctx.outcomes.map((o) => <button key={o.key} type="button" onClick={() => pick(o.key)} className={chip(outcome === o.key)}>{o.label}</button>)}
                </div>
              </div>

              {outcome === "order" && <p className="text-[12px] text-slate-500">The shop ordered on the call. Book it in New Order; the usual follow-up days start again from the order.</p>}

              {outcome === "ptp" && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-3 items-start">
                    <div>
                      <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">Amount promised (₹) *</span>
                      <input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} className={`${input} w-full`} />
                    </div>
                    {dateField(DATE_LABEL.ptp)}
                  </div>
                  <p className="text-[11px] text-slate-500">Kept when payments from today reach the amount by the date; if not, the shop comes back to call as “promise broken”.</p>
                </div>
              )}

              {outcome === "callback" && (
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_140px] gap-3 items-start">
                  {dateField(DATE_LABEL.callback)}
                  <div>
                    <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">Time</span>
                    <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={`${input} w-full`} />
                  </div>
                </div>
              )}

              {outcome === "unreach" && (
                <div>
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">Try again after *</span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <input inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} className={`${input} w-20`} />
                    <span className="text-[13px] text-slate-600">days</span>
                    {[1, 2, 3, 7].map((d) => <button key={d} type="button" onClick={() => setDays(d)} className={chip(Number(days) === d)}>{d} day{d > 1 ? "s" : ""}</button>)}
                    <span className="text-[12px] text-slate-500">→ {fmt(Date.now() + Math.max(1, Math.round(Number(days) || 1)) * DAY)}</span>
                  </div>
                </div>
              )}

              {(outcome === "neg" || outcome === "griev") && (
                <div className="grid grid-cols-1 sm:grid-cols-[220px_1fr] gap-3 items-start">
                  <div>
                    <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">{outcome === "neg" ? "Reason" : "Grievance about"} *</span>
                    <select value={reason} onChange={(e) => setReason(e.target.value)} className={`${input} w-full`}>
                      <option value="">{outcome === "neg" ? "Pick the reason" : "Pick"}</option>
                      {(outcome === "neg" ? ctx.neg_reasons : ctx.griev_about).map((x) => <option key={x}>{x}</option>)}
                    </select>
                  </div>
                  {dateField(DATE_LABEL[outcome])}
                </div>
              )}
              {outcome === "griev" && <p className="text-[11px] text-slate-500">Written into the shop’s case notes, and stays open in Follow-ups › Grievances until someone resolves it.</p>}

              {outcome === "none" && dateField(DATE_LABEL.none)}

              {added && (
                <div className="space-y-3">
                  {askDate && dateField(outcome === "pur" ? "Expected purchase date" : "Next follow-up on")}
                  {(outcome === "pur" || req.has("prod") || req.has("pairs") || req.has("amt")) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {(outcome === "pur" || req.has("prod")) && (
                        <label className="block">
                          <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">{outcome === "pur" ? "Expected product" : "Product"}{req.has("prod") ? " *" : outcome === "pur" ? " (optional)" : ""}</span>
                          <select value={item} onChange={(e) => setItem(e.target.value)} className={`${input} w-full`}>
                            <option value="">Choose the product</option>
                            {(ctx.products || []).map((p) => <option key={p.key} value={p.key}>{p.name}{p.code ? ` · ${p.code}` : ""}</option>)}
                          </select>
                        </label>
                      )}
                      {(outcome === "pur" || req.has("pairs")) && (
                        <label className="block">
                          <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">{outcome === "pur" ? "Expected quantity (pairs)" : "Pairs"}{req.has("pairs") ? " *" : outcome === "pur" ? " (optional)" : ""}</span>
                          <input inputMode="numeric" value={pairs} onChange={(e) => setPairs(e.target.value)} className={`${input} w-full`} />
                        </label>
                      )}
                      {outcome === "pur" && (
                        <label className="block">
                          <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">Expected purchase value (₹, optional)</span>
                          <input inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value)} className={`${input} w-full`} />
                        </label>
                      )}
                      {req.has("amt") && (
                        <label className="block">
                          <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">Amount (₹) *</span>
                          <input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} className={`${input} w-full`} />
                        </label>
                      )}
                    </div>
                  )}
                  {outcome === "pur" && <p className="text-[11px] text-slate-500">A follow-up is booked on the expected date and shows in My Calendar. The promise is <b>Order Placed</b> when the shop orders this product by 3 days after the date, <b>Missed</b> after that.</p>}
                </div>
              )}

              <div>
                <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">{outcome === "pur" ? "Notes / customer commitment" : req.has("note") ? "Note / customer commitment" : "Note for the case notes (what was said)"}{outcome === "griev" || req.has("note") ? " *" : ""}</span>
                <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} className={`${input} w-full`}
                  placeholder={outcome === "griev" ? "e.g. Billed ₹140, agreed ₹128" : "e.g. Will send a stock order on Monday"} />
              </div>
            </>
          )}
        </div>

        <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 px-5 py-3 border-t border-slate-100 bg-slate-50/70">
          <button type="button" onClick={onClose} className="h-10 px-4 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50">Cancel</button>
          {outcome === "order" && canOrder && (
            <button type="button" disabled={busy || !ctx} onClick={() => save(true)} className="h-10 px-4 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60">Save and open New Order</button>
          )}
          <button type="button" disabled={busy || !ctx} onClick={() => save(false)} className="vw-btn-primary h-10 px-5 text-[13px] font-semibold rounded-lg inline-flex items-center justify-center gap-2 disabled:opacity-60">
            {busy && <Loader2 size={14} className="animate-spin" />} Save
          </button>
        </div>
      </div>
    </div>
  );
}
