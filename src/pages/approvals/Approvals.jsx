import { useEffect, useState, useCallback } from "react";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { ArrowLeft, Clock, Lock, ShieldCheck, AlertTriangle, CheckCircle, XCircle, Loader2, Search } from "lucide-react";
import { customerService } from "@/services/customerService";
import { notify } from "@/lib/notify";
import { BusinessScopeNote } from "@/components/common/BusinessScopeNote";
import { Modal } from "@/pages/tasks/Tasks";
import { VerifyShopModal } from "./VerifyShopModal";
import "@/styles/veriwide.css";

// Customers › Approvals (manual section 12): every request that needs a second person, in one place.
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const dmyhm = (ms) => {
  if (!ms) return "—";
  const d = new Date(Number(ms));
  return `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}, ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};
export const ago = (ms) => {
  if (!ms) return "";
  const m = Math.round((Date.now() - Number(ms)) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? "yesterday" : `${d} days ago`;
};
export const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString("en-IN")}`;

const TITLE = { shop: "New shop", credit: "Credit limit", price: "Special price", odisc: "Discount on an order", over: "Order over the credit limit", sm: "Super Master change", prm: "Product removal" };
const TABS = [
  ["shop", "New shops"],
  ["credit", "Credit & prices"],
  ["over", "Orders over limit"],
  ["sm", "Super Masters"],
  ["prm", "Product removals"],
  ["done", "Decided"],
];

function Pill({ tone = "slate", children }) {
  const tones = {
    amber: "bg-amber-50 text-amber-800 border-amber-200",
    green: "bg-emerald-50 text-emerald-700 border-emerald-200",
    red: "bg-rose-50 text-rose-700 border-rose-200",
    slate: "bg-slate-50 text-slate-600 border-slate-200",
    blue: "bg-blue-50 text-blue-700 border-blue-200",
  };
  return <span className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full border ${tones[tone]}`}>{children}</span>;
}

function KV({ rows }) {
  return (
    <dl className="grid grid-cols-[110px_1fr] sm:grid-cols-[130px_1fr] gap-x-3 gap-y-1.5 text-[12px] sm:text-[13px]">
      {rows.filter(Boolean).map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-slate-500">{k}</dt>
          <dd className="text-slate-800 min-w-0 break-words">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

const Diff = ({ from, to }) => (
  <span className="font-mono">
    <del className="text-slate-400 mr-1.5">{from}</del>
    <ins className="no-underline font-semibold text-slate-900">{to}</ins>
  </span>
);

const CustomerLink = ({ c }) => (c ? <Link to={`/customer/${c._id}`} className="font-semibold text-blue-600 hover:underline">{c.name}</Link> : null);

function DeclineModal({ item, busy, onCancel, onConfirm }) {
  const [reason, setReason] = useState("");
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-3 sm:p-4">
      <form
        onSubmit={(e) => { e.preventDefault(); if (reason.trim()) onConfirm(reason.trim()); }}
        className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-100"
      >
        <div className="p-4 sm:p-5 border-b border-rose-100 bg-rose-50/50 flex items-center gap-3 text-rose-800">
          <AlertTriangle size={20} className="text-rose-600 shrink-0" />
          <div className="min-w-0">
            <h3 className="font-bold text-sm sm:text-[15px]">Decline {TITLE[item.kind].toLowerCase()}?</h3>
            <p className="text-[11px] sm:text-[12px] text-rose-600">{item.kind === "shop" ? "The shop is told, with your reason." : "The person who asked is told, with your reason."}</p>
          </div>
        </div>
        <div className="p-4 sm:p-5 space-y-3">
          <label className="block text-[11px] sm:text-xs font-bold text-slate-700 uppercase">Reason <span className="text-rose-500">*</span></label>
          <textarea
            autoFocus required rows={3} value={reason} onChange={(e) => setReason(e.target.value)}
            placeholder={item.kind === "prm" ? "e.g. shops still order it" : "e.g. two cheques bounced this year"}
            className="w-full p-2.5 sm:p-3 border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15"
          />
          <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" onClick={onCancel} className="px-4 py-2 text-xs sm:text-[13px] font-semibold text-slate-600 hover:bg-slate-100 rounded-xl">Cancel</button>
            <button type="submit" disabled={busy || !reason.trim()} className="px-4 py-2 text-xs sm:text-[13px] font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl flex items-center justify-center gap-1.5 disabled:opacity-60">
              {busy ? <Loader2 size={14} className="animate-spin" /> : <XCircle size={14} />} Decline
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

function RequestBody({ it }) {
  const c = it.context;
  if (it.kind === "credit") {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <KV rows={[
          ["Customer", <><CustomerLink c={it.customer} />{it.customer?.city ? `, ${it.customer.city}` : ""}</>],
          ["Limit", <><Diff from={inr(it.from)} to={inr(it.to)} /> <span className="text-slate-500">({it.to >= it.from ? "+" : "−"}{inr(Math.abs(it.to - it.from))})</span></>],
          ["Why", it.reason || "—"],
        ]} />
        {c && (
          <KV rows={[
            ["Outstanding", `${inr(c.outstanding)}${c.used_pct !== null ? ` · ${c.used_pct}% of the current limit` : ""}`],
            ["Payment grade", c.payment_grade || "Not set"],
            ["Status", c.account_status || "—"],
            ["Cheques", `${c.cheques} on record`],
            ["Customer since", c.customer_since ? dmyhm(c.customer_since).split(",")[0] : "—"],
          ]} />
        )}
      </div>
    );
  }
  if (it.kind === "price") {
    return (
      <KV rows={[
        ["Customer", <><CustomerLink c={it.customer} />{it.grade ? ` · ${it.grade}` : ""}</>],
        ["Lens", `${it.product?.name || "Lens"}${it.product?.code ? ` · ${it.product.code}` : ""}`],
        ["Price", <><Diff from={inr(it.list_price)} to={inr(it.asked)} /> per pair{it.percent_below !== null ? `, ${it.percent_below}% below the shop's normal price` : ""}. If approved it goes on the shop's sub price list.</>],
        ["Why", it.reason || "—"],
      ]} />
    );
  }
  if (it.kind === "odisc") {
    return (
      <KV rows={[
        ["Order", <><Link to={`/orders/${it.order._id}`} className="font-mono font-semibold text-blue-600 hover:underline">{it.order.order_number}</Link> · <CustomerLink c={it.customer} />{it.grade ? ` · ${it.grade}` : ""}</>],
        ["Value", <><Diff from={inr(it.value_before)} to={inr(it.value_after)} />{it.percent_off !== null ? ` (${it.percent_off}% off)` : ""}, this order only. Below the next grade's price on {it.lines_below} line{it.lines_below === 1 ? "" : "s"}.</>],
        ["Why", it.reason || "—"],
      ]} />
    );
  }
  if (it.kind === "over") {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <KV rows={[
          ["Order", <><Link to={`/orders/${it.order._id}`} className="font-mono font-semibold text-blue-600 hover:underline">{it.order.order_number}</Link> · <CustomerLink c={it.customer} /></>],
          ["Order value", inr(it.order_value)],
          ["When placed", `${inr(it.outstanding_before)} outstanding of a ${inr(it.limit_then)} limit; this order takes it to ${inr(it.outstanding_before + it.order_value)}`],
        ]} />
        {c && (
          <KV rows={[
            ["Outstanding now", `${inr(c.outstanding)} of ${inr(c.limit)}${c.used_pct !== null ? ` (${c.used_pct}%)` : ""}`],
            ["Payment grade", c.payment_grade || "Not set"],
            ["Cheques", `${c.cheques} on record`],
          ]} />
        )}
      </div>
    );
  }
  if (it.kind === "sm") {
    return (
      <KV rows={[
        ["Super Master", `${it.super_master.code}${it.super_master.title ? ` · ${it.super_master.title}` : ""} (version ${it.status === "approved" && it.new_version ? `${it.base_version} → ${it.new_version}` : it.super_master.current_version || it.base_version})`],
        ["Change", `${it.band}: ${it.percent > 0 ? "+" : ""}${it.percent}% on every power in the band`],
        ["Why", it.reason || "—"],
        it.status === "pending" && it.super_master.current_version && it.super_master.current_version !== it.base_version
          ? ["Note", `Proposed on version ${it.base_version}; the master is now version ${it.super_master.current_version}. Approving applies the change to the current version.`]
          : null,
      ]} />
    );
  }
  if (it.kind === "prm") {
    return (
      <KV rows={[
        ["Product", <><Link to={`/products/${it.product._id}`} className="font-semibold text-blue-600 hover:underline">{it.product.name}</Link>{it.product.code ? ` · ${it.product.code}` : ""}</>],
        ["Reason", it.reason],
      ]} />
    );
  }
  if (it.kind === "shop") {
    return (
      <KV rows={[
        ["Shop", <><b>{it.shop.company_name || it.shop.name}</b>{it.shop.city ? `, ${it.shop.city}` : ""}</>],
        ["Owner", `${it.shop.name} · ${it.shop.phone}`],
        ["Came from", it.by_label],
        it.setup ? ["Terms", `${it.setup.business} · ${it.setup.distributor ? `retailer under ${it.setup.distributor.name}` : "direct"} · ${it.setup.grade} · ${it.setup.account_status} · ${inr(it.setup.credit_limit)}`] : null,
      ]} />
    );
  }
  return null;
}

function RequestCard({ it, onApprove, onDecline, busy }) {
  const decidedPill = it.status === "approved" ? <Pill tone="green">Approved</Pill> : it.status === "declined" ? <Pill tone="red">Declined</Pill> : null;
  return (
    <div className="vw-card overflow-hidden" style={{ padding: 0 }}>
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 px-4 sm:px-5 py-3 border-b border-slate-100 bg-slate-50/60">
        <div className="min-w-0">
          <h3 className="font-bold text-slate-900 text-[13px] sm:text-sm flex items-center gap-2 flex-wrap">{TITLE[it.kind]} {decidedPill}</h3>
          <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
            {it.by_label} · {dmyhm(it.at)} <span className="text-slate-400">({ago(it.at)})</span>{it.business ? ` · ${it.business}` : ""}
          </p>
        </div>
        {it.status === "pending" ? (
          it.block ? (
            <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs text-slate-500 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 self-start"><Lock size={12} /> {it.block}</span>
          ) : (
            <div className="flex gap-2 self-start">
              <button disabled={busy} onClick={() => onDecline(it)} className="h-8 px-3 text-[12px] font-semibold rounded-lg border border-rose-200 text-rose-700 bg-rose-50 hover:bg-rose-100 disabled:opacity-60">Decline</button>
              <button disabled={busy} onClick={() => onApprove(it)} className="h-8 px-3 text-[12px] font-semibold rounded-lg text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 inline-flex items-center gap-1">
                {busy ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle size={13} />} Approve
              </button>
            </div>
          )
        ) : (
          <span className="text-[11px] sm:text-xs text-slate-500 self-start">
            {it.decided?.by_name ? `${it.decided.by_name} · ` : ""}{dmyhm(it.decided?.at)}{it.decided?.note ? ` · ${it.decided.note}` : ""}
          </span>
        )}
      </div>
      <div className="px-4 sm:px-5 py-3.5">
        <RequestBody it={it} />
      </div>
    </div>
  );
}

// Product removals (manual 12.4): product, asked by, reason, when; Decline (reason) or Approve
// with the owner's password.
function RemovalTable({ list, busyId, onApprove, onDecline }) {
  return (
    <div className="vw-card overflow-hidden" style={{ padding: 0 }}>
      <div className="overflow-x-auto">
        <table className="w-full text-left min-w-[720px] text-[12px] sm:text-[13px]" style={{ borderCollapse: "collapse" }}>
          <thead style={{ background: "var(--soft-bg)", borderBottom: "1px solid var(--divider)" }}>
            <tr className="text-[10px] sm:text-[11px] uppercase tracking-wider text-slate-500 font-semibold">
              <th className="py-3 px-4">Product</th><th className="py-3 px-4">Asked by</th><th className="py-3 px-4">Reason</th><th className="py-3 px-4">When</th><th className="py-3 px-4" />
            </tr>
          </thead>
          <tbody>
            {list.map((it) => (
              <tr key={it.id} style={{ borderBottom: "1px solid var(--divider)" }}>
                <td className="py-3 px-4"><Link to={`/products/${it.product._id}`} className="font-semibold text-slate-900 hover:text-blue-600">{it.product.name}</Link><div className="text-[11px] text-slate-500">{it.product.code || "No item code yet"}</div></td>
                <td className="py-3 px-4">{it.by_label}</td>
                <td className="py-3 px-4 max-w-[280px] break-words">{it.reason}</td>
                <td className="py-3 px-4 whitespace-nowrap">{dmyhm(it.at)}<div className="text-[11px] text-slate-500">{ago(it.at)}</div></td>
                <td className="py-3 px-4 text-right whitespace-nowrap">
                  {it.block ? (
                    <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs text-slate-500 border border-slate-200 rounded-lg px-2.5 py-1.5"><Lock size={12} /> {it.block}</span>
                  ) : (
                    <>
                      <button type="button" disabled={busyId === it.id} onClick={() => onDecline(it)} className="h-8 px-3 mr-2 text-[12px] font-semibold rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-60">Decline</button>
                      <button type="button" disabled={busyId === it.id} onClick={() => onApprove(it)} className="vw-btn-primary h-8 px-3 text-[12px] font-semibold rounded-lg disabled:opacity-60">Approve (password)</button>
                    </>
                  )}
                </td>
              </tr>
            ))}
            {list.length === 0 && <tr><td colSpan={5} className="py-12 text-center font-bold text-slate-900">No removal requests</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function RemovalPassword({ item, busy, onCancel, onConfirm }) {
  const [password, setPassword] = useState("");
  const send = () => {
    if (password) {
      onConfirm(password);
    }
  };
  return (
    <Modal
      title={`Remove ${item.product.name}?`}
      sub={`${item.by_label}: ${item.reason}`}
      onClose={onCancel}
      footer={<><button type="button" onClick={onCancel} className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50">Cancel</button><button type="button" disabled={busy || !password} onClick={send} className="h-9 px-4 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[13px] font-semibold disabled:opacity-50">Remove product</button></>}
    >
      <div className="p-5">
        <label className="block">
          <span className="block text-[13px] font-semibold text-slate-700 mb-1">Owner&apos;s password <span className="text-rose-500">*</span></span>
          <input autoFocus type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-[13px] focus:outline-none focus:border-blue-500" />
        </label>
      </div>
    </Modal>
  );
}

function ShopTable({ list, onOpen }) {
  return (
    <div className="vw-card overflow-hidden" style={{ padding: 0 }}>
      <div className="overflow-x-auto">
        <table className="w-full text-left min-w-[720px] text-[12px] sm:text-[13px]" style={{ borderCollapse: "collapse" }}>
          <thead style={{ background: "var(--soft-bg)", borderBottom: "1px solid var(--divider)" }}>
            <tr className="text-[10px] sm:text-[11px] uppercase tracking-wider text-slate-500 font-semibold">
              <th className="py-3 px-4">Customer info</th>
              <th className="py-3 px-4">Contact</th>
              <th className="py-3 px-4">Location</th>
              <th className="py-3 px-4">Submitted</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {list.map((it) => (
              <tr key={it.id} style={{ borderBottom: "1px solid var(--divider)" }} className="hover:bg-accent/50">
                <td className="py-3 px-4">
                  <div className="font-semibold text-slate-800">{it.shop.company_name || it.shop.name}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{it.by_label}</div>
                </td>
                <td className="py-3 px-4">
                  <div className="font-semibold text-slate-800">{it.shop.name}</div>
                  <div className="text-[11px] text-slate-500 font-mono mt-0.5">{it.shop.phone}</div>
                </td>
                <td className="py-3 px-4 text-slate-600">{[it.shop.city, it.shop.state].filter(Boolean).join(", ") || "—"}</td>
                <td className="py-3 px-4">
                  <div className="text-slate-700">{dmyhm(it.at)}</div>
                  <div className="text-[11px] text-slate-500">{ago(it.at)}</div>
                </td>
                <td className="py-3 px-4">
                  <Pill tone="amber"><Clock size={11} /> Pending Approval</Pill>
                  <div className="text-[11px] text-slate-500 mt-1">{it.step === "owner" ? "Awaiting owner approval" : "Awaiting Accounts sign-off"}</div>
                  {it.kyc_missing.length > 0 && <div className="text-[11px] text-rose-600 font-medium">KYC incomplete</div>}
                </td>
                <td className="py-3 px-4 text-right">
                  <button onClick={() => onOpen(it)} className="vw-btn-primary h-8 px-3 text-[12px] font-semibold whitespace-nowrap rounded-lg shadow-xs">Review &amp; Verify</button>
                </td>
              </tr>
            ))}
            {list.length === 0 && (
              <tr><td colSpan={6} className="py-12 text-center">
                <CheckCircle className="mx-auto text-emerald-600 mb-2" size={22} />
                <div className="font-bold text-slate-900">No pending shops</div>
                <div className="text-slate-500 text-[12px] mt-1">New shops from the app or from staff appear here.</div>
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function Approvals() {
  const search = useSearch({ strict: false });
  const navigate = useNavigate();
  const [tab, setTab] = useState(search?.tab || "");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [declining, setDeclining] = useState(null);
  const [verify, setVerify] = useState(null);
  const [removal, setRemoval] = useState(null);

  const load = useCallback(async (t = tab, text = q) => {
    setLoading(true);
    try {
      const res = await customerService.getApprovals({ tab: t || undefined, q: text || undefined });
      setData(res.data || null);
      if (!t && res.data?.summary?.default_tab) setTab(res.data.summary.default_tab);
    } catch (err) {
      notify.error(err.message || "Could not load approvals.");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [tab, q]);

  useEffect(() => { load(tab); }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

  const pickTab = (t) => {
    setTab(t);
    navigate({ to: "/approvals", search: { tab: t }, replace: true });
  };

  const decide = async (it, approve, reason, password) => {
    setBusyId(it.id);
    try {
      let res;
      if (it.kind === "credit") {
        res = await customerService.actionLimitIncrease({ requestId: it.id, action: approve ? "APPROVED" : "REJECTED", approvedAmount: approve ? it.requested_amount : null, remarks: reason || "" });
      } else if (it.kind === "price") {
        res = await customerService.actionDiscountRequest({ requestId: it.id, action: approve ? "APPROVE" : "REJECT", rejectionReason: reason || "" });
      } else if (it.kind === "over") {
        res = await customerService.decideOverLimit(it.id, approve ? "APPROVE" : "DECLINE", reason);
      } else if (it.kind === "sm") {
        res = await customerService.decideSuperMasterChange(it.id, approve ? "APPROVE" : "DECLINE", reason);
      } else if (it.kind === "prm") {
        res = await customerService.decideProductRemoval(it.id, approve ? { action: "APPROVE", password } : { action: "DECLINE", reason });
      } else if (it.kind === "shop") {
        res = await customerService.rejectCustomer({ customerId: it.id, reason });
      }
      notify.success(res?.message || (approve ? "Approved" : "Declined"));
      setDeclining(null);
      setVerify(null);
      setRemoval(null);
      load(tab);
    } catch (err) {
      notify.error(err.message || "Could not record the decision.");
    } finally {
      setBusyId(null);
    }
  };

  const s = data?.summary;
  const list = data?.list || [];
  const tabs = TABS.filter(([k]) => (k !== "sm" || s?.show_sm) && (k !== "prm" || s?.show_prm));

  return (
    <>
      <div className="flex flex-col lg:flex-row lg:items-start justify-between mt-1 sm:mt-2 mb-3 sm:mb-4 gap-3">
        <div className="flex items-start gap-2.5 sm:gap-4 min-w-0">
          <Link to="/customers" className="p-2 sm:p-2.5 rounded-xl hover:bg-slate-100 text-slate-500 border border-slate-200 bg-white shadow-xs shrink-0" title="Back to Customers">
            <ArrowLeft size={18} />
          </Link>
          <div className="min-w-0">
            <h1 className="text-base sm:text-xl md:text-2xl font-bold tracking-tight text-slate-900">Approvals</h1>
            <p className="text-[11px] sm:text-[13px] text-slate-500 mt-0.5 sm:mt-1 max-w-2xl">
              Requests that need a second person to say yes: new shops, credit limits and special prices, orders over the limit, Super Master changes and product removals. You can never approve your own request.
            </p>
            <BusinessScopeNote subject="requests" />
          </div>
        </div>
        <div className="grid grid-cols-3 text-[11px] sm:text-[12px] bg-white border border-slate-200/90 shadow-xs rounded-xl shrink-0 divide-x divide-slate-200 w-full lg:w-auto">
          {[["Waiting", s?.waiting, "text-slate-900"], ["For you", s?.for_you, "text-amber-600"], ["Need checking", s?.need_checking, "text-amber-600"]].map(([l, v, cls]) => (
            <div key={l} className="px-3 sm:px-4 py-2">
              <div className="text-slate-500">{l}</div>
              <div className={`font-bold text-sm sm:text-[15px] ${cls}`}>{v ?? "—"}</div>
            </div>
          ))}
        </div>
      </div>

      {s?.returns_waiting > 0 && (
        <div className="mb-3 flex items-center gap-2 text-[12px] sm:text-[13px] text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
          <AlertTriangle size={15} className="text-amber-600 shrink-0" />
          <span>{s.returns_waiting === 1 ? "1 return waits" : `${s.returns_waiting} returns wait`} for your approval.</span>
          <Link to="/returns" className="font-semibold text-blue-600 hover:underline">Open returns</Link>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-3">
        <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
          {tabs.map(([k, label]) => {
            const count = k === "done" ? null : s?.tabs?.[k] ?? 0;
            const on = tab === k;
            return (
              <button key={k} onClick={() => pickTab(k)}
                className={`h-9 px-3.5 rounded-full text-[12px] sm:text-[13px] font-semibold whitespace-nowrap border transition-colors ${on ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"}`}>
                {label}{count !== null && <span className={`ml-1.5 ${on ? "text-blue-100" : "text-slate-400"}`}>{count}</span>}
              </button>
            );
          })}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); load(tab, q); }} className="relative sm:w-64">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search shop, order, master…" className="w-full h-9 pl-9 pr-3 bg-white border border-slate-200 rounded-lg text-[12px] sm:text-[13px] focus:outline-none focus:border-blue-500" />
        </form>
      </div>

      {loading && !data ? (
        <div className="vw-card py-10 text-center text-slate-400 text-sm"><Loader2 className="inline animate-spin mr-2" size={16} />Loading…</div>
      ) : tab === "shop" ? (
        <ShopTable list={list} onOpen={setVerify} />
      ) : tab === "prm" ? (
        <RemovalTable list={list} busyId={busyId} onApprove={setRemoval} onDecline={setDeclining} />
      ) : (
        <div className="space-y-3">
          {list.map((it) => (
            it.kind === "shop" && it.status === "pending"
              ? null
              : <RequestCard key={`${it.kind}-${it.id}`} it={it} busy={busyId === it.id} onApprove={(x) => decide(x, true)} onDecline={setDeclining} />
          ))}
          {list.length === 0 && (
            <div className="vw-card py-12 text-center">
              <ShieldCheck className="mx-auto text-emerald-600 mb-2" size={22} />
              <div className="font-bold text-slate-900">{tab === "done" ? "Nothing decided yet" : "Nothing waiting here"}</div>
              <div className="text-slate-500 text-[12px] mt-1">{tab === "done" ? "" : "Requests that need your decision appear here and in the bell."}</div>
            </div>
          )}
        </div>
      )}

      {verify && (
        <VerifyShopModal
          item={verify}
          onClose={() => setVerify(null)}
          onDecline={() => setDeclining(verify)}
          onDone={() => { setVerify(null); load(tab); }}
        />
      )}
      {removal && (
        <RemovalPassword item={removal} busy={busyId === removal.id} onCancel={() => setRemoval(null)} onConfirm={(password) => decide(removal, true, "", password)} />
      )}
      {declining && (
        <DeclineModal item={declining} busy={busyId === declining.id} onCancel={() => setDeclining(null)} onConfirm={(reason) => decide(declining, false, reason)} />
      )}
    </>
  );
}
