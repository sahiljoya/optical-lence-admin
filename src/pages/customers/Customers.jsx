// Customers (manual 9.1): every approved shop of your business. Tabs All / Direct / Distributors /
// Sub-customers / Needs attention, each with its count from the server. Columns: Shop (city),
// Type, Grade, Status, Outstanding (with a bar against the limit), Limit, Salesperson. Click a row
// to open the shop. Staff without the money right never see Outstanding or Limit.
// A frozen shop (login switched off) stays in the list with a "Login off" mark; freeze and
// unfreeze are on the shop's own page.
import { useState, useEffect } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Search, Download, CheckCircle2, Plus, ChevronRight, Lock, Loader2, Info } from "lucide-react";
import { SearchSelect } from "@/components/common/SearchSelect";
import { SortTh } from "@/components/common/SortTh";
import { customerService } from "@/services/customerService";
import { navService } from "@/services/navService";
import { notify } from "@/lib/notify";
import { PRICE_GRADES, priceGradeLabel } from "@/lib/terms";
import { hasPermission } from "@/lib/permissions";
import { inr } from "@/lib/format";
import { currentUser, businessLabel } from "@/lib/roles";
import { BusinessScopeNote } from "@/components/common/BusinessScopeNote";
import { ShowMore, useShowMore } from "@/components/common/ShowMore";
import { useExport } from "@/components/common/ExportChooser";
import "@/styles/veriwide.css";

const TABS = [
  ["all", "All"],
  ["direct", "Direct"],
  ["dist", "Distributors"],
  ["sub", "Sub-customers"],
  ["attention", "Needs attention"],
];

// The five account statuses (manual 9.3).
export const ACCOUNT_STATUS_PILL = {
  Credit: { background: "var(--p-delivered-bg)", color: "var(--p-delivered)" },
  Cash: { background: "var(--p-process-bg)", color: "var(--p-process)" },
  Short: { background: "var(--p-pending-bg)", color: "var(--p-pending)" },
  Review: { background: "#f1e8ff", color: "#7e22ce" },
  Hold: { background: "var(--p-overdue-bg)", color: "var(--p-overdue)" },
};

function AccountStatus({ status }) {
  const s = status || "Credit";
  return <span className="vw-pill" style={ACCOUNT_STATUS_PILL[s] || ACCOUNT_STATUS_PILL.Credit}>{s}</span>;
}

// Outstanding against the limit: amber above 80%, red above the limit.
function LimitBar({ out, limit }) {
  if (!limit) return null;
  const pct = Math.min(100, (out / limit) * 100);
  const color = out > limit ? "var(--p-overdue)" : out > limit * 0.8 ? "var(--p-pending)" : "var(--primary, #2563eb)";
  return (
    <div className="ml-auto mt-1 h-1.5 w-20 rounded-full bg-slate-100 overflow-hidden" title={`${Math.round((out / limit) * 100)}% of the limit used`}>
      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: color }} />
    </div>
  );
}

const shopName = (c) => c.company_name || c.name || "—";
const place = (c) => [c.city, c.state].filter(Boolean).join(", ");
// Customer filters of release 1.26 (manual 9.4). Payment class: A Good, B Slow, C Risky, D Defaulter.
const STATUS_F = [["", "Every status"], ["Credit", "Credit"], ["Debit", "Debit (owes us)"], ["Cash", "Cash"], ["Hold", "Hold"], ["Review", "Review"], ["Short", "Short credit"]];
const CLASS_F = [["", "Every class"], ["A", "A class (Good)"], ["B", "B class (Slow)"], ["C", "C class (Risky)"], ["D", "D class (Defaulter)"]];
export const TERM_LABEL = { cash: "Cash", "1_week": "1 week", "1_month": "1 month", credit_on_bills: "Credit on a few bills", adjustment: "Adjustment", one_time: "One time" };
const CUST_WHO = "Owners and reviewers create customers (Add Customer, then approval). Owners, reviewers and account managers edit customer details (Edit details).";
const RULES = [
  "Five statuses decide what a shop can order: Credit (normal, up to its limit); Cash (pay first, then goods); Short (only the first stock grade); Review (staff decide every order); Hold (no orders). The app never tells the shop why.",
  "Every account and every shop login has four switches set only by Vishal: show prices, show availability, add to cart, place order.",
  "A direct customer can be marked as a distributor; only marked distributors have sub-customers (one level, same business).",
  "Credit limits are raised only through a request that a separate reviewer approves. Owners see every decision.",
];
const isOwner = () => currentUser()?.role?.name === "admin";
const sel = "h-9 rounded-lg border border-slate-200 bg-white px-2 text-[13px] text-slate-700";

const typeLabel = (c) => (c.kind === "sub" ? "Sub-customer" : c.kind === "distributor" ? "Distributor" : "Direct");

export function Customers() {
  const navigate = useNavigate();
  const seesMoney = hasPermission("VIEW_PRICES");
  const entity = currentUser()?.entity;
  const bothBusinesses = !entity || entity === "Shared";
  const [tab, setTab] = useState("all");
  const [search, setSearch] = useState("");
  // Customer Lookup (9.1) + filters (9.4); remembered while the tab is open.
  const [f, setF] = useState(() => { try { return JSON.parse(sessionStorage.getItem("voc_cust_f") || "{}"); } catch { return {}; } });
  const [sort, setSort] = useState(() => { try { return JSON.parse(sessionStorage.getItem("voc_cust_sort") || "null"); } catch { return null; } });
  const setFilter = (k, v) => setF((o) => { const n = { ...o, [k]: v, ...(k === "state" ? { city: "" } : {}) }; sessionStorage.setItem("voc_cust_f", JSON.stringify(n)); return n; });
  const clearLookup = () => { setSearch(""); setF((o) => { const n = { ...o, state: "", city: "" }; sessionStorage.setItem("voc_cust_f", JSON.stringify(n)); return n; }); };
  const clearFilters = () => setF((o) => { const n = { ...o, status: "", grade: "", pay_class: "", term: "" }; sessionStorage.setItem("voc_cust_f", JSON.stringify(n)); return n; });
  const onSort = (col) => { const n = sort && sort.col === col ? { col, dir: -sort.dir } : { col, dir: 1 }; setSort(n); sessionStorage.setItem("voc_cust_sort", JSON.stringify(n)); };
  const sortProps = (col) => ({ col, active: sort?.col === col ? sort.dir : 0, onSort });
  const fKey = JSON.stringify(f);
  const pager = useShowMore([tab, search, fKey, sort?.col, sort?.dir]);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [approvals, setApprovals] = useState(0);

  const params = (limit) => ({
    tab,
    search: search.trim() || undefined,
    state: f.state || undefined,
    city: f.city || undefined,
    status: f.status || undefined,
    pricing_tier: f.grade || undefined,
    pay_class: f.pay_class || undefined,
    term: f.term || undefined,
    sort: sort?.col,
    dir: sort?.dir,
    limit,
  });

  const load = async () => {
    if (!pager.growing) setLoading(true);
    try {
      const res = await customerService.getCustomers(params(pager.limit));
      setData(res.data || null);
    } catch (err) {
      notify.error(err.message || "Could not load customers.");
    } finally {
      setLoading(false);
      pager.done();
    }
  };

  useEffect(() => {
    // Wait while the person is typing, so every key press does not ask the server.
    const t = setTimeout(load, search ? 350 : 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, search, fKey, sort?.col, sort?.dir, pager.limit]);

  useEffect(() => {
    if (!hasPermission("APPROVE_CUSTOMER")) return;
    navService.getCounts().then((r) => setApprovals(r.data?.approvals || 0)).catch(() => {});
  }, []);

  // Export (manual 9.1, 5.9): the shops of this tab, search and grade, as Print, Excel or PDF (no CSV).
  const exp = useExport();
  const exportList = () => exp.start(`Customers · ${(TABS.find(([k]) => k === tab) || [, "All"])[1]}`, async () => {
    const res = await customerService.getCustomers(params(5000));
    const list = res.data?.list || [];
    if (!list.length) {
      notify.warning("No customers to export.");
      return null;
    }
    const head = [
      "Shop", "Owner", "Phone", "City", "State", ...(bothBusinesses ? ["Business"] : []), "Type", "Distributor",
      "Retailers", "Price grade", "Status", "Login", ...(seesMoney ? ["Outstanding", "Limit"] : []), "Salesperson",
      "Email", "GSTIN",
    ];
    const rows = list.map((c) => [
      shopName(c), c.name, c.phone, c.city, c.state, ...(bothBusinesses ? [businessLabel(c.entity)] : []), typeLabel(c),
      c.distributor?.name || "", c.kind === "distributor" ? c.retailers : "", priceGradeLabel(c.pricing_tier, ""),
      c.account_status || "Credit", c.is_active === false ? "Off" : "On",
      ...(seesMoney ? (c.kind === "sub" ? ["", ""] : [c.used_balance || 0, c.credit_limit || 0]) : []),
      c.assigned_salesperson?.name || "", c.email || "", c.gst_no || "",
    ]);
    const sub = [search && `"${search}"`, f.state, f.city, f.status && (STATUS_F.find(([v]) => v === f.status) || [])[1], f.grade && priceGradeLabel(f.grade, f.grade), f.pay_class && `${f.pay_class} class`, f.term && (TERM_LABEL[f.term] || f.term), `${list.length} shops`].filter(Boolean).join(" · ");
    return { head, rows, sub };
  });

  const counts = data?.counts || {};
  const list = data?.list || [];
  const open = (c) => navigate({ to: `/customer/${c._id}` });
  const lookup = data?.lookup || { states: [], cities: [], terms: [] };
  const canRights = isOwner() || hasPermission(["CREATE_CUSTOMER", "EDIT_CUSTOMER"]);
  const lookupOn = !!(search || f.state || f.city);
  const filtersOn = !!(f.status || f.grade || f.pay_class || f.term);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mt-1">
        <div>
          <h1 className="text-[22px] font-bold text-slate-900">Customers</h1>
          <BusinessScopeNote />
        </div>
        <div className="flex flex-wrap gap-2">
          {hasPermission("APPROVE_CUSTOMER") && (
            <Link to="/approvals" className="h-10 px-4 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50">
              <CheckCircle2 size={16} /> Approvals{approvals > 0 ? ` (${approvals})` : ""}
            </Link>
          )}
          {hasPermission("CREATE_CUSTOMER") && (
            <Link to="/customer-onboard" className="vw-btn-primary h-10 px-4 inline-flex items-center gap-1.5 text-[13px]">
              <Plus size={16} /> Add Customer
            </Link>
          )}
        </div>
      </div>

      {/* Who may create and edit customer details (9.1) */}
      <div className="rounded-xl px-4 py-2.5 text-[13px] flex items-start gap-2" style={canRights ? { background: "var(--p-delivered-bg)", color: "var(--p-delivered)" } : { background: "var(--soft-bg)", color: "#475569" }}>
        {canRights ? <CheckCircle2 size={16} className="shrink-0 mt-0.5" /> : <Lock size={16} className="shrink-0 mt-0.5" />}
        <span>{canRights ? <b>You can create and edit customer details. </b> : <b>View only. </b>}{CUST_WHO}{isOwner() ? " You are an owner: you can do both." : ""}</span>
      </div>

      <details className="vw-card px-4 py-3 text-[13px] text-slate-600">
        <summary className="cursor-pointer font-semibold text-slate-700 inline-flex items-center gap-1.5"><Info size={15} /> Account rules</summary>
        <ul className="list-disc pl-5 mt-2 space-y-1">{RULES.map((x) => <li key={x}>{x}</li>)}</ul>
      </details>

      {/* Customer Lookup (9.1) */}
      <div className="vw-card p-3 flex flex-wrap items-center gap-2">
        <b className="text-[13px] text-slate-700">Customer Lookup</b>
        <label className="flex items-center gap-2 h-9 px-3 w-full sm:w-[240px] bg-[var(--soft-bg)] border border-[var(--card-border)] rounded-lg">
          <Search size={15} className="text-slate-400 shrink-0" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Customer name, code or phone"
            className="flex-1 min-w-0 bg-transparent outline-none text-[13px] placeholder:text-slate-400" placeholder="Customer name, code or phone" />
        </label>
        <span className="w-44"><SearchSelect value={f.state || ""} onChange={(v) => setFilter("state", v)} ariaLabel="State"
          options={[{ value: "", label: "All states" }, ...lookup.states.map((x) => ({ value: x, label: x }))]} placeholder="All states" /></span>
        <span className="w-44"><SearchSelect value={f.city || ""} onChange={(v) => setFilter("city", v)} ariaLabel="City"
          options={[{ value: "", label: "All cities" }, ...lookup.cities.map((x) => ({ value: x, label: x }))]} placeholder="All cities" /></span>
        <button type="button" onClick={clearLookup} disabled={!lookupOn} className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer">Clear</button>
        <span className="flex-1" />
        {data && <span className="text-[12px] text-slate-500">{data.total} {data.total === 1 ? "customer" : "customers"} shown</span>}
        <button type="button" onClick={exportList} disabled={exp.busy}
          className="vw-btn-primary h-9 px-3.5 inline-flex items-center justify-center gap-1.5 text-[13px] disabled:opacity-60">
          {exp.busy ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />} Print · PDF · Excel
        </button>
        {exp.dialog}
      </div>

      {/* Filters of release 1.26 (9.4) */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[12px] text-slate-500">Filter by</span>
        <select className={sel} value={f.status || ""} onChange={(e) => setFilter("status", e.target.value)} aria-label="Status">
          {STATUS_F.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <select className={sel} value={f.grade || ""} onChange={(e) => setFilter("grade", e.target.value)} aria-label="Grade">
          <option value="">Every grade</option>
          {PRICE_GRADES.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
        </select>
        <select className={sel} value={f.pay_class || ""} onChange={(e) => setFilter("pay_class", e.target.value)} aria-label="Payment class">
          {CLASS_F.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <select className={sel} value={f.term || ""} onChange={(e) => setFilter("term", e.target.value)} aria-label="Payment type">
          <option value="">Every payment type</option>
          {lookup.terms.map((t) => <option key={t} value={t}>{TERM_LABEL[t] || t}</option>)}
        </select>
        {filtersOn && <button type="button" onClick={clearFilters} className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">Clear</button>}
      </div>

      <div className="vw-card overflow-hidden" style={{ padding: 0 }}>
        <div className="flex flex-col xl:flex-row xl:items-center gap-3 p-3 sm:p-4" style={{ borderBottom: "1px solid var(--divider)" }}>
          <div className="flex gap-1.5 flex-wrap flex-1" role="tablist">
            {TABS.map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                className={`h-9 px-3.5 rounded-full text-[13px] font-semibold border inline-flex items-center gap-1.5 cursor-pointer ${tab === k ? "bg-blue-600 border-blue-600 text-white" : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50"}`}>
                {label}
                {data && <span className={tab === k ? "text-white/80 font-medium" : "text-slate-400 font-medium"}>{counts[k] ?? 0}</span>}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-[13px]" style={{ borderCollapse: "collapse" }}>
            <thead style={{ background: "var(--soft-bg)", borderBottom: "1px solid var(--divider)" }}>
              <tr className="text-slate-500 font-semibold uppercase text-[11px] tracking-wider">
                <SortTh {...sortProps("shop")} className="py-3 px-4">Shop</SortTh>
                <SortTh {...sortProps("type")} className="py-3 px-4">Type</SortTh>
                <SortTh {...sortProps("grade")} className="py-3 px-4">Grade</SortTh>
                <SortTh {...sortProps("status")} className="py-3 px-4">Status</SortTh>
                {seesMoney && <SortTh {...sortProps("out")} align="right" className="py-3 px-4">Outstanding</SortTh>}
                {seesMoney && <SortTh {...sortProps("limit")} align="right" className="py-3 px-4">Limit</SortTh>}
                <SortTh {...sortProps("sp")} className="py-3 px-4">Salesperson</SortTh>
                <th className="w-8" aria-hidden="true" />
              </tr>
            </thead>
            <tbody>
              {loading && !data ? (
                <tr><td colSpan={8} className="py-10 text-center text-slate-400"><Loader2 size={16} className="inline animate-spin mr-2" />Loading customers…</td></tr>
              ) : list.length === 0 ? (
                <tr><td colSpan={8} className="py-10 text-center">
                  <div className="text-[14px] font-semibold text-slate-700">No customers</div>
                  <div className="text-[12px] text-slate-400">{search || lookupOn || filtersOn ? "Nothing matches the lookup and filters." : "No shops in this tab."}</div>
                </td></tr>
              ) : list.map((c) => {
                const out = Number(c.used_balance) || 0;
                const limit = Number(c.credit_limit) || 0;
                const isSub = c.kind === "sub";
                return (
                  <tr key={c._id} onClick={() => open(c)} className="cursor-pointer hover:bg-slate-50" style={{ borderBottom: "1px solid var(--divider)" }}>
                    <td className="py-3 px-4">
                      <Link to={`/customer/${c._id}`} onClick={(e) => e.stopPropagation()} className="font-semibold text-slate-800 hover:text-blue-600">{shopName(c)}</Link>
                      <div className="text-[12px] text-slate-500">{place(c) || "—"}{bothBusinesses && c.entity ? ` · ${businessLabel(c.entity)}` : ""}</div>
                    </td>
                    <td className="py-3 px-4">
                      {isSub ? (
                        <>
                          <div className="text-slate-700">Sub-customer</div>
                          <div className="text-[12px] text-slate-500">under {c.distributor?.name || "—"}</div>
                        </>
                      ) : c.kind === "distributor" ? (
                        <>
                          <span className="vw-pill" style={{ background: "#dff5f3", color: "#0f766e" }}>Distributor</span>
                          <div className="text-[12px] text-slate-500 mt-0.5">{c.retailers || 0} {c.retailers === 1 ? "retailer" : "retailers"}</div>
                        </>
                      ) : (
                        <span className="text-slate-700">Direct</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-700">{priceGradeLabel(c.pricing_tier)}</td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <AccountStatus status={c.account_status} />
                        {c.is_active === false && (
                          <span className="vw-pill" style={{ background: "var(--p-packed-bg)", color: "var(--p-packed)" }} title="This shop cannot sign in to the app">
                            <Lock size={11} className="mr-1 inline" />Login off
                          </span>
                        )}
                      </div>
                    </td>
                    {seesMoney && (
                      <td className="py-3 px-4 text-right font-semibold text-slate-800 tabular-nums">
                        {isSub ? "—" : inr(out)}
                        {!isSub && <LimitBar out={out} limit={limit} />}
                      </td>
                    )}
                    {seesMoney && <td className="py-3 px-4 text-right text-slate-700 tabular-nums">{isSub ? "—" : inr(limit)}</td>}
                    <td className="py-3 px-4 text-slate-700">{c.assigned_salesperson?.name || <span className="text-slate-400">—</span>}</td>
                    <td className="py-3 pr-3 text-slate-400"><ChevronRight size={16} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {data && <ShowMore shown={list.length} total={data.total} loading={pager.growing} onMore={pager.more} onAll={() => pager.all(data.total)} noun="customers" />}
      </div>
    </div>
  );
}
