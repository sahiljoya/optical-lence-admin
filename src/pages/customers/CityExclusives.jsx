import { useEffect, useRef, useState } from "react";
import { SearchSelect } from "@/components/common/SearchSelect";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { Loader2, Search } from "lucide-react";
import { customerService } from "@/services/customerService";
import { notify } from "@/lib/notify";
import { useConfirm } from "@/hooks/useConfirm";
import { newProductDraft } from "@/pages/products/NewProduct";
import { BusinessScopeNote } from "@/components/common/BusinessScopeNote";
import { ShowMore, useShowMore } from "@/components/common/ShowMore";
import "@/styles/veriwide.css";

// Customers › City Exclusives (manual 14, Rajat's design of 30 Nov 2026): choose a city and a
// product, tick the shops allowed to see it, Save. Every other shop in that city (both businesses)
// does not see the product at all. Rules can be deactivated (paused), activated or deleted.
// Staff see and tick only shops of businesses they can see.
const SHOW = [["all", "Active and inactive"], ["active", "Active"], ["inactive", "Inactive"], ["deleted", "Deleted"]];
const inp = "h-10 px-3 rounded-lg border border-slate-200 bg-white text-[13px] focus:outline-none focus:border-blue-500 w-full";
const btn = "h-9 px-3.5 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50";
const th = "px-3 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500 whitespace-nowrap";
const td = "px-3 py-2.5 align-top";
const when = (ms) => (ms ? new Date(ms).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
const Lbl = ({ children }) => <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">{children}</span>;

// Product chooser: server search, 10 at a time.
function ProductBox({ city, value, onChange }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [list, setList] = useState([]);
  const seq = useRef(0);
  useEffect(() => {
    if (!open) return undefined;
    const t = setTimeout(() => {
      const n = ++seq.current;
      customerService.getExclusiveProducts({ city, q: q.trim() || undefined }).then((r) => { if (n === seq.current) setList(r.data?.list || []); }).catch(() => setList([]));
    }, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [q, open, city]);
  if (value) return <div className="flex items-center justify-between h-10 px-3 rounded-lg border border-slate-200 bg-slate-50 text-[13px]"><span className="truncate"><b>{value.name}</b>{value.range ? ` · ${value.range}` : ""} · <span className="font-mono">{value.code}</span></span><button type="button" onClick={() => onChange(null)} className="text-[12px] font-semibold text-blue-600 shrink-0 ml-2">Change</button></div>;
  return (
    <div className="relative">
      <input value={q} onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true); }} placeholder="Search product (brand, name or code)" className={inp} />
      {open && (
        <div className="absolute z-20 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg max-h-64 overflow-y-auto">
          {list.map((p) => <button key={p._id} type="button" onClick={() => { onChange(p); setOpen(false); setQ(""); }} className="w-full text-left px-3 py-2 text-[12px] hover:bg-slate-50 border-b border-slate-50"><b>{p.name}</b>{p.range ? ` · ${p.range}` : ""} · <span className="font-mono">{p.code}</span>{p.has_rule ? <span className="ml-1 text-amber-700">· has a rule here</span> : null}</button>)}
          {!list.length && <div className="px-3 py-2 text-[12px] text-slate-500">No product found.</div>}
        </div>
      )}
    </div>
  );
}

// Salespeople and everyone else who cannot change rules (manual 14, simulator 11720): read only.
// Choose a City: each product on hold there, the shops allowed to see it, Blocked for everyone
// else. Optionally a Product: every city where it is blocked and the allowed shops there.
const cityKey = (c) => String(c || "").trim().replace(/\s+/g, " ").toLowerCase();
// Opened from step 3 of New product (manual 21.2): the way back to the draft.
function DraftBanner() {
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) || {};
  if (!search.np || !newProductDraft()) {
    return null;
  }
  return (
    <div className="rounded-xl border border-blue-100 bg-blue-50 text-blue-900 px-4 py-2.5 mt-1 mb-4 text-[13px] flex flex-wrap items-center gap-3">
      <span>Opened from New Product. Your product draft is kept.</span>
      <button type="button" className="vw-btn-primary h-8 px-3 rounded-lg text-[12.5px] font-semibold" onClick={() => navigate({ to: "/products", search: { new: 1 } })}>Back to the New Product draft</button>
    </div>
  );
}

function CityExclusivesReadOnly() {
  const [cities, setCities] = useState([]);
  const [rules, setRules] = useState(null);
  const [city, setCity] = useState(() => sessionStorage.getItem("voc_cx_city") || "");
  const [pid, setPid] = useState(() => sessionStorage.getItem("voc_cx_pid") || "");
  useEffect(() => {
    customerService.getExclusiveCities().then((r) => setCities(r.data?.list || [])).catch(() => {});
    customerService.getCityExclusives({ show: "active", limit: 2000 }).then((r) => setRules(r.data?.list || [])).catch((e) => { setRules([]); notify.error(e.message || "Could not load the rules."); });
  }, []);
  useEffect(() => { try { sessionStorage.setItem("voc_cx_city", city); sessionStorage.setItem("voc_cx_pid", pid); } catch { /* private mode */ } }, [city, pid]);
  const R = rules || [];
  const prods = [...new Map(R.map((x) => [String(x.product?._id || ""), x.product])).values()].filter((p) => p && p._id).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const pLabel = (p) => `${p?.name || "Product"}${p?.range ? ` · ${p.range}` : ""}`;
  const allowed = (x) => (
    <>
      {x.allowed.map((s, i) => <span key={s._id}>{i ? ", " : ""}<Link to={`/customer/${s._id}`} className="text-blue-600 hover:underline">{s.name}</Link></span>)}
      {x.allowed_other_business ? <span className="text-slate-500">{x.allowed.length ? " + " : ""}{x.allowed_other_business} of the other business</span> : null}
    </>
  );
  let body = null;
  if (rules && pid) {
    const L = R.filter((x) => String(x.product?._id) === pid && (!city || cityKey(x.city) === cityKey(city)));
    const p = prods.find((x) => String(x._id) === pid);
    body = (
      <div className="vw-card overflow-hidden" style={{ padding: 0 }}>
        <div className="px-4 py-3 border-b border-slate-100 font-bold text-slate-900">{pLabel(p)} · blocked in {L.length} cit{L.length === 1 ? "y" : "ies"}</div>
        <table className="w-full text-[13px]">
          <thead><tr className="border-b border-slate-100"><th className={th}>City</th><th className={th}>Allowed shops</th></tr></thead>
          <tbody className="divide-y divide-slate-50">
            {L.map((x) => <tr key={x._id}><td className={td}><b>{x.city}</b></td><td className={`${td} text-[12px]`}>{allowed(x)}</td></tr>)}
            {!L.length && <tr><td colSpan={2} className="py-10 text-center text-slate-500">Not blocked anywhere{city ? ` in ${city}` : ""}.</td></tr>}
          </tbody>
        </table>
      </div>
    );
  } else if (rules && city) {
    const L = R.filter((x) => cityKey(x.city) === cityKey(city));
    body = (
      <div className="vw-card overflow-hidden" style={{ padding: 0 }}>
        <div className="px-4 py-3 border-b border-slate-100 font-bold text-slate-900">{city} · {L.length} product{L.length === 1 ? "" : "s"} on hold for named shops</div>
        <table className="w-full text-[13px]">
          <thead><tr className="border-b border-slate-100"><th className={th}>Product</th><th className={th}>Allowed shops</th><th className={th}>Everyone else in {city}</th></tr></thead>
          <tbody className="divide-y divide-slate-50">
            {L.map((x) => <tr key={x._id}><td className={td}><b>{x.product?.name}</b><div className="text-[11px] text-slate-500">{[x.product?.range, x.product?.code].filter(Boolean).join(" · ")}</div></td><td className={`${td} text-[12px]`}>{allowed(x)}</td><td className={td}><span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-rose-50 text-rose-600 border border-rose-200">Blocked</span></td></tr>)}
            {!L.length && <tr><td colSpan={3} className="py-10 text-center text-slate-500">No product is on hold in this city. Every product can be sold to every shop here.</td></tr>}
          </tbody>
        </table>
      </div>
    );
  }
  return (
    <>
      <DraftBanner />
      <div className="mt-1 sm:mt-2 mb-4">
        <h1 className="text-base sm:text-xl md:text-2xl font-bold tracking-tight text-slate-900">City Exclusives</h1>
        <p className="text-[11px] sm:text-[13px] text-slate-500 mt-1 max-w-3xl">Read-only. Only owners and reviewers change these rules.</p>
        <BusinessScopeNote subject="shops" />
      </div>
      <div className="vw-card p-4 mb-4 grid grid-cols-1 md:grid-cols-2 gap-3 max-w-3xl">
        <label className="block"><Lbl>City</Lbl><SearchSelect inputClassName={inp} ariaLabel="City" value={city} onChange={(v) => setCity(v || "")} options={[{ value: "", label: "Choose a city" }, ...cities.map((c) => ({ value: c.city, label: c.city }))]} /></label>
        <label className="block"><Lbl>Product (optional)</Lbl>
          <select value={pid} onChange={(e) => setPid(e.target.value)} className={inp}>
            <option value="">All products</option>
            {prods.map((p) => <option key={p._id} value={String(p._id)}>{pLabel(p)}</option>)}
          </select>
        </label>
      </div>
      {!rules ? <div className="py-10 text-center text-slate-400"><Loader2 size={15} className="inline animate-spin mr-1.5" />Loading…</div>
        : body || <div className="vw-card p-4 text-[13px] text-blue-800 bg-blue-50 border border-blue-100">Choose a city to see which products are on hold there and which shops are allowed; add a product to see where it is blocked.</div>}
    </>
  );
}

export function CityExclusives() {
  const { confirm, confirmDialog } = useConfirm();
  const [cities, setCities] = useState([]);
  const [city, setCity] = useState("");
  const [product, setProduct] = useState(null);
  const [shops, setShops] = useState(null);
  const [sel, setSel] = useState([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState("all");
  const [q, setQ] = useState("");
  const [data, setData] = useState(null);
  const pager = useShowMore([show, q]);
  const canManage = data?.can_manage;

  const load = () => customerService.getCityExclusives({ show, q: q.trim() || undefined, limit: pager.limit })
    .then((r) => setData(r.data)).catch((e) => notify.error(e.message || "Could not load the rules.")).finally(() => pager.done());
  useEffect(() => { const t = setTimeout(load, q ? 300 : 0); return () => clearTimeout(t); }, [show, q, pager.limit]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (canManage) customerService.getExclusiveCities().then((r) => { const L = r.data?.list || []; setCities(L); if (!city && L[0]) setCity(L[0].city); }).catch(() => {}); }, [canManage]); // eslint-disable-line react-hooks/exhaustive-deps
  const loadShops = () => {
    setShops(null);
    if (!city || !product) return;
    customerService.exclusiveCityShops(city, product._id).then((r) => { setShops(r.data); setSel(r.data.shops.filter((s) => s.allowed).map((s) => String(s._id))); }).catch((e) => notify.error(e.message));
  };
  useEffect(() => { setMsg(""); loadShops(); }, [city, product]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async () => {
    if (!sel.length && !(shops?.rule?.allowed_other_business > 0)) { setMsg("Select at least one customer allowed to see this product."); return; }
    setBusy(true);
    try {
      const r = await customerService.saveExclusive({ city, product_id: product._id, customer_ids: sel });
      setMsg(r.message || "Saved.");
      notify.success("City exclusive saved");
      loadShops(); load();
    } catch (e) { notify.error(e.message || "Could not save."); }
    finally { setBusy(false); }
  };
  const toggle = async (r) => {
    try { const x = await customerService.setExclusiveActive(r._id, !r.active); notify.success(x.message || "Saved"); load(); loadShops(); }
    catch (e) { notify.error(e.message); }
  };
  const del = async (r) => {
    if (!(await confirm(`${r.product?.name} · ${r.city}. Every customer in the city will see the product again.`, { title: "Delete this rule?", acceptLabel: "Delete rule", danger: true }))) return;
    try { await customerService.removeExclusive(r._id); notify.success("Rule deleted"); load(); loadShops(); }
    catch (e) { notify.error(e.message); }
  };
  const rows = data?.list || [];
  if (data && !canManage) return <CityExclusivesReadOnly />;

  return (
    <>
      <DraftBanner />
      <div className="mt-1 sm:mt-2 mb-4">
        <h1 className="text-base sm:text-xl md:text-2xl font-bold tracking-tight text-slate-900">City Exclusives</h1>
        <p className="text-[11px] sm:text-[13px] text-slate-500 mt-1 max-w-3xl">Which customers in a city may see a product. Everyone else in that city does not see it in New Order or in their app.</p>
        <BusinessScopeNote subject="shops" />
      </div>

      {canManage && (
        <div className="vw-card p-4 sm:p-5 flex flex-col gap-4 mb-4">
          <div><h3 className="font-bold text-slate-900">City Exclusives</h3><p className="text-[12px] text-slate-500">Choose which customer(s) in a city may see a product in their app and in New Order. Every other customer in that city does not see the product at all.</p></div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="block"><Lbl>Select city</Lbl><SearchSelect inputClassName={inp} ariaLabel="Select city" value={city} onChange={(v) => setCity(v)} options={cities.map((c) => ({ value: c.city, label: `${c.city} · ${c.shops} shops` }))} /></label>
            <div><Lbl>Select product</Lbl><ProductBox city={city} value={product} onChange={setProduct} /></div>
          </div>
          {product && (
            <div>
              <b className="text-[13px]">Customers allowed to see this product</b>
              <p className="text-[12px] text-slate-500 mb-2">Select one or more customers. Only the selected customers in {city} will see it.{shops?.rule ? ` This product already has a rule here (${shops.rule.status}); saving changes it.` : ""}</p>
              {!shops ? <div className="text-slate-400 text-[13px]"><Loader2 size={14} className="inline animate-spin mr-1" />Loading shops…</div> : (
                <div className="flex flex-wrap gap-2">
                  {shops.shops.map((s) => {
                    const on = sel.includes(String(s._id));
                    return (
                      <label key={s._id} className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg border text-[13px] cursor-pointer ${on ? "border-blue-300 bg-blue-50 text-blue-900" : "border-slate-200 bg-white text-slate-700"}`}>
                        <input type="checkbox" checked={on} onChange={(e) => setSel((x) => (e.target.checked ? [...x, String(s._id)] : x.filter((y) => y !== String(s._id))))} />{s.name}{s.code ? <span className="text-slate-400 text-[11px]">{s.code}</span> : null}
                      </label>
                    );
                  })}
                  {!shops.shops.length && <span className="text-[12px] text-slate-500">No customers in this city.</span>}
                  {shops.rule?.allowed_other_business > 0 && <span className="text-[12px] text-slate-500 self-center">+ {shops.rule.allowed_other_business} shop{shops.rule.allowed_other_business === 1 ? "" : "s"} of the other business (kept)</span>}
                </div>
              )}
            </div>
          )}
          <div className="flex flex-wrap gap-2 items-center">
            <button type="button" className="vw-btn-primary h-9 px-4 rounded-lg text-[13px] font-semibold disabled:opacity-50" disabled={busy || !product || !shops} onClick={save}>Save City Exclusive</button>
            <button type="button" className={btn} onClick={() => { setSel([]); setMsg(""); }}>Clear Selection</button>
          </div>
          <p className="text-[12px] text-slate-500">{msg || "When active, the product is hidden from every other customer in the selected city, in both businesses."}</p>
        </div>
      )}

      <div className="vw-card overflow-hidden" style={{ padding: 0 }}>
        <div className="p-3 flex flex-col sm:flex-row sm:items-center gap-2 border-b border-slate-100">
          <h3 className="font-bold text-slate-900 mr-2">City Exclusive Rules</h3>
          <div className="flex gap-1.5 overflow-x-auto">
            {SHOW.map(([k, l]) => <button key={k} type="button" onClick={() => setShow(k)} className={`h-8 px-3 rounded-full text-[12px] font-semibold border whitespace-nowrap ${show === k ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"}`}>{l}{data?.counts?.[k] !== undefined ? <span className={`ml-1 ${show === k ? "text-blue-100" : "text-slate-400"}`}>{data.counts[k]}</span> : null}</button>)}
          </div>
          <span className="flex-1" />
          <div className="relative sm:w-64"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="City, shop or product" className="w-full h-9 pl-9 pr-3 bg-white border border-slate-200 rounded-lg text-[13px] focus:outline-none focus:border-blue-500" /></div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead><tr className="border-b border-slate-100"><th className={th}>City</th><th className={th}>Product</th><th className={th}>Allowed customer(s)</th><th className={th}>Visibility rule</th><th className={`${th} text-right`}>Shops that cannot see it</th><th className={th}>Set by</th><th className={th}>Date / time</th><th className={th}>Status</th><th className={th} /></tr></thead>
            <tbody className="divide-y divide-slate-50">
              {rows.map((r) => (
                <tr key={r._id}>
                  <td className={td}><b>{r.city}</b></td>
                  <td className={td}>{r.product?.name}<div className="text-[11px] text-slate-500">{[r.product?.range, r.product?.code].filter(Boolean).join(" · ")}</div></td>
                  <td className={`${td} text-[12px]`}>{r.allowed.map((s, i) => <span key={s._id}>{i ? ", " : ""}<Link to={`/customer/${s._id}`} className="text-blue-600 hover:underline">{s.name}</Link></span>)}{r.allowed_other_business ? <span className="text-slate-500">{r.allowed.length ? " + " : ""}{r.allowed_other_business} of the other business</span> : null}</td>
                  <td className={`${td} text-[12px] text-slate-600`}>Only selected customers can see the product</td>
                  <td className={`${td} text-right`}>{r.cannot_see ?? "—"}</td>
                  <td className={`${td} text-[12px]`}>{r.deleted ? `Deleted by ${r.deleted.by}` : r.set.by}</td>
                  <td className={`${td} text-[12px] whitespace-nowrap`}>{when(r.deleted ? r.deleted.at : r.set.at)}</td>
                  <td className={td}><span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${r.status === "active" ? "bg-emerald-50 text-emerald-700" : r.status === "inactive" ? "bg-slate-100 text-slate-600" : "bg-rose-50 text-rose-600"}`}>{r.status === "active" ? "Active" : r.status === "inactive" ? "Inactive" : "Deleted"}</span></td>
                  <td className={`${td} text-right whitespace-nowrap`}>{canManage && r.status !== "deleted" && <><button type="button" className={`${btn} h-8`} onClick={() => toggle(r)}>{r.active ? "Deactivate" : "Activate"}</button> <button type="button" className="h-8 px-3 rounded-lg border border-rose-200 bg-white text-[12px] font-semibold text-rose-600 hover:bg-rose-50" onClick={() => del(r)}>Delete</button></>}</td>
                </tr>
              ))}
              {data && !rows.length && <tr><td colSpan={9} className="py-10 text-center text-slate-500">No city exclusive rules here</td></tr>}
              {!data && <tr><td colSpan={9} className="py-10 text-center text-slate-400"><Loader2 size={15} className="inline animate-spin mr-1.5" />Loading…</td></tr>}
            </tbody>
          </table>
        </div>
        {data && <ShowMore shown={rows.length} total={data.total || 0} loading={pager.growing} onMore={pager.more} onAll={() => pager.all(data.total)} noun="rules" />}
      </div>
      {confirmDialog}
    </>
  );
}
