// Customer Intelligence Dashboard (manual 10; simulator ROUTES.customer n30*): the shop's name,
// status, Account since, Category, Payment terms and Order mode on top; six tabs (Sales by Number,
// Sales by Orders, Sales by Product, Credit & Receivables, Interactions, Customer Details) and the
// period bar that stays at the top while you scroll. The account manager sees three tabs and the
// page opens on Customer Details (10.11).
// Customer Details = Order settings (10.7) + the detailed page (10.1–10.6) + City Exclusives (10.10).
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Loader2, Lock } from "lucide-react";
import { customerService } from "@/services/customerService";
import { NumberTab, OrdersTab } from "./DashTabs";
import { ProductTab } from "./ProductTab";
import { CreditTab } from "./CreditTab";
import { InteractionsTab } from "./InteractionsTab";
import { notify } from "@/lib/notify";
import { hasPermission } from "@/lib/permissions";
import { currentUser } from "@/lib/roles";
import { priceGradeLabel } from "@/lib/terms";
import { DateInput } from "@/components/common/DateInput";
import { useConfirm } from "@/hooks/useConfirm";
import { ACCOUNT_STATUS_PILL, TERM_LABEL } from "../Customers";

const TABS = [
  ["num", "Sales by Number"],
  ["ord", "Sales by Orders"],
  ["prod", "Sales by Product"],
  ["cred", "Credit & Receivables"],
  ["int", "Interactions"],
  ["details", "Customer Details"],
];
const AM_TABS = ["cred", "int", "details"];

const IST = 330 * 60 * 1000;
const fyLabel = (now = Date.now()) => {
  const d = new Date(now + IST);
  const y = d.getUTCMonth() >= 3 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
  return `FY ${y}-${String(y + 1).slice(2)}`;
};
const monthYear = (t) => (t ? new Date(t).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "—");

export const PERIODS = [
  ["12", "Last 12 months"],
  ["6", "Last 6 months"],
  ["fy", "This financial year"],
  ["pfy", "Previous financial year"],
  ["custom", "Custom dates"],
];
export const COMPARES = [
  ["month", "Compare with previous month"],
  ["m3", "Compare with previous 3 months"],
  ["quarter", "Compare with previous quarter"],
  ["year", "Compare with previous year"],
];

export const ORDER_MODE = {
  Auto: { label: "Auto Accept", style: { background: "var(--p-delivered-bg)", color: "var(--p-delivered)" } },
  Review: { label: "Review", style: { background: "var(--p-pending-bg)", color: "var(--p-pending)" } },
  Hold: { label: "Hold", style: { background: "var(--p-overdue-bg)", color: "var(--p-overdue)" } },
};
const MODE_NOTE = {
  Auto: "App orders are confirmed with no staff step when every check passes (stock, credit, normal status, no RX line).",
  Review: "Staff review every order of this customer by hand.",
  Hold: "Orders are held: the app takes no order until the mode changes.",
};

// ---------- Order settings (10.7) ----------
function OrderSettings({ c, onChanged }) {
  const [asking, setAsking] = useState(null); // mode waiting for a reason
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const mode = c.order_mode || "Review";
  const can = !c.distributor_id && (currentUser()?.role?.name === "admin" || hasPermission("APPROVE_CUSTOMER"));
  const save = async (m, why = "") => {
    setSaving(true);
    try {
      const r = await customerService.setOrderMode(c._id, m, why);
      notify.success(r.message || "Saved");
      setAsking(null); setReason("");
      onChanged?.();
    } catch (e) { notify.error(e.message || "Could not change the order mode."); }
    finally { setSaving(false); }
  };
  const pick = (m) => { if (m === mode || saving) return; if (m === "Auto") save(m); else { setAsking(m); setReason(""); } };
  return (
    <div className="vw-card p-4 flex flex-wrap items-center gap-3">
      <b className="text-[14px] text-slate-800">Order settings</b>
      <span className="text-[12px] text-slate-500">One order mode for this customer:</span>
      {can ? (
        <div className="inline-flex gap-1.5" role="group" aria-label="Order mode">
          {["Auto", "Review", "Hold"].map((m) => (
            <button key={m} type="button" aria-pressed={mode === m} disabled={saving} onClick={() => pick(m)}
              className={`h-8 px-3 rounded-full text-[13px] font-semibold border cursor-pointer ${mode === m ? "bg-blue-600 border-blue-600 text-white" : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
              {ORDER_MODE[m].label}
            </button>
          ))}
        </div>
      ) : (
        <span className="vw-pill" style={ORDER_MODE[mode].style}>{ORDER_MODE[mode].label}</span>
      )}
      <span className="text-[12px] text-slate-500 flex-1 min-w-[220px]">
        {MODE_NOTE[mode]}{c.order_mode_reason && mode !== "Auto" ? ` Reason: ${c.order_mode_reason}` : ""}
      </span>
      {asking && (
        <div className="w-full flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <span className="text-[13px] font-semibold text-slate-700">Why {ORDER_MODE[asking].label}?</span>
          <input autoFocus value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder="Reason (kept in Activity Logs)"
            className="flex-1 min-w-[220px] h-9 px-3 rounded-lg border border-slate-200 text-[13px] bg-white" />
          <button type="button" onClick={() => setAsking(null)} className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 cursor-pointer">Cancel</button>
          <button type="button" disabled={saving || reason.trim().length < 3} onClick={() => save(asking, reason.trim())} className="vw-btn-primary h-9 px-4 text-[13px] disabled:opacity-60">{saving ? "Saving…" : `Set ${ORDER_MODE[asking].label}`}</button>
        </div>
      )}
    </div>
  );
}

// ---------- City Exclusives · (city) (10.10) ----------
function CityExclusivesCard({ c }) {
  const { confirm, confirmDialog } = useConfirm();
  const [data, setData] = useState(null);
  const [q, setQ] = useState("");
  const [opts, setOpts] = useState([]);
  const [busy, setBusy] = useState(false);
  const role = currentUser()?.role?.name;
  const ed = (role === "admin" || hasPermission("MANAGE_CITY_EXCLUSIVES")) && !c.distributor_id;
  const load = () => customerService.cityExclusivesOf(c._id).then((r) => setData(r.data || { city: c.city, list: [] })).catch(() => setData({ city: c.city, list: [] }));
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [c._id]);
  useEffect(() => {
    if (!ed || q.trim().length < 2) { setOpts([]); return undefined; }
    const t = setTimeout(() => customerService.getExclusiveProducts({ city: c.city, q: q.trim() }).then((r) => setOpts(r.data?.list || [])).catch(() => setOpts([])), 250);
    return () => clearTimeout(t);
  }, [q, ed, c.city]);

  const city = data?.city || c.city || "";
  const rules = data?.list || [];
  const name = c.company_name || c.name;
  const ruleOf = (pid) => rules.find((r) => String(r.product?._id) === String(pid));
  const give = async (productId, productName) => {
    setBusy(true);
    try {
      const r = ruleOf(productId);
      const ids = [...new Set([...(r ? r.allowed.map((x) => String(x._id)) : []), String(c._id)])];
      await customerService.saveExclusive({ city, product_id: productId, customer_ids: ids });
      notify.success(`Saved: ${productName} is exclusive in ${city}`);
      setQ(""); setOpts([]);
      await load();
    } catch (e) { notify.error(e.message || "Could not save."); }
    finally { setBusy(false); }
  };
  const take = async (r) => {
    const rest = r.allowed.filter((x) => String(x._id) !== String(c._id));
    const last = !rest.length && !r.allowed_other_business;
    const ok = await confirm(`${r.product?.name || "Product"} in ${city}. ${last ? "It is the only shop allowed, so the rule ends and every shop in the city sees the product again." : "The other allowed shops keep it."}`,
      { title: `Remove ${name} from this exclusive?`, acceptLabel: "Remove", danger: true });
    if (!ok) return;
    setBusy(true);
    try {
      if (last) await customerService.removeExclusive(r._id, `Removed ${name} (Customer Details)`);
      else await customerService.saveExclusive({ city, product_id: r.product._id, customer_ids: rest.map((x) => String(x._id)) });
      notify.success("Removed");
      await load();
    } catch (e) { notify.error(e.message || "Could not remove."); }
    finally { setBusy(false); }
  };

  const th = "py-2 px-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500";
  return (
    <div className="vw-card overflow-hidden" style={{ padding: 0 }}>
      <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-100">
        <Lock size={15} className="text-slate-500" />
        <h3 className="text-[15px] font-semibold text-slate-800 flex-1">City Exclusives · {city || "—"}</h3>
        <Link to="/city-exclusives" className="h-8 px-3 inline-flex items-center rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50">Open City Exclusives</Link>
      </div>
      {!data ? (
        <div className="py-8 grid place-items-center text-slate-400"><Loader2 className="animate-spin" size={18} /></div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead className="bg-slate-50"><tr><th className={th}>Product</th><th className={th}>Shops allowed in {city}</th><th className={th}>This shop</th><th className={th}>Set by</th>{ed && <th className={th} />}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {rules.map((r) => {
                const allowed = r.this_shop === "Allowed";
                return (
                  <tr key={r._id}>
                    <td className="py-2 px-3 font-semibold text-slate-800">{r.product?.name || "—"}</td>
                    <td className="py-2 px-3 text-[12px] text-slate-600">{[...r.allowed.map((x) => x.name), r.allowed_other_business ? `${r.allowed_other_business} shop${r.allowed_other_business === 1 ? "" : "s"} of the other business` : ""].filter(Boolean).join(", ") || "—"}</td>
                    <td className="py-2 px-3"><span className="vw-pill" style={allowed ? ORDER_MODE.Auto.style : ORDER_MODE.Hold.style}>{allowed ? "Allowed" : "Blocked"}</span></td>
                    <td className="py-2 px-3 text-[12px] text-slate-500">{r.set?.by}{r.set?.at ? ` · ${new Date(r.set.at).toLocaleDateString("en-IN", { day: "2-digit", month: "2-digit", year: "numeric" })}` : ""}</td>
                    {ed && (
                      <td className="py-2 px-3 text-right">
                        {allowed
                          ? <button type="button" disabled={busy} onClick={() => take(r)} className="h-8 px-3 rounded-lg border border-rose-200 bg-white text-[12px] font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer disabled:opacity-50 whitespace-nowrap">Remove this shop</button>
                          : <button type="button" disabled={busy} onClick={() => give(r.product._id, r.product.name)} className="h-8 px-3 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50 whitespace-nowrap">Allow this shop</button>}
                      </td>
                    )}
                  </tr>
                );
              })}
              {!rules.length && <tr><td colSpan={ed ? 5 : 4} className="py-8 text-center text-slate-400">No City Exclusive in {city || "this city"}</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {ed ? (
        <div className="p-4 border-t border-slate-100 flex flex-col gap-2">
          <b className="text-[13px] text-slate-800">Give this shop a product exclusively in {city}</b>
          <span className="text-[12px] text-slate-500">Every other shop in {city} stops seeing the product, unless it is also allowed.</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type 2 letters of the product" aria-label="Product"
            className="h-9 px-3 rounded-lg border border-slate-200 text-[13px] max-w-md" />
          {opts.length > 0 && (
            <ul className="rounded-xl border border-slate-200 divide-y divide-slate-100 max-w-2xl">
              {opts.map((p) => (
                <li key={p._id} className="flex items-center gap-3 px-3 py-2">
                  <span className="flex-1 text-[13px]"><b className="text-slate-800">{p.name}</b>{p.code ? <span className="text-slate-400"> · {p.code}</span> : null}{p.has_rule ? <span className="text-[12px] text-slate-500"> · has a rule in {city}</span> : null}</span>
                  <button type="button" disabled={busy} onClick={() => give(p._id, p.name)} className="vw-btn-primary h-8 px-3 text-[12px] disabled:opacity-60">Give exclusive</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div className="px-4 py-3 border-t border-slate-100 text-[12px] text-slate-500">Read only. Owners and sales reviewers change City Exclusives.</div>
      )}
      {confirmDialog}
    </div>
  );
}

// ---------- the page ----------
export function CustomerDashboard({ c, onReload, details, onOpenPanel, onCall, reloadKey }) {
  const isAm = currentUser()?.role?.name === "account_manager";
  const tabs = isAm ? TABS.filter(([k]) => AM_TABS.includes(k)) : TABS;
  const key = `voc_cdash_${isAm ? "am" : "all"}`;
  const [tab, setTabState] = useState(() => {
    const t = sessionStorage.getItem(key);
    return tabs.some(([k]) => k === t) ? t : isAm ? "details" : "num";
  });
  const setTab = (t) => { setTabState(t); sessionStorage.setItem(key, t); };
  const [per, setPer] = useState(() => JSON.parse(sessionStorage.getItem("voc_cdash_per") || "null") || { per: "12", cmp: "year", from: "", to: "" });
  const setP = (patch) => setPer((o) => { const n = { ...o, ...patch }; sessionStorage.setItem("voc_cdash_per", JSON.stringify(n)); return n; });

  const status = c.account_status || "Credit";
  const mode = ORDER_MODE[c.order_mode || "Review"];
  const sel = "h-9 rounded-lg border border-slate-200 bg-white px-2 text-[13px] text-slate-700";

  return (
    <div className="flex flex-col gap-3">
      <div className="text-[12px] text-slate-400"><Link to="/customers" className="hover:text-blue-600">Customers</Link> › {c.company_name || c.name}</div>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-[11px] font-bold tracking-widest text-slate-400">CUSTOMER ACCOUNT OVERVIEW</div>
          <h1 className="text-[22px] font-bold text-slate-900">Customer Intelligence Dashboard</h1>
          <div className="text-[12px] text-slate-500">Sales · Orders · Products · Credit</div>
        </div>
        <span className="vw-pill" style={{ background: "var(--soft-bg)", color: "#475569" }}>{fyLabel()}</span>
      </div>

      {/* The top: name, status, Account since, Category, Payment terms, Order mode (manual 10). */}
      <div className="vw-card p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <b className="text-[19px] text-slate-900">{c.company_name || c.name}</b>
            <span className="vw-pill" style={ACCOUNT_STATUS_PILL[status] || ACCOUNT_STATUS_PILL.Credit}>{status}</span>
          </div>
          <div className="text-[12px] text-slate-500">{[c.customer_code, [c.city, c.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</div>
        </div>
        <div className="flex flex-wrap gap-6">
          {[["Account since", monthYear(c.createdAt)], ["Category", priceGradeLabel(c.pricing_tier, "—")], ["Payment terms", TERM_LABEL[c.payment_term] || c.payment_term || "—"]].map(([k, v]) => (
            <div key={k}><div className="text-[11px] text-slate-400">{k}</div><b className="text-[13px] text-slate-800">{v}</b></div>
          ))}
          <div><div className="text-[11px] text-slate-400">Order mode</div><span className="vw-pill" style={mode.style}>{mode.label}</span></div>
        </div>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1" role="tablist">
        {tabs.map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`h-9 px-3.5 rounded-lg text-[13px] font-semibold whitespace-nowrap cursor-pointer ${tab === k ? "bg-blue-600 text-white border border-blue-600" : k === "details" ? "bg-white text-slate-800 border-2 border-slate-700" : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50"}`}>
            {l}
          </button>
        ))}
      </div>

      {/* Period and comparison: stays at the top while scrolling (not on Interactions or Customer Details). */}
      {tab !== "int" && tab !== "details" && (
        <div className="vw-card p-3 flex flex-wrap items-center gap-2 sticky top-16 z-20">
          <span className="flex-1" />
          <span className="text-[12px] text-slate-500">Period</span>
          <select className={sel} value={per.per} onChange={(e) => setP({ per: e.target.value })} aria-label="Period">
            {PERIODS.map(([v, l]) => <option key={v} value={v}>{v === "fy" ? `This financial year (${fyLabel()})` : l}</option>)}
          </select>
          {per.per === "custom" && (
            <>
              <span className="w-40"><DateInput value={per.from} onChange={(v) => setP({ from: v })} ariaLabel="From" /></span>
              <span className="text-[12px] text-slate-500">to</span>
              <span className="w-40"><DateInput value={per.to} onChange={(v) => setP({ to: v })} ariaLabel="To" /></span>
            </>
          )}
          <select className={sel} value={per.cmp} onChange={(e) => setP({ cmp: e.target.value })} aria-label="Compare with">
            {COMPARES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
      )}

      {tab === "num" && <NumberTab c={c} per={per} />}
      {tab === "ord" && <OrdersTab c={c} per={per} />}
      {tab === "prod" && <ProductTab c={c} per={per} />}
      {tab === "cred" && <CreditTab c={c} per={per} setP={setP} onOpenPanel={onOpenPanel} />}
      {tab === "int" && <InteractionsTab c={c} onCall={onCall} reloadKey={reloadKey} />}
      {tab === "details" && (
        <div className="flex flex-col gap-4">
          <OrderSettings c={c} onChanged={onReload} />
          {details}
          <CityExclusivesCard c={c} />
        </div>
      )}
    </div>
  );
}
