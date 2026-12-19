import { useMemo, useState } from "react";
import { Loader2, Star } from "lucide-react";
import { orderApi } from "@/services/orderApi";
import { notify } from "@/lib/notify";
import { runExport } from "@/lib/exporter";
import { Shell, btn, input, label } from "./OrderModals";

// Stock order prices (manual 17.6, 17.7, 17.12): Enter / Change prices, the Proforma Invoice, Skip
// price confirmation, Change a price after acceptance, and the ★ of a special price.
const money = (n) => `₹${(Math.round((Number(n) || 0) * 100) / 100).toLocaleString("en-IN")}`;
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const TONE = {
  none: "bg-amber-50 text-amber-800 border-amber-200",
  draft: "bg-amber-50 text-amber-800 border-amber-200",
  sent: "bg-sky-50 text-sky-700 border-sky-200",
  change: "bg-rose-50 text-rose-700 border-rose-200",
  confirmed: "bg-emerald-50 text-emerald-700 border-emerald-200",
  skipped: "bg-amber-50 text-amber-800 border-amber-200",
};
export const PriceStatePill = ({ state, text }) => (
  <span className={`inline-flex text-[11px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${TONE[state] || TONE.none}`}>● {text}</span>
);
const when = (v) => (v ? new Date(v).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }) : "");

// ★ on a line: point at it to see the price-list rate.
export function SpecialStar({ special, price }) {
  if (!special) return null;
  return (
    <span
      title={special.list ? `Price list: ${money(special.list)} / pair` : "A special price for this shop"}
      className="mt-0.5 inline-flex items-center gap-0.5 text-[11px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap cursor-help"
    >
      <Star size={10} fill="currentColor" /> {special.kind === "sub" ? `Sub Price List${special.list ? ` ${money(price)}` : ""}` : "Special"}
    </span>
  );
}

// The Proforma Invoice as print, PDF or Excel: every line and its price, changed or not.
function proforma(o, kind) {
  const c = o.price_card;
  const s = o.customer_card;
  const head = ["Item", "Power", "Pairs", "Price / pair", "Amount"];
  const gst = r2((c.value * (c.gst_rate ?? 5)) / 100);
  const tot = (a, b) => Object.assign([a, "", "", "", r2(b)], { _tot: true });
  const rows = [
    ...c.lines.map((l) => [[l.product, l.range, l.single_lens ? `single lens: ½ pair ${money(l.single_lens.half_price)} + premium ${money(l.single_lens.lens_premium)}` : ""].filter(Boolean).join(" · "), l.power, l.pairs, l.single_lens ? `${money(l.single_lens.rate)} / lens` : l.price, l.amount]),
    ...(c.different_power || []).map((d) => [`Different power charge · ${d.name}`, "right and left differ", d.pairs, d.charge, d.amount]),
    tot("Value before GST", c.value), tot(`GST ${c.gst_rate ?? 5}%`, gst), tot("Total", c.value + gst),
  ];
  const sub = `${[s.name, s.city].filter(Boolean).join(", ")} · stock order ${o.order_number} · prices by ${c.by_name || "Vishal"} · ${c.lines.length} line${c.lines.length === 1 ? "" : "s"}${c.state === "sent" ? " · please confirm in the app" : ""}`;
  // Excel and PDF have no notes box: the note is the last row there.
  if (kind !== "print" && c.note) rows.push([`Note: ${c.note}`, "", "", "", ""]);
  runExport(kind, `Proforma Invoice ${c.pi}${s.company_code ? ` · ${s.company_code}` : ""}`, head, rows, { sub, landscape: false, docDate: new Date(c.sent_at || Date.now()).toLocaleDateString("en-GB"), ...(kind === "print" && c.note ? { notes: c.note } : {}) });
}

/** The Price confirmation card of a Stock order. `blocked`: why the order cannot be accepted now. */
export function PriceConfirmationCard({ order: o, busy, blocked, shortLines = [], onDone }) {
  const [open, setOpen] = useState(null); // "enter" | "skip"
  const c = o.price_card;
  if (!c) return null;
  // Saved but not sent again: the old number with new prices must not be printed.
  const canPrint = !!(c.pi && c.lines && c.state !== "draft");
  const file = (k) => { try { proforma(o, k); } catch (e) { notify.error(e.message || "Could not make the file."); } };
  const small = "h-8 px-3 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed";
  return (
    <div className="vw-card p-4 sm:p-5">
      <div className="flex items-center gap-2 flex-wrap mb-2">
        <h3 className="font-bold text-[15px] text-slate-800">Price confirmation</h3>
        <PriceStatePill state={c.state} text={c.label} />
        {c.pi && c.state !== "draft" && <span className="font-mono text-[12px] text-slate-600">{c.pi}</span>}
      </div>
      <p className="text-[12px] text-slate-500">
        {c.state === "none" && "Sales enters the prices and sends the Proforma Invoice; the shop confirms it in the app. Or skip it when the prices are already agreed."}
        {c.state === "draft" && `Saved by ${c.by_name || "Sales"}. The shop does not see these prices until the Proforma Invoice is sent.`}
        {c.state === "sent" && `Sent by ${c.by_name || "Sales"}, ${when(c.sent_at)}. The order can be accepted after the shop confirms.`}
        {c.state === "change" && `${c.pi}: the shop asked to change the prices. Change them and send again.`}
        {c.state === "confirmed" && `Confirmed by ${c.closed_by_name || "the shop"}, ${when(c.closed_at)}. The invoice uses exactly these prices.`}
        {c.state === "skipped" && `Skipped by ${c.closed_by_name || "Sales"}, ${when(c.closed_at)}. The invoice uses the prices of this order.`}
      </p>
      {c.state === "change" && c.change_note && <div className="mt-2 rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-[13px] text-rose-900">The shop says: “{c.change_note}”</div>}
      {c.skip_note && <div className="mt-2 text-[13px] text-slate-700"><b>Skip note:</b> {c.skip_note}</div>}
      {c.note && <div className="mt-2 text-[13px] text-slate-700"><b>Note on the Proforma:</b> {c.note}</div>}

      {c.lines && c.state !== "none" && (
        <div className="mt-3 overflow-auto max-h-[260px] border border-slate-100 rounded-lg">
          <table className="w-full min-w-[560px] text-[13px]">
            <thead className="sticky top-0 bg-slate-50"><tr className="text-[11px] uppercase tracking-wider text-slate-500">
              <th className="text-left py-2 px-2">Item</th><th className="text-left py-2 px-2">Power</th><th className="text-right py-2 px-2">Pairs</th><th className="text-right py-2 px-2">Price list</th><th className="text-right py-2 px-2">Sales price</th><th className="text-right py-2 px-2">Amount</th>
            </tr></thead>
            <tbody>
              {c.lines.map((l) => (
                <tr key={l.item_id} className="border-t border-slate-50 align-top">
                  <td className="py-1.5 px-2">{l.product}{l.range && <div className="text-[11px] text-slate-500">{l.range}</div>}</td>
                  <td className="py-1.5 px-2 font-mono whitespace-nowrap">{l.power}</td>
                  <td className="py-1.5 px-2 text-right">{l.pairs}</td>
                  <td className="py-1.5 px-2 text-right">{l.list ? money(l.list) : "—"}</td>
                  <td className="py-1.5 px-2 text-right"><b>{l.single_lens ? `${money(l.single_lens.rate)} / lens` : money(l.price)}</b>{l.single_lens && <div className="text-[11px] text-slate-500">½ pair {money(l.single_lens.half_price)} + premium {money(l.single_lens.lens_premium)}</div>}{l.list && Math.abs(l.price - l.list) >= 0.005 ? <div className="text-[11px] text-slate-500">changed</div> : null}</td>
                  <td className="py-1.5 px-2 text-right">{money(l.amount)}</td>
                </tr>
              ))}
              {(c.different_power || []).map((d) => (
                <tr key={`${d.name}${d.group}`} className="border-t border-slate-50"><td className="py-1.5 px-2">Different power charge<div className="text-[11px] text-slate-500">{d.name}</div></td><td className="py-1.5 px-2 text-[12px] text-slate-500">Right and left differ</td><td className="py-1.5 px-2 text-right">{d.pairs}</td><td className="py-1.5 px-2 text-right">—</td><td className="py-1.5 px-2 text-right">{money(d.charge)}</td><td className="py-1.5 px-2 text-right">{money(d.amount)}</td></tr>
              ))}
            </tbody>
            <tfoot><tr className="border-t border-slate-200 font-bold"><td colSpan={5} className="py-2 px-2 text-right">Value before GST</td><td className="py-2 px-2 text-right">{money(c.value)}</td></tr></tfoot>
          </table>
        </div>
      )}

      {(o.can.price_enter || o.can.price_skip || canPrint) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {o.can.price_enter && <button type="button" disabled={busy} onClick={() => setOpen("enter")} className={c.state === "none" || c.state === "draft" || c.state === "change" ? "vw-btn-primary h-8 px-3 text-[12px] font-semibold rounded-lg disabled:opacity-60" : small}>{c.state === "none" ? "Enter prices" : "Change prices"}</button>}
          {o.can.price_skip && <button type="button" disabled={busy || !!blocked} title={blocked || ""} onClick={() => setOpen("skip")} className={small}>Skip price confirmation · Accept order</button>}
          {canPrint && <>
            <button type="button" className={small} onClick={() => file("print")}>Proforma print</button>
            <button type="button" className={small} onClick={() => file("pdf")}>PDF</button>
            <button type="button" className={small} onClick={() => file("xlsx")}>Excel</button>
          </>}
        </div>
      )}
      {open === "enter" && <EnterPricesModal order={o} onClose={() => setOpen(null)} onDone={onDone} />}
      {open === "skip" && <SkipModal order={o} shortLines={shortLines} onClose={() => setOpen(null)} onDone={onDone} />}
    </div>
  );
}

// Lines grouped by lens and range, with the price boxes. vals: { [item_id]: text }.
// A single progressive lens is locked: half the pair price + the premium (manual 20.5). `charges`: the
// different power charge lines, part of the order value.
function PriceTable({ lines, vals, setVals, showNow = false, charges = [] }) {
  const extra = charges.reduce((a, d) => a + d.amount, 0);
  const amount = (l) => (Number(vals[l.item_id]) || 0) * l.pairs + (l.single_lens ? l.single_lens.lens_premium * l.pairs * 2 : 0);
  const groups = useMemo(() => {
    const m = new Map();
    lines.forEach((l) => { const k = `${l.product_id}|${l.range}`; if (!m.has(k)) m.set(k, []); m.get(k).push(l); });
    return [...m.entries()].sort((a, b) => `${a[1][0].product} ${a[1][0].range}`.localeCompare(`${b[1][0].product} ${b[1][0].range}`));
  }, [lines]);
  const total = lines.reduce((s, l) => s + amount(l), 0) + extra;
  const same = (all) => { const ls = all.filter((l) => !l.single_lens); setVals((v) => ({ ...v, ...Object.fromEntries(ls.map((l) => [l.item_id, v[ls[0].item_id]])) })); };
  return (
    <div className="overflow-auto max-h-[50vh] border border-slate-100 rounded-lg">
      <table className="w-full min-w-[560px] text-[13px]">
        <thead className="sticky top-0 z-10 bg-slate-50"><tr className="text-[11px] uppercase tracking-wider text-slate-500">
          <th className="text-left py-2 px-2">Code</th><th className="text-left py-2 px-2">Power</th><th className="text-right py-2 px-2">Pairs</th><th className="text-right py-2 px-2">Price list</th>{showNow && <th className="text-right py-2 px-2">Now</th>}<th className="text-right py-2 px-2">Price / pair</th><th className="text-right py-2 px-2">Amount</th>
        </tr></thead>
        {groups.map(([k, ls]) => (
          <tbody key={k}>
            <tr><td colSpan={showNow ? 7 : 6} className="bg-slate-50/80 py-1.5 px-2 border-t border-slate-100">
              <b>{ls[0].product}</b>{ls[0].range ? ` · ${ls[0].range}` : ""}
              {ls.filter((l) => !l.single_lens).length > 1 && <button type="button" onClick={() => same(ls)} title="Copies the first line's price to the whole range" className="ml-2 text-[12px] text-blue-600 hover:underline">Same price for every power of this range</button>}
            </td></tr>
            {ls.map((l) => {
              const bad = !(Number(vals[l.item_id]) > 0);
              return (
                <tr key={l.item_id} className="border-t border-slate-50">
                  <td className="py-1 px-2 text-[12px] text-slate-500">{l.product_code}</td>
                  <td className="py-1 px-2 font-mono whitespace-nowrap">{l.power}</td>
                  <td className="py-1 px-2 text-right">{l.pairs}</td>
                  <td className="py-1 px-2 text-right">{l.list ? money(l.list) : "—"}</td>
                  {showNow && <td className="py-1 px-2 text-right">{money(l.now)}</td>}
                  <td className="py-1 px-2 text-right">
                    {l.single_lens ? <span title="Changes only with the premium: Price List Management › Single-lens premium" className="whitespace-nowrap">{money(l.single_lens.rate)} / lens<div className="text-[11px] text-slate-500">½ pair {money(l.single_lens.half_price)} + premium {money(l.single_lens.lens_premium)}</div></span> : <input inputMode="decimal" aria-label={`Price per pair, ${l.product} ${l.power}`} value={vals[l.item_id] ?? ""} onChange={(e) => setVals((v) => ({ ...v, [l.item_id]: e.target.value.replace(/[^\d.]/g, "") }))}
                      className={`w-24 h-8 px-2 rounded border text-right text-[13px] focus:outline-none ${bad ? "border-rose-400 bg-rose-50" : "border-slate-200 focus:border-blue-500"}`} />}
                  </td>
                  <td className="py-1 px-2 text-right whitespace-nowrap">{money(amount(l))}</td>
                </tr>
              );
            })}
          </tbody>
        ))}
        {charges.length > 0 && <tbody>{charges.map((d) => <tr key={`${d.name}${d.group}`} className="border-t border-slate-100"><td colSpan={2} className="py-1.5 px-2">Different power charge · {d.name}</td><td className="py-1.5 px-2 text-right">{d.pairs}</td><td />{showNow && <td />}<td className="py-1.5 px-2 text-right">{money(d.charge)}</td><td className="py-1.5 px-2 text-right">{money(d.amount)}</td></tr>)}</tbody>}
        <tfoot className="sticky bottom-0 bg-white"><tr className="border-t border-slate-200 font-bold"><td colSpan={showNow ? 6 : 5} className="py-2 px-2 text-right">Order value before GST</td><td className="py-2 px-2 text-right whitespace-nowrap">{money(total)}</td></tr></tfoot>
      </table>
    </div>
  );
}
const allGood = (lines, vals) => lines.every((l) => Number(vals[l.item_id]) > 0);
const asLines = (lines, vals) => lines.map((l) => ({ item_id: l.item_id, price: Number(vals[l.item_id]) }));

function EnterPricesModal({ order: o, onClose, onDone }) {
  const c = o.price_card;
  const [vals, setVals] = useState(() => Object.fromEntries(c.lines.map((l) => [l.item_id, String(l.price)])));
  const [note, setNote] = useState(c.note || "");
  const [busy, setBusy] = useState("");
  const go = async (send) => {
    if (!allGood(c.lines, vals)) return notify.warning("Every line needs a price above zero.");
    setBusy(send ? "send" : "save");
    try {
      const r = await orderApi.savePrices(o._id, { lines: asLines(c.lines, vals), note: note.trim(), send });
      notify.success(r?.message || "Prices saved");
      onClose();
      onDone?.();
    } catch (e) { notify.error(e.message || "Could not save the prices."); setBusy(""); }
  };
  return (
    <Shell wide="xl" title={`Prices for stock order ${o.order_number}`} sub={`${o.customer_card.name} · every line of the order is here. A line you do not change keeps its present price. The Proforma Invoice lists every line, changed or not.`} onClose={onClose}
      footer={<>
        <button type="button" className={btn} onClick={onClose}>Cancel</button>
        <button type="button" className={btn} disabled={!!busy} onClick={() => go(false)}>{busy === "save" ? "Saving…" : "Save"}</button>
        <button type="button" disabled={!!busy} onClick={() => go(true)} className="vw-btn-primary h-9 px-4 text-[13px] font-semibold rounded-lg inline-flex items-center gap-1.5 disabled:opacity-60">{busy === "send" && <Loader2 size={13} className="animate-spin" />}Generate Proforma Invoice</button>
      </>}>
      {c.state === "sent" && <p className="text-[12px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">{c.pi} is with the shop. Saving here takes it back; the shop confirms the new Proforma Invoice instead.</p>}
      <PriceTable lines={c.lines} vals={vals} setVals={setVals} charges={c.different_power} />
      <div><label className={label} htmlFor="pi-note">Note on the Proforma</label><input id="pi-note" maxLength={500} className={input} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. send by VRL transport, Jaipur depot" /></div>
    </Shell>
  );
}

function SkipModal({ order: o, shortLines, onClose, onDone }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try { const r = await orderApi.skipPrices(o._id, note.trim()); notify.success(r?.message || "Order accepted"); }
    catch (e) { notify.error(e.message || "Could not accept the order."); }
    onClose();
    onDone?.(); // also after an error: the skip may be recorded while something else stops the order
  };
  return (
    <Shell title={`Skip price confirmation · ${o.order_number}`} sub={`The order is accepted now with the prices it has, without waiting for ${o.customer_card.name} to confirm a Proforma Invoice. This is recorded with your name and the time.`} onClose={onClose}
      footer={<><button type="button" className={btn} onClick={onClose}>Back</button><button type="button" disabled={busy} onClick={go} className="vw-btn-primary h-9 px-4 text-[13px] font-semibold rounded-lg inline-flex items-center gap-1.5 disabled:opacity-60">{busy && <Loader2 size={13} className="animate-spin" />}Skip price confirmation · Accept order</button></>}>
      {shortLines.length > 0 && <div className="text-[12px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">{shortLines.length} line{shortLines.length === 1 ? " is" : "s are"} short. What is in stock goes; the rest is cancelled and the shop is told.</div>}
      <div><label className={label} htmlFor="skip-note">Note (optional)</label><input id="skip-note" maxLength={300} className={input} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. regular rate, shop agreed on the phone" /></div>
    </Shell>
  );
}

// After acceptance (Accepted, Picking, Packed): the Owner or the Sales Reviewer, with a reason.
export function ChangePriceModal({ order: o, onClose, onDone }) {
  const lines = useMemo(() => o.items.map((it) => ({
    item_id: it._id, product_id: String(it.product_id?._id || it.product_id), product: it.product_name_text, range: it.range_text || "", product_code: it.product_id?.product_code || "",
    power: it.power_text, pairs: (Number(it.requested_quantity) || 0) / 2, list: it.list_pair_price, now: it.pair_price, single_lens: it.single_lens,
  })), [o]);
  const [vals, setVals] = useState(() => Object.fromEntries(lines.map((l) => [l.item_id, String(l.now)])));
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (!allGood(lines, vals)) return notify.warning("Every line needs a price above zero.");
    const edited = lines.filter((l) => Math.abs(Number(vals[l.item_id]) - l.now) >= 0.005);
    if (!edited.length) return notify.warning("No price changed.");
    if (!why.trim()) return notify.warning("Write the reason.");
    setBusy(true);
    try {
      const r = await orderApi.changePrices(o._id, { lines: asLines(edited, vals), reason: why.trim() });
      notify.success(r?.message || "Prices changed");
      onClose();
      onDone?.();
    } catch (e) { notify.error(e.message || "Could not change the prices."); setBusy(false); }
  };
  return (
    <Shell wide="xl" title={`Change a price · ${o.order_number}`} sub="For this order only: the shop's price list does not change. The order history and the activity log keep the old and new prices, your name and the reason." onClose={onClose}
      footer={<><button type="button" className={btn} onClick={onClose}>Cancel</button><button type="button" disabled={busy} onClick={go} className="vw-btn-primary h-9 px-4 text-[13px] font-semibold rounded-lg inline-flex items-center gap-1.5 disabled:opacity-60">{busy && <Loader2 size={13} className="animate-spin" />}Save prices</button></>}>
      <PriceTable lines={lines} vals={vals} setVals={setVals} showNow charges={o.different_power} />
      <div><label className={label} htmlFor="price-why">Reason *</label><input id="price-why" maxLength={300} className={input} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="e.g. rate agreed again with the shop on the phone" /></div>
    </Shell>
  );
}
