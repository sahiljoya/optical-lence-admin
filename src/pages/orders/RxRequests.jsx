import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Loader2, Search, X } from "lucide-react";
import { orderApi } from "@/services/orderApi";
import { productApi } from "@/services/productApi";
import { notify } from "@/lib/notify";
import { hasPermission } from "@/lib/permissions";
import { BusinessScopeNote } from "@/components/common/BusinessScopeNote";
import "@/styles/veriwide.css";

// Orders › RX requests (decision 5A): prescriptions no RX lens in the price list makes. They are
// not in any bill. Staff call the shop with the lens, price and date (Quote); when the shop agrees,
// "Make order" puts it on an order as an RX line at the quoted price. Or Close it with a reason.
const TABS = [["open", "Open"], ["quoted", "Quoted"], ["ordered", "Ordered"], ["closed", "Closed"]];
const fmt = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" }) : "");
const sgn = (v) => (v === null || v === undefined || v === "" ? "" : `${Number(v) > 0 ? "+" : ""}${Number(v).toFixed(2)}`);
const powerText = (l) => `${l.eye ? `${l.eye === "R" ? "Right" : "Left"}: ` : ""}SPH ${sgn(l.sph)}${l.cyl ? ` CYL ${sgn(l.cyl)} × ${l.axis}` : ""}${l.add ? ` ADD ${sgn(l.add)}` : ""} · ${l.pairs} ${l.eye ? "pc" : "pair"}${l.pairs === 1 ? "" : "s"}`;
const btn = "h-8 px-3 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap disabled:opacity-60";
const input = "w-full h-10 px-3 rounded-lg border border-slate-200 text-[13px] focus:outline-none focus:border-blue-500";
const label = "block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1";

function ProductChooser({ value, onChange }) {
  const [q, setQ] = useState("");
  const [list, setList] = useState([]);
  const [open, setOpen] = useState(false);
  const req = useRef(0);
  useEffect(() => {
    if (!open) return undefined;
    const t = setTimeout(async () => {
      const id = ++req.current;
      try { const r = await productApi.getProducts({ search: q.trim() || undefined, limit: 10, pageNo: 1 }); if (id === req.current) setList(r?.data?.list || r?.data?.products || r?.data || []); }
      catch { if (id === req.current) setList([]); }
    }, q ? 300 : 0);
    return () => clearTimeout(t);
  }, [q, open]);
  if (value) return <div className="flex items-center justify-between h-10 px-3 rounded-lg border border-slate-200 bg-slate-50 text-[13px]"><span className="truncate"><b>{value.brand}</b> {value.product_code}</span><button type="button" onClick={() => onChange(null)} className="text-[12px] font-semibold text-blue-600">Change</button></div>;
  return (
    <div className="relative">
      <input value={q} onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true); }} placeholder="Search product (brand or code)" className={input} />
      {open && (
        <div className="absolute z-10 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg max-h-56 overflow-y-auto">
          {(Array.isArray(list) ? list : []).map((p) => (
            <button key={p._id} type="button" onClick={() => { onChange(p); setOpen(false); }} className="w-full text-left px-3 py-2 text-[12px] hover:bg-slate-50 border-b border-slate-50"><b>{p.brand}</b> {p.product_code} <span className="text-slate-400">{p.lens_type}</span></button>
          ))}
          {!list.length && <div className="px-3 py-2 text-[12px] text-slate-500">No product found.</div>}
        </div>
      )}
    </div>
  );
}

function Modal({ title, sub, children, footer, onClose }) {
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[92vh] flex flex-col">
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-100">
          <div><h3 className="font-bold text-slate-900">{title}</h3>{sub && <p className="text-[12px] text-slate-500 mt-0.5">{sub}</p>}</div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700" aria-label="Close"><X size={18} /></button>
        </div>
        <div className="px-5 py-4 space-y-3 overflow-y-auto">{children}</div>
        <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-100 bg-slate-50/70">{footer}</div>
      </div>
    </div>
  );
}

export function RxRequests() {
  const [tab, setTab] = useState("open");
  const [q, setQ] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [quoting, setQuoting] = useState(null);
  const [form, setForm] = useState({});
  const [ordering, setOrdering] = useState(null);
  const [product, setProduct] = useState(null);
  const [closing, setClosing] = useState(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const canAct = hasPermission("CONFIRM_ORDER");
  const canOrder = hasPermission("PLACE_ORDER"); // who enters orders (manual 17.10)

  const load = async (page = 1, append = false) => {
    setLoading(true);
    try {
      const r = await orderApi.getRxRequests({ status: tab, q: q.trim() || undefined, page });
      setData((prev) => (append && prev ? { ...r.data, list: [...prev.list, ...r.data.list] } : r.data));
    } catch (e) { notify.error(e.message || "Could not load RX requests."); }
    finally { setLoading(false); }
  };
  useEffect(() => { const t = setTimeout(() => load(1), q ? 350 : 0); return () => clearTimeout(t); }, [tab, q]); // eslint-disable-line react-hooks/exhaustive-deps

  const act = async (fn, ok, done) => {
    setBusy(true);
    try { const r = await fn(); notify.success(r?.message || ok); done(); load(1); }
    catch (e) { notify.error(e.message || "Could not save."); }
    finally { setBusy(false); }
  };
  const list = data?.list || [];

  return (
    <>
      <div className="mt-1 sm:mt-2 mb-4">
        <h1 className="text-base sm:text-xl md:text-2xl font-bold tracking-tight text-slate-900">RX requests</h1>
        <p className="text-[11px] sm:text-[13px] text-slate-500 mt-1 max-w-2xl">Prescriptions no RX lens in the price list makes. They are not billed. Call the shop with the lens, price and date, write the quote, and make the order when the shop agrees.</p>
        <BusinessScopeNote subject="RX requests" />
      </div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-3">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {TABS.map(([k, l]) => <button key={k} onClick={() => setTab(k)} className={`h-9 px-3.5 rounded-full text-[13px] font-semibold border whitespace-nowrap ${tab === k ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"}`}>{l}{data?.counts?.[k] !== undefined && <span className={`ml-1.5 ${tab === k ? "text-blue-100" : "text-slate-400"}`}>{data.counts[k]}</span>}</button>)}
        </div>
        <div className="relative sm:w-72">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Shop, phone, request no. or reference" className="w-full h-9 pl-9 pr-3 bg-white border border-slate-200 rounded-lg text-[13px] focus:outline-none focus:border-blue-500" />
        </div>
      </div>
      <div className="vw-card overflow-hidden" style={{ padding: 0 }}>
        {!data && loading ? <div className="py-10 text-center text-slate-400"><Loader2 className="inline animate-spin mr-2" size={16} />Loading…</div> : (
          <ul className="divide-y divide-slate-100">
            {list.map((r) => (
              <li key={r._id} className="p-4 text-[13px] flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <div><b className="font-mono">{r.request_number}</b> · <Link to={`/customer/${r.customer_id?._id}`} className="font-semibold text-blue-600 hover:underline">{r.customer_id?.company_name || r.customer_id?.name}</Link> <span className="text-slate-500">· {r.customer_id?.phone} · {fmt(r.created_at)}</span></div>
                  {r.lines.map((l, i) => <div key={i} className="font-mono text-[12px] text-slate-700">{powerText(l)}</div>)}
                  {(r.lens_hint || r.reference || r.note) && <div className="text-[12px] text-slate-500">{[r.lens_hint, r.reference && `Ref: ${r.reference}`, r.note].filter(Boolean).join(" · ")}</div>}
                  {r.quote?.at && <div className="text-[12px] text-emerald-700">Quoted: {r.quote.lens}, ₹{r.quote.price_per_pair}/pair, {r.quote.days} days{r.quote.note ? ` · ${r.quote.note}` : ""} ({r.quote.by?.name}, {fmt(r.quote.at)})</div>}
                  {r.order_id && <div className="text-[12px]">Order <Link to={`/orders/${r.order_id._id}`} className="font-mono text-blue-600 hover:underline">{r.order_id.order_number}</Link></div>}
                  {r.closed?.at && <div className="text-[12px] text-rose-600">Closed: {r.closed.reason} ({r.closed.by?.name}, {fmt(r.closed.at)})</div>}
                </div>
                {canAct && ["open", "quoted"].includes(r.status) && (
                  <div className="flex gap-1.5 shrink-0">
                    <button className={btn} onClick={() => { setQuoting(r); setForm({ lens: r.quote?.lens || r.lens_hint || "", price_per_pair: r.quote?.price_per_pair || "", days: r.quote?.days || 7, note: r.quote?.note || "" }); }}>{r.status === "quoted" ? "Change quote" : "Quote"}</button>
                    {r.status === "quoted" && canOrder && <button className="vw-btn-primary h-8 px-3 text-[12px] font-semibold rounded-lg" onClick={() => { setOrdering(r); setProduct(null); }}>Make order</button>}
                    <button className="h-8 px-3 rounded-lg border border-rose-200 bg-white text-[12px] font-semibold text-rose-600 hover:bg-rose-50" onClick={() => { setClosing(r); setReason(""); }}>Close</button>
                  </div>
                )}
              </li>
            ))}
            {!list.length && <li className="py-10 text-center text-slate-500">No RX requests here.</li>}
          </ul>
        )}
        {list.length > 0 && (
          <div className="px-4 py-2.5 border-t border-slate-100 text-[12px] text-slate-500 flex items-center justify-between">
            <span>Showing {list.length} of {data.total}</span>
            {data.hasMore ? <button disabled={loading} onClick={() => load(data.page + 1, true)} className="h-8 px-3 rounded-lg border border-slate-200 bg-white font-semibold text-blue-600 hover:bg-slate-50 disabled:opacity-60">Show 50 more</button> : <span>All shown</span>}
          </div>
        )}
      </div>

      {quoting && (
        <Modal title={`Quote ${quoting.request_number}`} sub="After calling the shop: the lens, price and days it was told." onClose={() => setQuoting(null)}
          footer={<><button className={btn} onClick={() => setQuoting(null)}>Cancel</button><button disabled={busy} className="vw-btn-primary h-8 px-4 text-[12px] font-semibold rounded-lg" onClick={() => act(() => orderApi.quoteRxRequest(quoting._id, { ...form, price_per_pair: Number(form.price_per_pair), days: Number(form.days) }), "Quote saved", () => setQuoting(null))}>Save quote</button></>}>
          <div><span className={label}>Lens offered *</span><input className={input} value={form.lens} onChange={(e) => setForm({ ...form, lens: e.target.value })} placeholder="e.g. Freeform progressive 1.67 blue cut" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><span className={label}>Price per pair (₹) *</span><input className={input} inputMode="decimal" value={form.price_per_pair} onChange={(e) => setForm({ ...form, price_per_pair: e.target.value })} /></div>
            <div><span className={label}>Days to deliver *</span><input className={input} inputMode="numeric" value={form.days} onChange={(e) => setForm({ ...form, days: e.target.value })} /></div>
          </div>
          <div><span className={label}>Note</span><input className={input} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></div>
          <p className="text-[11px] text-slate-500">The shop sees the quote in its app (RX orders).</p>
        </Modal>
      )}

      {ordering && (
        <Modal title={`Make order from ${ordering.request_number}`} sub={`${ordering.quote.lens} at ₹${ordering.quote.price_per_pair}/pair. Choose the product it is billed and picked as.`} onClose={() => setOrdering(null)}
          footer={<><button className={btn} onClick={() => setOrdering(null)}>Cancel</button><button disabled={busy || !product} className="vw-btn-primary h-8 px-4 text-[12px] font-semibold rounded-lg" onClick={() => act(() => orderApi.orderRxRequest(ordering._id, { product_id: product._id }), "Order made", () => setOrdering(null))}>Make order</button></>}>
          <span className={label}>Product *</span>
          <ProductChooser value={product} onChange={setProduct} />
          <p className="text-[11px] text-slate-500">One RX line per eye or pair, at the quoted price. It goes to Waiting for staff like any order; then Sent to lab → Received → Repackaged.</p>
        </Modal>
      )}

      {closing && (
        <Modal title={`Close ${closing.request_number}`} onClose={() => setClosing(null)}
          footer={<><button className={btn} onClick={() => setClosing(null)}>Cancel</button><button disabled={busy} className="h-8 px-4 rounded-lg bg-rose-600 text-white text-[12px] font-semibold" onClick={() => act(() => orderApi.closeRxRequest(closing._id, reason), "Closed", () => setClosing(null))}>Close request</button></>}>
          <span className={label}>Why *</span>
          <input autoFocus className={input} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Lab cannot make this power" />
        </Modal>
      )}
    </>
  );
}
