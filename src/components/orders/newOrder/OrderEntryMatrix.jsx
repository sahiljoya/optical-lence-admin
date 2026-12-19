import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Search, X, AlertTriangle, Info } from "lucide-react";
import { orderApi } from "@/services/orderApi";
import { notify } from "@/lib/notify";
import { inr } from "@/lib/format";
import { lensTypeLabel } from "@/lib/terms";
import { formatPower } from "@/lib/power";
import { niceLabel, searchLenses, toPairs } from "./lib";

// The Order Entry Matrix (manual 18.2, 18.3, 18.8, 18.9): one grid of powers for one range, the same
// for Parcel and Stock orders. It opens over the whole screen and the Smart Cart is hidden while
// staff type. Stock quantities are never shown: a number above what can be ordered is refused with a
// message. Boxes are centred, sized from the number of columns; "Selected power" sits right above.
// locked: editing a matrix from "Saved to order later" (18.5): only that range and order type.

const LT = [["SV", "Single vision"], ["KT", "KT"], ["PROG", "Progressive"]];
const pk = (x) => `${Number(x.sph)}|${Number(x.cyl) || 0}|${x.axis ?? ""}|${x.add ?? ""}`;
const STATUS_TEXT = { available: "Available", low: "Low stock", sold_out: "Sold out", na: "Not kept (N/A)" };

const Seg = ({ items, value, onChange, disabled = {} }) => (
  <div className="inline-flex rounded-full border border-slate-200 bg-white p-0.5">
    {items.map(([k, l]) => (
      <button key={k} type="button" disabled={!!disabled[k]} title={disabled[k] || ""} onClick={() => onChange(k)}
        className={`h-8 px-3.5 rounded-full text-[13px] font-semibold transition-colors ${value === k ? "bg-blue-600 text-white" : "text-slate-700 hover:bg-slate-50"} disabled:opacity-40`}>
        {l}
      </button>
    ))}
  </div>
);

export function OrderEntryMatrix({ shop, kind, onKind, productId, lensType, onRange, lines, onSet, credit, seesMoney, onClose, locked = false }) {
  const [lt, setLt] = useState(lensType || "SV");
  const [lists, setLists] = useState({});
  const [grids, setGrids] = useState({});
  const [q, setQ] = useState("");
  const [brand, setBrand] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(null); // { r, c }
  const [sel, setSel] = useState(null); // { r0, c0, r1, c1 }
  const [msg, setMsg] = useState(null); // { tone, text }
  const [fill, setFill] = useState("");
  const [draft, setDraft] = useState({ k: null, v: "" });
  const [vw, setVw] = useState(typeof window !== "undefined" ? window.innerWidth : 1280);
  const inputs = useRef({});
  const drag = useRef(null);
  const searchBox = useRef(null);

  // The page behind does not scroll while the matrix is open.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onResize = () => setVw(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => { document.body.style.overflow = prev; window.removeEventListener("resize", onResize); };
  }, []);

  // Lenses of the chosen type, for this shop (city exclusives of others are left out).
  useEffect(() => {
    if (lists[lt]) return;
    orderApi.newOrderStockLenses(shop._id, lt).then((r) => setLists((m) => ({ ...m, [lt]: r.data || [] }))).catch((e) => notify.error(e.message || "Could not load the lenses."));
  }, [lt, shop._id, lists]);
  const list = lists[lt];
  const group = useMemo(() => (list || []).find((g) => g.ranges.some((r) => String(r.product_id) === String(productId))), [list, productId]);

  // Lens type changed inside the matrix: stay on the lens if it is of that type, else the first one.
  useEffect(() => {
    if (!list) return;
    if (!list.length) { notify.warning(`No ${lensTypeLabel(lt === "SV" ? "Single Vision" : lt === "PROG" ? "Progressive" : "KT", lt)} lens for this shop.`); setLt(lensType || "SV"); return; }
    if (!group) onRange(String(list[0].ranges[0].product_id), lt);
  }, [list, group]); // eslint-disable-line react-hooks/exhaustive-deps

  // The grid of the range.
  useEffect(() => {
    if (!productId || grids[productId]) return;
    orderApi.newOrderGrid(shop._id, productId).then((r) => setGrids((m) => ({ ...m, [productId]: r.data }))).catch((e) => notify.error(e.message || "Could not load the matrix."));
  }, [productId, shop._id, grids]);
  const G = grids[productId];
  useEffect(() => { setActive(null); setSel(null); setMsg(null); setDraft({ k: null, v: "" }); inputs.current = {}; }, [productId, kind]);

  // Pairs typed, by power, for this range and order type.
  const qtyMap = useMemo(() => {
    const m = new Map();
    lines.forEach((l) => { if (l.kind === kind && !l.eye && String(l.product_id) === String(productId)) m.set(pk(l), (m.get(pk(l)) || 0) + Number(l.qty)); });
    return m;
  }, [lines, kind, productId]);
  const inRange = (pid) => lines.reduce((a, l) => a + (l.kind === kind && !l.eye && String(l.product_id) === String(pid) ? Number(l.qty) : 0), 0);
  const total = inRange(productId);

  const meta = G ? { product_id: G.product._id, name: G.product.name, range_label: G.product.range_label, lens_type: G.product.lens_type } : null;
  const cellAt = (r, c) => (G ? G.cells[`${G.rows[r].key}|${G.cols[c].key}`] : null);
  const colTotal = (c) => G.rows.reduce((a, _, r) => { const cell = cellAt(r, c); return a + (cell ? qtyMap.get(pk(cell)) || 0 : 0); }, 0);
  const label = (r, c) => (G ? (G.by_add ? `${niceLabel(G.rows[r].label)} · ADD ${niceLabel(G.cols[c].label)}` : `${niceLabel(G.rows[r].label)} / ${niceLabel(G.cols[c].label)}`) : "");

  // Box width from the number of columns, so a wide range needs no sideways scroll (1.34).
  const boxW = G ? Math.max(56, Math.min(88, Math.floor((vw - 230) / Math.max(1, G.cols.length + 1)))) : 72;

  const setOne = (r, c, raw) => {
    const cell = cellAt(r, c);
    const k = `${r}|${c}`;
    if (!/^\d*([.,]\d*)?$/.test(raw)) return;
    const v = raw.trim() === "" ? 0 : toPairs(raw);
    if (cell.max_pairs != null && v > cell.max_pairs) {
      const prev = qtyMap.get(pk(cell)) || "";
      setDraft({ k, v: String(prev) });
      setMsg({ tone: "bad", text: `${formatPower(cell)}: you typed ${v} pairs, only ${cell.max_pairs} can be ordered. Type ${cell.max_pairs} or less, or leave the box empty.` });
      return;
    }
    setDraft({ k, v: raw });
    if (msg?.tone === "bad") setMsg(null);
    onSet(meta, [{ cell, qty: v }]);
  };

  // Arrow keys move between boxes; Enter moves down.
  const move = (r, c, dr, dc) => {
    if (!G) return;
    let rr = r + dr, cc = c + dc;
    while (rr >= 0 && cc >= 0 && rr < G.rows.length && cc < G.cols.length) {
      const el = inputs.current[`${rr}|${cc}`];
      if (el) { el.focus(); return; }
      rr += dr; cc += dc;
    }
  };
  const onKey = (e, r, c) => {
    const d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1], Enter: [1, 0] }[e.key];
    if (!d) return;
    e.preventDefault();
    move(r, c, d[0], d[1]);
  };

  // Fill a block (18.3): drag across boxes, type the pairs, press Fill.
  useEffect(() => {
    const up = () => {
      const d = drag.current;
      if (!d) return;
      drag.current = null;
      if (!d.moved) { setSel(null); return; }
      setSel({ r0: d.r0, c0: d.c0, r1: d.r1, c1: d.c1 });
      setTimeout(() => document.getElementById("oem-fill")?.focus(), 0);
    };
    window.addEventListener("mouseup", up);
    return () => window.removeEventListener("mouseup", up);
  }, []);
  const down = (r, c) => { drag.current = { r0: r, c0: c, r1: r, c1: c, moved: false }; };
  const enter = (r, c) => {
    const d = drag.current;
    if (!d || (d.r1 === r && d.c1 === c)) return;
    d.r1 = r; d.c1 = c; d.moved = true;
    window.getSelection?.().removeAllRanges();
    setSel({ r0: d.r0, c0: d.c0, r1: r, c1: c });
  };
  const box = sel ? { r0: Math.min(sel.r0, sel.r1), r1: Math.max(sel.r0, sel.r1), c0: Math.min(sel.c0, sel.c1), c1: Math.max(sel.c0, sel.c1) } : null;
  const inBox = (r, c) => box && r >= box.r0 && r <= box.r1 && c >= box.c0 && c <= box.c1;
  const boxInfo = useMemo(() => {
    if (!box || !G) return null;
    let n = 0, okN = 0;
    for (let r = box.r0; r <= box.r1; r++) for (let c = box.c0; c <= box.c1; c++) { const cell = cellAt(r, c); if (!cell) continue; n++; if (cell.can_order) okN++; }
    return { n, okN };
  }, [sel, G]); // eslint-disable-line react-hooks/exhaustive-deps
  const doFill = () => {
    if (!box) return;
    if (String(fill).trim() === "" || !(parseFloat(fill) >= 0)) { notify.warning("Type the pairs for the block."); return; }
    const v = String(fill).trim() === "0" ? 0 : toPairs(fill);
    const ups = [], bad = [];
    for (let r = box.r0; r <= box.r1; r++) for (let c = box.c0; c <= box.c1; c++) {
      const cell = cellAt(r, c);
      if (!cell || !cell.can_order) continue;
      if (cell.max_pairs != null && v > cell.max_pairs) { bad.push(`${formatPower(cell)} (${cell.max_pairs} can be ordered)`); continue; }
      ups.push({ cell, qty: v });
    }
    if (ups.length) onSet(meta, ups);
    setMsg(bad.length
      ? { tone: "warn", text: `Filled ${ups.length} power${ups.length === 1 ? "" : "s"} with ${v} pairs each. Not filled, because ${v} is more than can be ordered: ${bad.slice(0, 8).join("; ")}${bad.length > 8 ? `; +${bad.length - 8} more` : ""}.` }
      : { tone: "good", text: `Filled ${ups.length} power${ups.length === 1 ? "" : "s"} with ${v} pairs each. Boxes outside the block did not change.` });
  };

  // Search bar (18.8): brand, lens or index, as in the app; full names and short forms (18.7).
  const brands = useMemo(() => [...new Set((list || []).map((g) => g.brand).filter(Boolean))].sort(), [list]);
  const hits = useMemo(() => {
    const found = q.trim() ? searchLenses(list || [], q) : list || [];
    return found.filter((g) => !brand || g.brand === brand).slice(0, 40);
  }, [list, q, brand]);
  const pickLens = (g) => { onRange(String(g.ranges[0].product_id), lt); setQ(""); setOpen(false); };
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (searchBox.current && !searchBox.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const activeCell = active ? cellAt(active.r, active.c) : null;
  const cr = credit && credit.show ? credit : null;
  const left = cr ? cr.free - cr.cart : 0;
  const crTone = !cr ? "" : cr.cash ? "blue" : left < 0 ? "bad" : cr.limit && left < cr.limit * 0.1 ? "warn" : "";
  const toneCls = { bad: "bg-rose-50 border-rose-200 text-rose-900", warn: "bg-amber-50 border-amber-200 text-amber-900", good: "bg-emerald-50 border-emerald-200 text-emerald-900", blue: "bg-sky-50 border-sky-200 text-sky-900", "": "bg-slate-50 border-slate-200 text-slate-700" };

  return (
    <div className="fixed inset-0 z-[70] bg-white flex flex-col" role="dialog" aria-label="Order Entry Matrix">
      <div className="px-4 sm:px-5 pt-3 pb-2 border-b border-slate-200 bg-white flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <button type="button" onClick={onClose} className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[13px] font-semibold inline-flex items-center gap-1.5"><ArrowLeft size={15} /> Back to New Order · review the Smart Cart</button>
          <b className="text-[16px] text-slate-900">Order Entry Matrix</b>
          <span className="text-[12px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600">{shop.name}{shop.city ? ` · ${shop.city}` : ""}</span>
          <span className="flex-1" />
          <span className="text-[12px] text-slate-500">Order type</span>
          {locked ? <span className="text-[12px] font-semibold px-2.5 py-1 rounded-full bg-blue-50 text-blue-700">{kind === "bulk" ? "Stock order" : "Parcel order"}</span> : <Seg items={[["parcel", "Parcel order"], ["bulk", "Stock order"]]} value={kind} onChange={onKind} />}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {locked ? <span className="text-[12px] font-semibold px-2.5 py-1 rounded-full bg-amber-50 text-amber-900">Editing a matrix saved to order later: only this range</span> : <><span className="text-[12px] text-slate-500">Lens type</span>
          <Seg items={LT} value={lt} onChange={(v) => { if (v !== lt) { setLt(v); setBrand(""); setQ(""); setOpen(true); } }} /></>}
          {G && (
            <div className="flex items-center gap-2 pl-1 pr-3 py-1 rounded-xl border-[1.5px] border-blue-500 bg-blue-50 max-w-[460px] min-w-0" title={G.product.name}>
              {G.product.brand_image ? <img src={G.product.brand_image} alt="" className="w-9 h-9 rounded-lg object-cover shrink-0" /> : <span className="w-9 h-9 rounded-lg bg-white border border-blue-200 shrink-0" />}
              <div className="min-w-0">
                <b className="block text-[14px] leading-tight truncate">{G.product.name}</b>
                <small className="block text-[11.5px] text-slate-500 truncate">{[G.product.brand, lensTypeLabel(G.product.lens_type, ""), G.product.index, G.product.diameter ? `${G.product.diameter} mm` : ""].filter(Boolean).join(" · ")}</small>
              </div>
            </div>
          )}
          {!locked && <div ref={searchBox} className="relative flex-1 min-w-[260px]">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} autoComplete="off" aria-label="Search brand or lens"
              onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); if (e.key === "Enter") { e.preventDefault(); if (hits[0]) pickLens(hits[0]); } }}
              placeholder="Search brand or lens, as in the app (e.g. Bold, Opal, 1.59)"
              className="w-full h-10 pl-10 pr-4 rounded-full border-[1.5px] border-slate-200 text-[15px] outline-none focus:border-blue-500" />
            {open && (
              <div className="absolute left-0 right-0 top-[calc(100%+4px)] z-30 bg-white border border-slate-200 rounded-2xl shadow-xl max-h-[46vh] overflow-auto p-1.5" role="listbox">
                {!list ? <div className="p-3 text-[13px] text-slate-400">Loading…</div> : hits.length ? hits.map((g) => (
                  <button key={g.key} type="button" role="option" onClick={() => pickLens(g)}
                    className={`w-full flex items-center gap-2.5 p-2 rounded-xl text-left hover:bg-blue-50 ${group?.key === g.key ? "bg-blue-50" : ""}`}>
                    {g.brand_image ? <img src={g.brand_image} alt="" className="w-11 h-11 rounded-lg object-cover shrink-0" /> : <span className="w-11 h-11 rounded-lg bg-slate-100 shrink-0" />}
                    <span className="min-w-0"><b className="block text-[14px] truncate">{g.name}</b><small className="block text-[12px] text-slate-500">{[g.brand, lensTypeLabel(g.lens_type, ""), `${g.ranges.length} range${g.ranges.length === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}</small></span>
                  </button>
                )) : <div className="p-3 text-[13px] text-slate-500">No lens matches “{q}”.</div>}
                <div className="flex justify-end p-1"><button type="button" onClick={() => setOpen(false)} className="h-7 px-3 rounded-lg border border-slate-200 text-[12px] inline-flex items-center gap-1"><X size={12} /> Close</button></div>
              </div>
            )}
          </div>}
        </div>

        {!locked && brands.length > 1 && (
          <div className="flex gap-1.5 overflow-x-auto pb-0.5 whitespace-nowrap" aria-label="Brands">
            <button type="button" onClick={() => { setBrand(""); setOpen(true); }} className={`h-7 px-3 rounded-full border text-[12.5px] ${!brand ? "bg-slate-900 text-white border-slate-900" : "bg-white border-slate-200"}`}>All brands</button>
            {brands.map((b) => <button key={b} type="button" onClick={() => { setBrand(b); setOpen(true); }} className={`h-7 px-3 rounded-full border text-[12.5px] ${brand === b ? "bg-slate-900 text-white border-slate-900" : "bg-white border-slate-200"}`}>{b}</button>)}
          </div>
        )}

        {group && (
          <div className="flex gap-1.5 overflow-x-auto w-full pb-1" role="tablist" aria-label="Ranges">
            {group.ranges.filter((r) => !locked || String(r.product_id) === String(productId)).map((r) => {
              const n = inRange(r.product_id), on = String(r.product_id) === String(productId);
              return (
                <button key={r.product_id} type="button" role="tab" aria-selected={on} onClick={() => onRange(String(r.product_id), lt)}
                  className={`shrink-0 h-8 px-3.5 rounded-lg border-[1.5px] text-[14px] font-semibold whitespace-nowrap ${on ? "bg-blue-600 border-blue-600 text-white" : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"}`}>
                  {niceLabel(r.range_label)}{n > 0 && <span className="ml-1.5 text-[11px] font-bold bg-yellow-300 text-black rounded-md px-1.5">{n}</span>}
                </button>
              );
            })}
          </div>
        )}

        {cr && (
          <div className={`flex flex-wrap items-center gap-x-5 gap-y-1 px-3 py-1.5 rounded-lg border text-[13px] ${toneCls[crTone]}`}>
            <span>Credit free now <b>{inr(Math.max(0, cr.free))}</b></span>
            <span>Cart <b>{inr(cr.cart)}</b> <span className="text-[11px] opacity-70">with GST</span></span>
            <span>Left after this cart <b className={left < 0 ? "text-rose-700" : ""}>{inr(left)}</b></span>
            {crTone === "blue" && <span className="inline-flex items-center gap-1"><Info size={14} /> Cash account: collect payment before dispatch</span>}
            {crTone === "bad" && <span className="inline-flex items-center gap-1"><AlertTriangle size={14} /> Credit limit reached: this cart is {inr(-left)} over the free credit. You can go on; the order will wait for a reviewer to approve the extra amount.</span>}
            {crTone === "warn" && <span className="inline-flex items-center gap-1"><AlertTriangle size={14} /> Close to the end of the credit: {inr(left)} left after this cart.</span>}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
          <span><b>Fill a block:</b> drag across boxes to select them.</span>
          <span className={box ? "" : "text-slate-400"}>{box && boxInfo ? <>From <b>{label(box.r0, box.c0)}</b> to <b>{label(box.r1, box.c1)}</b> · {boxInfo.n} power{boxInfo.n === 1 ? "" : "s"} ({boxInfo.okN} can be ordered)</> : "No block selected"}</span>
          <input id="oem-fill" value={fill} onChange={(e) => setFill(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") doFill(); }} inputMode="decimal" placeholder="pairs" className="w-20 h-8 px-2 border border-slate-200 rounded-lg text-center" />
          <button type="button" disabled={!box} onClick={doFill} className="vw-btn-primary h-8 px-3 rounded-lg text-[12.5px] font-semibold disabled:opacity-40">Fill</button>
          <button type="button" disabled={!box} onClick={() => setSel(null)} className="h-8 px-3 rounded-lg border border-slate-200 text-[12.5px] font-semibold disabled:opacity-40">Clear selection</button>
          <span className="flex-1" />
          <span className="flex flex-wrap items-center gap-3 text-[12px] text-slate-600">
            <span className="inline-flex items-center gap-1"><i className="w-3 h-3 rounded-sm bg-blue-100 border-2 border-blue-700" />Entered</span>
            <span className="inline-flex items-center gap-1"><i className="w-3 h-3 rounded-sm bg-emerald-100 border border-emerald-400" />Available</span>
            <span className="inline-flex items-center gap-1"><i className="w-3 h-3 rounded-sm bg-amber-100 border border-amber-400" />Low</span>
            <span className="inline-flex items-center gap-1"><i className="w-3 h-3 rounded-sm bg-slate-200 border border-slate-300" />Sold out</span>
            <span className="inline-flex items-center gap-1"><i className="w-3 h-3 rounded-sm bg-rose-100 border border-rose-300" />Not kept</span>
            <span className="inline-flex items-center gap-1"><i className="w-3 h-3 rounded-sm bg-[#f2e2c4] border border-[#e6d2a8]" />Not part of the chart</span>
          </span>
        </div>
        {msg && <div className={`px-3 py-2 rounded-lg border text-[13px] ${toneCls[msg.tone]}`}>{msg.text}</div>}
        {G?.blocked && <div className="px-3 py-2 rounded-lg border text-[13px] bg-amber-50 border-amber-200 text-amber-900">{G.blocked}</div>}
      </div>

      <div className="flex-1 overflow-auto px-3 sm:px-4 pb-3">
        <div className="sticky top-0 left-0 z-20 w-full bg-white flex flex-wrap justify-center items-center gap-4 py-2 text-[15px]">
          <span className="inline-flex items-center gap-2 font-semibold">Selected power
            <b className="inline-block text-[22px] leading-tight px-3.5 py-1 rounded-xl bg-yellow-200 text-black border-2 border-amber-500 min-w-[160px] text-center">{activeCell ? formatPower(activeCell) : "click or move to a box"}</b>
          </span>
          {seesMoney && G && <span className="text-[13px] text-slate-500">{G.price_per_pair != null ? `${inr(G.price_per_pair)} a pair` : "Price on request"}</span>}
          <span className="text-[13px]">This range: <b>{total}</b> pairs</span>
        </div>
        {!G ? (
          <div className="py-16 text-center text-slate-400 text-[13px]">Loading the matrix…</div>
        ) : !G.rows.length ? (
          <div className="py-16 text-center text-slate-500 text-[13px]">This range has no powers in the stock chart yet.</div>
        ) : (
          <table className="border-separate select-none mx-auto" style={{ borderSpacing: 3 }} data-testid="oem">
            <thead>
              <tr>
                <th className="sticky top-[52px] left-0 z-[12] bg-slate-100 text-[13px] font-bold text-black px-2 py-1.5 rounded text-right whitespace-nowrap">{G.corner}</th>
                {G.cols.map((c, j) => <th key={c.key} className={`sticky top-[52px] z-[11] text-[13px] font-bold px-1 py-1.5 rounded text-black ${active?.c === j ? "bg-yellow-200 outline outline-2 outline-amber-500" : "bg-slate-100"}`} style={{ width: boxW }}>{niceLabel(c.label)}</th>)}
                <th className="sticky top-[52px] z-[11] bg-slate-100 text-[12px] font-bold px-2 py-1.5 rounded">TOTAL</th>
              </tr>
            </thead>
            <tbody>
              {G.rows.map((row, i) => {
                let rowSum = 0;
                const tds = G.cols.map((col, j) => {
                  const cell = G.cells[`${row.key}|${col.key}`];
                  if (!cell) return <td key={col.key} className="rounded bg-[#f2e2c4]" style={{ width: boxW }} title="Excluded: not part of this chart" onMouseDown={() => down(i, j)} onMouseEnter={() => enter(i, j)} />;
                  const qn = qtyMap.get(pk(cell)) || 0;
                  rowSum += qn;
                  const k = `${i}|${j}`;
                  const marked = inBox(i, j);
                  const isAct = active && active.r === i && active.c === j;
                  const title = `${formatPower(cell)} · ${STATUS_TEXT[cell.status] || ""}`;
                  if (!cell.can_order) {
                    const tone = cell.status === "na" ? "bg-rose-50 border-rose-200 text-rose-600" : "bg-slate-100 border-slate-200 text-slate-400";
                    return (
                      <td key={col.key} title={title} onMouseDown={() => down(i, j)} onMouseEnter={() => enter(i, j)}
                        className={`h-[42px] rounded border text-center text-[12px] font-semibold ${marked ? "bg-violet-200 border-violet-400" : tone}`} style={{ width: boxW, minWidth: boxW, maxWidth: boxW }}>
                        {cell.status === "na" ? "N/A" : "—"}
                      </td>
                    );
                  }
                  const tone = qn ? "bg-blue-100 border-2 border-blue-700" : cell.status === "low" ? "bg-amber-50 border border-amber-300" : "bg-emerald-50 border border-emerald-300";
                  return (
                    <td key={col.key} title={title} onMouseDown={() => down(i, j)} onMouseEnter={() => enter(i, j)}
                      className={`h-[42px] p-0 rounded ${marked ? "bg-violet-200 border border-violet-500" : tone} ${isAct ? "ring-4 ring-amber-400 ring-inset" : ""}`} style={{ width: boxW, minWidth: boxW, maxWidth: boxW }}>
                      <input ref={(el) => { if (el) inputs.current[k] = el; else delete inputs.current[k]; }}
                        value={draft.k === k ? draft.v : qn ? String(qn) : ""}
                        onChange={(e) => setOne(i, j, e.target.value)}
                        onFocus={(e) => { setActive({ r: i, c: j }); setDraft({ k, v: qn ? String(qn) : "" }); e.target.select(); }}
                        onBlur={() => setDraft((d) => (d.k === k ? { k: null, v: "" } : d))}
                        onKeyDown={(e) => onKey(e, i, j)}
                        inputMode="decimal" aria-label={formatPower(cell)}
                        className="w-full h-full bg-transparent text-center text-[17px] font-bold text-black outline-none px-0.5" style={{ minWidth: "4ch" }} />
                    </td>
                  );
                });
                return (
                  <tr key={row.key}>
                    <th className={`sticky left-0 z-[5] text-[13px] font-bold px-2 rounded text-right whitespace-nowrap text-black ${active?.r === i ? "bg-yellow-200 outline outline-2 outline-amber-500" : "bg-slate-100"}`}>{niceLabel(row.label)}</th>
                    {tds}
                    <td className="text-[13px] font-bold text-slate-700 px-2 text-right">{rowSum || ""}</td>
                  </tr>
                );
              })}
              <tr>
                <th className="sticky left-0 z-[5] bg-slate-100 text-[13px] font-bold text-black px-2 py-1.5 rounded text-right">TOTAL</th>
                {G.cols.map((c, j) => <td key={c.key} className="bg-slate-100 rounded text-center text-[13px] font-bold text-slate-700">{colTotal(j) || ""}</td>)}
                <td className="bg-slate-100 rounded text-right px-2 text-[13px] font-bold text-blue-700">{total || ""}</td>
              </tr>
            </tbody>
          </table>
        )}
      </div>

      <div className="px-4 sm:px-5 py-2.5 border-t border-slate-200 bg-white flex flex-wrap items-center gap-3">
        <span className="text-[12px] text-slate-500 flex-1 min-w-[240px]">↑ ↓ ← → move between boxes, Enter moves down; typing replaces the number. Stock figures are not shown here: a quantity above what can be ordered is refused with a message. The Smart Cart is on the New Order screen: press Back to review before placing the order.</span>
        <button type="button" onClick={onClose} className="vw-btn-primary h-10 px-5 rounded-lg text-[13px] font-semibold">Done · review in the Smart Cart</button>
      </div>
    </div>
  );
}
