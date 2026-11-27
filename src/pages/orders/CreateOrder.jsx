import { useState, useEffect, useMemo } from "react";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { ArrowLeft, Search, ShoppingCart, User, AlertTriangle, CheckCircle2, Trash2, Zap } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { customerService } from "@/services/customerService";
import { CustomerPicker } from "@/components/customers/CustomerPicker";
import { productApi } from "@/services/productApi";
import { courierService } from "@/services/courierService";
import { settingsService } from "@/services/settingsService";
import { orderApi } from "@/services/orderApi";
import { notify } from "@/lib/notify";
import "@/styles/veriwide.css";
import { lensTypeLabel } from "@/lib/terms";
import { formatPower as formatPowerText } from "@/lib/power";

export function CreateOrder() {
  const navigate = useNavigate();

  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState(null);

  const [rx, setRx] = useState({ sph: "", cyl: "", axis: "", add: "" });
  // RX (made at the lab): lens type RX searches the RX lenses that make this power; eye = which
  // eye this line is for when the two eyes differ (one line each).
  const [lensKind, setLensKind] = useState("stock");
  const [eye, setEye] = useState("");
  const [rxNone, setRxNone] = useState(false);
  const [lensResults, setLensResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [qtyByProduct, setQtyByProduct] = useState({});

  const [cart, setCart] = useState([]);
  const [orderType, setOrderType] = useState("parcel");
  const [isUrgent, setIsUrgent] = useState(false);
  const [deliveryPartner, setDeliveryPartner] = useState("DTDC");
  const [couriers, setCouriers] = useState([]);
  const [paymentMode, setPaymentMode] = useState("Credit");
  const [platformSettings, setPlatformSettings] = useState(null);
  const [placing, setPlacing] = useState(false);
  // Manual 17.1: how the order came (required).
  const [channel, setChannel] = useState("");

  useEffect(() => {
    courierService.getCouriers().then(res => setCouriers(res?.data || [])).catch(() => setCouriers([]));
    settingsService.getPlatformSettings().then(res => setPlatformSettings(res?.data || null)).catch(() => setPlatformSettings(null));
  }, []);

  const selectCustomer = async (id) => {
    setSelectedCustomerId(id);
    if (!id) { setSelectedCustomer(null); return; }
    try {
      const res = await customerService.getCustomerById(id);
      setSelectedCustomer(res?.data || null);
      if (res?.data?.preferred_courier) setDeliveryPartner(res.data.preferred_courier);
    } catch (err) {
      notify.error(err.message || "Could not load customer details");
      setSelectedCustomer(null);
    }
  };

  // ?customer=<id> picks the shop at once (the customer page's "Create order").
  const routeCustomer = useSearch({ strict: false })?.customer;
  useEffect(() => {
    if (!routeCustomer) return;
    selectCustomer(String(routeCustomer));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeCustomer]);

  const handleSearchLens = async () => {
    if (!rx.sph) {
      notify.warning("Enter at least SPH to search.");
      return;
    }
    setSearching(true);
    setRxNone(false);
    try {
      if (lensKind === "rx") {
        if (rx.cyl && Number(rx.cyl) !== 0 && !rx.axis) { notify.warning("With a cylinder, type the axis."); setSearching(false); return; }
        if (!rx.add) { notify.warning("RX lenses are progressives: type the ADD."); setSearching(false); return; }
        const res = await orderApi.findRx({ sph: rx.sph, cyl: rx.cyl || 0, axis: rx.axis, add: rx.add, ...(selectedCustomerId ? { customerId: selectedCustomerId } : {}) });
        const list = (res?.data?.list || []).map((x) => ({ product_id: x._id, brand: x.name, product_code: x.product_code, lens_type: "RX", coating: x.coating, index: x.index, sale_unit: "pair", rx: true, price_per_pair: x.price_per_pair, price_on_request: x.price_on_request }));
        setLensResults(list);
        setRxNone(list.length === 0);
        return;
      }
      const res = await productApi.findMyLens({ sph: rx.sph, cyl: rx.cyl, axis: rx.axis, add: rx.add });
      setLensResults(res?.data || []);
    } catch (err) {
      notify.error(err.message || "Lens search failed");
      setLensResults([]);
    } finally {
      setSearching(false);
    }
  };

  // Piece / pair: any product can be ordered either way; a line starts in the product's default
  // unit. Prices are PER PAIR; one piece (half a pair) costs half.
  const PIECES_PER_UNIT = { piece: 1, pair: 2 };
  // The shop's own price for each lens found (sub price → its business + grade list → on request).
  const [shopPrices, setShopPrices] = useState({});
  useEffect(() => {
    if (!selectedCustomerId || lensResults.length === 0) { setShopPrices({}); return; }
    customerService.getPrices(selectedCustomerId, lensResults.map((l) => String(l.product_id)))
      .then((r) => setShopPrices(Object.fromEntries((r.data || []).map((x) => [String(x.product_id), x]))))
      .catch(() => setShopPrices({}));
  }, [selectedCustomerId, lensResults]);
  const priceText = (lens) => {
    if (lens.rx) {
      if (!selectedCustomerId) return "choose a shop to see its price";
      return lens.price_per_pair ? `₹${lens.price_per_pair}/pair` : "Price on request";
    }
    const p = shopPrices[String(lens.product_id)];
    if (!selectedCustomerId) return "choose a shop to see its price";
    if (!p) return "…";
    if (p.source === "exclusive") return "City-exclusive to another shop";
    if (p.price_per_pair === null) return "Price on request";
    return `₹${p.price_per_pair}/pair${p.source === "sub" ? " (special)" : ""}`;
  };

  const addToCart = (lens) => {
    const qty = Number(qtyByProduct[lens.product_id] || 1);
    if (qty <= 0) return;
    if (!selectedCustomerId) return notify.warning("Select a customer first.");
    const pr = lens.rx ? { price_per_pair: lens.price_per_pair || null, price_per_piece: lens.price_per_pair ? lens.price_per_pair / 2 : null } : shopPrices[String(lens.product_id)];
    if (pr?.source === "exclusive") return notify.error("This lens is city-exclusive to another shop in this city and cannot be ordered.");
    const saleUnit = lens.sale_unit || "piece";
    // RX: one eye = pieces of that eye; a pair = pairs.
    const unit = lens.rx ? (eye ? "piece" : "pair") : saleUnit === "pair" ? "pair" : "piece";
    setCart(prev => [...prev, {
      key: `${lens.product_id}-${Date.now()}`,
      product_id: lens.product_id,
      brand: lens.brand,
      lens_type: lens.lens_type,
      product_code: lens.product_code,
      sph: Number(rx.sph),
      cyl: rx.cyl === "" ? null : Number(rx.cyl),
      axis: rx.axis === "" ? null : Number(rx.axis),
      add: rx.add === "" ? null : Number(rx.add),
      qty,
      saleUnit,
      unit,
      rx: !!lens.rx,
      eye: lens.rx && eye ? eye : null,
      // Per piece = half the pair price. On request: empty, the quoted price must be typed in.
      unitPrice: pr?.price_per_piece ? +(pr.price_per_piece * PIECES_PER_UNIT[unit]).toFixed(2) : 0,
      onRequest: !pr || pr.price_per_pair === null,
    }]);
  };

  // Switching piece <-> pair keeps the price per piece: the line price doubles or halves.
  const updateCartUnit = (key, unit) => setCart(prev => prev.map(c => (c.key === key && c.unit !== unit
    ? { ...c, unit, qty: cleanQty(c.qty, unit), unitPrice: +((c.unitPrice / PIECES_PER_UNIT[c.unit]) * PIECES_PER_UNIT[unit]).toFixed(2) }
    : c)));

  const removeFromCart = (key) => setCart(prev => prev.filter(c => c.key !== key));
  const updateCartPrice = (key, price) => setCart(prev => prev.map(c => c.key === key ? { ...c, unitPrice: Number(price) || 0 } : c));
  // Pieces must come out whole: a piece line takes 1, 2, 3…; a pair line can be in halves
  // (0.5 pair = 1 piece, 1.5 pairs = 3 pieces).
  const cleanQty = (qty, unit) => {
    const step = unit === "pair" ? 0.5 : 1;
    return Math.max(step, Math.round((Number(qty) || step) / step) * step);
  };
  const updateCartQty = (key, qty) => setCart(prev => prev.map(c => c.key === key ? { ...c, qty: cleanQty(qty, c.unit) } : c));

  const subtotal = useMemo(() => cart.reduce((s, c) => s + c.qty * c.unitPrice, 0), [cart]);
  const gstRate = selectedCustomer?.negotiated_gst_rate || 5;
  const gstAmount = +(subtotal * gstRate / 100).toFixed(2);
  const urgentSurcharge = isUrgent && platformSettings?.is_urgent_delivery_enabled ? (platformSettings?.urgent_delivery_charge ?? 100) : 0;
  // Cartage packaging charge is applied during dispatch based on actual cartons
  const cartageCharge = 0;
  const totalAmount = subtotal + gstAmount + urgentSurcharge;

  const usedBalance = selectedCustomer?.used_balance || 0;
  const creditLimit = selectedCustomer?.credit_limit ?? 0;
  const availableBalance = selectedCustomer?.current_balance ?? Math.max(0, creditLimit - usedBalance);
  // Over the credit limit (manual 12.1, decision 3A): the order is still placed, then waits for
  // Accounts in Customers › Approvals. Cash shops have no credit: they pay before confirming.
  const isCash = selectedCustomer?.account_status === "Cash";
  // Credit in use = billed (ledger) + open orders not yet invoiced.
  const isOverLimit = !!selectedCustomer && !isCash && (usedBalance + (selectedCustomer?.open_orders_value || 0) + totalAmount > creditLimit);

  const handlePlaceOrder = async () => {
    if (!selectedCustomer) return notify.warning("Select a customer first.");
    if (cart.length === 0) return notify.warning("Cart is empty.");
    if (!channel) return notify.warning("Choose how the order came.");
    if (cart.some((c) => !(c.unitPrice > 0))) return notify.warning("Every line needs a price. For a lens on request, type the price quoted to the shop.");
    setPlacing(true);
    try {
      const res = await orderApi.createOrder({
        customerId: selectedCustomer._id,
        items: cart.map(c => ({
          product_id: c.product_id, sph: c.sph, cyl: c.cyl, axis: c.axis, add: c.add, eye: c.eye || null,
          quantity: c.qty, unit_price: c.unitPrice, unit: c.unit
        })),
        orderType,
        deliveryPartner,
        paymentMode,
        isUrgentDelivery: isUrgent,
        channel
      });
      notify.success(res?.data?.credit_approval?.status === "PENDING"
        ? `Order ${res.data.order_number} placed. It is over the credit limit and waits for Accounts to approve it.`
        : `Order ${res?.data?.order_number || ""} placed successfully`);
      navigate({ to: `/orders/${res?.data?._id}` });
    } catch (err) {
      notify.error(err.message || "Could not place order");
    } finally {
      setPlacing(false);
    }
  };

  return (
    <>
      <div className="flex items-center gap-3 mb-6 mt-2">
        <Link to="/orders" className="p-2 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors text-slate-600">
          <ArrowLeft size={18} />
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Create New Order</h1>
          <p className="text-[13px] text-slate-500 mt-1">Find My Lens & Smart Cart System</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-6 items-start">
        {/* Left Column: Customer + Find My Lens */}
        <div className="flex flex-col gap-6">
          <div className="vw-card p-5">
            <h3 className="font-bold text-slate-800 flex items-center gap-2 mb-4"><User size={16} className="text-blue-600" /> Select Customer</h3>
            {/* Approved, active shops only; 10 at a time, searched on the server. */}
            <CustomerPicker
              value={selectedCustomer && selectedCustomer.approval_status === "APPROVED" ? selectedCustomer : null}
              onChange={(c) => selectCustomer(c?._id || "")}
            />
            <div className="mt-3">
              <span className="block text-[11px] font-bold text-slate-500 uppercase tracking-wide mb-1">Came by *</span>
              <div className="flex flex-wrap gap-1.5">
                {[["phone", "Phone"], ["whatsapp", "WhatsApp"], ["salesperson", "Salesperson (visit)"], ["walkin", "Walk-in"], ["app", "App"], ["app_request", "App request"]].map(([k, l]) => (
                  <button key={k} type="button" onClick={() => setChannel(k)} className={`h-8 px-3 rounded-full text-[12px] font-semibold border ${channel === k ? "bg-blue-600 border-blue-600 text-white" : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"}`}>{l}</button>
                ))}
              </div>
            </div>
            {selectedCustomer && selectedCustomer.approval_status !== "APPROVED" && (
              <p className="mt-2 text-[12px] text-rose-600">This shop is not approved yet. Choose an approved shop.</p>
            )}
            {selectedCustomer && (
              <div className="mt-3 flex justify-between text-[12px] text-slate-500 bg-slate-50 p-2 rounded-lg">
                <span>Credit Limit: <strong className="text-slate-700">₹{creditLimit.toLocaleString("en-IN")}</strong></span>
                <span>Billed: <strong className="text-slate-700">₹{usedBalance.toLocaleString("en-IN")}</strong></span>
                <span>Open orders: <strong className="text-slate-700">₹{(selectedCustomer.open_orders_value || 0).toLocaleString("en-IN")}</strong></span>
                <span>Available: <strong className={availableBalance < 0 ? "text-rose-600" : "text-emerald-600"}>₹{availableBalance.toLocaleString("en-IN")}</strong></span>
              </div>
            )}
          </div>

          <div className="vw-card p-5 border-t-4 border-t-purple-500">
            <h3 className="font-bold text-slate-800 flex items-center gap-2 mb-4"><Search size={16} className="text-purple-600" /> Find My Lens (Prescription)</h3>

            <div className="flex flex-wrap items-center gap-2 mb-4">
              {[["stock", "Stock lens"], ["rx", "RX (made at the lab)"]].map(([k, l]) => (
                <button key={k} type="button" onClick={() => { setLensKind(k); setLensResults([]); setRxNone(false); }} className={`h-8 px-3 rounded-full text-[12px] font-semibold border ${lensKind === k ? "bg-purple-600 border-purple-600 text-white" : "bg-white border-slate-200 text-slate-600"}`}>{l}</button>
              ))}
              {lensKind === "rx" && (
                <select value={eye} onChange={(e) => setEye(e.target.value)} className="h-8 px-2 rounded-lg border border-slate-200 bg-white text-[12px]" aria-label="Eye">
                  <option value="">Pair (both eyes this power)</option>
                  <option value="R">Right eye only</option>
                  <option value="L">Left eye only</option>
                </select>
              )}
            </div>
            {lensKind === "rx" && <p className="text-[11px] text-slate-500 -mt-2 mb-3">Made at the lab for this prescription. When the eyes differ, add one line per eye. The axis is kept as typed.</p>}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-5">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wide mb-1">SPH</label>
                <input type="text" placeholder="-1.50" value={rx.sph} onChange={e => setRx({ ...rx, sph: e.target.value })} className="w-full h-10 px-3 bg-slate-50 border border-slate-200 rounded-lg text-[13px] font-mono" />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wide mb-1">CYL</label>
                <input type="text" placeholder="-0.50" value={rx.cyl} onChange={e => setRx({ ...rx, cyl: e.target.value })} className="w-full h-10 px-3 bg-slate-50 border border-slate-200 rounded-lg text-[13px] font-mono" />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wide mb-1">AXIS</label>
                <input type="text" placeholder="90" value={rx.axis} onChange={e => setRx({ ...rx, axis: e.target.value })} className="w-full h-10 px-3 bg-slate-50 border border-slate-200 rounded-lg text-[13px] font-mono" />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wide mb-1">ADD</label>
                <input type="text" placeholder="+2.00" value={rx.add} onChange={e => setRx({ ...rx, add: e.target.value })} className="w-full h-10 px-3 bg-slate-50 border border-slate-200 rounded-lg text-[13px] font-mono" />
              </div>
            </div>

            <button onClick={handleSearchLens} disabled={searching} className="vw-btn-primary w-full h-10 flex items-center justify-center gap-2 bg-purple-600 hover:bg-purple-700 border-purple-700 disabled:opacity-60">
              <Search size={16} /> {searching ? "Searching…" : "Search Lenses"}
            </button>

            {lensResults.length > 0 && (
              <div className="mt-4 flex flex-col gap-2 max-h-[320px] overflow-y-auto">
                {lensResults.map(lens => (
                  <div key={lens.product_id} className="flex items-center justify-between gap-2 p-2.5 border border-slate-200 rounded-lg bg-slate-50/50">
                    <div className="min-w-0">
                      <div className="font-bold text-[13px] text-slate-800 truncate">{lens.brand} — {lens.product_code}</div>
                      <div className="text-[11px] text-slate-500">{lensTypeLabel(lens.lens_type)} • {lens.coating} • Index {lens.index}</div>
                      <div className="text-[11px] font-mono text-slate-400">{priceText(lens)} • {lens.rx ? <span className="text-purple-700 font-semibold">Made to order{eye ? ` · ${eye === "R" ? "right" : "left"} eye` : ""}</span> : <>Stock: {lens.matched_power?.total_quantity ?? 0} pcs • Default: {lens.sale_unit === "pair" ? "pair" : "piece"}</>}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        type="number"
                        min="1"
                        value={qtyByProduct[lens.product_id] || 1}
                        onChange={e => setQtyByProduct(prev => ({ ...prev, [lens.product_id]: e.target.value }))}
                        className="w-14 h-9 px-2 bg-white border border-slate-200 rounded text-[12px] text-center"
                      />
                      <button onClick={() => addToCart(lens)} className="vw-btn-primary h-9 px-3 text-[12px]">Add</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {rxNone && (
              <div className="mt-3 p-3 rounded-lg bg-amber-50 border border-amber-200 text-[12px] text-amber-900">No RX lens in the price list makes this power. It goes as an RX request: the shop sends it from the app, and staff quote it in Orders › RX requests.</div>
            )}
            {lensResults.length === 0 && !searching && !rxNone && (
              <p className="text-[12px] text-slate-400 mt-3 text-center">No search yet — enter a power and search.</p>
            )}
          </div>
        </div>

        {/* Right Column: Smart Cart */}
        <div className="vw-card p-0 overflow-hidden flex flex-col h-full min-h-[500px]">
          <div className="p-4 bg-slate-50 border-b border-slate-100">
            <h3 className="font-bold text-slate-800 flex items-center gap-2"><ShoppingCart size={16} className="text-blue-600" /> Smart Cart</h3>
          </div>

          <div className="flex-1 p-4 flex flex-col gap-3 overflow-y-auto bg-slate-50/30">
            {cart.length === 0 ? (
              <div className="text-center text-slate-400 text-[13px] py-10">Cart is empty.<br />Search a lens to add.</div>
            ) : (
              cart.map((item) => (
                <div key={item.key} className="bg-white border border-slate-200 rounded-lg p-3 shadow-sm">
                  <div className="flex justify-between items-start">
                    <div>
                      <div className="font-bold text-slate-800 text-[13px]">{item.brand} ({lensTypeLabel(item.lens_type)}){item.rx && <span className="ml-1 text-[10px] font-semibold text-purple-700 bg-purple-50 px-1.5 py-0.5 rounded">Made to order{item.eye ? ` · ${item.eye === "R" ? "Right" : "Left"} eye` : ""}</span>}</div>
                      <div className="text-[11px] font-mono text-slate-500 mt-1 bg-slate-100 inline-block px-1.5 py-0.5 rounded">
                        {formatPowerText(item)}
                      </div>
                    </div>
                    <button onClick={() => removeFromCart(item.key)} className="text-slate-400 hover:text-rose-600"><Trash2 size={14} /></button>
                  </div>
                  <div className="flex justify-between items-center mt-3 border-t border-slate-50 pt-2 gap-2">
                    <div className="flex items-center gap-1.5 text-[12px] font-medium text-slate-600 flex-wrap">
                      Qty:
                      <input type="number" min={item.unit === "pair" ? 0.5 : 1} step={item.unit === "pair" ? 0.5 : 1} value={item.qty} onChange={e => updateCartQty(item.key, e.target.value)} aria-label="Quantity" className="w-12 h-7 px-1 border border-slate-200 rounded text-center text-[12px]" />
                      <select value={item.unit} onChange={e => updateCartUnit(item.key, e.target.value)} aria-label="Unit" className="h-7 px-1 border border-slate-200 rounded text-[12px] bg-white">
                        <option value="piece">Piece</option>
                        <option value="pair">Pair</option>
                      </select>
                      {item.unit === "pair" && <span className="text-[11px] text-slate-400">= {item.qty * 2} pcs</span>}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[12px] text-slate-400">₹</span>
                      <input type="number" value={item.unitPrice || ""} placeholder={item.onRequest ? "Quoted price" : "Price"} onChange={e => updateCartPrice(item.key, e.target.value)} aria-label={`Price per ${item.unit}`} className="w-20 h-7 px-1 border border-slate-200 rounded text-right text-[12px] font-bold text-blue-700" />
                      <span className="text-[11px] text-slate-400">/{item.unit === "pair" ? "pair" : "pc"}</span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="p-4 bg-white border-t border-slate-200 flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-2">
              <Select value={orderType} onValueChange={setOrderType}>
                <SelectTrigger className="h-9 text-[12px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="parcel">Parcel</SelectItem>
                  <SelectItem value="bulk">Stock (bulk)</SelectItem>
                </SelectContent>
              </Select>
              <Select value={deliveryPartner} onValueChange={setDeliveryPartner}>
                <SelectTrigger className="h-9 text-[12px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {couriers.map(c => <SelectItem key={c._id} value={c.name}>{c.name}</SelectItem>)}
                  {!couriers.some(c => c.name === deliveryPartner) && <SelectItem value={deliveryPartner}>{deliveryPartner}</SelectItem>}
                </SelectContent>
              </Select>
            </div>
            <Select value={paymentMode} onValueChange={setPaymentMode}>
              <SelectTrigger className="h-9 text-[12px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="Credit">Credit (Khata)</SelectItem>
                <SelectItem value="Cash">Cash</SelectItem>
                <SelectItem value="UPI">UPI</SelectItem>
                <SelectItem value="NEFT">NEFT</SelectItem>
                <SelectItem value="RTGS">RTGS</SelectItem>
                <SelectItem value="Cheque">Cheque</SelectItem>
              </SelectContent>
            </Select>
            {platformSettings?.is_urgent_delivery_enabled ? (
              <button
                type="button"
                onClick={() => setIsUrgent(!isUrgent)}
                className={`h-9 rounded-lg text-[12px] font-bold flex items-center justify-center gap-1.5 border transition-colors ${isUrgent ? "bg-rose-500 text-white border-rose-600" : "bg-white text-slate-600 border-slate-200"}`}
              >
                <Zap size={14} className={isUrgent ? "text-yellow-300 fill-yellow-300" : "text-rose-500"} /> Urgent Delivery {isUrgent ? `(+₹${platformSettings?.urgent_delivery_charge ?? 100})` : ""}
              </button>
            ) : (
              <div className="h-9 px-3 rounded-lg text-[11px] font-bold text-slate-400 bg-slate-100 border border-slate-200 flex items-center justify-between">
                <span className="flex items-center gap-1.5"><Zap size={13} className="text-slate-400" /> Urgent Delivery</span>
                <span className="text-[10px] font-black uppercase text-slate-500 bg-slate-200 px-2 py-0.5 rounded">Disabled in Settings</span>
              </div>
            )}

            <div className="border-t border-slate-100 pt-3 flex flex-col gap-1.5">
              <div className="flex justify-between text-[13px] text-slate-500">
                <span>Subtotal</span>
                <span className="font-bold text-slate-700">₹{subtotal.toLocaleString("en-IN")}</span>
              </div>
              <div className="flex justify-between text-[13px] text-slate-500">
                <span>GST ({gstRate}%)</span>
                <span className="font-bold text-slate-700">₹{gstAmount.toLocaleString("en-IN")}</span>
              </div>
              {urgentSurcharge > 0 && (
                <div className="flex justify-between text-[13px] text-rose-500">
                  <span>Urgent Surcharge</span>
                  <span className="font-bold">+₹{urgentSurcharge}</span>
                </div>
              )}
              {cartageCharge > 0 && (
                <div className="flex justify-between text-[13px] text-slate-500">
                  <span>Cartage Charge</span>
                  <span className="font-bold text-slate-700">+₹{cartageCharge}</span>
                </div>
              )}
              <div className="flex justify-between items-center mt-1">
                <span className="font-bold text-slate-800">Total Amount</span>
                <span className="font-bold text-blue-700 text-[18px]">₹{totalAmount.toLocaleString("en-IN")}</span>
              </div>
            </div>

            {isOverLimit ? (
              <div className="bg-amber-50 border border-amber-200 p-3 rounded-lg text-amber-800 text-[12px] flex items-start gap-2">
                <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                <div>
                  <strong>Over the credit limit</strong>
                  <div className="mt-0.5 opacity-90">The order will be placed and wait for Accounts to approve it (Customers › Approvals). It cannot be confirmed before that.</div>
                </div>
              </div>
            ) : isCash && selectedCustomer ? (
              <div className="bg-slate-50 border border-slate-200 p-3 rounded-lg text-slate-700 text-[12px]">
                Cash account: the shop pays before the order is confirmed.
              </div>
            ) : null}

            <button
              onClick={handlePlaceOrder}
              disabled={cart.length === 0 || !selectedCustomer || selectedCustomer.approval_status !== "APPROVED" || placing}
              className="vw-btn-primary w-full h-12 flex items-center justify-center gap-2 text-[14px] disabled:opacity-60"
            >
              <CheckCircle2 size={18} /> {placing ? "Placing Order…" : "Place Order"}
            </button>
          </div>
        </div>

      </div>
    </>
  );
}
