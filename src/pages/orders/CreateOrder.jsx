import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { ArrowLeft, User, Info, Loader2, Grid3x3, Search, ShoppingCart, Tag, List } from "lucide-react";
import { SearchSelect } from "@/components/common/SearchSelect";
import { CustomerPicker } from "@/components/customers/CustomerPicker";
import { OrderEntryMatrix } from "@/components/orders/newOrder/OrderEntryMatrix";
import { SmartCart } from "@/components/orders/newOrder/SmartCart";
import { FindMyLens } from "@/components/orders/newOrder/FindMyLens";
import { PriceModal } from "@/components/orders/newOrder/PriceModal";
import { ShopByBrand, ShopByRange, SearchView } from "@/components/orders/newOrder/ShopBrowse";
import { LensPage } from "@/components/orders/newOrder/LensPage";
import { SavedToOrderLater, SavedForLater } from "@/components/orders/newOrder/SavedPanels";
import { CheckoutWindow } from "@/components/orders/newOrder/CheckoutWindow";
import { isEye, newKey, niceLabel, printCart, samePower } from "@/components/orders/newOrder/lib";
import { useConfirm } from "@/hooks/useConfirm";
import { orderApi } from "@/services/orderApi";
import { notify } from "@/lib/notify";
import { hasPermission } from "@/lib/permissions";
import { currentUser } from "@/lib/roles";
import { inr } from "@/lib/format";
import { lensTypeLabel } from "@/lib/terms";
import "@/styles/veriwide.css";

// New Order (manual 18, redone to release 1.34 on 18 Dec 2026). Orders that come by WhatsApp, phone,
// a visit or a walk-in; it works the same way as the customer app.
// - It always starts by asking for the customer (?customer= in the address, so Back returns to the
//   screen as it was). Each staff member keeps one cart per shop on the server (Q18.2 A): changing the
//   customer or leaving never loses it; "Carts in progress" lists the user's own carts.
// - Parcel order and Stock order (every party, Q18.1 A) both use the Order Entry Matrix; a Parcel
//   order can also find one power across all lenses. The server sets every price and checks stock.
// - The Smart Cart keeps Parcel and Bulk apart; each is placed as its own order, with the shop's
//   reference and a Note for this order.
// - Part 2 (18 Dec 2026): Shop by brand, Shop by range, Search (18.7) and the lens page; Saved to
//   order later (whole matrices put aside, kept in the staff cart); Saved for later (the shop's own
//   list): placing orders what is in stock and the rest goes to that list by itself.

const CAME_BY = [["whatsapp", "WhatsApp"], ["phone", "Phone"], ["visit", "Visit"], ["walkin", "Walk-in"]];
const LT = [["SV", "Single vision"], ["KT", "KT"], ["PROG", "Progressive"]];
const STATUS_TONE = { Credit: "bg-emerald-50 text-emerald-700 border-emerald-200", Cash: "bg-sky-50 text-sky-700 border-sky-200", Review: "bg-indigo-50 text-indigo-700 border-indigo-200", Short: "bg-amber-50 text-amber-800 border-amber-200", Hold: "bg-rose-50 text-rose-700 border-rose-200" };
const LT_OF = { "Single Vision": "SV", KT: "KT", Progressive: "PROG" };
const EMPTY = { lines: [], later: [], note: "", ref: "", came: "" };
const TILES = [
  ["parcel", Search, "Parcel order", "For a few pairs: the Order Entry Matrix, or one power across all lenses"],
  ["stock", Grid3x3, "Stock order", "Bulk: the Order Entry Matrix of one range"],
  ["brand", Tag, "Shop by brand", "Brand, then its lenses"],
  ["range", List, "Shop by range", "Lens type, then the range code"],
];

const Seg = ({ items, value, onChange }) => (
  <div className="flex flex-wrap gap-1.5">
    {items.map(([k, l]) => (
      <button key={k} type="button" onClick={() => onChange(k)} className={`h-9 px-3.5 rounded-full text-[13px] font-semibold border transition-colors ${value === k ? "bg-blue-600 border-blue-600 text-white" : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"}`}>{l}</button>
    ))}
  </div>
);
const Lbl = ({ children }) => <span className="block text-[11px] font-bold text-slate-500 uppercase tracking-wide mb-1.5">{children}</span>;
const validQty = (l) => { const q = Number(l.qty); return isEye(l) ? Number.isInteger(q) && q > 0 : q > 0 && Number.isInteger(q * 2); };
const toServer = (l) => ({ product_id: l.product_id, sph: l.sph, cyl: l.cyl, axis: l.axis, add: l.add, eye: l.eye || null, qty: Number(l.qty), ...(l.price_pair != null ? { price_pair: l.price_pair } : {}) });

export function CreateOrder() {
  const navigate = useNavigate();
  const me = currentUser();
  const seesMoney = hasPermission("VIEW_PRICES");
  const sp = useSearch({ strict: false }) || {};
  const routeRequest = sp.request ? String(sp.request) : "";

  // Orders › Shop Requests › Turn into order (manual 19): ?request=<id> opens the request filled in.
  // That cart belongs to the request and is not kept as a staff cart.
  const [request, setRequest] = useState(null);
  const [requestFailed, setRequestFailed] = useState(false);
  const shopId = request ? String(request.new_order.customerId) : routeRequest ? "" : sp.customer ? String(sp.customer) : "";
  const persist = !request;

  const [shop, setShop] = useState(null);
  const [cart, setCart] = useState(EMPTY);
  const [hydrated, setHydrated] = useState(false);
  const [carts, setCarts] = useState(null);
  const [mode, setMode] = useState("parcel");
  const [mx, setMx] = useState(null); // { kind, productId, lt, later: id of a "Saved to order later" matrix }
  const [sq, setSq] = useState("");
  const [lensId, setLensId] = useState("");
  const [backMode, setBackMode] = useState("parcel");
  const [catalog, setCatalog] = useState(null);
  const [saved, setSaved] = useState(null);
  const [savedBusy, setSavedBusy] = useState("");
  const { confirm, confirmDialog } = useConfirm();
  const [info, setInfo] = useState({});
  const [errors, setErrors] = useState({});
  const [view, setView] = useState("list");
  const [placing, setPlacing] = useState(null);
  const [checkout, setCheckout] = useState(null); // { kind, lines } while the checkout window is open
  const [priceFor, setPriceFor] = useState(null);
  const [pick, setPick] = useState({ lt: "SV", key: "", productId: "" });
  const [pickLists, setPickLists] = useState({});
  const dirty = useRef(false);
  const saveTimer = useRef(null);
  const pending = useRef(null);
  const seq = useRef(0);

  useEffect(() => {
    setRequest(null); setRequestFailed(false);
    if (!routeRequest) return;
    orderApi.getShopRequest(routeRequest).then((r) => {
      const d = r.data;
      if (!d?.new_order || d.status !== "new") { notify.warning(d?.status_label ? `This request is ${d.status_label.toLowerCase()}.` : "This request cannot be ordered."); setRequestFailed(true); return; }
      setRequest(d);
    }).catch((e) => { notify.error(e.message || "Could not load the request."); setRequestFailed(true); });
  }, [routeRequest]);

  // Saving the staff cart (a moment after the last change; at once before leaving the shop).
  const saving = useRef(Promise.resolve());
  const doSave = (payload) => (saving.current = orderApi.newOrderSaveCart(payload).catch((e) => notify.error(e.message || "Could not save the cart.")));
  const flush = async () => {
    clearTimeout(saveTimer.current);
    const p = pending.current;
    pending.current = null;
    if (p) await doSave(p);
  };
  useEffect(() => {
    if (!hydrated || !persist || !shop || !dirty.current) return;
    dirty.current = false;
    pending.current = {
      customerId: shop._id,
      lines: cart.lines.filter(validQty).map((l) => ({ ...l, qty: Number(l.qty) })),
      later: cart.later.map((x) => ({ ...x, lines: x.lines.filter(validQty).map((l) => ({ ...l, qty: Number(l.qty) })) })).filter((x) => x.lines.length),
      note: cart.note, customerRef: cart.ref, cameBy: cart.came,
    };
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(flush, 700);
  }, [cart]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { flush(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const update = (fn) => { dirty.current = true; setCart((c) => fn(c)); };

  // The shop and this user's cart for it; with no shop, Carts in progress.
  useEffect(() => {
    setShop(null); setHydrated(false); setInfo({}); setErrors({}); setMx(null); setCart(EMPTY); dirty.current = false;
    setCatalog(null); setSaved(null); setSq(""); setLensId(""); setMode("parcel");
    if (!shopId) {
      // After the cart just left has been saved, so it shows in the list.
      if (!routeRequest) Promise.resolve(saving.current).then(() => orderApi.newOrderCarts()).then((r) => setCarts(r.data || [])).catch(() => setCarts([]));
      return undefined;
    }
    let alive = true;
    Promise.all([orderApi.newOrderShop(shopId), persist ? orderApi.newOrderCart(shopId) : Promise.resolve(null)]).then(([s, c]) => {
      if (!alive) return;
      setShop(s.data);
      if (request) {
        const kind = request.new_order.orderType === "bulk" ? "bulk" : "parcel";
        setCart({ lines: request.new_order.lines.map((l, i) => ({ key: `rq-${i}-${l.product_id}`, kind, product_id: String(l.product_id), name: l.name, range_label: l.range_label || "", lens_type: l.lens_type || "", sph: l.sph, cyl: l.cyl ?? 0, axis: l.axis ?? null, add: l.add ?? null, eye: l.eye || null, qty: l.qty, matrix: false, price_pair: null })), later: [], note: "", ref: request.new_order.customerRef || "", came: "app_request" });
        setMode(kind === "bulk" ? "stock" : "parcel");
      } else {
        const d = c?.data || {};
        setCart({ lines: (d.lines || []).map((l) => ({ ...l, product_id: String(l.product_id) })), later: (d.later || []).map((x) => ({ ...x, lines: x.lines.map((l) => ({ ...l, product_id: String(l.product_id) })) })), note: d.note || "", ref: d.customer_ref || "", came: d.came_by || "" });
      }
      setHydrated(true);
    }).catch((e) => { notify.error(e.message || "Could not load the shop."); navigate({ to: "/orders/new", search: {} }); });
    return () => { alive = false; flush(); };
  }, [shopId, request]); // eslint-disable-line react-hooks/exhaustive-deps

  // The cart worked out on the server for each part (price, floor, what is available).
  useEffect(() => {
    if (!shop || !hydrated) return undefined;
    const n = ++seq.current;
    const t = setTimeout(async () => {
      const out = {}, errs = {};
      for (const k of ["parcel", "bulk"]) {
        const L = cart.lines.filter((l) => l.kind === k);
        if (!L.length) continue;
        try {
          const r = await orderApi.newOrderCheck({ customerId: shop._id, orderType: k, lines: L.map(toServer) });
          const d = r.data || {};
          d.byKey = {};
          L.forEach((l, i) => { d.byKey[l.key] = (d.lines || [])[i]; });
          out[k] = d;
        } catch (e) { errs[k] = e.message || "Could not check the cart."; }
      }
      if (n === seq.current) { setInfo(out); setErrors(errs); }
    }, 350);
    return () => clearTimeout(t);
  }, [shop, hydrated, cart.lines]);

  // Lenses for the matrix picker on the page.
  useEffect(() => {
    if (!shop?.can_order || pickLists[pick.lt]) return;
    orderApi.newOrderStockLenses(shop._id, pick.lt).then((r) => setPickLists((m) => ({ ...m, [pick.lt]: r.data || [] }))).catch((e) => notify.error(e.message));
  }, [shop, pick.lt, pickLists]);
  useEffect(() => { setPickLists({}); setPick({ lt: "SV", key: "", productId: "" }); }, [shopId]);
  const pickList = pickLists[pick.lt] || [];
  const pickGroup = pickList.find((g) => g.key === pick.key);

  // Shop by brand and Search: every lens of the shop (RX too), loaded once per shop.
  useEffect(() => {
    if (!shop?.can_order || catalog || !["brand", "search"].includes(mode)) return;
    orderApi.newOrderStockLenses(shop._id, "ALL").then((r) => setCatalog(r.data || [])).catch((e) => notify.error(e.message || "Could not load the lenses."));
  }, [shop, mode, catalog]);

  // The shop's Saved for later list (manual 18.5), the same one its app shows.
  const loadSaved = () => {
    if (!shop) return;
    orderApi.newOrderSaved(shop._id).then((r) => setSaved(r.data)).catch(() => setSaved(null));
  };
  useEffect(() => { if (shop?.can_order) loadSaved(); }, [shop]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- cart changes
  const addLine = (line) => update((c) => {
    const same = c.lines.find((l) => l.kind === line.kind && !l.matrix && samePower(l, line));
    if (same && validQty(same)) return { ...c, lines: c.lines.map((l) => (l === same ? { ...l, qty: Number(l.qty) + Number(line.qty) } : l)) };
    return { ...c, lines: [...c.lines, line] };
  });
  // Typing in the matrix: the cart, or a matrix saved to order later that is being edited.
  const setMatrix = (meta, ups) => update((c) => {
    const laterItem = mx.later ? c.later.find((x) => x.id === mx.later) : null;
    let lines = laterItem ? laterItem.lines : c.lines;
    ups.forEach(({ cell, qty }) => {
      const x = { product_id: String(meta.product_id), sph: cell.sph, cyl: cell.cyl ?? 0, axis: cell.axis ?? null, add: cell.add ?? null, eye: null };
      lines = lines.filter((l) => !(l.kind === mx.kind && !l.eye && samePower(l, x)));
      if (qty > 0) lines = [...lines, { key: newKey("m"), kind: mx.kind, ...x, qty, matrix: true, price_pair: null, different_power: false, name: meta.name, range_label: meta.range_label, lens_type: meta.lens_type }];
    });
    if (laterItem) return { ...c, later: c.later.map((x) => (x === laterItem ? { ...x, lines } : x)) };
    return { ...c, lines };
  });
  const setQty = (key, v) => update((c) => ({ ...c, lines: c.lines.map((l) => (l.key === key ? { ...l, qty: v } : l)) }));
  const removeKeys = (keys) => update((c) => ({ ...c, lines: c.lines.filter((l) => !keys.includes(l.key)) }));
  const setPrice = (key, price) => update((c) => ({ ...c, lines: c.lines.map((l) => (l.key === key ? { ...l, price_pair: price } : l)) }));

  const credit = useMemo(() => {
    if (!seesMoney || !shop?.credit) return null;
    const gst = 1 + (Number(shop.gst_rate) || 0) / 100;
    const cartVal = ["parcel", "bulk"].reduce((a, k) => a + (info[k]?.value || 0) * gst, 0);
    return { show: true, free: shop.credit.free, limit: shop.credit.limit, cart: Math.round(cartVal * 100) / 100, cash: shop.status === "Cash" };
  }, [seesMoney, shop, info]);

  const openMatrix = (kind, productId, lt) => { if (!productId) return notify.warning("Choose the lens and the range."); setMx({ kind, productId: String(productId), lt: lt || "SV", later: null }); };

  // Shop as in the app: the lens page, and Search from the box at the top.
  const openLens = (productId) => { setBackMode(mode === "product" ? backMode : mode); setLensId(String(productId)); setMode("product"); };
  const onSearch = (v) => { setSq(v); if (v.trim()) { if (mode !== "search") setBackMode(mode); setMode("search"); } else if (mode === "search") setMode(backMode || "parcel"); };

  // Saved to order later (18.5): a whole matrix put aside; the rest of the cart does not change.
  const saveMatrixLater = (kind, r) => {
    const keys = r.lines.map((l) => l.key);
    update((c) => ({ ...c, lines: c.lines.filter((l) => !keys.includes(l.key)), later: [...c.later, { id: newKey("ML"), kind, product_id: String(r.product_id), lines: r.lines, saved_at: new Date().toISOString() }] }));
    notify.success("Saved for a later order: the rest of the cart is unchanged.");
  };
  const laterBack = (x) => update((c) => {
    let lines = c.lines;
    x.lines.forEach((l) => { lines = lines.filter((m) => !(m.kind === x.kind && !m.eye && samePower(m, l))); lines = [...lines, { ...l, kind: x.kind }]; });
    return { ...c, lines, later: c.later.filter((y) => y.id !== x.id) };
  });
  const laterRemove = async (x) => {
    const ok = await confirm("It is deleted from the order-later list. Nothing else changes.", { title: "Remove this saved matrix?", acceptLabel: "Remove", rejectLabel: "No, keep it", danger: true });
    if (ok) update((c) => ({ ...c, later: c.later.filter((y) => y.id !== x.id) }));
  };
  const laterEdit = (x) => setMx({ kind: x.kind, productId: String(x.product_id || x.lines[0]?.product_id), lt: LT_OF[x.lines[0]?.lens_type] || "SV", later: x.id });

  // Saved for later (the shop's list): a short line from the cart, Move to cart, Remove.
  const saveShort = async (l, avail) => {
    const short = Math.round((Number(l.qty) - Math.max(0, avail)) * 2) / 2;
    const qty = short > 0 ? short : Number(l.qty);
    try {
      await orderApi.newOrderSaveForLater({ customerId: shop._id, lines: [{ ...toServer(l), kind: l.kind, qty }] });
      if (short > 0 && avail > 0) setQty(l.key, avail);
      else removeKeys([l.key]);
      notify.success(`${qty} ${isEye(l) ? "lens" : "pair"}${qty === 1 ? "" : "s"} saved for later`);
      loadSaved();
    } catch (e) {
      notify.error(e.message || "Could not save for later.");
    }
  };
  const savedToCart = async (ids, busyKey) => {
    setSavedBusy(busyKey);
    try {
      const r = await orderApi.newOrderSavedToCart({ customerId: shop._id, ids });
      const moved = r.data?.lines || [];
      moved.forEach((x) => addLine({ key: newKey("s"), kind: x.kind, product_id: String(x.product_id), name: x.name, range_label: x.range_label, lens_type: x.lens_type, sph: x.sph, cyl: x.cyl ?? 0, axis: x.axis ?? null, add: x.add ?? null, eye: x.eye || null, qty: x.qty, matrix: false, price_pair: null, different_power: false }));
      const left = moved.filter((x) => x.left > 0).length;
      notify.success(`${moved.length} line${moved.length === 1 ? "" : "s"} moved to the cart${left ? ` · ${left} only in part: the rest stays saved` : ""}`);
    } catch (e) {
      notify.error(e.message || "Could not move to the cart.");
    } finally {
      setSavedBusy("");
      loadSaved();
    }
  };
  const savedRemove = async (x) => {
    setSavedBusy(String(x._id));
    try {
      await orderApi.newOrderSavedRemove(shop._id, x._id);
    } catch (e) {
      notify.error(e.message || "Could not remove the line.");
    } finally {
      setSavedBusy("");
      loadSaved();
    }
  };

  const place = async (kind) => {
    if (!shop) return;
    if (!request && !CAME_BY.some(([k]) => k === cart.came)) return notify.warning("Choose how the order came: WhatsApp, Phone, Visit or Walk-in.");
    const L = cart.lines.filter((l) => l.kind === kind);
    if (!L.length) return notify.warning(`Nothing in the ${kind === "bulk" ? "stock" : "parcel"} part of the cart.`);
    if (L.some((l) => !validQty(l))) return notify.warning("A line has a quantity that is not valid: pairs can be 0.5, 1, 1.5… (0.5 = one lens).");
    if (errors[kind]) return notify.error(errors[kind]);
    // Manual 18.6: the checkout window opens first (quantity check, address, courier).
    try {
      if (persist) await flush();
    } catch (e) {
      return notify.error(e.message || "Could not save the cart.");
    }
    setCheckout({ kind, lines: L.map(toServer) });
  };

  const placeNow = async (choice) => {
    const { kind, lines } = checkout;
    setPlacing(kind);
    try {
      const r = await orderApi.createOrder({ customerId: shop._id, channel: request ? "app_request" : cart.came, orderType: kind, customerRef: cart.ref.trim(), note: cart.note.trim(), lines, checkout: choice, ...(request ? { requestId: request._id } : {}) });
      setCheckout(null);
      const o = r?.data || {};
      // What was not in stock went to the shop's Saved for later list (no back-orders).
      if (o._id) notify.success(o.toast || r?.message || `${o.order_number} placed`);
      else notify.warning(o.toast || r?.message || "Nothing is in stock now: the lines went to Saved for later.");
      if (o.saved_for_later?.lines) loadSaved();
      const rest = cart.lines.filter((l) => l.kind !== kind);
      // The server already took the placed part out of the staff cart.
      dirty.current = false;
      if (o._id && (!rest.length || request)) navigate({ to: "/orders", search: { tab: "all", open: String(o._id) } });
      else setCart((c) => ({ ...c, lines: rest, ...(rest.length ? {} : { note: "", ref: "" }) }));
    } catch (e) {
      notify.error(e.message || "Could not place the order");
    } finally {
      setPlacing(null);
    }
  };

  const chooseShop = (id) => navigate({ to: "/orders/new", search: id ? { customer: String(id) } : {} });
  const cameLabel = request ? "App request" : CAME_BY.find(([k]) => k === cart.came)?.[1] || "";
  const blocked = !shop || !shop.can_order;
  const loadingRequest = routeRequest && !request && !requestFailed;

  return (
    <>
      <div className="flex items-start gap-3 mb-5 mt-2">
        <Link to="/orders" className="p-2 bg-white border border-slate-200 hover:bg-slate-50 rounded-full text-slate-600 shrink-0" aria-label="Back to orders"><ArrowLeft size={18} /></Link>
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">New Order</h1>
          <p className="text-[13px] text-slate-500 mt-1 max-w-3xl">The same ways to shop as the customer app. For orders that come by WhatsApp, phone, a visit or a walk-in, with this customer’s prices, credit and status.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-5 items-start">
        <div className="flex flex-col gap-5 min-w-0">
          <div className="vw-card p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-slate-800 flex items-center gap-2"><User size={16} className="text-blue-600" /> Select Customer</h3>
              {shop && <button type="button" onClick={() => chooseShop("")} className="text-[13px] font-semibold text-blue-600 hover:underline">Change</button>}
            </div>
            {loadingRequest && <div className="py-6 text-center text-slate-400 text-[13px]"><Loader2 size={15} className="inline animate-spin mr-1.5" />Loading the request…</div>}
            {!shopId && !loadingRequest && (
              <>
                {carts && carts.length > 0 && (
                  <div className="mb-3 rounded-lg p-3 bg-blue-50 text-blue-900 text-[13px] flex gap-2">
                    <ShoppingCart size={16} className="shrink-0 mt-0.5" />
                    <div>
                      <b>Carts in progress</b> · choose the customer to review or finish the order.
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {carts.map((k) => (
                          <button key={k.customer_id} type="button" onClick={() => chooseShop(k.customer_id)} className="h-8 px-3 rounded-lg border border-blue-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-blue-100">
                            {k.name}{k.city ? `, ${k.city}` : ""} · {k.lines} line{k.lines === 1 ? "" : "s"}{k.saved ? ` · ${k.saved} saved` : ""}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
                <CustomerPicker value={null} onChange={(c) => c?._id && chooseShop(c._id)} showTerms autoFocus />
              </>
            )}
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
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">Parcel and Stock</span>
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
                {request && <div className="mt-3 rounded-lg p-3 text-[13px] bg-blue-50 text-blue-900 flex gap-2"><Info size={16} className="shrink-0 mt-0.5" /><span>Turning request <b className="font-mono">{request.request_number}</b> from {request.login_name} into an order. Check the lines and fix any short ones, then place it. It goes as “App request”.{request.note ? <> Shop’s note: “{request.note}”</> : null}</span></div>}
                {shop.under_distributor && <div className="mt-3 rounded-lg p-3 text-[13px] bg-rose-50 text-rose-900 flex gap-2"><Info size={16} className="shrink-0 mt-0.5" />{shop.distributor_note || "Order through its distributor."} Vishal never bills or gives credit to a retailer under a distributor.</div>}
                {shop.status !== "Credit" && shop.status_rule && <div className={`mt-3 rounded-lg p-3 text-[13px] flex gap-2 ${shop.status === "Hold" ? "bg-rose-50 text-rose-900" : "bg-amber-50 text-amber-900"}`}><Info size={16} className="shrink-0 mt-0.5" />{shop.status_rule}</div>}
                {!shop.place_order_switch && <div className="mt-3 rounded-lg p-3 text-[13px] bg-sky-50 text-sky-900 flex gap-2"><Info size={16} className="shrink-0 mt-0.5" />The shop’s own place-order switch is off, so it sends requests. Staff and salespeople can still order for it.</div>}
                {shop.can_order && (
                  <div className="mt-4"><Lbl>Came by</Lbl>{request ? <div className="h-9 flex items-center"><span className="text-[12px] font-semibold px-2.5 py-1 rounded-full bg-blue-50 text-blue-700">App request</span></div> : <Seg items={CAME_BY} value={cart.came} onChange={(v) => update((c) => ({ ...c, came: v }))} />}</div>
                )}
              </>
            )}
          </div>

          {shop && shop.can_order && hydrated && (
            <div className="vw-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h3 className="font-bold text-slate-800 flex items-center gap-2"><ShoppingCart size={16} className="text-blue-600" /> Shop as in the app</h3>
                <div className="relative flex-1 max-w-[340px] min-w-[220px]">
                  <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input value={sq} onChange={(e) => onSearch(e.target.value)} placeholder="Search lenses: brand, coating, index, BC, PG, HC…" aria-label="Search lenses"
                    className="w-full h-9 pl-9 pr-3 rounded-full border border-slate-200 text-[13px] outline-none focus:border-blue-500" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2">
                {TILES.map(([k, Icon, t, sub]) => (
                  <button key={k} type="button" onClick={() => { setMode(k); setSq(""); }} className={`flex items-start gap-2.5 p-3 rounded-xl border text-left ${mode === k || (mode === "product" && backMode === k) ? "border-blue-500 bg-blue-50" : "border-slate-200 hover:bg-slate-50"}`}>
                    <Icon size={18} className="text-blue-600 mt-0.5 shrink-0" /><span><b className="block text-[14px] text-slate-900">{t}</b><small className="text-[12px] text-slate-500">{sub}</small></span>
                  </button>
                ))}
              </div>

              {(mode === "parcel" || mode === "stock") && (
                <>
                  <div className="mt-5 pt-4 border-t border-slate-100">
                    <h4 className="font-bold text-slate-800 text-[14px] flex items-center gap-2"><Grid3x3 size={15} className="text-blue-600" /> {mode === "stock" ? "Stock order" : "Parcel order"} · Order Entry Matrix</h4>
                    <p className="text-[12px] text-slate-500 mt-0.5 mb-3">Choose the lens and the range, then open the matrix and type the pairs of every power you need.</p>
                    <Seg items={LT} value={pick.lt} onChange={(v) => setPick({ lt: v, key: "", productId: "" })} />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                      <label className="block"><Lbl>Lens</Lbl>
                        <SearchSelect value={pick.key} ariaLabel="Lens" inputClassName="w-full h-10 px-2.5 bg-white border border-slate-200 rounded-lg text-[13px]"
                          onChange={(v) => { const g = pickList.find((x) => x.key === v); setPick((p) => ({ ...p, key: v || "", productId: g ? String(g.ranges[0].product_id) : "" })); }}
                          options={[{ value: "", label: pickLists[pick.lt] ? "Choose a lens" : "Loading…" }, ...pickList.map((g) => ({ value: g.key, label: `${g.name} · ${lensTypeLabel(g.lens_type, "")}` }))]} />
                      </label>
                      {pickGroup && (
                        <label className="block"><Lbl>Range</Lbl>
                          <select value={pick.productId} onChange={(e) => setPick((p) => ({ ...p, productId: e.target.value }))} className="w-full h-10 px-2.5 bg-white border border-slate-200 rounded-lg text-[13px]">
                            {pickGroup.ranges.map((r) => <option key={r.product_id} value={String(r.product_id)}>{niceLabel(r.range_label)}{r.diameter ? ` · ${r.diameter} mm` : ""}</option>)}
                          </select>
                        </label>
                      )}
                    </div>
                    {pick.productId && (
                      <div className="flex flex-wrap gap-2 mt-3">
                        <button type="button" onClick={() => openMatrix("parcel", pick.productId, pick.lt)} className={`h-10 px-4 rounded-lg text-[13px] font-semibold inline-flex items-center gap-1.5 ${mode !== "stock" ? "vw-btn-primary" : "border border-slate-200 bg-white hover:bg-slate-50"}`}><Grid3x3 size={15} /> Open matrix · Parcel order</button>
                        <button type="button" onClick={() => openMatrix("bulk", pick.productId, pick.lt)} className={`h-10 px-4 rounded-lg text-[13px] font-semibold inline-flex items-center gap-1.5 ${mode === "stock" ? "vw-btn-primary" : "border border-slate-200 bg-white hover:bg-slate-50"}`}><Grid3x3 size={15} /> Open matrix · Stock order</button>
                      </div>
                    )}
                  </div>

                  {mode === "parcel" && (
                    <div className="mt-5 pt-4 border-t border-slate-100">
                      <h4 className="font-bold text-slate-800 text-[14px] mb-3">Or find one power across all lenses</h4>
                      <FindMyLens shop={shop} seesMoney={seesMoney} onAdd={addLine} />
                    </div>
                  )}
                </>
              )}
              {mode === "brand" && <div className="mt-5 pt-4 border-t border-slate-100"><ShopByBrand lenses={catalog} seesMoney={seesMoney} onOpen={openLens} /></div>}
              {mode === "range" && <div className="mt-5 pt-4 border-t border-slate-100"><ShopByRange shop={shop} seesMoney={seesMoney} onMatrix={openMatrix} /></div>}
              {mode === "search" && <div className="mt-5 pt-4 border-t border-slate-100"><SearchView lenses={catalog} q={sq} seesMoney={seesMoney} onOpen={openLens} /></div>}
              {mode === "product" && lensId && (
                <div className="mt-5 pt-4 border-t border-slate-100">
                  <LensPage shop={shop} productId={lensId} seesMoney={seesMoney} onBack={() => setMode(backMode || "parcel")} onAdd={addLine} onMatrix={openMatrix} />
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-4 min-w-0 lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto">
        <SmartCart
          shop={shop}
          lines={cart.lines}
          info={info}
          errors={errors}
          seesMoney={seesMoney}
          view={view}
          onView={setView}
          onPrint={() => printCart({ shop, lines: cart.lines.filter(validQty), view, note: cart.note, cameBy: cameLabel, seesMoney, priceOf: (l) => { const li = info[l.kind]?.byKey?.[l.key]; return li ? { rate: li.price_pair, amount: li.line_value } : null; } })}
          onQty={setQty}
          onRemove={removeKeys}
          onEditGrid={(kind, r) => openMatrix(kind, r.product_id, LT_OF[r.lens_type] || "SV")}
          onPrice={(l, li) => setPriceFor({ l, li })}
          onPlace={place}
          placing={placing}
          customerRef={cart.ref}
          onRef={(v) => update((c) => ({ ...c, ref: v }))}
          note={cart.note}
          onNote={(v) => update((c) => ({ ...c, note: v }))}
          recordedAs={`Recorded as entered by ${me?.name || "you"}${cameLabel ? `, came by ${cameLabel}` : ""}.`}
          blocked={blocked}
          onLater={persist ? saveMatrixLater : null}
          onSaveShort={request ? null : saveShort}
        />
        {shop && persist && <SavedToOrderLater later={cart.later} onEdit={laterEdit} onMoveBack={laterBack} onRemove={laterRemove} />}
        {shop && <SavedForLater data={saved} busy={savedBusy} onMove={(x) => savedToCart([String(x._id)], String(x._id))} onMoveAll={() => savedToCart([], "all")} onRemove={savedRemove} />}
        </div>
      </div>

      {mx && shop && (
        <OrderEntryMatrix
          shop={shop}
          kind={mx.kind}
          onKind={(k) => setMx((m) => ({ ...m, kind: k }))}
          productId={mx.productId}
          lensType={mx.lt}
          onRange={(pid, lt) => setMx((m) => ({ ...m, productId: String(pid), lt }))}
          lines={mx.later ? cart.later.find((x) => x.id === mx.later)?.lines || [] : cart.lines}
          locked={!!mx.later}
          onSet={setMatrix}
          credit={credit}
          seesMoney={seesMoney}
          onClose={() => setMx(null)}
        />
      )}
      {confirmDialog}
      {checkout && shop && <CheckoutWindow shop={shop} kind={checkout.kind} lines={checkout.lines} placing={placing} onPlace={placeNow} onClose={() => !placing && setCheckout(null)} />}
      {priceFor && <PriceModal line={priceFor.l} li={priceFor.li} onClose={() => setPriceFor(null)} onSave={(n) => { setPrice(priceFor.l.key, n); setPriceFor(null); }} />}
    </>
  );
}
