// Customers (manual 9.1): every approved shop of your business. Tabs All / Direct / Distributors /
// Sub-customers / Needs attention, each with its count from the server. Columns: Shop (city),
// Type, Grade, Status, Outstanding (with a bar against the limit), Limit, Salesperson. Click a row
// to open the shop. Staff without the money right never see Outstanding or Limit.
// A frozen shop (login switched off) stays in the list with a "Login off" mark; freeze and
// unfreeze are on the shop's own page.
import { useState, useEffect } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Search, Download, CheckCircle2, Plus, ChevronRight, Lock, Loader2 } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { customerService } from "@/services/customerService";
import { navService } from "@/services/navService";
import { notify } from "@/lib/notify";
import { PRICE_GRADES, priceGradeLabel } from "@/lib/terms";
import { hasPermission } from "@/lib/permissions";
import { inr } from "@/lib/format";
import { currentUser, businessLabel } from "@/lib/roles";
import { BusinessScopeNote } from "@/components/common/BusinessScopeNote";
import { ShowMore, useShowMore } from "@/components/common/ShowMore";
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
const typeLabel = (c) => (c.kind === "sub" ? "Sub-customer" : c.kind === "distributor" ? "Distributor" : "Direct");
const toCsvCell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;

export function Customers() {
  const navigate = useNavigate();
  const seesMoney = hasPermission("VIEW_PRICES");
  const entity = currentUser()?.entity;
  const bothBusinesses = !entity || entity === "Shared";
  const [tab, setTab] = useState("all");
  const [search, setSearch] = useState("");
  const [tier, setTier] = useState("all");
  const pager = useShowMore([tab, search, tier]);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [approvals, setApprovals] = useState(0);
  const [exporting, setExporting] = useState(false);

  const params = (limit) => ({
    tab,
    search: search.trim() || undefined,
    pricing_tier: tier !== "all" ? tier : undefined,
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
  }, [tab, search, tier, pager.limit]);

  useEffect(() => {
    if (!hasPermission("APPROVE_CUSTOMER")) return;
    navService.getCounts().then((r) => setApprovals(r.data?.approvals || 0)).catch(() => {});
  }, []);

  // Export (manual 9.1): the shops of this tab, search and grade, as a CSV file that Excel opens.
  const exportCsv = async () => {
    setExporting(true);
    try {
      const res = await customerService.getCustomers(params(5000));
      const list = res.data?.list || [];
      if (!list.length) {
        notify.warning("No customers to export.");
        return;
      }
      const head = [
        "Shop", "Owner", "Phone", "City", "State", ...(bothBusinesses ? ["Business"] : []), "Type", "Distributor",
        "Retailers", "Price grade", "Status", "Login", ...(seesMoney ? ["Outstanding", "Limit"] : []), "Salesperson",
        "Email", "GSTIN",
      ];
      const rows = list.map((c) => [
        shopName(c), c.name, c.phone, c.city, c.state, ...(bothBusinesses ? [c.entity] : []), typeLabel(c),
        c.distributor?.name || "", c.kind === "distributor" ? c.retailers : "", priceGradeLabel(c.pricing_tier, ""),
        c.account_status || "Credit", c.is_active === false ? "Off" : "On",
        ...(seesMoney ? (c.kind === "sub" ? ["", ""] : [c.used_balance || 0, c.credit_limit || 0]) : []),
        c.assigned_salesperson?.name || "", c.email, c.gst_no,
      ]);
      const csv = [head, ...rows].map((r) => r.map(toCsvCell).join(",")).join("\r\n");
      const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8;" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `customers-${tab}-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify.success(`Exported ${list.length} customers.`);
    } catch (err) {
      notify.error(err.message || "Could not export customers.");
    } finally {
      setExporting(false);
    }
  };

  const counts = data?.counts || {};
  const list = data?.list || [];
  const open = (c) => navigate({ to: `/customer/${c._id}` });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mt-1">
        <div>
          <h1 className="text-[22px] font-bold text-slate-900">Customers</h1>
          <BusinessScopeNote />
        </div>
        <div className="flex flex-wrap gap-2">
          {hasPermission("APPROVE_CUSTOMER") && (
            <Link to="/pending-accounts" className="h-10 px-4 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50">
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
          <div className="flex flex-col sm:flex-row gap-2">
            <label className="flex items-center gap-2 h-9 px-3 sm:w-[240px] bg-[var(--soft-bg)] border border-[var(--card-border)] rounded-lg">
              <Search size={15} className="text-slate-400 shrink-0" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search customers"
                className="flex-1 min-w-0 bg-transparent outline-none text-[13px] placeholder:text-slate-400" placeholder="Shop, owner, city or phone" />
            </label>
            <Select value={tier} onValueChange={setTier}>
              <SelectTrigger className="h-9 sm:w-[170px] rounded-lg text-[13px] border-card-border bg-soft-bg" aria-label="Price grade">
                <SelectValue placeholder="Price grade" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-[13px]">All grades</SelectItem>
                {PRICE_GRADES.map((g) => <SelectItem key={g.value} value={g.value} className="text-[13px]">{g.label}</SelectItem>)}
              </SelectContent>
            </Select>
            <button type="button" onClick={exportCsv} disabled={exporting}
              className="h-9 px-3.5 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 cursor-pointer">
              {exporting ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />} Export
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-[13px]" style={{ borderCollapse: "collapse" }}>
            <thead style={{ background: "var(--soft-bg)", borderBottom: "1px solid var(--divider)" }}>
              <tr className="text-slate-500 font-semibold uppercase text-[11px] tracking-wider">
                <th className="py-3 px-4">Shop</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Grade</th>
                <th className="py-3 px-4">Status</th>
                {seesMoney && <th className="py-3 px-4 text-right">Outstanding</th>}
                {seesMoney && <th className="py-3 px-4 text-right">Limit</th>}
                <th className="py-3 px-4">Salesperson</th>
                <th className="w-8" aria-hidden="true" />
              </tr>
            </thead>
            <tbody>
              {loading && !data ? (
                <tr><td colSpan={8} className="py-10 text-center text-slate-400"><Loader2 size={16} className="inline animate-spin mr-2" />Loading customers…</td></tr>
              ) : list.length === 0 ? (
                <tr><td colSpan={8} className="py-10 text-center">
                  <div className="text-[14px] font-semibold text-slate-700">No customers</div>
                  <div className="text-[12px] text-slate-400">{search ? "Nothing matches your search." : "No shops in this tab."}</div>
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
