import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Info, Loader2, MapPin, Plus } from "lucide-react";
import { productApi } from "@/services/productApi";
import { notify } from "@/lib/notify";
import { lensTypeLabel } from "@/lib/terms";
import { Modal } from "@/pages/tasks/Tasks";
import { AddBrandModal } from "@/components/products/AddBrandModal";
import { SearchSelect } from "@/components/common/SearchSelect";
import { btnCls, EnvelopeField, Field, grid4, GST_HINT, inCls, NumberField, people, priCls, SelectField, signed, TextField, toOptions, UNITS } from "./productFormParts";

// Products › New product (manual 21.2): three steps, every field required. The lens type comes first
// because every list after it shows only that type. The name is built from its parts. The draft is
// kept while City Exclusives is open, and until Cancel.
const DRAFT = "voc_new_product_draft";
const EMPTY = { step: 1, lt: "", parent: "", idx: "", coat: "", size: "", brand: "", pr: "", gq: "", gr: "", ps: "", pick: "", gst: "", unit: "", env: null, moq: "", og: "none", sup: "", floor: "", rack: "", shelf: "", buy: "", prices: {} };
const TYPES = ["Single Vision", "KT", "Progressive", "RX"];
const STEPS = ["Lens type", "Name and power range", "Details"];

export const newProductDraft = () => {
  try { return JSON.parse(sessionStorage.getItem(DRAFT) || "null"); } catch { return null; }
};
const keepDraft = (f) => {
  try {
    if (f) { sessionStorage.setItem(DRAFT, JSON.stringify(f)); } else { sessionStorage.removeItem(DRAFT); }
  } catch { /* private mode */ }
};

export function NewProduct({ onClose }) {
  const navigate = useNavigate();
  const [F, setF] = useState(() => ({ ...EMPTY, ...(newProductDraft() || {}) }));
  const [opt, setOpt] = useState(null);
  const [addBrand, setAddBrand] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (patch) => setF((x) => ({ ...x, ...patch }));

  const load = () => productApi.productFormOptions().then((r) => setOpt(r.data));
  useEffect(() => {
    load().catch((e) => { notify.error(e.message || "Could not open the product form."); onClose(); });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (F.lt) { keepDraft(F); } }, [F]);

  const rx = F.lt === "RX";
  const purchase = !!opt?.rights?.purchase;
  const parent = opt?.products.find((p) => p.item_code === F.parent) || null;
  const kind = F.lt === "Single Vision" ? "SV" : "KT";
  const ranges = useMemo(
    () => (opt?.power_ranges || []).filter((r) => r.lens_type === kind && (!F.idx || !r.index || Number(r.index) === Number(F.idx))),
    [opt, kind, F.idx]
  );
  const range = ranges.find((r) => String(r._id) === F.pr) || null;

  if (!opt) {
    return <Modal title="New product" onClose={onClose} wide><div className="p-10 text-center text-slate-400"><Loader2 className="inline animate-spin mr-2" size={16} />Loading…</div></Modal>;
  }

  const name = parent && !parent.from_parts
    ? [parent.name, range?.name].filter(Boolean).join(" · ")
    : [F.brand, F.idx ? Number(F.idx).toFixed(2) : "", F.coat, F.size ? `${F.size} mm` : "", range?.name].filter(Boolean).join(" ");

  const chooseType = (lt) => set({ ...(lt === F.lt && !F.parent ? {} : { pr: "", coat: "", parent: "", idx: F.parent ? "" : F.idx, brand: F.parent ? "" : F.brand }), lt, step: 2 });

  // A new range of a product we already have: its own details come filled in.
  const chooseParent = async (code) => {
    const p = opt.products.find((x) => x.item_code === code);
    if (!p) {
      set({ parent: "" });
      return;
    }
    try {
      const v = (await productApi.productEditData(p.first_range_id)).data.values;
      set({
        parent: code, lt: p.lens_type, idx: String(p.index || ""), coat: p.coating, brand: p.brand, size: p.diameter ? String(p.diameter) : "", pr: "", step: 2,
        gq: v.grade_quantity, gr: v.grade_rate, ps: v.purchase_status, pick: v.picker_id, gst: v.gst_percent === "" ? "" : String(v.gst_percent), unit: v.sale_unit, env: v.envelope?.url ? v.envelope : null,
        sup: v.supplier_id || "", buy: v.purchase_price ? String(v.purchase_price) : ""
      });
    } catch (e) {
      notify.error(e.message || "Could not read that product.");
    }
  };

  const missing = () => {
    const need = F.step === 1
      ? [["lt", "Lens type"]]
      : F.step === 2
        ? [["idx", "Index"], ...(parent ? [] : [["coat", "Coating"]]), ["size", "Size"], ["brand", "Brand"], ["pr", "Power range"]]
        : [["gq", "Grade by quantity"], ["gr", "Grade by rate"], ["ps", "Purchase status"], ...(rx ? [] : [["pick", "Staff responsible for picking"]]), ["gst", "GST %"], ["unit", "Count unit"], ["env", "Envelope design (PDF)"],
          ...(purchase ? [...(rx ? [] : [["moq", "MOQ in pairs"]]), ["sup", "Fixed supplier"]] : []),
          ...(rx ? [] : [["floor", "Placement: floor"], ["rack", "Rack"], ["shelf", "Shelf"]]),
          ...(purchase ? [["buy", "Purchase price"]] : [])];
    const out = need.filter(([k]) => F[k] === "" || F[k] === null || F[k] === undefined).map(([, l]) => l);
    if (F.step === 3) {
      opt.price_lists.forEach((b) => b.lists.forEach((l) => {
        if (!(Number(F.prices?.[b.entity]?.[l.key]) > 0)) { out.push(`price ${l.name} (${b.entity.split(" ")[0]})`); }
      }));
    }
    return out;
  };
  const next = () => {
    const m = missing();
    if (m.length) {
      notify.error(`Required: ${m.join(", ")}`);
      return;
    }
    set({ step: F.step + 1 });
  };
  const cancel = () => { keepDraft(null); onClose(); };

  const save = async () => {
    const m = missing();
    if (m.length) {
      notify.error(`Required: ${m.join(", ")}`);
      return;
    }
    setBusy(true);
    try {
      const body = {
        item_code: F.parent || "", lens_type: F.lt, index: Number(F.idx), coating: F.coat, diameter: Number(F.size), brand: F.brand, power_range_id: F.pr,
        grade_quantity: F.gq, grade_rate: F.gr, purchase_status: F.ps, gst_percent: Number(F.gst), sale_unit: F.unit, envelope: { name: F.env.name, url: F.env.url }, prices: F.prices
      };
      if (!rx) {
        body.picker_id = F.pick;
        body.placement = { floor: Number(F.floor), rack: F.rack, shelf_from: Number(F.shelf), shelf_to: Number(F.shelf) };
      }
      if (purchase) {
        body.supplier_id = F.sup;
        body.purchase_price = Number(F.buy);
        if (!rx) { body.moq_pairs = Number(F.moq); }
      }
      const r = await productApi.createProduct(body);
      keepDraft(null);
      notify.success(r.message);
      notify.success(`${r.data.name} created. Set city exclusives for it in Customers › City Exclusives.`);
      onClose();
      navigate({ to: "/products/$id", params: { id: String(r.data._id) } });
    } catch (e) {
      notify.error(e.message || "The product was not created.");
    } finally {
      setBusy(false);
    }
  };

  const openExclusives = () => { keepDraft(F); navigate({ to: "/city-exclusives", search: { np: 1 } }); };
  const setPrice = (entity, key, v) => set({ prices: { ...F.prices, [entity]: { ...(F.prices?.[entity] || {}), [key]: v } } });

  return (
    <>
      <Modal title="New product" wide onClose={onClose}
        sub="Every field is required. The product appears on every main price list automatically."
        footer={<>
          {F.step > 1 ? <button type="button" className={btnCls} onClick={() => set({ step: F.step - 1 })}>Back</button> : <button type="button" className={btnCls} onClick={cancel}>Cancel</button>}
          {F.step < 3
            ? <button type="button" className={priCls} onClick={next}>Next</button>
            : <button type="button" className={priCls} disabled={busy} onClick={save}>{busy && <Loader2 size={14} className="animate-spin" />}Create product</button>}
        </>}>
        <div className="p-5 flex flex-col gap-4 text-[13px]">
          <div className="flex flex-wrap gap-1.5">
            {STEPS.map((t, i) => <span key={t} className={`text-[12px] font-semibold px-2.5 py-1 rounded-full ${F.step === i + 1 ? "bg-emerald-50 text-emerald-700" : F.step > i + 1 ? "bg-blue-50 text-blue-700" : "bg-slate-100 text-slate-500"}`}>{i + 1} · {t}</span>)}
          </div>

          {F.step === 1 && <>
            <p className="text-[12.5px] text-slate-500">Choose the lens type first: every list after this shows only that type.</p>
            <div className="flex flex-wrap gap-2">
              {TYPES.map((t) => <button key={t} type="button" className={F.lt === t && !F.parent ? priCls : btnCls} onClick={() => chooseType(t)}>{lensTypeLabel(t)}</button>)}
            </div>
            {opt.products.length > 0 && <div className="rounded-xl border border-slate-200 p-3">
              <Field label="Or: a new range of a product you already have" hint="It keeps its item code, lens type, brand, index and coating. You give the new power range, its place and its prices.">
                <SearchSelect inputClassName={inCls} ariaLabel="Product" placeholder="Product name or item code" value={F.parent} onChange={chooseParent}
                  options={[{ value: "", label: "—" }, ...opt.products.map((p) => ({ value: p.item_code, label: `${p.name} · ${p.item_code}`, group: p.ranges.join(", ") }))]} />
              </Field>
            </div>}
          </>}

          {F.step === 2 && <>
            {parent && <p className="rounded-xl bg-slate-50 px-3 py-2 text-[12.5px] text-slate-600">New range of <b>{parent.name}</b> ({parent.item_code}). It has: {parent.ranges.join(", ")}.</p>}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <SelectField label="Index" req disabled={!!parent} value={F.idx} onChange={(v) => set({ idx: v, pr: "" })} options={opt.indexes.map((i) => ({ value: String(i), label: Number(i).toFixed(2) }))} />
              <SelectField label="Coating" req={!parent} disabled={!!parent} value={F.coat} onChange={(v) => set({ coat: v })} options={parent ? [{ value: F.coat, label: F.coat || "—" }] : toOptions(opt.coatings[kind])} />
              <SelectField label="Size (diameter mm)" req value={F.size} onChange={(v) => set({ size: v })} options={opt.sizes.map((s) => ({ value: String(s), label: String(s) }))} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <SelectField label="Brand" req disabled={!!parent} value={F.brand} onChange={(v) => set({ brand: v })} options={toOptions(opt.brands)} />
                {!parent && <button type="button" onClick={() => setAddBrand(true)} className="mt-1 text-[12px] font-semibold text-blue-600 inline-flex items-center gap-1"><Plus size={12} />Add a brand</button>}
              </div>
              <SelectField label="Power range" req value={F.pr} onChange={(v) => set({ pr: v })} options={ranges.map((r) => ({ value: String(r._id), label: `${r.code} · ${r.name}` }))}
                hint={ranges.length ? "" : "No power range of this type yet. A reviewer or an owner adds it in Purchasing › Power ranges."} />
              <Field label="Sphere and cylinder">
                <div className="text-[12.5px] text-slate-700 pt-2">
                  {range ? `SPH ${signed(range.sph_from)} to ${signed(range.sph_to)} · CYL ${signed(range.cyl_from)} to ${signed(range.cyl_to)}${kind === "KT" ? ` · ADD ${signed(range.add_from)} to ${signed(range.add_to)}${range.axis ? ` · axis ${range.axis}` : ""}` : ""} · ${range.powers} powers` : "from the power range"}
                </div>
              </Field>
            </div>
            <div className="rounded-xl border border-blue-100 bg-blue-50 px-3 py-2.5 flex items-start gap-2 text-blue-900">
              <Info size={15} className="shrink-0 mt-0.5" />
              <div><b>Name (built automatically):</b> {name || "…"}<br /><span className="text-[12px] text-slate-500">{parent && !parent.from_parts ? "This product keeps the name from the price file; the range stands beside it." : "Order Brand + Index + Coating + Size + Power range."}</span></div>
            </div>
          </>}

          {F.step === 3 && <>
            <p className="rounded-xl bg-slate-50 px-3 py-2 text-[12.5px] text-slate-700"><b>{name}</b></p>
            {rx && <p className="text-[12.5px] text-slate-500">An RX lens is made at the lab and never kept in stock: MOQ, order-together group, place on the racks and picking staff are not asked for. The supplier is the lab.</p>}
            {!purchase && <p className="text-[12.5px] text-slate-500">The purchase details (supplier, purchase price{rx ? "" : ", MOQ and order-together group"}) are filled in by the purchase reviewer, who gets a task. The product stays out of purchasing until then.</p>}
            <div className={grid4}>
              <SelectField label="Grade by quantity" req value={F.gq} onChange={(v) => set({ gq: v })} options={toOptions(opt.grades)} />
              <SelectField label="Grade by rate" req value={F.gr} onChange={(v) => set({ gr: v })} options={toOptions(opt.grades)} />
              <SelectField label="Purchase status" req value={F.ps} onChange={(v) => set({ ps: v })} options={toOptions(opt.purchase_statuses)} />
              {!rx && <SelectField label="Staff responsible for picking" req value={F.pick} onChange={(v) => set({ pick: v })} options={people(opt.pickers)} />}
            </div>
            <div className={grid4}>
              <Field label="City exclusives" className="sm:col-span-2">
                <div className="flex flex-wrap items-center gap-2">
                  {opt.rights.city_exclusives && <button type="button" className={btnCls} onClick={openExclusives}><MapPin size={14} />Open City Exclusives</button>}
                  <small className="text-slate-500 text-[11.5px] flex-1 min-w-[180px]">City-wise rules are kept only in City Exclusives{opt.rights.city_exclusives ? ": choose a city and its allowed customers there. Your draft stays open." : ". The Sales Reviewer or an owner sets them."}</small>
                </div>
              </Field>
              <NumberField label="GST %" req hint={GST_HINT} placeholder="12" value={F.gst} onChange={(e) => set({ gst: e.target.value })} />
              <SelectField label="Count unit" req value={F.unit} onChange={(v) => set({ unit: v })} options={toOptions(UNITS)} />
            </div>
            <div className={grid4}>
              <EnvelopeField req value={F.env} onChange={(env) => set({ env })} />
              {purchase && !rx && <NumberField label="MOQ in pairs" req placeholder="300" step="1" value={F.moq} onChange={(e) => set({ moq: e.target.value })} />}
              {purchase && !rx && <SelectField label="Order-together group" req value={F.og} onChange={(v) => set({ og: v })} options={[{ value: "none", label: "None (orders alone)" }]} />}
              {purchase && <SelectField label={rx ? "Fixed supplier (the lab)" : "Fixed supplier"} req value={F.sup} onChange={(v) => set({ sup: v })} options={people(opt.suppliers)} />}
            </div>
            <div className={grid4}>
              {!rx && <>
                <SelectField label="Placement: floor" req value={F.floor} onChange={(v) => set({ floor: v })} options={opt.floors.map((f) => ({ value: String(f), label: String(f) }))} />
                <TextField label="Rack" req placeholder="A1" maxLength={20} value={F.rack} onChange={(e) => set({ rack: e.target.value.toUpperCase() })} />
                <NumberField label="Shelf" req placeholder="3" step="1" value={F.shelf} onChange={(e) => set({ shelf: e.target.value })} />
              </>}
              {purchase && <NumberField label="Purchase price ₹ a pair" req value={F.buy} onChange={(e) => set({ buy: e.target.value })} />}
            </div>
            <b className="text-slate-900">Price on every main price list (₹ a pair)</b>
            {opt.price_lists.map((b) => (
              <div key={b.entity}>
                <div className="text-[12px] font-semibold text-slate-500 mb-1.5">{b.entity}</div>
                <div className={grid4}>
                  {b.lists.map((l) => <NumberField key={l.key} label={l.name} req step="1" value={F.prices?.[b.entity]?.[l.key] ?? ""} onChange={(e) => setPrice(b.entity, l.key, e.target.value)} />)}
                </div>
              </div>
            ))}
            {purchase && !rx && <p className="text-[12px] text-slate-500">MOQ is counted from the last purchase order; when the pairs sold since then reach it, the purchase team is told.</p>}
          </>}
        </div>
      </Modal>
      <AddBrandModal isOpen={addBrand} onClose={() => setAddBrand(false)} onBrandCreated={(b) => { load().catch(() => {}); if (b?.name) { set({ brand: b.name }); } }} />
    </>
  );
}
