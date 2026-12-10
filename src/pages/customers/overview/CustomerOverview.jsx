// The customer page overview (manual section 10): header with credit, a pinned shop bar, then
// Performance, Sales analysis, Follow-up & relationship, Orders & activity and Buying history.
// Data: GET /admin/customer/:id/overview. Staff without the money right see pieces, never amounts.
// Waiting for their sections: customer groups (31.5), city-exclusive (14), the call window, promises
// to pay and grievances (13), collections held and Send reminder (29).
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Plus,
  Phone,
  IndianRupee,
  ClipboardList,
  Tag,
  Pencil,
  Users,
  Package,
  ShoppingBag,
  Clock,
  Star,
  BarChart3,
  Loader2,
  X,
  MessageSquare,
  StickyNote,
  Search,
  PieChart as PieIcon,
} from "lucide-react";
import { customerService } from "@/services/customerService";
import { billingService } from "@/services/billingService";
import { navService } from "@/services/navService";
import { hasPermission } from "@/lib/permissions";
import { currentUser } from "@/lib/roles";
import { notify } from "@/lib/notify";
import { inr, inrShort, num } from "@/lib/format";
import { priceGradeLabel } from "@/lib/terms";
import { CardHead, Delta, OrderBadge } from "@/pages/dashboard/parts";
import { TrendChart, BarsChart, Donut } from "@/pages/dashboard/components/Charts";
import { ACCOUNT_STATUS_PILL } from "../Customers";
import { PerfPanel, Seg } from "./PerfViews";
import { BuyingHistory, timelineOf, TL_KIND } from "./BuyingHistory";
import {
  DAY,
  live,
  inRange,
  totals,
  change,
  fyOf,
  keyOf,
  lastMonths,
  monthLabel,
  byMonth,
  productTotals,
  monthsBetween,
  dmy,
  dm,
  agoText,
  dayStart,
} from "./calc";

const initials = (name) =>
  (name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
const KIND_LABEL = { direct: "Direct customer", distributor: "Distributor", sub: "Sub-customer" };
const inputCls =
  "w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-[14px] focus:outline-none focus:border-blue-500";

function StatusPill({ status }) {
  return (
    <span className="vw-pill" style={ACCOUNT_STATUS_PILL[status] || ACCOUNT_STATUS_PILL.Credit}>
      ● {status}
    </span>
  );
}

function Section({ title, note, children }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline gap-3 border-b border-slate-200 pb-1.5 mt-2">
        <h2 className="text-[13px] font-bold uppercase tracking-wider text-slate-700">{title}</h2>
        {note && <span className="text-[12px] text-slate-400">{note}</span>}
      </div>
      {children}
    </section>
  );
}

function Modal({ title, onClose, children, footer }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div
      className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-hidden flex flex-col"
        role="dialog"
        aria-label={title}
      >
        <div className="px-5 py-4 border-b border-slate-100 flex items-center">
          <h2 className="text-[17px] font-bold text-slate-900 flex-1">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>
        <div className="p-5 overflow-y-auto space-y-4">{children}</div>
        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
          {footer}
        </div>
      </div>
    </div>
  );
}

// ---------- Add payment (Billing's payment entry) ----------
const MODES = ["Cash", "UPI", "NEFT", "RTGS", "Cheque"];
export function AddPayment({ customer, outstanding, onClose, onDone }) {
  const [f, setF] = useState({
    amount: "",
    payment_mode: "UPI",
    reference_number: "",
    remarks: "",
  });
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);
  const save = async () => {
    const amount = Number(f.amount);
    if (!(amount > 0)) {
      setErr("Write the amount received.");
      return;
    }
    setSaving(true);
    try {
      const res = await billingService.addPayment({ customerId: customer._id, ...f, amount });
      notify.success(res.message || "Payment added.");
      onDone();
    } catch (e) {
      notify.error(e.message || "Could not add the payment.");
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal
      title={`Add payment · ${customer.name}`}
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-lg text-[13px] font-semibold text-slate-600 hover:bg-slate-200 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="vw-btn-primary h-10 px-5 text-[13px] inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            {saving && <Loader2 size={15} className="animate-spin" />} Save payment
          </button>
        </>
      }
    >
      <p className="text-[13px] text-slate-500">
        Outstanding now: <b className="text-slate-800">{inr(outstanding)}</b>
      </p>
      <label className="block">
        <span className="block text-[13px] font-semibold text-slate-700 mb-1">
          Amount received (₹) <span className="text-rose-500">*</span>
        </span>
        <input
          autoFocus
          inputMode="decimal"
          value={f.amount}
          onChange={(e) => {
            setF({ ...f, amount: e.target.value.replace(/[^\d.]/g, "") });
            setErr("");
          }}
          className={`${inputCls} ${err ? "border-rose-400 bg-rose-50/40" : ""}`}
        />
        {err && (
          <span role="alert" className="text-[12px] text-rose-600">
            {err}
          </span>
        )}
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="block text-[13px] font-semibold text-slate-700 mb-1">Mode</span>
          <select
            value={f.payment_mode}
            onChange={(e) => setF({ ...f, payment_mode: e.target.value })}
            className={inputCls}
          >
            {MODES.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="block text-[13px] font-semibold text-slate-700 mb-1">Reference no.</span>
          <input
            value={f.reference_number}
            onChange={(e) => setF({ ...f, reference_number: e.target.value })}
            className={inputCls}
            placeholder="UTR / cheque no."
          />
        </label>
      </div>
      <label className="block">
        <span className="block text-[13px] font-semibold text-slate-700 mb-1">Remarks</span>
        <input
          value={f.remarks}
          onChange={(e) => setF({ ...f, remarks: e.target.value })}
          className={inputCls}
        />
      </label>
    </Modal>
  );
}

// ---------- Products to push & sales pitch ----------
function EditPush({ customer, onClose, onSaved }) {
  const [list, setList] = useState(customer.push_products || []);
  const [pitch, setPitch] = useState(customer.sales_pitch || "");
  const [q, setQ] = useState("");
  const [found, setFound] = useState([]);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (q.trim().length < 2) {
      setFound([]);
      return undefined;
    }
    const t = setTimeout(
      () =>
        navService
          .search(q.trim())
          .then((r) => setFound(r.data?.products || []))
          .catch(() => setFound([])),
      300,
    );
    return () => clearTimeout(t);
  }, [q]);
  const add = (p) => {
    if (!list.some((x) => String(x._id) === String(p._id)) && list.length < 20)
      setList([...list, { _id: p._id, name: p.name }]);
    setQ("");
    setFound([]);
  };
  const save = async () => {
    setSaving(true);
    try {
      await customerService.setPush(customer._id, {
        products: list.map((p) => String(p._id)),
        pitch,
      });
      notify.success("Saved.");
      onSaved();
    } catch (e) {
      notify.error(e.message || "Could not save.");
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal
      title="Products to push & sales pitch"
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-lg text-[13px] font-semibold text-slate-600 hover:bg-slate-200 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="vw-btn-primary h-10 px-5 text-[13px] inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            {saving && <Loader2 size={15} className="animate-spin" />} Save
          </button>
        </>
      }
    >
      <div>
        <span className="block text-[13px] font-semibold text-slate-700 mb-1">
          Products to push to this shop
        </span>
        <div className="flex flex-wrap gap-1.5 mb-2">
          {list.length === 0 && <span className="text-[12px] text-slate-400">None yet.</span>}
          {list.map((p) => (
            <span
              key={p._id}
              className="inline-flex items-center gap-1 h-7 pl-2.5 pr-1 rounded-full bg-blue-50 text-blue-800 text-[12px] font-medium"
            >
              {p.name}
              <button
                type="button"
                onClick={() => setList(list.filter((x) => x._id !== p._id))}
                className="p-0.5 rounded-full hover:bg-blue-100 cursor-pointer"
                aria-label={`Remove ${p.name}`}
              >
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
        <label className="flex items-center gap-2 h-10 px-3 rounded-lg border border-slate-200">
          <Search size={15} className="text-slate-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Find a product to add"
            className="flex-1 outline-none text-[14px]"
            aria-label="Find a product"
          />
        </label>
        {found.length > 0 && (
          <ul className="mt-1 rounded-lg border border-slate-200 divide-y divide-slate-100 max-h-48 overflow-y-auto">
            {found.map((p) => (
              <li key={p._id}>
                <button
                  type="button"
                  onClick={() => add(p)}
                  className="w-full text-left px-3 py-2 hover:bg-slate-50 cursor-pointer"
                >
                  <span className="block text-[13px] font-semibold text-slate-800">{p.name}</span>
                  <span className="text-[11px] text-slate-500">{p.detail}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <label className="block">
        <span className="block text-[13px] font-semibold text-slate-700 mb-1">Sales pitch</span>
        <textarea
          rows={4}
          maxLength={1000}
          value={pitch}
          onChange={(e) => setPitch(e.target.value)}
          className={`${inputCls} h-auto py-2`}
          placeholder="What to say when you call this shop"
        />
      </label>
      <p className="text-[12px] text-slate-400">
        Shown in the call window every time someone calls this shop (the call window comes with
        section 13).
      </p>
    </Modal>
  );
}

// ---------- The slim bar that stays at the top once the header has scrolled away ----------
function PinnedBar({ show, c, credit, money, nextCall, latestNote, onCall }) {
  const [top, setTop] = useState(64);
  useEffect(() => {
    const bar = document.querySelector(".vw-topbar");
    if (bar) setTop(Math.round(bar.getBoundingClientRect().height));
  }, [show]);
  return (
    <div
      aria-hidden={!show}
      className={`fixed left-0 md:left-70 right-0 md:right-30 z-[25] px-3 sm:px-6 transition-all duration-200 ${show ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-2 pointer-events-none"}`}
      style={{ top }}
    >
      <div
        className="vw-card max-w-7xl mx-auto px-3 py-2 flex items-center gap-3 shadow-md"
        style={{ marginLeft: "auto" }}
      >
        <span
          className="grid place-items-center w-9 h-9 rounded-full text-[13px] font-bold shrink-0"
          style={{ background: "var(--primary-gradient)", color: "var(--on-primary)" }}
        >
          {" "}
          {initials(c.name)}{" "}
        </span>
        <div className="min-w-0 flex-1 sm:flex-none">
          <div className="text-[14px] font-bold text-slate-900 truncate">{c.name}</div>
          <div className="text-[12px] text-slate-500 truncate">
            {[c.customer_code, c.city, c.phone].filter(Boolean).join(" · ")}
            <span className="hidden md:inline">
              {c.salesperson ? ` · ${c.salesperson.name}` : ""}
            </span>
          </div>
        </div>
        <span className="hidden md:inline-flex">
          <StatusPill status={c.account_status} />
        </span>
        {money && credit && (
          <div className="hidden md:block text-[12px]">
            <span className="block text-slate-400">Outstanding</span>
            <b className="text-slate-800">{inr(credit.outstanding)}</b>
          </div>
        )}
        {nextCall && (
          <div className="hidden lg:block text-[12px]">
            <span className="block text-slate-400">Next call</span>
            <b className="text-slate-800">{dm(nextCall)}</b>
          </div>
        )}
        {latestNote && (
          <div className="hidden lg:block text-[12px] min-w-0 flex-1">
            <span className="block text-slate-400">Latest note</span>
            <b className="block text-slate-800 truncate font-medium" title={latestNote}>
              {latestNote}
            </b>
          </div>
        )}
        <button
          type="button"
          tabIndex={show ? 0 : -1}
          onClick={onCall}
          className="ml-auto h-9 px-3 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <Phone size={14} /> Call
        </button>
      </div>
    </div>
  );
}

function PerfCard({ tone, icon: Icon, title, value, sub, extra, open, onClick }) {
  return (
    // A div, not a button: the Last order card holds a link to the order.
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onClick();
        }
      }}
      aria-expanded={open}
      className={`vw-tile text-left flex flex-col gap-2 cursor-pointer hover:shadow-md ${open ? "ring-2 ring-blue-500" : ""}`}
      style={{ background: `var(--t-${tone}-bg)` }}
    >
      <div className="flex items-start gap-3">
        <span
          className="grid place-items-center shrink-0 w-10 h-10 rounded-xl"
          style={{ background: `var(--t-${tone}-ic)`, color: "var(--on-primary)" }}
        >
          <Icon size={18} />
        </span>
        <div className="min-w-0">
          <div className="text-[12px] text-slate-600">{title}</div>
          <div className="text-[18px] sm:text-[20px] font-bold text-slate-900 leading-tight break-words">
            {value}
          </div>
        </div>
      </div>
      <div className="text-[12px] text-slate-600 flex-1">{sub}</div>
      {extra}
      <div
        className="text-right text-[12px] font-semibold"
        style={{ color: `var(--t-${tone}-ic)` }}
      >
        Details ›
      </div>
    </div>
  );
}

const PerSel = ({ value, onChange }) => (
  <Seg
    small
    options={[
      [3, "3M"],
      [6, "6M"],
      [12, "12M"],
    ]}
    value={value}
    onChange={onChange}
  />
);

export function CustomerOverview({
  id,
  reloadKey = 0,
  onCall,
  onEdit,
  onPrices,
  onNotesChanged,
  onOpenPanel,
}) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [view, setView] = useState(null);
  const [bhTab, setBhTab] = useState("pattern");
  const [pinned, setPinned] = useState(false);
  const [modal, setModal] = useState(null);
  const [note, setNote] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [trendN, setTrendN] = useState(6);
  const [trendM, setTrendM] = useState("v");
  const [catN, setCatN] = useState(6);
  const [catBy, setCatBy] = useState("type");
  const [ordN, setOrdN] = useState(6);
  const headerRef = useRef(null);
  const viewRef = useRef(null);

  const load = () =>
    customerService
      .getOverview(id)
      .then((r) => {
        setData(r.data);
        setError("");
      })
      .catch((e) => setError(e.message || "Could not load the customer page."));
  useEffect(() => {
    load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [id, reloadKey]);

  // Show the pinned bar once the header has scrolled up under the top bar.
  useEffect(() => {
    const el = headerRef.current;
    if (!el || !("IntersectionObserver" in window)) return undefined;
    const io = new IntersectionObserver(
      ([e]) => setPinned(!e.isIntersecting && e.boundingClientRect.top < 120),
      { rootMargin: "-80px 0px 0px 0px", threshold: 0 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [data]);

  const calc = useMemo(() => {
    if (!data) return null;
    const { now, orders, productMonths } = data;
    const L = live(orders);
    const fy = fyOf(now);
    const ytd = totals(inRange(L, fy.start, now + 1));
    const ytdPrev = totals(inRange(L, fy.start - 365 * DAY, now - 365 * DAY + 1));
    const fyKeys = monthsBetween(fy.start, now + 1);
    const prodFy = [...productTotals(productMonths, fyKeys).entries()].sort((a, b) =>
      data.money ? b[1].v - a[1].v : b[1].q - a[1].q,
    );
    const prodFyTotal = prodFy.reduce((s, [, x]) => s + (data.money ? x.v : x.q), 0);
    const lastO = L[0] || null;
    const lastS = L.find((o) => o.type === "stock") || null;
    // Sales growth: last 3 complete months against the 3 before (no season adjustment, decision 3C).
    const thisKey = keyOf(now);
    const l3 = lastMonths(thisKey, 4).slice(0, 3),
      p3 = lastMonths(thisKey, 7).slice(0, 3);
    const sumK = (ks) => byMonth(L, ks).reduce((s, m) => s + (data.money ? m.value : m.pieces), 0);
    const growth = change(sumK(l3), sumK(p3));
    const notes = data.notes;
    // The next call and the last call come from the call log (manual 13).
    const fu = data.followup || null;
    return {
      L,
      fy,
      ytd,
      ytdPrev,
      prodFy,
      prodFyTotal,
      lastO,
      lastS,
      growth,
      nextCall: fu?.next_at || null,
      fu,
      latestNote: notes[0]?.note || "",
    };
  }, [data]);

  if (error)
    return <div className="vw-card p-6 text-center text-[14px] text-rose-600">{error}</div>;
  if (!data || !calc)
    return (
      <div className="vw-card p-10 flex items-center justify-center gap-2 text-[13px] text-slate-500">
        <Loader2 size={16} className="animate-spin" /> Loading the customer page…
      </div>
    );

  const { customer: c, credit, money, now } = data;
  const isSub = c.kind === "sub";
  const toggleView = (v) => {
    setView(view === v ? null : v);
    if (view !== v)
      setTimeout(() => viewRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  };
  const amount = (v) => (money ? inr(v) : `${num(v)} pcs`);
  const short = money ? inrShort : num;
  const { ytd, ytdPrev, fy, lastO, lastS, prodFy, prodFyTotal } = calc;
  const call = () => {
    try {
      if (/Mobi|Android|iPhone/i.test(navigator.userAgent) && c.phone)
        window.location.href = `tel:${c.phone}`;
    } catch {
      /* the phone app may not open */
    }
    onCall?.();
  };
  const user = currentUser();
  const canPush = ["admin", "account_manager", "sales"].includes(user?.role?.name);
  const canPay = money && !isSub && hasPermission(["VIEW_BILLING", "APPROVE_CREDIT_LIMIT"]);
  // Follow-up days (manual 13.4): owners and account managers.
  const canFollow = !isSub && hasPermission("EDIT_CUSTOMER");
  const changeFollow = async () => {
    const cur = calc.fu?.follow_days || "";
    const v = window.prompt(
      "Call this shop when it has not ordered for how many days? Leave empty for Off.",
      String(cur),
    );
    if (v === null) return;
    const days = v.trim() === "" ? null : Math.round(Number(v));
    if (days !== null && !(days >= 1 && days <= 365)) {
      notify.warning("Type days between 1 and 365, or leave it empty for Off.");
      return;
    }
    try {
      const r = await customerService.setFollowDays(c._id, days);
      notify.success(r.message || "Saved");
      load();
    } catch (e) {
      notify.error(e.message || "Could not save.");
    }
  };

  // Sales analysis
  const tKeys = lastMonths(keyOf(now), trendN);
  const useV = trendM === "v" && money;
  const trend = byMonth(calc.L, tKeys).map((m) => ({
    label: `${monthLabel(m.key, trendN === 12)}${m.key === keyOf(now) ? "*" : ""}`,
    value: Math.round(useV ? m.value : m.pieces),
  }));
  const cats = new Map();
  productTotals(data.productMonths, lastMonths(keyOf(now), catN)).forEach((x, p) => {
    const pr = data.products[p];
    const k =
      catBy === "type"
        ? pr?.lens_type || "Other"
        : catBy === "coat"
          ? pr?.coating || "Standard"
          : pr?.brand || "Other";
    cats.set(k, (cats.get(k) || 0) + (money ? x.v : x.q));
  });
  let parts = [...cats.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name, value]) => ({ name, value: Math.round(value) }));
  if (parts.length > 6)
    parts = [
      ...parts.slice(0, 5),
      { name: "Others", value: parts.slice(5).reduce((s, p) => s + p.value, 0) },
    ];
  const catTotal = parts.reduce((s, p) => s + p.value, 0);
  const oKeys = lastMonths(keyOf(now), ordN);
  const ordBars = byMonth(calc.L, oKeys).map((m) => ({
    label: `${monthLabel(m.key)}${m.key === keyOf(now) ? "*" : ""}`,
    value: m.n,
    dim: m.key === keyOf(now),
  }));

  const saveNote = async () => {
    if (!note.trim()) {
      notify.warning("Write the note first.");
      return;
    }
    setSavingNote(true);
    try {
      await customerService.createCustomerNote(c._id, { type: "Other", note: note.trim() });
      setNote("");
      notify.success("Note saved.");
      await load();
      onNotesChanged?.();
    } catch (e) {
      notify.error(e.message || "Could not save the note.");
    } finally {
      setSavingNote(false);
    }
  };

  const nextCallDue = calc.nextCall && calc.nextCall < dayStart(now) + DAY;
  const btn =
    "h-10 px-3.5 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer";
  const recent = timelineOf(data).slice(0, 6);

  return (
    <div className="flex flex-col gap-5">
      <PinnedBar
        show={pinned}
        c={c}
        credit={credit}
        money={money}
        nextCall={calc.nextCall}
        latestNote={calc.latestNote}
        onCall={call}
      />

      {/* Header and Credit & payment */}
      <div className={`grid gap-4 ${credit ? "lg:grid-cols-[minmax(0,1fr)_340px]" : ""}`}>
        <div ref={headerRef} className="vw-card p-4 sm:p-5">
          <div className="flex items-center gap-4">
            <span
              className="grid place-items-center w-14 h-14 sm:w-16 sm:h-16 rounded-full text-[20px] font-bold shrink-0"
              style={{
                background: "var(--primary-gradient)",
                color: "var(--on-primary)",
                boxShadow: "var(--glow)",
              }}
            >
              {initials(c.name)}
            </span>
            <div className="min-w-0">
              <h1 className="text-[20px] sm:text-[24px] font-bold text-slate-900 break-words">
                {c.name}
              </h1>
              <div className="flex flex-wrap gap-1.5 mt-1">
                <StatusPill status={c.account_status} />
                {!c.is_active && (
                  <span
                    className="vw-pill"
                    style={{ background: "var(--p-packed-bg)", color: "var(--p-packed)" }}
                  >
                    Login off
                  </span>
                )}
              </div>
            </div>
          </div>
          <dl className="grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-3 mt-4">
            {[
              ["Customer code", c.customer_code || "—"],
              [
                "Customer type",
                isSub ? (
                  <>
                    Sub-customer of{" "}
                    <Link
                      to="/customer/$id"
                      params={{ id: String(c.distributor._id) }}
                      className="text-blue-600 hover:underline"
                    >
                      {c.distributor.name}
                    </Link>
                  </>
                ) : (
                  KIND_LABEL[c.kind]
                ),
              ],
              ["Category", priceGradeLabel(c.pricing_tier)],
              ["Salesperson", c.salesperson?.name || "—"],
              ["Contact person", c.contact || "—"],
              [
                "Mobile",
                c.phone ? (
                  <a href={`tel:${c.phone}`} className="hover:text-blue-600">
                    {c.phone}
                  </a>
                ) : (
                  "—"
                ),
              ],
              ["Email", c.email || "—"],
              ["GST no.", c.gst_no || "—"],
              ["Address", c.address || "—"],
              ["Customer since", dmy(c.since)],
              ["Courier", c.courier || "—"],
            ].map(([k, v]) => (
              <div key={k} className="min-w-0">
                <dt className="text-[11px] text-slate-500">{k}</dt>
                <dd className="text-[13px] font-semibold text-slate-800 break-words">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-wrap gap-2 mt-4 pt-4 border-t border-slate-100">
            {hasPermission("PLACE_ORDER") && (
              <Link
                to="/orders/new"
                search={{ customer: String(c._id) }}
                className="vw-btn-primary h-10 px-4 inline-flex items-center gap-1.5 text-[13px]"
              >
                <Plus size={16} /> Create order
              </Link>
            )}
            <button type="button" onClick={call} className={btn}>
              <Phone size={15} /> Call · log feedback
            </button>
            {canPay && (
              <button type="button" onClick={() => setModal("pay")} className={btn}>
                <IndianRupee size={15} /> Add payment
              </button>
            )}
            {onOpenPanel ? (
              <button type="button" onClick={() => onOpenPanel("orders")} className={btn}>
                <ClipboardList size={15} /> All orders
              </button>
            ) : (
              hasPermission("VIEW_ORDERS") && (
                <Link to="/orders" search={{ q: c.phone, tab: "all" }} className={btn}>
                  <ClipboardList size={15} /> All orders
                </Link>
              )
            )}
            {money && !isSub && onPrices && (
              <button type="button" onClick={onPrices} className={btn}>
                <Tag size={15} /> Prices
              </button>
            )}
            {hasPermission("EDIT_CUSTOMER") && onEdit && (
              <button type="button" onClick={onEdit} className={btn}>
                <Pencil size={15} /> Edit details
              </button>
            )}
          </div>
        </div>

        {credit && (
          <div className="vw-card p-4 sm:p-5 flex flex-col gap-3">
            <CardHead
              icon={IndianRupee}
              tone="blue"
              title="Credit & payment"
              right={
                onOpenPanel &&
                ["admin", "accounts", "account_manager"].includes(user?.role?.name) ? (
                  <button
                    type="button"
                    onClick={() => onOpenPanel("ledger")}
                    className="text-[12px] font-semibold text-blue-600 hover:underline cursor-pointer"
                  >
                    View ledger →
                  </button>
                ) : (
                  hasPermission("VIEW_BILLING") && (
                    <Link
                      to="/billing"
                      search={{ ledger: String(c._id) }}
                      className="text-[12px] font-semibold text-blue-600 hover:underline"
                    >
                      View ledger →
                    </Link>
                  )
                )
              }
            />
            <div
              className="rounded-xl px-4 py-3 flex items-center justify-between"
              style={{ background: "var(--t-blue-bg)" }}
            >
              <span className="text-[14px] text-slate-700">Outstanding (billed)</span>
              <b className="text-[20px] text-slate-900">{inr(credit.outstanding)}</b>
            </div>
            {credit.overdue_30 > 0 && (
              <div
                className="rounded-xl px-4 py-3 flex items-center justify-between"
                style={{ background: "var(--p-overdue-bg)" }}
              >
                <span className="text-[14px]" style={{ color: "var(--p-overdue)" }}>
                  Overdue (over 30 days)
                </span>
                <b className="text-[20px]" style={{ color: "var(--p-overdue)" }}>
                  {inr(credit.overdue_30)}
                </b>
              </div>
            )}
            <dl className="text-[13px] divide-y divide-slate-100">
              {[
                ["Credit limit", credit.credit_limit ? inr(credit.credit_limit) : "—"],
                ["In open orders", inr(credit.open_orders || 0)],
                [
                  "Credit used",
                  `${inr(credit.credit_used ?? credit.outstanding)} (billed + open orders)`,
                ],
                ["Free to order", credit.free_to_order === null ? "—" : inr(credit.free_to_order)],
                [
                  "Avg. payment days",
                  credit.avg_payment_days === null ? "—" : `${credit.avg_payment_days} days`,
                ],
                ["Payment terms", credit.payment_terms || "—"],
                ["Payment record", credit.payment_record],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between py-1.5">
                  <dt className="text-slate-500">{k}</dt>
                  <dd className="font-semibold text-slate-800">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </div>

      <Section title="Performance" note="click a card for the detailed view">
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
          <PerfCard
            tone="blue"
            icon={Users}
            title="Total sales (year to date)"
            value={amount(money ? ytd.value : ytd.pieces)}
            open={view === "sales"}
            onClick={() => toggleView("sales")}
            sub={
              <>
                <Delta
                  value={change(
                    money ? ytd.value : ytd.pieces,
                    money ? ytdPrev.value : ytdPrev.pieces,
                  )}
                />{" "}
                vs last year · {fy.label}
              </>
            }
          />
          <PerfCard
            tone="green"
            icon={Package}
            title="Total orders (FY)"
            value={num(ytd.n)}
            open={view === "orders"}
            onClick={() => toggleView("orders")}
            sub={
              <>
                <Delta value={change(ytd.n, ytdPrev.n)} /> vs last year
              </>
            }
          />
          <PerfCard
            tone="purple"
            icon={ShoppingBag}
            title={money ? "Avg. order value" : "Pieces per order"}
            value={money ? inr(ytd.aov) : num(Math.round(ytd.ppo))}
            open={view === "aov"}
            onClick={() => toggleView("aov")}
            sub={
              <>
                <Delta
                  value={change(money ? ytd.aov : ytd.ppo, money ? ytdPrev.aov : ytdPrev.ppo)}
                />{" "}
                vs last year
              </>
            }
          />
          <PerfCard
            tone="orange"
            icon={Clock}
            title="Last order date"
            value={lastO ? dmy(lastO.at) : "—"}
            open={view === "last"}
            onClick={() => toggleView("last")}
            sub={
              lastO ? (
                <>
                  Order{" "}
                  <Link
                    to="/orders/$id"
                    params={{ id: String(lastO._id) }}
                    onClick={(e) => e.stopPropagation()}
                    className="text-blue-600 font-semibold hover:underline"
                  >
                    {lastO.number}
                  </Link>
                </>
              ) : (
                "No orders yet"
              )
            }
            extra={
              <div className="text-[12px] text-slate-600">
                <b>Last stock order:</b>{" "}
                {lastS ? `${dmy(lastS.at)} · ${agoText(lastS.at, now)}` : "—"}
              </div>
            }
          />
          <PerfCard
            tone="teal"
            icon={Star}
            title="Top selling product"
            value={prodFy[0] ? data.products[prodFy[0][0]]?.name || "—" : "—"}
            open={view === "top"}
            onClick={() => toggleView("top")}
            sub={
              prodFy[0] && prodFyTotal
                ? `${Math.round(((money ? prodFy[0][1].v : prodFy[0][1].q) / prodFyTotal) * 100)}% of sales this FY`
                : "No sales this FY"
            }
          />
          <PerfCard
            tone="pink"
            icon={BarChart3}
            title="Sales growth"
            value={
              calc.growth === null
                ? "—"
                : `${calc.growth >= 0 ? "↑" : "↓"} ${Math.abs(Math.round(calc.growth))}%`
            }
            open={view === "growth"}
            onClick={() => toggleView("growth")}
            sub="Last 3 complete months vs the 3 before"
          />
        </div>
        <div ref={viewRef} className="scroll-mt-24">
          {view && (
            <PerfPanel
              key={view}
              view={view}
              data={data}
              name={`${c.name} · ${c.customer_code || ""}`}
              onClose={() => setView(null)}
            />
          )}
        </div>
      </Section>

      <Section title="Sales analysis">
        <div className="grid gap-4 grid-cols-1 xl:grid-cols-3">
          <div className="vw-card p-4">
            <CardHead
              icon={BarChart3}
              tone="blue"
              title="Sales trend"
              note={`last ${trendN} months`}
              right={
                <button
                  type="button"
                  onClick={() => toggleView("sales")}
                  className="text-[12px] font-semibold text-blue-600 hover:underline cursor-pointer"
                >
                  Details ›
                </button>
              }
            />
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <PerSel value={trendN} onChange={setTrendN} />
              {money && (
                <select
                  value={trendM}
                  onChange={(e) => setTrendM(e.target.value)}
                  className="h-7 px-2 rounded-lg border border-slate-200 bg-white text-[12px]"
                  aria-label="Amount or pieces"
                >
                  <option value="v">Amount (₹)</option>
                  <option value="q">Pieces</option>
                </select>
              )}
            </div>
            <TrendChart
              data={trend}
              fmt={useV ? inr : (v) => `${num(v)} pcs`}
              short={useV ? inrShort : num}
              height={200}
            />
            <p className="text-[11px] text-slate-400">* this month so far.</p>
          </div>
          <div className="vw-card p-4">
            <CardHead
              icon={PieIcon}
              tone="purple"
              title="Sales by product category"
              note={`last ${catN} months`}
            />
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <PerSel value={catN} onChange={setCatN} />
              <select
                value={catBy}
                onChange={(e) => setCatBy(e.target.value)}
                className="h-7 px-2 rounded-lg border border-slate-200 bg-white text-[12px]"
                aria-label="Group by"
              >
                <option value="type">Lens type</option>
                <option value="coat">Coating</option>
                <option value="brand">Brand</option>
              </select>
            </div>
            <Donut
              parts={parts}
              center={money ? inrShort(catTotal) : num(catTotal)}
              sub={money ? "Total sales" : "Pieces"}
            />
          </div>
          <div className="vw-card p-4">
            <CardHead
              icon={ClipboardList}
              tone="green"
              title="Monthly order count"
              note={`last ${ordN} months`}
              right={
                <button
                  type="button"
                  onClick={() => toggleView("orders")}
                  className="text-[12px] font-semibold text-blue-600 hover:underline cursor-pointer"
                >
                  Details ›
                </button>
              }
            />
            <div className="mb-2">
              <PerSel value={ordN} onChange={setOrdN} />
            </div>
            <button
              type="button"
              onClick={() => toggleView("orders")}
              className="block w-full cursor-pointer"
              title="Open a full year of orders, month by month"
            >
              <BarsChart data={ordBars} fmt={(v) => `${num(v)} orders`} short={num} height={200} />
            </button>
          </div>
        </div>
      </Section>

      <Section title="Follow-up & relationship" note="calls, what to sell and notes">
        <div className={`grid gap-4 grid-cols-1 ${isSub ? "lg:grid-cols-2" : "xl:grid-cols-3"}`}>
          {!isSub && (
            <div className="vw-card p-4 flex flex-col gap-3">
              <CardHead
                icon={Phone}
                tone="orange"
                title="Follow-up"
                right={
                  <button
                    type="button"
                    onClick={call}
                    className="h-8 px-3 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Phone size={13} /> Call
                  </button>
                }
              />
              {calc.nextCall ? (
                <div
                  className="rounded-xl px-3 py-2 text-[13px]"
                  style={
                    nextCallDue
                      ? { background: "var(--p-overdue-bg)", color: "var(--p-overdue)" }
                      : { background: "var(--p-pending-bg)", color: "var(--p-pending)" }
                  }
                >
                  <b>
                    Next call{" "}
                    {nextCallDue
                      ? calc.nextCall < dayStart(now)
                        ? `was due ${dmy(calc.nextCall)}`
                        : "due today"
                      : dmy(calc.nextCall)}
                    :
                  </b>{" "}
                  {calc.fu.why}
                  {calc.fu.open?.note ? ` · “${calc.fu.open.note}”` : ""}
                </div>
              ) : (
                <p className="text-[13px] text-slate-400">No call booked.</p>
              )}
              <dl className="text-[13px] divide-y divide-slate-100">
                {[
                  [
                    "Last call",
                    calc.fu?.last_call
                      ? `${dm(calc.fu.last_call.at)} · ${calc.fu.last_call.outcome_label} · ${calc.fu.last_call.by}`
                      : "No calls logged",
                  ],
                  [
                    "Follow-up every",
                    <span key="f">
                      {calc.fu?.follow_days ? `${calc.fu.follow_days} days` : "Not set"}
                      {canFollow && (
                        <button
                          type="button"
                          onClick={changeFollow}
                          className="ml-2 text-[12px] font-semibold text-blue-600 hover:underline"
                        >
                          Change
                        </button>
                      )}
                    </span>,
                  ],
                  [
                    "Promise to pay",
                    calc.fu?.ptp ? `${calc.fu.ptp.state}: ${calc.fu.ptp.why}` : "None open",
                  ],
                  [
                    "Open grievances",
                    calc.fu?.open_grievances ? (
                      <Link
                        key="g"
                        to="/followups"
                        search={{ tab: "griev" }}
                        className="text-rose-600 hover:underline"
                      >
                        {calc.fu.open_grievances}
                      </Link>
                    ) : (
                      "None"
                    ),
                  ],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3 py-1.5">
                    <dt className="text-slate-500">{k}</dt>
                    <dd className="font-semibold text-slate-800 text-right">{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
          <div className="vw-card p-4 flex flex-col gap-3">
            <CardHead
              icon={Star}
              tone="teal"
              title="Products to push & sales pitch"
              right={
                canPush && (
                  <button
                    type="button"
                    onClick={() => setModal("push")}
                    className="h-8 px-3 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Pencil size={13} /> Edit
                  </button>
                )
              }
            />
            <div>
              <div className="text-[12px] text-slate-500 mb-1">Products to push to this shop</div>
              {c.push_products.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {c.push_products.map((p) => (
                    <Link
                      key={p._id}
                      to="/products/$id"
                      params={{ id: String(p._id) }}
                      className="h-7 px-2.5 inline-flex items-center rounded-full bg-blue-50 text-blue-800 text-[12px] font-medium hover:bg-blue-100"
                    >
                      {p.name}
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="text-[13px] text-slate-400">
                  None set. Add the products you want this shop to start buying.
                </p>
              )}
            </div>
            <div>
              <div className="text-[12px] text-slate-500 mb-1">Sales pitch</div>
              <p className="text-[13px] text-slate-700 whitespace-pre-line">
                {c.sales_pitch || <span className="text-slate-400">No pitch written yet.</span>}
              </p>
            </div>
          </div>
          <div className="vw-card p-4 flex flex-col gap-3">
            <CardHead icon={StickyNote} tone="purple" title="Notes & remarks" />
            <ul className="flex flex-col gap-2 flex-1">
              {data.notes.slice(0, 5).map((n) => (
                <li key={n._id} className="text-[13px] text-slate-700">
                  <span className="break-words">{n.note}</span>
                  <span className="block text-[11px] text-slate-400">
                    {n.type} · {n.by || "—"} · {dm(n.at)}
                  </span>
                </li>
              ))}
              {data.notes.length === 0 && (
                <li className="text-[13px] text-slate-400">No notes yet.</li>
              )}
            </ul>
            <div className="flex gap-2">
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") saveNote();
                }}
                placeholder="Write a note…"
                maxLength={1000}
                className={inputCls}
                aria-label="Write a note"
              />
              <button
                type="button"
                onClick={saveNote}
                disabled={savingNote}
                className="vw-btn-primary h-10 px-4 text-[13px] inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                {savingNote && <Loader2 size={14} className="animate-spin" />} Save
              </button>
            </div>
          </div>
        </div>
      </Section>

      <Section title="Orders & activity">
        <div className="grid gap-4 grid-cols-1 lg:grid-cols-2">
          <div className="vw-card p-4">
            <CardHead
              icon={ClipboardList}
              tone="green"
              title="Order history"
              note="latest 5"
              right={
                hasPermission("VIEW_ORDERS") && (
                  <Link
                    to="/orders"
                    search={{ q: c.phone, tab: "all" }}
                    className="text-[12px] font-semibold text-blue-600 hover:underline"
                  >
                    View all →
                  </Link>
                )
              }
            />
            {data.orders.length === 0 ? (
              <p className="text-[13px] text-slate-400 py-6 text-center">No orders yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {data.orders.slice(0, 5).map((o) => (
                  <li key={o._id}>
                    <Link
                      to="/orders/$id"
                      params={{ id: String(o._id) }}
                      className="flex items-center gap-3 py-2 px-1 rounded-lg hover:bg-slate-50"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-semibold text-slate-800">{o.number}</div>
                        <div className="text-[11px] text-slate-400">
                          {dmy(o.at)} · {o.type === "parcel" ? "Parcel" : "Stock"}
                        </div>
                      </div>
                      <span className="text-[13px] font-semibold text-slate-700 tabular-nums">
                        {money ? inr(o.value) : `${num(o.pieces)} pcs`}
                      </span>
                      <OrderBadge status={o.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="vw-card p-4">
            <CardHead
              icon={MessageSquare}
              tone="blue"
              title="Recent interactions"
              right={
                <button
                  type="button"
                  onClick={() => {
                    setBhTab("timeline");
                    setTimeout(
                      () =>
                        document
                          .getElementById("buying-history")
                          ?.scrollIntoView({ behavior: "smooth" }),
                      50,
                    );
                  }}
                  className="text-[12px] font-semibold text-blue-600 hover:underline cursor-pointer"
                >
                  View all →
                </button>
              }
            />
            {recent.length === 0 ? (
              <p className="text-[13px] text-slate-400 py-6 text-center">Nothing yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {recent.map((e, i) => (
                  <li key={i} className="flex gap-3 py-2 text-[13px]">
                    <span className="text-slate-500 w-14 shrink-0">{dm(e.at)}</span>
                    <span className="font-semibold text-slate-700 w-20 shrink-0">
                      {TL_KIND[e.k][0]}
                    </span>
                    <span className="text-slate-600 min-w-0 flex-1 break-words">{e.text}</span>
                    <span className="text-slate-400 shrink-0 hidden sm:inline">{e.by}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </Section>

      <Section title="Buying history">
        <BuyingHistory data={data} tab={bhTab} setTab={setBhTab} />
      </Section>

      {modal === "pay" && (
        <AddPayment
          customer={c}
          outstanding={credit?.outstanding || 0}
          onClose={() => setModal(null)}
          onDone={() => {
            setModal(null);
            load();
          }}
        />
      )}
      {modal === "push" && (
        <EditPush
          customer={c}
          onClose={() => setModal(null)}
          onSaved={() => {
            setModal(null);
            load();
          }}
        />
      )}
    </div>
  );
}
