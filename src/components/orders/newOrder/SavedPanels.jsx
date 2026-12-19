import { useState } from "react";
import { Loader2 } from "lucide-react";
import { MiniMatrix } from "./SmartCart";
import { niceLabel, sumPairs } from "./lib";

// Under the Smart Cart (manual 18.5):
// - Saved to order later: whole matrices put aside by hand (Save for later on a range row), kept in
//   this staff member's cart for the shop. Review (as a matrix), Edit grid, Move to cart, Remove.
// - Saved for later: the shop's own list (the same one its app shows), filled by itself with what
//   was not in stock when an order was placed. Move to cart when it shows Available now.

// "18 Dec 2026", India time.
const dmy = (t) => (t ? new Date(t).toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" }) : "");
const TONE = { available: "bg-emerald-50 text-emerald-700 border-emerald-200", part: "bg-emerald-50 text-emerald-700 border-emerald-200", out: "bg-slate-100 text-slate-500 border-slate-200" };

export function SavedToOrderLater({ later, onEdit, onMoveBack, onRemove }) {
  const [open, setOpen] = useState({});
  if (!later.length) return null;
  return (
    <div className="vw-card p-0 overflow-hidden">
      <div className="px-5 py-3 border-b border-slate-100"><h3 className="font-bold text-slate-800 text-[14px]">Saved to order later ({later.length})</h3></div>
      <p className="px-5 pt-2 text-[12px] text-slate-500">Matrices put aside by hand for a later order or dispatch. Separate from the items in the cart above.</p>
      <ul className="divide-y divide-slate-100">
        {later.map((x) => {
          const first = x.lines[0] || {};
          return (
            <li key={x.id} className="px-5 py-2.5">
              <div className="text-[13px] font-semibold text-slate-800">{first.name}</div>
              <div className="text-[12px] text-slate-500">range {niceLabel(first.range_label)} · {x.kind === "bulk" ? "Stock order" : "Parcel order"} · {x.lines.length} power{x.lines.length === 1 ? "" : "s"} · {sumPairs(x.lines)} pairs · saved {dmy(x.saved_at)}</div>
              {open[x.id] && <MiniMatrix lines={x.lines} />}
              <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1 text-[12px]">
                <button type="button" className="font-semibold text-blue-600 hover:underline" onClick={() => setOpen((o) => ({ ...o, [x.id]: !o[x.id] }))}>{open[x.id] ? "Hide" : "Review"}</button>
                <button type="button" className="font-semibold text-blue-600 hover:underline" onClick={() => onEdit(x)}>Edit grid</button>
                <button type="button" className="font-semibold text-blue-600 hover:underline" onClick={() => onMoveBack(x)}>Move to cart</button>
                <button type="button" className="font-semibold text-rose-600 hover:underline" onClick={() => onRemove(x)}>Remove</button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function SavedForLater({ data, busy, onMove, onMoveAll, onRemove }) {
  if (!data || !data.list.length) return null;
  const n = data.available_now;
  return (
    <div className="vw-card p-0 overflow-hidden">
      <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
        <h3 className="font-bold text-slate-800 text-[14px]">Saved for later ({data.list.length})</h3>
        {n > 0 && (
          <button type="button" disabled={busy} onClick={onMoveAll} className="vw-btn-primary h-8 px-3 rounded-lg text-[12px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50">
            {busy === "all" && <Loader2 size={13} className="animate-spin" />}Move {n} available line{n === 1 ? "" : "s"} to the cart
          </button>
        )}
      </div>
      <ul className="divide-y divide-slate-100 max-h-[40vh] overflow-y-auto">
        {data.list.map((x) => (
          <li key={x._id} className="px-5 py-2.5">
            <div className="text-[13px] font-semibold text-slate-800">{x.name}</div>
            <div className="text-[11.5px] text-slate-500">
              {niceLabel(x.range_label)} · {niceLabel(x.power)}{x.eye ? ` · ${x.eye === "R" ? "right" : "left"}` : ""} · {x.qty} {x.eye ? "lens" : "pr"} · {x.order_type === "bulk" ? "stock" : "parcel"} · saved {dmy(x.saved_at)}{x.from === "order" ? " (not in stock when ordered)" : ""}
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-1.5">
              <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${TONE[x.status]}`}>{x.status_label}</span>
              {x.status !== "out" && (
                <button type="button" disabled={!!busy} onClick={() => onMove(x)} className="h-7 px-2.5 rounded-lg border border-slate-200 text-[12px] font-semibold hover:bg-slate-50 inline-flex items-center gap-1 disabled:opacity-50">
                  {busy === x._id && <Loader2 size={12} className="animate-spin" />}Move to cart
                </button>
              )}
              <button type="button" disabled={!!busy} onClick={() => onRemove(x)} className="text-[12px] font-semibold text-rose-600 hover:underline disabled:opacity-50">Remove</button>
            </div>
          </li>
        ))}
      </ul>
      <p className="px-5 py-2.5 text-[11.5px] text-slate-500 border-t border-slate-100">Nothing is held or reserved. When stock is back the line shows “Available now”, here and in the shop’s app.</p>
    </div>
  );
}
