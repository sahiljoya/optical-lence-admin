import { memo, useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, Loader2, Plus, Search, X } from "lucide-react";
import { SearchSelect } from "@/components/common/SearchSelect";
import { inventoryApi } from "@/services/inventoryApi";
import { num } from "@/lib/format";
import { notify } from "@/lib/notify";
import { Modal } from "@/pages/purchasing/shared";
import { btnCls, btnPrimary, btnSm, Card, ErrorNote, Field, hintCls, How, inputCls, linkCls, Note, onlyDigits, PageHead, plural, Tabs, useFilters, useList, whenOf } from "./shared";

// Rack view (manual 23.7, 23.47): the picture of every running rack, shelf by shelf and box by box.
// B01 is bottom left. Layout, words and actions as in the simulator. A box changes no stock; for a
// range with a Builder plan it changes the Rack Master (the server does it).
const KEYS = ["floor", "rack"];
const FLOORS = [["1", "Floor 1"], ["2", "Floor 2"], ["3", "Floor 3"]];
const COLOUR = { ok: "bg-emerald-100", low: "bg-amber-100", empty: "bg-rose-100", na: "bg-slate-200" };
const LEGEND = [["bg-emerald-100", "Stock on the rack"], ["bg-amber-100", "Low"], ["bg-rose-100", "Empty on the rack"], ["bg-slate-200", "Not kept"], ["bg-slate-50", "Empty box"]];
const codeOf = (rack, shelf, slot) => `${rack}-SH${shelf}${slot === undefined || slot === null ? "" : `-B${String(slot + 1).padStart(2, "0")}`}`;
const limit = (text, usual, max) => Math.max(1, Math.min(max, Math.round(Number(text) || usual)));
const num80 = `${inputCls} w-full tabular-nums`;
const Num = ({ label, value, onChange, width = "w-16" }) => <Field label={label} className={width}><input inputMode="numeric" maxLength={3} className={num80} value={value} onChange={(e) => onChange(onlyDigits(e.target.value))} /></Field>;

// One shelf. Clicks and drags are handled by the list around it (data-shelf, data-slot).
const Shelf = memo(function Shelf({ rack, shelf, names, edit, marked, target, moving, onSize, busy }) {
  const [size, setSize] = useState(null);
  const at = new Map(shelf.boxes.map((b) => [b.slot, b]));
  const tiles = [];
  for (let row = shelf.high - 1; row >= 0; row -= 1) {
    for (let col = 0; col < shelf.across; col += 1) {
      const slot = row * shelf.across + col, box = at.get(slot), full = box && !box.empty;
      const name = full ? `${names[box.product_id]} · ${box.power}${box.eye ? ` · ${box.eye} only` : ""}${box.pieces !== undefined ? ` · ${box.pieces} pieces` : ""}` : "empty";
      tiles.push(
        <button key={slot} type="button" data-shelf={shelf.shelf} data-slot={slot} draggable={edit || undefined} title={`${codeOf(rack, shelf.shelf, slot)} · ${name}`} aria-label={`${codeOf(rack, shelf.shelf, slot)} · ${name}`}
          className={`relative min-h-[44px] rounded-md border border-slate-200 px-0.5 py-1 flex flex-col items-center justify-center leading-tight cursor-pointer hover:border-blue-500 ${full ? COLOUR[box.colour] : "bg-slate-50"} ${target === slot ? "outline outline-[3px] outline-offset-1 outline-blue-500" : ""} ${moving === slot ? "outline-dashed outline-[3px] outline-orange-500" : ""}`}>
          {full ? <><b className="text-[11px] font-semibold tabular-nums text-slate-900">{box.lines[0]}</b><small className="text-[10px] text-slate-600">{box.lines[1]}{box.eye && ` ${box.eye}`}</small>{box.pieces !== undefined && <small className="text-[10px] font-bold text-slate-900">{num(box.pieces)} pcs</small>}</> : <small className="text-[10px] text-slate-400">empty</small>}
          {box?.hand && <i aria-label="tagged by hand" className="absolute top-[3px] right-[3px] w-1.5 h-1.5 rounded-full bg-blue-600" />}
        </button>
      );
    }
  }
  const save = async (body) => { if (await onSize({ shelf: shelf.shelf, ...body })) setSize(null); };
  return (
    <div id={`shelf-${shelf.shelf}`} className={`rounded-[10px] border p-2 mb-2.5 bg-white ${marked ? "border-blue-500 ring-[3px] ring-blue-100" : "border-slate-200"}`}>
      <div className="flex flex-wrap justify-between gap-2 mb-1.5 text-[12.5px]">
        <span><b className="text-[14px] text-slate-900">{codeOf(rack, shelf.shelf)}</b> <span className="text-slate-500">· {shelf.across} × {shelf.high}{shelf.own ? " (set for this shelf)" : ""}</span>{edit && !size && <> <button type="button" className={`${linkCls} !font-normal`} onClick={() => setSize([String(shelf.across), String(shelf.high)])}>Configure</button></>}</span>
        <span className="text-slate-500">{shelf.ranges.join(" / ") || "no range planned"}</span>
      </div>
      {size && (
        <div className="flex flex-wrap items-end gap-2 mb-2">
          <Num label="Across" value={size[0]} onChange={(v) => setSize([v, size[1]])} /><Num label="High" value={size[1]} onChange={(v) => setSize([size[0], v])} />
          <button type="button" className={`${btnPrimary} !h-8`} disabled={busy} onClick={() => save({ action: "shelf", across: limit(size[0], shelf.across, 20), high: limit(size[1], shelf.high, 12) })}>Save shelf</button>
          {shelf.own && <button type="button" className={btnSm} disabled={busy} onClick={() => save({ action: "default" })}>Use the rack’s usual size</button>}
          <button type="button" className={btnSm} onClick={() => setSize(null)}>Cancel</button>
          <span className={hintCls}>Boxes beyond the new size are not lost: they come back if the shelf is made bigger again.</span>
        </div>
      )}
      <div className="overflow-x-auto p-1 -m-1"><div className="grid gap-[3px]" style={{ gridTemplateColumns: `repeat(${shelf.across}, minmax(52px, 1fr))` }}>{tiles}</div></div>
    </div>
  );
});

function AddRack({ floor, racks, onClose, onAdded }) {
  const used = new Set(racks.map((r) => r.rack));
  const free = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((c) => `${c}${floor}`).find((n) => !used.has(n)) || "";
  const [v, setV] = useState({ rack: free, type: "SV", shelves: "10", across: "8", high: "4" });
  const [busy, setBusy] = useState(false);
  const put = (k) => (x) => setV((s) => ({ ...s, [k]: x }));
  const save = async () => {
    if (!v.rack.trim()) return notify.warning("Please fill this in: the rack name");
    setBusy(true);
    try {
      const r = await inventoryApi.changeRack({ action: "add", floor, rack: v.rack.trim(), type: v.type, shelves: limit(v.shelves, 10, 300), across: limit(v.across, 8, 20), high: limit(v.high, 4, 12) });
      notify.success(r.message);
      onAdded(r.data.rack);
    } catch (e) { notify.error(e.message); setBusy(false); }
  };
  return (
    <Modal title={`Add a rack on floor ${floor}`} subtitle="Give it a name and its shelves. Every shelf can be changed later, one by one." onClose={onClose}
      footer={<><button type="button" className={`${btnSm} h-9`} onClick={onClose}>Cancel</button><button type="button" className={btnPrimary} disabled={busy} onClick={save}>{busy && <Loader2 size={14} className="animate-spin" />}Add rack</button></>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Rack name *"><input autoFocus maxLength={6} className={`${inputCls} w-full uppercase`} value={v.rack} onChange={(e) => put("rack")(e.target.value)} /></Field>
        <Field label="Lenses kept"><select className={`${inputCls} w-full`} value={v.type} onChange={(e) => put("type")(e.target.value)}>{["SV", "KT", "PROG", "Mixed"].map((t) => <option key={t}>{t}</option>)}</select></Field>
      </div>
      <div className="grid grid-cols-3 gap-3"><Num width="" label="Shelves" value={v.shelves} onChange={put("shelves")} /><Num width="" label="Boxes across" value={v.across} onChange={put("across")} /><Num width="" label="Boxes high" value={v.high} onChange={put("high")} /></div>
      <p className={hintCls}>Places on it are written <i>name</i>-SH<i>shelf</i>, for example {free || `N${floor}`}-SH1. The name ends with the floor number (A1 is rack A on floor 1).</p>
    </Modal>
  );
}

// The panel of one box: what is in it, set it by hand, move it.
function BoxPanel({ at, lenses, onClose, onChanged, onMove }) {
  const { data: box, error, reload } = useList(() => inventoryApi.rackBox(at), [at.rack, at.shelf, at.slot]);
  const [v, setV] = useState(null); // { brand, item, range, key, eye, per_box, pieces }
  const [powers, setPowers] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!box) return;
    const c = box.content;
    setV(c ? { brand: c.brand, item: c.item_code, range: String(c.product_id), key: c.key, eye: c.eye, per_box: "", pieces: c.pieces === null ? "" : String(c.pieces) } : { brand: "", item: "", range: "", key: "", eye: "", per_box: "", pieces: "" });
  }, [box]);
  const range = v?.range || "";
  useEffect(() => {
    let on = true;
    setPowers(null);
    if (range) inventoryApi.rackPowers(range).then((p) => on && setPowers(p)).catch((e) => on && notify.error(e.message));
    return () => { on = false; };
  }, [range, box]);
  useEffect(() => { const esc = (e) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", esc); return () => window.removeEventListener("keydown", esc); }, [onClose]);

  const put = (patch) => setV((s) => ({ ...s, ...patch }));
  const act = async (call) => {
    setBusy(true);
    try {
      const r = await call();
      notify.success(r.message);
      if (r.data?.note) notify.info(r.data.note);
      await reload();
      onChanged();
    } catch (e) { notify.error(e.message); }
    setBusy(false);
  };
  const brands = useMemo(() => [...new Set(lenses.map((l) => l.brand))].sort(), [lenses]);
  const products = lenses.filter((l) => l.brand === v?.brand);
  const item = products.find((l) => l.item_code === v?.item);
  const eye = powers?.progressive ? v?.eye || "" : "";
  const unit = eye ? "pieces" : "pairs", Unit = eye ? "Pieces" : "Pairs";
  const managed = powers?.plans.includes(eye || "P");
  const own = powers && v?.key ? powers.sizes[`${eye}#${v.key}`] : undefined;
  const c = box?.content;
  const facts = c && [["Lens", c.lens], ["Range", [c.range, c.range_code].filter(Boolean).join(" · ")], ["Power", `${c.power}${c.eye ? ` · ${c.eye === "R" ? "right" : "left"} lenses only` : ""}`], c.pieces !== null && ["Pieces in the box", num(c.pieces)], ["On this rack", c.kept ? `${num(c.running)} pairs` : "Not kept (N/A)"], ["Godown 1 · Godown 2", !c.kept ? "—" : c.godown1 === null ? "Owner only" : `${num(c.godown1)} · ${num(c.godown2)}`], ["Set by", box.set_at && !c.builder ? `${box.set_by} · ${whenOf(box.set_at)}` : box.set_by]].filter(Boolean);
  const select = `${inputCls} w-full`;

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-slate-900/50" onClick={onClose} />
      <aside role="dialog" aria-modal="true" aria-label={codeOf(at.rack, at.shelf, at.slot)} className="absolute right-0 inset-y-0 w-[640px] max-w-full bg-slate-50 shadow-2xl flex flex-col">
        <header className="flex items-start gap-3 px-5 py-4 bg-white border-b border-slate-200">
          <div className="flex-1 min-w-0"><h2 className="text-[19px] font-bold text-slate-900">{codeOf(at.rack, at.shelf, at.slot)}</h2><p className={hintCls}>Floor {at.floor} · Rack {at.rack} · Shelf {at.shelf}{box && ` · row ${box.row} from the bottom, box ${box.column} from the left`}</p></div>
          <button type="button" aria-label="Close" onClick={onClose} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"><X size={18} /></button>
        </header>
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
          {error && <ErrorNote>{error}</ErrorNote>}
          {!box && !error && <p className={hintCls}><Loader2 size={14} className="inline animate-spin mr-1.5" />Loading…</p>}
          {box && v && (
            <>
              <Card title="In this box">
                {c ? <dl className="grid grid-cols-[140px_1fr] gap-x-4 gap-y-1.5 text-[13.5px]">{facts.map(([k, x]) => <div key={k} className="contents"><dt className="text-slate-500">{k}</dt><dd className="text-slate-900 break-words">{x}</dd></div>)}</dl>
                  : <p className="text-[13.5px] text-slate-600">Empty box.{box.set_at ? ` Marked by ${box.set_by}, ${whenOf(box.set_at)}.` : ""}</p>}
              </Card>
              {box.can_edit ? (
                <>
                  <Card title="What is in this box">
                    <p className={hintCls}>Set what is really in the box and how many pieces. Change the brand, product, range or power if it is different.</p>
                    <Field label="Brand"><select className={select} value={v.brand} onChange={(e) => put({ brand: e.target.value, item: "", range: "", key: "", eye: "" })}><option value="">Choose…</option>{brands.map((b) => <option key={b} value={b}>{b}</option>)}</select></Field>
                    <Field label="Product"><SearchSelect ariaLabel="Product" disabled={!v.brand} value={v.item} inputClassName={select} options={[{ value: "", label: "Choose…" }, ...products.map((l) => ({ value: l.item_code, label: l.name }))]} onChange={(code) => { const next = products.find((l) => l.item_code === code); put({ item: code, range: next?.ranges.length === 1 ? String(next.ranges[0]._id) : "", key: "", eye: "" }); }} /></Field>
                    <Field label="Range"><select className={select} disabled={!item} value={v.range} onChange={(e) => put({ range: e.target.value, key: "", eye: "" })}><option value="">Choose…</option>{(item?.ranges || []).map((r) => <option key={r._id} value={r._id}>{[r.range, r.code].filter(Boolean).join(" · ")}</option>)}</select></Field>
                    <Field label="Power"><SearchSelect ariaLabel="Power" disabled={!powers} value={powers ? v.key : ""} inputClassName={select} options={[{ value: "", label: "Choose…" }, ...(powers?.powers || []).map((p) => ({ value: p.key, label: p.text }))]} onChange={(key) => put({ key, per_box: "" })} /></Field>
                    {powers && v.key && (
                      <>
                        {powers.progressive && <Field label="Which lens is in the box"><select className={select} value={eye} onChange={(e) => put({ eye: e.target.value, per_box: "" })}><option value="">A pair (right and left together)</option><option value="R">Right lenses only (R/L area)</option><option value="L">Left lenses only (R/L area)</option></select></Field>}
                        {managed ? (
                          <div>
                            <Field label={`${Unit} in one box (Rack Master)`}><input inputMode="numeric" maxLength={4} className={`${select} disabled:bg-slate-100 disabled:text-slate-500`} disabled={!!own} value={own || v.per_box || (v.per_box === "" ? (eye ? 40 : 30) : "")} onChange={(e) => put({ per_box: onlyDigits(e.target.value) || null })} /></Field>
                            <p className={`${hintCls} mt-1`}>{own ? "This power is in the Rack Master already: the box size stays. " : "New power: type its box size. "}This box counts in the Rack Master: {unit} = boxes × {unit} in one box. Saving changes the Rack Master of this range.</p>
                          </div>
                        ) : <p className={hintCls}>This range has no Rack Master Builder plan yet, so this box does not change a Rack Master. Make the plan in the Rack Master Builder.</p>}
                      </>
                    )}
                    <div><Field label="Pieces in the box"><input inputMode="numeric" maxLength={5} placeholder="e.g. 24" className={select} value={v.pieces} onChange={(e) => put({ pieces: onlyDigits(e.target.value) })} /></Field>
                      <p className={`${hintCls} mt-1`}>What is written on or counted in this box. It does not change the stock figures: correct those with Correct stock or a stock count.</p></div>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className={`${btnPrimary} !h-10 disabled:cursor-not-allowed`} disabled={busy || !v.range || !v.key || !powers} onClick={() => act(() => inventoryApi.saveBox({ ...at, product_id: v.range, key: v.key, eye, per_box: own || Number(v.per_box) || null, pieces: v.pieces === "" ? null : Number(v.pieces) }))}>{busy && <Loader2 size={14} className="animate-spin" />}Save box</button>
                      <button type="button" className={btnCls} disabled={busy} onClick={() => act(() => inventoryApi.emptyBox(at))}>Mark empty</button>
                      {box.can_reset && <button type="button" className={btnCls} disabled={busy} onClick={() => act(() => inventoryApi.resetBox(at))}>Put back the plan{box.plan ? ` (${box.plan})` : ""}</button>}
                    </div>
                  </Card>
                  <Card title="Move this box">
                    <p className={hintCls}>Swap it with another box on this shelf. A box moves only inside its own shelf. You can also drag it on the rack.</p>
                    <button type="button" className={btnCls} onClick={onMove}>Move: then click the box to swap with</button>
                  </Card>
                </>
              ) : <Note>Only the owner, or a person the owner gave this right, can change boxes.</Note>}
            </>
          )}
        </div>
      </aside>
    </div>
  );
}

export function RackView() {
  const [f, set] = useFilters("/inventory/racks", KEYS);
  const { data, loading, error, reload } = useList(() => inventoryApi.racks({ floor: f.floor || 3, rack: f.rack }), [f.floor, f.rack]);
  const lenses = useList(() => inventoryApi.rackLenses(), []);
  const [q, setQ] = useState("");
  const [found, setFound] = useState(null);
  const [finding, setFinding] = useState(false);
  const [goal, setGoal] = useState(null); // { rack, shelf, slot } shown after a search
  const [panel, setPanel] = useState(null);
  const [moving, setMoving] = useState(null); // { shelf, slot }
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [size, setSize] = useState({});
  const drag = useRef(null);
  const floor = Number(f.floor || 3);
  const rack = data?.floor === floor ? data.rack : null;
  const edit = !!data?.can_edit;
  const name = rack?.rack;

  useEffect(() => { if (rack) setSize({ across: String(rack.across), high: String(rack.high), newAcross: String(rack.across), newHigh: String(rack.high), count: "1" }); }, [name, floor, rack?.across, rack?.high]); // eslint-disable-line react-hooks/exhaustive-deps
  // Once the right rack is on the screen, go to the shelf or box that was searched for.
  useEffect(() => {
    if (!goal || goal.rack !== name || !goal.shelf) return;
    const box = goal.slot === null || goal.slot === undefined ? null : document.querySelector(`[data-shelf="${goal.shelf}"][data-slot="${goal.slot}"]`);
    (box || document.getElementById(`shelf-${goal.shelf}`))?.scrollIntoView({ block: "center" });
  }, [goal, name]);

  const go = (nextFloor, nextRack = "") => { setMoving(null); set({ floor: String(nextFloor) === "3" ? "" : String(nextFloor), rack: nextRack }); };
  const jump = (to) => { setGoal(to); go(to.floor, to.rack); };
  const find = async () => {
    if (!q.trim()) return;
    setFinding(true);
    setFound(null);
    try {
      const r = await inventoryApi.findBoxes(q.trim());
      if (r.place) jump(r.place); else setFound(r);
    } catch (e) { notify.error(e.message); }
    setFinding(false);
  };
  const change = async (body) => {
    setBusy(true);
    try {
      const r = await inventoryApi.changeRack({ floor, rack: name, ...body });
      notify.success(r.message);
      if (body.action === "remove") set({ rack: "" }); else await reload();
      if (r.data.shelf) setGoal({ floor, rack: name, shelf: r.data.shelf, slot: null });
      setBusy(false);
      return true;
    } catch (e) { notify.error(e.message); setBusy(false); return false; }
  };
  const changeRef = useRef(change);
  changeRef.current = change;
  const onSize = useMemo(() => (body) => changeRef.current(body), []);
  const swap = async (from, to) => {
    if (from.shelf === to.shelf && from.slot === to.slot) return;
    if (from.shelf !== to.shelf) return notify.warning("A box moves only inside its own shelf");
    setBusy(true);
    try {
      await inventoryApi.swapBoxes({ floor, rack: name, shelf: from.shelf, slot: from.slot, to: to.slot });
      notify.success(`Swapped ${codeOf(name, from.shelf, from.slot)} and ${codeOf(name, to.shelf, to.slot)}`);
      await reload();
    } catch (e) { notify.error(e.message); }
    setBusy(false);
  };
  const tileOf = (e) => { const t = e.target.closest?.("[data-slot]"); return t ? { shelf: Number(t.dataset.shelf), slot: Number(t.dataset.slot) } : null; };
  const click = (e) => {
    const at = tileOf(e);
    if (!at) return;
    if (moving) { setMoving(null); swap(moving, at); return; }
    setPanel({ floor, rack: name, ...at });
  };
  const put = (k) => (v) => setSize((s) => ({ ...s, [k]: v }));
  const usual = () => ({ across: limit(size.across, 8, 20), high: limit(size.high, 4, 12) });

  return (
    <>
      <PageHead back={false} title="Rack view" subtitle="A picture of every running-stock rack: shelf by shelf, box by box. Search a place or a lens, click a box to see or tag it, and drag boxes to match the real shelf." />
      <How title="How the rack view works">
        <li>Each shelf holds boxes in rows, usually 8 across and 4 high. Any shelf can be set to its own size (Configure on the shelf); a whole rack can be set at once; shelves and whole racks can be added. Boxes sit on the shelf floor: B01 is bottom left, the bottom row fills first (left to right), then the row above, so a part-full shelf has its boxes at the bottom, as on the real rack.</li>
        <li>At the start, each range’s shelves (Locations) are filled with its kept powers in matrix order. Change it to match the real shelf: drag a box onto another to swap them, or press Move on a box and then click where it goes.</li>
        <li>Click a box to tag what is in it by hand (brand, product, range, power), mark it empty, or put back the planned content. Every change is in the activity log.</li>
        <li>Colours: green has stock on the rack, amber is low ({rack?.low_at ?? 5} pairs or fewer), red is empty on the rack, grey is not kept (N/A). A blue dot means tagged or moved by hand.</li>
      </How>
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="vw-card p-4 sm:p-5">
        <form className="flex flex-wrap items-end gap-2.5" onSubmit={(e) => { e.preventDefault(); find(); }}>
          <Field label="Find a place or a lens" className="flex-1 min-w-[260px]"><input maxLength={120} className={`${inputCls} w-full`} placeholder="A3-SH14, or a lens and power (SPH, CYL, ADD): Air Smart −2.00 −0.50" value={q} onChange={(e) => { setQ(e.target.value); if (!e.target.value) setFound(null); }} /></Field>
          <button type="submit" className={`${btnPrimary} !h-10`} disabled={finding}>{finding ? <Loader2 size={15} className="animate-spin" /> : <Search size={15} />}Find</button>
          <Tabs label="Floors" value={String(floor)} onChange={(v) => { setGoal(null); go(v); }} items={FLOORS} />
        </form>
        {found && (found.boxes.length ? (
          <div className="mt-3"><p className={`${hintCls} mb-1.5`}>{found.boxes.length}{found.more ? "+" : ""} boxes found</p>
            <div className="max-h-60 overflow-auto border border-slate-100 rounded-lg divide-y divide-slate-100">{found.boxes.map((b) => (
              <button key={b.code} type="button" className="w-full flex items-center gap-3 px-3 py-2 text-left hover:bg-slate-50 cursor-pointer" onClick={() => jump(b)}><span className="flex-1 min-w-0"><b className="block text-[13.5px] text-slate-900">{b.code}</b><small className="block text-[12px] text-slate-500">{b.text}</small></span><ChevronRight size={15} className="text-slate-300" /></button>
            ))}</div></div>
        ) : <div className="mt-3"><Note tone="warn">Nothing found. Type a place like A3-SH14, or a lens name and power.</Note></div>)}
      </div>

      <div className="flex flex-wrap gap-1.5 my-3">
        {data?.floor === floor && data.racks.map((r) => <button key={r.rack} type="button" aria-pressed={r.rack === name} onClick={() => { setGoal(null); go(floor, r.rack); }} className={r.rack === name ? `${btnPrimary} !h-8 !px-3 !text-[12.5px]` : btnSm}>Rack {r.rack}{r.type && ` · ${r.type}`}{r.by_hand > 0 && ` · ${num(r.by_hand)} by hand`}</button>)}
        {edit && <button type="button" className={`${btnSm} inline-flex items-center gap-1.5`} onClick={() => setAdding(true)}><Plus size={14} />Add a rack on floor {floor}</button>}
      </div>

      {!rack && <div className="vw-card py-12 text-center text-[13px] text-slate-500">{loading ? <><Loader2 size={15} className="inline animate-spin mr-1.5" />Loading…</> : "No racks on this floor"}</div>}
      {rack && (
        <div className={`vw-card overflow-hidden ${loading || busy ? "opacity-70" : ""}`} style={{ padding: 0 }}>
          <div className="px-4 pt-4 pb-2 flex justify-between items-start gap-3">
            <div><h2 className="text-[14.5px] font-bold text-slate-900">Floor {floor} · Rack {name}</h2>
              <p className={`${hintCls} mt-1`}>{num(rack.shelves)} shelves · {num(rack.places)} boxes · usually {rack.across} × {rack.high} a shelf{rack.different > 0 && ` · ${plural(rack.different, "shelf", "shelves")} set differently`} · {plural(rack.ranges, "range")} · {num(rack.by_hand)} boxes tagged or moved by hand{rack.added && " · added by hand"}</p></div>
            {edit && rack.can_remove && <button type="button" className={btnSm} disabled={busy} onClick={() => change({ action: "remove" })}>Remove this rack</button>}
          </div>
          {edit && (
            <div className="px-4 pb-3 mb-2.5 border-b border-slate-100 flex flex-wrap items-end gap-2">
              <b className="text-[13px] self-center mr-1 text-slate-800">Shelf size</b>
              <Num label="Across" value={size.across ?? ""} onChange={put("across")} /><Num label="High" value={size.high ?? ""} onChange={put("high")} />
              <button type="button" className={btnSm} disabled={busy} title="For every shelf that has no size of its own" onClick={() => change({ action: "usual", ...usual() })}>Set for all usual shelves</button>
              <button type="button" className={btnSm} disabled={busy} title="Every shelf of this rack, including those set differently" onClick={() => change({ action: "every", ...usual() })}>Set for every shelf</button>
              <span className="hidden lg:block w-px self-stretch bg-slate-200 mx-1.5" />
              <b className="text-[13px] self-center mr-1 text-slate-800">New shelves</b>
              <Num label="Across" value={size.newAcross ?? ""} onChange={put("newAcross")} /><Num label="High" value={size.newHigh ?? ""} onChange={put("newHigh")} /><Num label="How many" value={size.count ?? ""} onChange={put("count")} />
              <button type="button" className={`${btnPrimary} !h-8 !text-[12.5px]`} disabled={busy} onClick={() => change({ action: "more", across: limit(size.newAcross, rack.across, 20), high: limit(size.newHigh, rack.high, 12), count: limit(size.count, 1, 50) })}><Plus size={14} />Add shelves</button>
              {rack.shelves > 0 && rack.last_is_free && <button type="button" className={btnSm} disabled={busy} onClick={() => change({ action: "less" })}>Remove shelf {rack.shelves} (empty)</button>}
            </div>
          )}
          <div className="px-4 pb-2 text-[12.5px] text-slate-600 flex flex-wrap items-center gap-x-3.5 gap-y-1">
            {LEGEND.map(([cls, text]) => <span key={text} className="inline-flex items-center gap-1.5"><i className={`w-3.5 h-3.5 rounded border border-slate-200 ${cls}`} />{text}</span>)}
            {moving ? <b className="text-orange-600">Moving {codeOf(name, moving.shelf, moving.slot)}: click the box to swap with. <button type="button" className={linkCls} onClick={() => setMoving(null)}>Stop</button></b> : edit && <span className="text-slate-500">Drag a box onto another to swap them.</span>}
          </div>
          <div className="max-h-[70vh] overflow-auto px-4 pb-4" onClick={click}
            onDragStart={(e) => { drag.current = tileOf(e); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", "box"); }}
            onDragOver={(e) => { if (drag.current && tileOf(e)) e.preventDefault(); }}
            onDrop={(e) => { const to = tileOf(e), from = drag.current; drag.current = null; if (from && to) { e.preventDefault(); swap(from, to); } }}
            onDragEnd={() => { drag.current = null; }}>
            {rack.list.map((s) => {
              const here = goal?.rack === name && goal.shelf === s.shelf;
              return <Shelf key={`${name}-${s.shelf}`} rack={name} shelf={s} names={rack.names} edit={edit} busy={busy} onSize={onSize} marked={here} target={here ? goal.slot ?? null : null} moving={moving?.shelf === s.shelf ? moving.slot : null} />;
            })}
            {!rack.list.length && <p className="py-12 text-center text-[13px] text-slate-500"><b className="block text-slate-700">No shelves yet</b>{edit && "Add shelves above: boxes across, boxes high, how many."}</p>}
          </div>
        </div>
      )}
      {adding && <AddRack floor={floor} racks={data?.racks || []} onClose={() => setAdding(false)} onAdded={(r) => { setAdding(false); if (r === f.rack) reload(); else go(floor, r); }} />}
      {panel && <BoxPanel key={`${panel.rack}-${panel.shelf}-${panel.slot}`} at={panel} lenses={lenses.data?.list || []} onClose={() => setPanel(null)} onChanged={reload} onMove={() => { setMoving({ shelf: panel.shelf, slot: panel.slot }); setPanel(null); notify.info("Now click the box to swap with"); }} />}
    </>
  );
}
