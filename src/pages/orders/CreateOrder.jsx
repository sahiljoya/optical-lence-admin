import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { ArrowLeft, Search, ShoppingCart, User, AlertTriangle, CheckCircle2, Trash2, Info, Loader2, Grid3x3, Minus, Plus } from "lucide-react";
import { CustomerPicker } from "@/components/customers/CustomerPicker";
import { orderApi } from "@/services/orderApi";
import { notify } from "@/lib/notify";
import { hasPermission } from "@/lib/permissions";
import { currentUser } from "@/lib/roles";
import { inr } from "@/lib/format";
import { lensTypeLabel } from "@/lib/terms";
import { signedPower, formatPower } from "@/lib/power";
import "@/styles/veriwide.css";

// New Order (manual 18, decisions 30 Nov 2026): orders that come by WhatsApp, phone, a visit or a
// walk-in. The server finds the lenses, sets every price (sub list, else grade), checks stock and
// any lower price ("Price" on a line), and places the order. Parcel orders use Find My Lens; Stock
// (bulk) orders, for big and medium wholesalers only, use one range's power grid.

const range = (from, to, step) => { const out = []; for (let v = from; v <= to + 1e-9; v += step) out.push(Math.round(v * 100) / 100); return out; };
const SPHS = range(-20, 20, 0.25);
const CYLS = range(-6, 0, 0.25).reverse();
const ADDS = range(1, 3, 0.25);
const AXES = { KT: [45, 90, 135, 180], PROG: range(5, 180, 5), RX: range(10, 180, 10) };
const LENS_KINDS = [["SV", "Single vision"], ["KT", "KT"], ["PROG", "Progressive"], ["RX", "RX (made at the lab)"]];
const CAME_BY = [["whatsapp", "WhatsApp"], ["phone", "Phone"], ["visit", "Visit"], ["walkin", "Walk-in"]];
const STATUS_TONE = { Credit: "bg-emerald-50 text-emerald-700 border-emerald-200", Cash: "bg-sky-50 text-sky-700 border-sky-200", Review: "bg-indigo-50 text-indigo-700 border-indigo-200", Short: "bg-amber-50 text-amber-800 border-amber-200", Hold: "bg-rose-50 text-rose-700 border-rose-200" };
const STOCK_TONE = { available: "bg-emerald-50 text-emerald-700 border-emerald-200", low: "bg-amber-50 text-amber-800 border-amber-200", sold_out: "bg-rose-50 text-rose-700 border-rose-200", na: "bg-slate-100 text-slate-500 border-slate-200", made_to_order: "bg-purple-50 text-purple-700 border-purple-200" };
const SOURCE_LABEL = { sub: "Sub price list", grade: "Grade price list" };
const fmt = (v) => (Number(v) === 0 ? "0.00" : signedPower(v));
const isEye = (l) => l.eye === "R" || l.eye === "L";
const qtyUnit = (l) => (isEye(l) ? "lens" : "pair");
const pcsOf = (l) => (isEye(l) ? Number(l.qty) : Number(l.qty) * 2);
const inUnit = (l, pcs) => (isEye(l) ? pcs : pcs / 2);
const cellKey = (c) => `${c.sph}|${c.cyl}|${c.axis ?? ""}|${c.add ?? ""}`;

const Seg = ({ items, value, onChange, disabled = {} }) => (
  <div className="flex flex-wrap gap-1.5">
    {items.map(([k, l]) => (
      <button key={k} type="button" disabled={!!disabled[k]} onClick={() => onChange(k)} title={disabled[k] || ""}
        className={`h-9 px-3.5 rounded-full text-[13px] font-semibold border transition-colors ${value === k ? "bg-blue-600 border-blue-600 text-white" : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"} disabled:opacity-45 disabled:cursor-not-allowed`}>
        {l}
      </button>
    ))}
  </div>
);
const Lbl = ({ children }) => <span className="block text-[11px] font-bold text-slate-500 uppercase tracking-wide mb-1.5">{children}</span>;
const Sel = ({ value, onChange, options, label }) => (
  <label className="block">
    <Lbl>{label}</Lbl>
    <select value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full h-10 px-2.5 bg-white border border-slate-200 rounded-lg text-[13px] font-mono">
      {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
    </select>
  </label>
);

export function CreateOrder() {
  const navigate = useNavigate();
  const me = currentUser();
  const seesMoney = hasPermission("VIEW_PRICES");
  const routeSearch = useSearch({ strict: false }) || {};
  const routeCustomer = routeSearch.customer;
  // Orders › Shop Requests › Turn into order (manual 19): ?request=<id> opens the request filled in.
  const routeRequest = routeSearch.request;
  const [request, setRequest] = useState(null);
  const prefill = useRef(null);

  const [shopId, setShopId] = useState(routeCustomer ? String(routeCustomer) : "");
  const [shop, setShop] = useState(null);
  const [came, setCame] = useState("");
  const [orderType, setOrderType] = useState("parcel");
  const [cart, setCart] = useState([]);
  const [info, setInfo] = useState(null);
  const [checkErr, setCheckErr] = useState("");
  const [customerRef, setCustomerRef] = useState("");
  const [placing, setPlacing] = useState(false);

  // Find My Lens
  const [kind, setKind] = useState("SV");
  const [eye, setEye] = useState("P");
  const [pw, setPw] = useState({ sph: 0, cyl: 0, axis: 90, add: 2 });
  const [found, setFound] = useState(null);
  const [searching, setSearching] = useState(false);
  const [qty, setQty] = useState({});

  // Stock grid
  const [stockLenses, setStockLenses] = useState([]);
  const [lensIdx, setLensIdx] = useState("");
  const [rangeId, setRangeId] = useState("");
  const [gridData, setGridData] = useState(null);
  const [gridAdd, setGridAdd] = useState(null);
  const [gridQty, setGridQty] = useState({});

  // The request being turned into an order: its shop, lines, type and reference.
  useEffect(() => {
    if (!routeRequest) return;
    orderApi.getShopRequest(routeRequest).then((r) => {
      const d = r.data;
      if (!d?.new_order || d.status !== "new") { notify.warning(d?.status_label ? `This request is ${d.status_label.toLowerCase()}.` : "This request cannot be ordered."); return; }
      prefill.current = d.new_order;
      setRequest(d);
      setCame("app_request");
      setCustomerRef(d.new_order.customerRef || "");
      setShopId(String(d.new_order.customerId));
    }).catch((e) => notify.error(e.message || "Could not load the request."));
  }, [routeRequest]);

  // The shop box.
  useEffect(() => {
    setShop(null); setCart([]); setFound(null); setInfo(null); setGridData(null); setStockLenses([]); setLensIdx(""); setRangeId("");
    if (!shopId) return;
    orderApi.newOrderShop(shopId).then((r) => {
      setShop(r.data);
      const pre = prefill.current && String(prefill.current.customerId) === String(r.data._id) ? prefill.current : null;
      prefill.current = null;
      if (pre) {
        setOrderType(pre.orderType === "bulk" && r.data.can_stock ? "bulk" : "parcel");
        setCart(pre.lines.map((l, i) => ({ key: `rq-${i}-${l.product_id}`, product_id: l.product_id, name: l.name, sph: l.sph, cyl: l.cyl, axis: l.axis, add: l.add, eye: l.eye, qty: l.qty, price_pair: null })));
      } else if (!r.data.can_stock) setOrderType("parcel");
    }).catch((e) => { notify.error(e.message || "Could not load the shop."); setShopId(""); });
  }, [shopId]);

  // Stock orders: the lenses this shop may order in bulk.
  useEffect(() => {
    if (!shop || orderType !== "bulk" || !shop.can_stock) return;
    orderApi.newOrderStockLenses(shop._id).then((r) => setStockLenses(r.data || [])).catch((e) => notify.error(e.message));
  }, [shop, orderType]);
  useEffect(() => {
    setGridData(null); setGridQty({});
    if (!shop || !rangeId) return;
    orderApi.newOrderGrid(shop._id, rangeId).then((r) => { setGridData(r.data); setGridAdd(r.data.adds?.[0] ?? null); }).catch((e) => notify.error(e.message));
  }, [shop, rangeId]);

  const toLine = (c) => ({ product_id: c.product_id, sph: c.sph, cyl: c.cyl, axis: c.axis, add: c.add, eye: c.eye, qty: c.qty, ...(c.price_pair != null ? { price_pair: c.price_pair } : {}) });

  // The cart is worked out on the server (price, floor, what is available) whenever it changes.
  const seq = useRef(0);
  useEffect(() => {
    if (!shop || !cart.length) { setInfo(null); setCheckErr(""); return undefined; }
    const n = ++seq.current;
    const t = setTimeout(() => {
      orderApi.newOrderCheck({ customerId: shop._id, orderType, lines: cart.map(toLine) })
        .then((r) => { if (n === seq.current) { setInfo(r.data); setCheckErr(""); } })
        .catch((e) => { if (n === seq.current) { setInfo(null); setCheckErr(e.message || "Could not check the cart."); } });
    }, 250);
    return () => clearTimeout(t);
  }, [shop, cart, orderType]);

  const search = async () => {
    setSearching(true);
    try {
      const body = { customerId: shop._id, lens_type: kind, sph: pw.sph, cyl: pw.cyl, ...(kind !== "SV" ? { add: pw.add, axis: pw.cyl ? pw.axis : null } : {}) };
      const r = await orderApi.newOrderLenses(body);
      setFound(r.data);
      setQty({});
    } catch (e) {
      notify.error(e.message || "Lens search failed");
    } finally {
      setSearching(false);
    }
  };

  const oneEye = (kind === "PROG" || kind === "RX") && eye !== "P";
  const addLens = (r, i) => {
    const q = Number(qty[i] ?? 1);
    const line = { key: `${r.product_id}-${Date.now()}`, product_id: r.product_id, name: r.name, range_label: r.range_label, lens_type: r.lens_type, ...r.power, eye: oneEye ? eye : null, qty: q, price_pair: null, diff: r.different_power };
    if (!(pcsOf(line) > 0) || !Number.isInteger(pcsOf(line))) return notify.warning(oneEye ? "Type whole lenses for one eye." : "Pairs can be 0.5, 1, 1.5… (0.5 = one lens).");
    setCart((c) => [...c, line]);
  };

  const addGrid = () => {
    const lines = Object.entries(gridQty).map(([k, v]) => [k, Number(v)]).filter(([, v]) => v > 0);
    if (!lines.length) return notify.warning("Type pairs into the power boxes first.");
    if (lines.some(([, v]) => !Number.isInteger(v * 2))) return notify.warning("Pairs can be 0.5, 1, 1.5… (0.5 = one lens).");
    const p = gridData.product;
    setCart((c) => [...c, ...lines.map(([k, v]) => {
      const cell = gridData.cells.find((x) => cellKey(x) === k);
      return { key: `${p._id}-${k}-${Date.now()}`, product_id: p._id, name: p.name, range_label: p.range_label, lens_type: p.lens_type, sph: cell.sph, cyl: cell.cyl, axis: cell.axis, add: cell.add, eye: null, qty: v, price_pair: null };
    })]);
    setGridQty({});
    notify.success(`${lines.length} power${lines.length === 1 ? "" : "s"} added to the cart`);
  };

  const setLine = (key, patch) => setCart((c) => c.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const removeLine = (key) => setCart((c) => c.filter((l) => l.key !== key));
  const askPrice = (l, li) => {
    if (!li || li.floor == null) return notify.warning(li?.floor_why || "You cannot change this price.");
    const v = window.prompt(`Price per pair for this order only (shop's price ₹${li.normal_pair}). ${li.floor_why} Lowest ₹${li.floor}.`, String(li.price_pair));
    if (v === null) return;
    const n = Number(String(v).replace(/[^\d.]/g, ""));
    if (!(n > 0)) return notify.warning("Type a price above ₹0.");
    setLine(l.key, { price_pair: n });
  };

  const pairsTotal = useMemo(() => cart.reduce((a, l) => a + (pcsOf(l) || 0) / 2, 0), [cart]);
  const shortCount = info?.short_lines || 0;
  const blocked = !shop || !shop.can_order;

  const place = async () => {
    if (!shop) return notify.warning("Choose a customer first.");
    if (!came && !request) return notify.warning("Choose how the order came: WhatsApp, Phone, Visit or Walk-in.");
    if (!cart.length) return notify.warning("The cart is empty.");
    if (shortCount) return notify.warning("Fix the short lines first: order what is available or remove them.");
    if (checkErr) return notify.error(checkErr);
    setPlacing(true);
    try {
      const r = await orderApi.createOrder({ customerId: shop._id, channel: came, orderType, customerRef: customerRef.trim(), lines: cart.map(toLine), ...(request ? { requestId: request._id } : {}) });
      const o = r?.data || {};
      notify.success(o.toast || r?.message || `${o.order_number} placed`);
      navigate({ to: "/orders", search: { tab: "all", open: String(o._id) } });
    } catch (e) {
      notify.error(e.message || "Could not place the order");
    } finally {
      setPlacing(false);
    }
  };

  return (
    <>
      <div className="flex items-start gap-3 mb-5 mt-2">
        <Link to="/orders" className="p-2 bg-white border border-slate-200 hover:bg-slate-50 rounded-full text-slate-600 shrink-0" aria-label="Back to orders"><ArrowLeft size={18} /></Link>
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">New Order</h1>
          <p className="text-[13px] text-slate-500 mt-1 max-w-2xl">Find My Lens &amp; Smart Cart · for orders that come by WhatsApp, phone or a visit, with this customer’s prices, credit and status</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-5 items-start">
        <div className="flex flex-col gap-5 min-w-0">
          {/* Customer */}
          <div className="vw-card p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-slate-800 flex items-center gap-2"><User size={16} className="text-blue-600" /> Select Customer</h3>
              {shop && <button type="button" onClick={() => { setShopId(""); if (request) { setRequest(null); setCame(""); setCustomerRef(""); } }} className="text-[13px] font-semibold text-blue-600 hover:underline">Change</button>}
            </div>
            {!shopId && <CustomerPicker value={null} onChange={(c) => setShopId(c?._id ? String(c._id) : "")} showTerms autoFocus />}
            {shopId && !shop && <div className="py-6 text-center text-slate-400 text-[13px]"><Loader2 size={15} className="inline animate-spin mr-1.5" />Loading the shop…</div>}
            {shop && (
              <>
                <div className="flex flex-col sm:flex-row sm:items-start gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="text-[16px] font-bold text-slate-900">{shop.name}</div>
                    <div className="text-[13px] text-slate-500">{[shop.city, shop.owner ? `${shop.owner}'s customer` : "", shop.is_distributor ? "distributor" : shop.under_distributor ? "retailer under a distributor" : ""].filter(Boolean).join(" · ")}</div>
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${STATUS_TONE[shop.status] || ""}`}>● {shop.status}</span>
                      {shop.grade_label && <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">{shop.grade_label}</span>}
                      {!shop.place_order_switch && <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800">Place-order switch off</span>}
                    </div>
                  </div>
                  {shop.credit && (
                    <div className="rounded-xl bg-slate-50 border border-slate-100 px-4 py-3 sm:min-w-[210px]">
                      <div className="text-[12px] text-slate-500">Credit free now</div>
                      <div className={`text-[22px] font-bold ${shop.credit.free < 20000 ? "text-rose-600" : "text-slate-900"}`}>{inr(Math.max(0, shop.credit.free))}</div>
                      <div className="text-[11px] text-slate-500">{inr(shop.credit.used)} of {inr(shop.credit.limit)} used</div>
                    </div>
                  )}
                </div>
                {request && (
                  <div className="mt-3 rounded-lg p-3 text-[13px] bg-blue-50 text-blue-900 flex gap-2"><Info size={16} className="shrink-0 mt-0.5" /><span>Turning request <b className="font-mono">{request.request_number}</b> from {request.login_name} into an order. Check the lines and fix any short ones, then place it. It goes as “App request”.{request.note ? <> Shop’s note: “{request.note}”</> : null}</span></div>
                )}
                {shop.under_distributor && (
                  <div className="mt-3 rounded-lg p-3 text-[13px] bg-rose-50 text-rose-900 flex gap-2"><Info size={16} className="shrink-0 mt-0.5" />{shop.distributor_note || "Order through its distributor."} Vishal never bills or gives credit to a retailer under a distributor.</div>
                )}
                {shop.status !== "Credit" && shop.status_rule && (
                  <div className={`mt-3 rounded-lg p-3 text-[13px] flex gap-2 ${shop.status === "Hold" ? "bg-rose-50 text-rose-900" : "bg-amber-50 text-amber-900"}`}><Info size={16} className="shrink-0 mt-0.5" />{shop.status_rule}</div>
                )}
                {!shop.place_order_switch && (
                  <div className="mt-3 rounded-lg p-3 text-[13px] bg-sky-50 text-sky-900 flex gap-2"><Info size={16} className="shrink-0 mt-0.5" />The shop’s own place-order switch is off, so it sends requests. Staff and salespeople can still order for it.</div>
                )}
                {shop.can_order && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
                    <div><Lbl>Came by</Lbl>{request ? <div className="h-10 flex items-center"><span className="text-[12px] font-semibold px-2.5 py-1 rounded-full bg-blue-50 text-blue-700">App request</span></div> : <Seg items={CAME_BY} value={came} onChange={setCame} />}</div>
                    <div>
                      <Lbl>Order type</Lbl>
                      <Seg items={[["parcel", "Parcel (small, by courier)"], ["bulk", "Stock (bulk)"]]} value={orderType}
                        onChange={(v) => { if (v !== orderType) { setOrderType(v); setCart([]); setFound(null); } }}
                        disabled={shop.can_stock ? {} : { bulk: "Stock orders are for big and medium wholesalers" }} />
                      {!shop.can_stock && <p className="text-[11px] font-semibold text-slate-500 uppercase mt-1.5">Stock orders are for medium grade and above; this shop orders Parcel only.</p>}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Parcel: Find My Lens */}
          {shop && shop.can_order && orderType === "parcel" && (
            <div className="vw-card p-5">
              <h3 className="font-bold text-slate-800 flex items-center gap-2 mb-3"><Search size={16} className="text-blue-600" /> Find My Lens (Prescription)</h3>
              <Seg items={LENS_KINDS} value={kind} onChange={(k) => { setKind(k); setFound(null); if (k === "KT") setPw((p) => ({ ...p, axis: 90 })); if (k !== "PROG" && k !== "RX") setEye("P"); }} />
              {(kind === "PROG" || kind === "RX") && (
                <div className="mt-2.5"><Seg items={[["P", "Pair"], ["R", "Right eye only"], ["L", "Left eye only"]]} value={eye} onChange={setEye} /></div>
              )}
              <div className={`grid gap-3 mt-4 ${kind === "SV" ? "grid-cols-2 max-w-md" : "grid-cols-2 sm:grid-cols-4"}`}>
                <Sel label="SPH" value={pw.sph} onChange={(v) => { setPw((p) => ({ ...p, sph: v })); setFound(null); }} options={SPHS.map((v) => [v, fmt(v)])} />
                <Sel label="CYL" value={pw.cyl} onChange={(v) => { setPw((p) => ({ ...p, cyl: v, axis: p.axis || 90 })); setFound(null); }} options={CYLS.map((v) => [v, fmt(v)])} />
                {kind !== "SV" && (pw.cyl ? (
                  <Sel label="AXIS" value={(AXES[kind] || AXES.PROG).includes(pw.axis) ? pw.axis : 90} onChange={(v) => { setPw((p) => ({ ...p, axis: v })); setFound(null); }} options={(AXES[kind] || AXES.PROG).map((v) => [v, `${v}°`])} />
                ) : (
                  <div><Lbl>AXIS</Lbl><div className="h-10 px-3 rounded-lg border border-slate-200 bg-slate-50 text-slate-400 text-[13px] flex items-center">No CYL</div></div>
                ))}
                {kind !== "SV" && <Sel label="ADD" value={pw.add} onChange={(v) => { setPw((p) => ({ ...p, add: v })); setFound(null); }} options={ADDS.map((v) => [v, fmt(v)])} />}
              </div>
              <p className="text-[12px] text-slate-500 mt-3">Powers move in 0.25 steps. KT is stocked at 45°, 90°, 135° and 180°; progressive in 5° steps, supplied within ±5°; RX in 10° steps.</p>
              <div className="flex flex-col sm:flex-row sm:items-center gap-3 mt-3">
                <button type="button" onClick={search} disabled={searching} className="vw-btn-primary h-10 px-6 min-w-[200px] inline-flex items-center justify-center gap-2 text-[13px] font-semibold rounded-lg">
                  {searching ? <Loader2 size={15} className="animate-spin" /> : <Search size={15} />} Search Lenses
                </button>
                <span className="text-[12px] text-slate-500">Every lens that makes this exact power, with this shop’s price and stock.</span>
              </div>

              {found && (
                found.list.length === 0 ? (
                  <div className="mt-4 rounded-lg p-3 bg-amber-50 text-amber-900 text-[13px] flex gap-2"><AlertTriangle size={16} className="shrink-0 mt-0.5" />
                    {found.lens_type === "RX" ? "No RX lens in the price list makes this power. It goes as an RX request: the shop sends it from the app, and staff quote it in Orders › RX requests." : "No lens in the catalogue makes this power. Try the RX lens type, or send it as an RX request to the lab."}
                  </div>
                ) : (
                  <div className="mt-4 border border-slate-200 rounded-xl divide-y divide-slate-100">
                    {found.near && <div className="px-3 py-2 text-[12px] bg-amber-50 text-amber-900">No lens makes this exact power. These are 0.25 or 0.50 away in sphere: check with the shop before adding.</div>}
                    {found.list.map((r, i) => (
                      <div key={`${r.product_id}-${i}`} className="flex flex-col sm:flex-row sm:items-start gap-3 p-3">
                        <div className="flex items-start gap-3 flex-1 min-w-0">
                          {r.brand_image ? <img src={r.brand_image} alt="" className="w-11 h-11 rounded-md object-cover border border-slate-200 shrink-0" /> : <span className="w-11 h-11 rounded-md bg-slate-100 border border-slate-200 shrink-0" />}
                          <div className="min-w-0">
                            <div className="font-semibold text-[14px] text-slate-900">{r.name}</div>
                            <div className="text-[12px] text-slate-500">
                              {[lensTypeLabel(r.lens_type, ""), r.range_label ? `range ${r.range_label}` : "", r.stock_grade ? `stock grade ${r.stock_grade}` : ""].filter(Boolean).join(" · ")}
                              {r.different_power && <span className="text-amber-700 font-semibold"> · Different power: {formatPower(r.power)}</span>}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 mt-1.5">
                              <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${STOCK_TONE[r.status]}`}>● {r.status_label}</span>
                              {r.stock && r.status !== "na" && <span className="text-[12px] text-slate-500">{r.stock.running !== undefined ? `${r.stock.free} free · running ${r.stock.running}${r.stock.godown1 ? ` · Godown 1 ${r.stock.godown1}` : ""}` : `${r.stock.free} available`} pcs</span>}
                              {r.blocked && r.status !== "sold_out" && r.status !== "na" && <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800">{r.blocked}</span>}
                            </div>
                          </div>
                        </div>
                        <div className="sm:text-right shrink-0">
                          {seesMoney && r.price_per_pair != null && <><div className="font-bold text-slate-900">{inr(r.price_per_pair)}<span className="text-[11px] font-normal text-slate-500">/pair</span></div><div className="text-[11px] text-slate-500">{SOURCE_LABEL[r.price_source] || ""}</div></>}
                          <div className="flex items-center gap-2 mt-1.5 sm:justify-end">
                            <div className="flex items-center border border-slate-200 rounded-lg overflow-hidden">
                              <button type="button" className="w-8 h-8 flex items-center justify-center hover:bg-slate-50" aria-label="Less" onClick={() => setQty((q) => ({ ...q, [i]: Math.max(oneEye ? 1 : 0.5, Number(q[i] ?? 1) - (oneEye ? 1 : 0.5)) }))}><Minus size={13} /></button>
                              <input value={qty[i] ?? 1} onChange={(e) => setQty((q) => ({ ...q, [i]: e.target.value }))} inputMode="decimal" className="w-12 h-8 text-center text-[13px] border-x border-slate-200 outline-none" aria-label="Quantity" />
                              <button type="button" className="w-8 h-8 flex items-center justify-center hover:bg-slate-50" aria-label="More" onClick={() => setQty((q) => ({ ...q, [i]: Number(q[i] ?? 1) + (oneEye ? 1 : 0.5) }))}><Plus size={13} /></button>
                            </div>
                            <button type="button" disabled={!r.can_add} title={r.blocked} onClick={() => addLens(r, i)} className="vw-btn-primary h-8 px-3.5 text-[12px] font-semibold rounded-lg disabled:opacity-45 disabled:cursor-not-allowed">Add</button>
                          </div>
                          <div className="text-[11px] text-slate-400 mt-1">{oneEye ? `${eye === "R" ? "right" : "left"} lenses` : "pairs · 0.5 = one lens"}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              )}
            </div>
          )}

          {/* Stock (bulk): one range's power grid */}
          {shop && shop.can_order && orderType === "bulk" && shop.can_stock && (
            <div className="vw-card p-5">
              <h3 className="font-bold text-slate-800 flex items-center gap-2 mb-3"><Grid3x3 size={16} className="text-blue-600" /> Stock order · lens, range and power grid</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block"><Lbl>Lens</Lbl>
                  <select value={lensIdx} onChange={(e) => { setLensIdx(e.target.value); const g = stockLenses[Number(e.target.value)]; setRangeId(e.target.value !== "" && g?.ranges?.[0]?.product_id ? String(g.ranges[0].product_id) : ""); }} className="w-full h-10 px-2.5 bg-white border border-slate-200 rounded-lg text-[13px]">
                    <option value="">Choose a lens</option>
                    {stockLenses.map((g, i) => <option key={i} value={i}>{g.name} · {lensTypeLabel(g.lens_type, "")}</option>)}
                  </select>
                </label>
                {lensIdx !== "" && (
                  <label className="block"><Lbl>Range</Lbl>
                    <select value={rangeId} onChange={(e) => setRangeId(e.target.value)} className="w-full h-10 px-2.5 bg-white border border-slate-200 rounded-lg text-[13px]">
                      {(stockLenses[Number(lensIdx)]?.ranges || []).map((r) => <option key={r.product_id} value={r.product_id}>{r.range_label} · {r.product_code}</option>)}
                    </select>
                  </label>
                )}
              </div>
              {gridData && (
                <div className="mt-4">
                  {gridData.blocked && <div className="mb-3 rounded-lg p-3 bg-amber-50 text-amber-900 text-[13px]">{gridData.blocked}</div>}
                  <div className="flex flex-wrap items-center gap-3 text-[12px] text-slate-600 mb-2">
                    <span className="inline-flex items-center gap-1"><i className="w-3 h-3 rounded-sm bg-emerald-100 border border-emerald-300" />Available</span>
                    <span className="inline-flex items-center gap-1"><i className="w-3 h-3 rounded-sm bg-amber-100 border border-amber-300" />Low</span>
                    <span className="inline-flex items-center gap-1"><i className="w-3 h-3 rounded-sm bg-rose-100 border border-rose-300" />Sold out</span>
                    <span className="inline-flex items-center gap-1"><i className="w-3 h-3 rounded-sm bg-slate-200 border border-slate-300" />N/A · not kept</span>
                    {seesMoney && gridData.price_per_pair != null && <span className="ml-auto font-semibold text-slate-800">{inr(gridData.price_per_pair)}/pair · {SOURCE_LABEL[gridData.price_source] || ""}</span>}
                  </div>
                  {gridData.adds.length > 0 && (
                    <div className="mb-2 flex items-center gap-2 text-[13px]"><Lbl>ADD</Lbl>
                      <select value={gridAdd ?? ""} onChange={(e) => setGridAdd(Number(e.target.value))} className="h-8 px-2 border border-slate-200 rounded-lg text-[13px] font-mono">{gridData.adds.map((a) => <option key={a} value={a}>{fmt(a)}</option>)}</select>
                    </div>
                  )}
                  <p className="text-[12px] text-slate-500 mb-2">Type pairs into the boxes; sold-out and N/A powers cannot be ordered.</p>
                  <div className="overflow-auto max-h-[460px] border border-slate-200 rounded-lg">
                    <table className="text-[12px] font-mono border-collapse">
                      <thead className="sticky top-0 bg-slate-50 z-10"><tr><th className="px-2 py-1.5 text-left text-slate-500 sticky left-0 bg-slate-50">SPH \ CYL</th>{gridData.cyls.map((c) => <th key={c} className="px-1.5 py-1.5 text-slate-600">{fmt(c)}</th>)}</tr></thead>
                      <tbody>
                        {gridData.sphs.map((s) => (
                          <tr key={s}>
                            <th className="px-2 py-1 text-left text-slate-600 sticky left-0 bg-white border-r border-slate-100">{fmt(s)}</th>
                            {gridData.cyls.map((c) => {
                              const cell = gridData.cells.find((x) => x.sph === s && x.cyl === c && (gridData.adds.length ? x.add === gridAdd : true));
                              if (!cell) return <td key={c} className="p-0.5"><div className="w-14 h-8 bg-slate-50" /></td>;
                              const k = cellKey(cell);
                              const tone = cell.status === "available" ? "bg-emerald-50 border-emerald-200" : cell.status === "low" ? "bg-amber-50 border-amber-200" : cell.status === "sold_out" ? "bg-rose-50 border-rose-200" : "bg-slate-200 border-slate-300";
                              return (
                                <td key={c} className="p-0.5">
                                  <input disabled={!cell.can_order || !!gridData.blocked} value={gridQty[k] ?? ""} onChange={(e) => setGridQty((g) => ({ ...g, [k]: e.target.value }))} inputMode="decimal"
                                    title={`${fmt(s)} / ${fmt(c)} · ${cell.status === "na" ? "N/A" : cell.status === "sold_out" ? "Sold out" : `${cell.free} pcs`}`}
                                    className={`w-14 h-8 text-center rounded border ${tone} outline-none focus:border-blue-500 disabled:cursor-not-allowed`} placeholder={cell.can_order ? "" : cell.status === "na" ? "N/A" : "—"} />
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <button type="button" onClick={addGrid} disabled={!!gridData.blocked} className="vw-btn-primary h-10 px-5 mt-3 text-[13px] font-semibold rounded-lg disabled:opacity-50">Add to cart</button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Smart Cart */}
        <div className="vw-card p-0 overflow-hidden lg:sticky lg:top-24">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
            <h3 className="font-bold text-slate-800 flex items-center gap-2 min-w-0"><ShoppingCart size={16} className="text-blue-600 shrink-0" /><span className="truncate">Smart Cart{shop ? ` · ${shop.name}` : ""}</span></h3>
            <span className="text-[12px] text-slate-500 shrink-0">{pairsTotal} pair{pairsTotal === 1 ? "" : "s"}</span>
          </div>
          {!cart.length ? (
            <div className="text-center text-slate-500 text-[13px] py-8 px-5">{shop ? "Nothing added yet." : <>Cart is empty.<br /><span className="text-slate-400">Choose a customer, then search a lens to add.</span></>}</div>
          ) : (
            <ul className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto">
              {cart.map((l, i) => {
                const li = info?.lines?.[i];
                const short = li && li.short > 0;
                return (
                  <li key={l.key} className="px-5 py-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-slate-800">{l.name}</div>
                        <div className="text-[12px] text-slate-500">{[l.range_label, formatPower(l), isEye(l) ? (l.eye === "R" ? "right" : "left") : ""].filter(Boolean).join(" · ")}{l.diff && <span className="text-amber-700"> · different power</span>}</div>
                      </div>
                      <button type="button" onClick={() => removeLine(l.key)} className="text-slate-400 hover:text-rose-600 shrink-0" aria-label="Remove line"><Trash2 size={14} /></button>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-2">
                      <label className="flex items-center gap-1.5 text-[12px] text-slate-600">
                        <input value={l.qty} onChange={(e) => setLine(l.key, { qty: e.target.value })} inputMode="decimal" className="w-14 h-7 px-1.5 border border-slate-200 rounded text-center text-[13px]" aria-label="Quantity" />
                        {qtyUnit(l)}s
                      </label>
                      {seesMoney && li && (
                        <div className="text-right text-[12px]">
                          <div className="text-slate-500">{li.price_pair < li.normal_pair && <del className="mr-1">{inr(li.normal_pair)}</del>}{inr(li.price_pair)}/pr · <b className="text-slate-800">{inr(li.line_value)}</b></div>
                          {li.floor != null && <button type="button" onClick={() => askPrice(l, li)} className="text-[11px] font-semibold text-blue-600 hover:underline">Price</button>}
                        </div>
                      )}
                    </div>
                    {short && (
                      <div className="mt-2 rounded-lg p-2 bg-amber-50 text-amber-900 text-[12px] flex gap-1.5 items-start">
                        <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                        <span>You entered {l.qty}; {inUnit(l, li.available)} available.{" "}
                          <button type="button" className="font-semibold text-blue-700 hover:underline" onClick={() => (li.available > 0 ? setLine(l.key, { qty: inUnit(l, li.available) }) : removeLine(l.key))}>
                            {li.available > 0 ? `Order ${inUnit(l, li.available)}` : "Remove"}
                          </button>
                        </span>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <div className="px-5 py-4 border-t border-slate-100 flex flex-col gap-3">
            {seesMoney && shop && (
              <dl className="text-[13px] grid grid-cols-[1fr_auto] gap-y-1">
                <dt className="text-slate-500">Value</dt><dd className="font-semibold text-slate-800">{inr(info?.value || 0)} <span className="font-normal text-slate-500">+ GST {shop.gst_rate}%</span></dd>
                {shop.credit && <><dt className="text-slate-500">Credit after this</dt><dd className={`font-semibold ${(info?.credit_after ?? shop.credit.free) < 0 ? "text-rose-600" : "text-emerald-600"}`}>{inr(info?.credit_after ?? shop.credit.free)}</dd></>}
              </dl>
            )}
            {info?.over_limit && <div className="rounded-lg p-2.5 bg-amber-50 text-amber-900 text-[12px]">Over the credit limit. The order is saved but waits for Accounts to approve the extra amount.</div>}
            {checkErr && <div className="rounded-lg p-2.5 bg-rose-50 text-rose-800 text-[12px]">{checkErr}</div>}
            <label className="block">
              <Lbl>Shop’s reference (optional)</Lbl>
              <input value={customerRef} onChange={(e) => setCustomerRef(e.target.value.slice(0, 80))} maxLength={80} placeholder="e.g. Mr Verma, job 214" className="w-full h-10 px-3 bg-slate-50 border border-slate-200 rounded-lg text-[13px] outline-none focus:border-blue-500" />
            </label>
            <button type="button" onClick={place} disabled={blocked || !cart.length || placing} className="vw-btn-primary w-full h-11 inline-flex items-center justify-center gap-2 text-[14px] font-semibold rounded-lg disabled:opacity-50">
              {placing ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={17} />} Place Order
            </button>
            {shortCount > 0 && <p className="text-[12px] text-amber-800 -mt-1">Fix the short lines first: order what is available or remove them.</p>}
            <p className="text-[12px] text-slate-500">Recorded as entered by {me?.name || "you"}{came ? `, came by ${CAME_BY.find(([k]) => k === came)?.[1]}` : ""}.</p>
          </div>
        </div>
      </div>
    </>
  );
}
