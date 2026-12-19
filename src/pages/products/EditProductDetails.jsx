import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Box, Check, Edit, ImagePlus, Loader2, Lock, Tag } from "lucide-react";
import { productApi } from "@/services/productApi";
import { notify } from "@/lib/notify";
import { hasPermission } from "@/lib/permissions";
import { lensTypeLabel } from "@/lib/terms";
import { useConfirm } from "@/hooks/useConfirm";
import { Modal } from "@/pages/tasks/Tasks";
import { btnCls, EnvelopeField, Field, grid4, GST_HINT, GST, NumberField, people, priCls, SelectField, signed, TextField, toOptions, UNITS } from "./productFormParts";

// Products › Edit product details (manual 21.5). Every field of the new product form except the
// locked ones (item code, lens type, power range) and the prices (Price List Management). The first
// box and most of the second are the same for every range of the product; the MOQ and the location
// belong to the open range.
const RETURN_LABEL = { "Can Take": "Can take", Review: "Review", "Do Not Take": "Do not take" };
const Title = ({ icon: Icon, children }) => <span className="font-bold text-slate-900 inline-flex items-center gap-1.5"><Icon size={15} className="text-slate-400" />{children}</span>;
const none = [{ value: "", label: "—" }];

export function EditProductDetails({ productId, onClose, onSaved }) {
  const [d, setD] = useState(null);
  const [v, setV] = useState(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [newRange, setNewRange] = useState("");
  const { confirm, confirmDialog } = useConfirm();
  const set = (patch) => setV((x) => ({ ...x, ...patch }));
  const place = (patch) => setV((x) => ({ ...x, placement: { ...x.placement, ...patch } }));

  useEffect(() => {
    productApi
      .productEditData(productId)
      .then((r) => { setD(r.data); setV(r.data.values); })
      .catch((e) => { notify.error(e.message || "Could not open the product details."); onClose(); });
  }, [productId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!d || !v) {
    return <Modal title="Update Lens Series" onClose={onClose} wide><div className="p-10 text-center text-slate-400"><Loader2 className="inline animate-spin mr-2" size={16} />Loading…</div></Modal>;
  }
  const p = d.product;
  const opt = d.options;
  const purchase = opt.rights.purchase;
  const kind = p.lens_type === "Single Vision" ? "SV" : "KT";
  const otherRanges = opt.power_ranges.filter((r) => r.lens_type === kind && (!r.index || Number(r.index) === Number(d.values.index)) && r.name !== p.range);
  const gstOptions = [...new Set([...GST, ...(d.values.gst_percent === "" ? [] : [Number(d.values.gst_percent)])])].sort((a, b) => a - b);

  // Only what was changed is sent, so two people with the window open do not undo each other.
  const save = async () => {
    const body = {};
    Object.keys(v).forEach((k) => {
      if (JSON.stringify(v[k]) !== JSON.stringify(d.values[k])) { body[k] = v[k]; }
    });
    if (!Object.keys(body).length) {
      notify.success("Nothing was changed.");
      onClose();
      return;
    }
    setBusy(true);
    try {
      const r = await productApi.updateProduct(productId, body);
      notify.success(r.message);
      onSaved();
      onClose();
    } catch (e) {
      notify.error(e.message || "The details were not saved.");
    } finally {
      setBusy(false);
    }
  };

  const changeRange = async () => {
    const r = otherRanges.find((x) => String(x._id) === newRange);
    if (!r || !(await confirm(`${p.range} → ${r.name}. The powers of this range are made again from the new power range.`, { title: "Change the power range?", acceptLabel: "Change power range" }))) {
      return;
    }
    setBusy(true);
    try {
      const x = await productApi.changePowerRange(productId, newRange);
      notify.success(x.message);
      onSaved();
      onClose();
    } catch (e) {
      notify.error(e.message || "The power range was not changed.");
    } finally {
      setBusy(false);
    }
  };

  const choosePicture = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) {
      return;
    }
    if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) {
      notify.error("Choose a picture smaller than 5 MB.");
      return;
    }
    setUploading(true);
    try {
      const r = await productApi.uploadImage(file);
      set({ product_image: r.data?.imageUrl || r.imageUrl || v.product_image });
    } catch (err) {
      notify.error(err.message || "The picture was not uploaded.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <>
      <Modal title="Update Lens Series" wide onClose={onClose} sub={`Editing ${p.item_code || "product"} · ${p.name}`}
        footer={<>
          <button type="button" className={btnCls} onClick={onClose}>Cancel</button>
          <button type="button" className={priCls} disabled={busy || uploading} onClick={save}>{busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}Update Details</button>
        </>}>
        <div className="p-5 flex flex-col gap-4 text-[13px]">
          {p.purchase_details_missing && <p className="rounded-xl bg-amber-50 border border-amber-200 text-amber-900 px-3 py-2 text-[12.5px]"><b>Purchase details missing.</b> {purchase ? `Give the supplier, the purchase price${p.rx ? "" : " and the MOQ"}. ` : "The purchase reviewer fills them in. "}The product stays out of purchasing until then.</p>}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 p-4 flex flex-col gap-3">
              <Title icon={Edit}>Basic details</Title>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <SelectField label="Brand" value={v.brand} onChange={(x) => set({ brand: x })} options={toOptions([...new Set([...opt.brands, d.values.brand].filter(Boolean))])} />
                <TextField label="Item code" value={p.item_code || "No item code yet"} disabled readOnly />
                <TextField label="Power type" value={lensTypeLabel(p.lens_type)} disabled readOnly />
                <TextField label="Material" maxLength={60} value={v.base} onChange={(e) => set({ base: e.target.value })} />
                <TextField label="Coating" maxLength={60} value={v.coating} onChange={(e) => set({ coating: e.target.value })} />
                <SelectField label="Index" value={String(v.index)} onChange={(x) => set({ index: Number(x) })} options={opt.indexes.map((i) => ({ value: String(i), label: Number(i).toFixed(2) }))} />
                <SelectField label="Product status" value={v.product_status} onChange={(x) => set({ product_status: x })} options={toOptions(opt.product_statuses)} />
                <SelectField label="Return rule" value={v.return_status} onChange={(x) => set({ return_status: x })} options={opt.return_rules.map((r) => ({ value: r, label: RETURN_LABEL[r] || r }))} />
                <SelectField label="Stock grade" value={v.stock_grade} onChange={(x) => set({ stock_grade: x })} options={[{ value: "", label: "No grade (every shop)" }, ...opt.stock_grades.map((g) => ({ value: g.code, label: g.name }))]} />
                <Field label="Picture">
                  <label className="flex items-center gap-2 cursor-pointer text-[12.5px] font-semibold text-blue-600 h-10">
                    {v.product_image ? <img src={v.product_image} alt="" className="w-10 h-10 rounded-lg object-cover border border-slate-200" /> : <ImagePlus size={18} />}
                    {uploading ? "Uploading…" : v.product_image ? "Change picture" : "Add a picture"}
                    <input type="file" accept="image/*" className="hidden" onChange={choosePicture} disabled={uploading} />
                  </label>
                </Field>
              </div>
              <p className="text-[12px] text-slate-500">Item code and power type cannot change.{p.ranges > 1 ? ` These details are the same for all ${p.ranges} ranges of the product.` : ""}</p>
            </div>
            <div className="rounded-xl border border-slate-200 p-4 flex flex-col gap-3">
              <Title icon={Lock}>Power matrix</Title>
              <div>Range <b>{p.range}</b> (SPH {signed(p.min_sph)} to {signed(p.max_sph)}{p.min_cyl || p.max_cyl ? ` · CYL ${signed(p.min_cyl)} to ${signed(p.max_cyl)}` : ""}{p.max_add ? ` · ADD ${signed(p.min_add)} to ${signed(p.max_add)}` : ""}){p.diameter ? ` · ${p.diameter} mm` : ""}</div>
              <p className="rounded-xl bg-slate-50 px-3 py-2 text-[12.5px] text-slate-600">{p.rx ? "Locked. A range is changed only when it has no orders, by an owner." : "Locked. A range is changed only when it has no stock and no orders, by an owner. Stock changes through Correct stock, refills, receipts, picks and counts, each with a reason."}{opt.rights.owner && d.range_lock.reason ? ` ${d.range_lock.reason}` : ""}</p>
              {d.range_lock.can_change && (
                <div className="flex items-end gap-2">
                  <SelectField className="flex-1" label="Change to" value={newRange} onChange={setNewRange} options={otherRanges.map((r) => ({ value: String(r._id), label: `${r.code} · ${r.name}` }))} />
                  <button type="button" className={`${btnCls} h-10`} disabled={busy || !newRange} onClick={changeRange}>Change power range</button>
                </div>
              )}
              <Title icon={Tag}>Tier pricing</Title>
              <div>Moved to {hasPermission("VIEW_PRICES") ? <Link to="/price-lists" className="text-blue-600 font-semibold hover:underline">Products › Price Lists</Link> : <b>Products › Price Lists</b>} (one place per business, with customer sub lists and approvals).</div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 p-4 flex flex-col gap-3">
            <Title icon={Box}>Purchase, warehouse and selling details · range {p.range}{p.range_code ? ` (${p.range_code})` : ""}</Title>
            {p.rx && <p className="text-[12px] text-slate-500">An RX lens is made at the lab and never kept in stock: it has no MOQ, order-together group, location or picking staff.</p>}
            {purchase && <div className={grid4}>
              {!p.rx && <NumberField label="MOQ in pairs" step="1" value={v.moq_pairs} onChange={(e) => set({ moq_pairs: e.target.value })} />}
              <SelectField label={p.rx ? "Supplier (the lab)" : "Supplier"} value={v.supplier_id} onChange={(x) => set({ supplier_id: x })} options={[...none, ...people(opt.suppliers)]} />
              <NumberField label="Purchase price ₹ a pair" value={v.purchase_price} onChange={(e) => set({ purchase_price: e.target.value })} />
              {!p.rx && <SelectField label="Order-together group" value="none" onChange={() => {}} options={[{ value: "none", label: "None" }]} />}
            </div>}
            {!p.rx && <div className={grid4}>
              <SelectField label="Location: floor" value={v.placement.floor ? String(v.placement.floor) : ""} onChange={(x) => place({ floor: x ? Number(x) : null })} options={[...none, ...opt.floors.map((f) => ({ value: String(f), label: String(f) }))]} />
              <TextField label="Rack" maxLength={20} value={v.placement.rack || ""} onChange={(e) => place({ rack: e.target.value.toUpperCase() })} />
              <NumberField label="Shelf from" step="1" value={v.placement.shelf_from ?? ""} onChange={(e) => place({ shelf_from: e.target.value })} />
              <NumberField label="Shelf to" step="1" value={v.placement.shelf_to ?? ""} onChange={(e) => place({ shelf_to: e.target.value })} />
            </div>}
            <div className={grid4}>
              <SelectField label="Grade by quantity" value={v.grade_quantity} onChange={(x) => set({ grade_quantity: x })} options={[...none, ...toOptions(opt.grades)]} />
              <SelectField label="Grade by rate" value={v.grade_rate} onChange={(x) => set({ grade_rate: x })} options={[...none, ...toOptions(opt.grades)]} />
              <SelectField label="Purchase status" value={v.purchase_status} onChange={(x) => set({ purchase_status: x })} options={toOptions(opt.purchase_statuses)} />
              {!p.rx && <SelectField label="Staff responsible for picking" value={v.picker_id} onChange={(x) => set({ picker_id: x })} options={[...none, ...people(opt.pickers)]} />}
            </div>
            <div className={grid4}>
              <SelectField label="GST %" hint={GST_HINT} value={v.gst_percent === "" ? "" : String(v.gst_percent)} onChange={(x) => set({ gst_percent: x === "" ? "" : Number(x) })} options={[...none, ...gstOptions.map((g) => ({ value: String(g), label: `${g}` }))]} />
              <SelectField label="Unit" value={v.sale_unit} onChange={(x) => set({ sale_unit: x })} options={toOptions(UNITS)} />
              <EnvelopeField value={v.envelope} onChange={(envelope) => set({ envelope })} />
              <Field label="Item blocking"><small className="block text-slate-500 text-[12px]">{d.city_rules.map((r) => `${r.city} (${r.allowed} allowed)`).join(", ") || "none"} · changed in Customers › City exclusives</small></Field>
            </div>
            <p className="text-[12px] text-slate-500">{p.rx ? "" : `Each range of a product has its own ${purchase ? "MOQ and location" : "location"}: choose the range at the top of the product page to edit another one. `}Prices are changed in Price List Management.</p>
          </div>
        </div>
      </Modal>
      {confirmDialog}
    </>
  );
}
