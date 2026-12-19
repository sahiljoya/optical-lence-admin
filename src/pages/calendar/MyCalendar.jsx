// My Calendar (manual section 8): each person's work by date, plus events added by hand.
// Today / Overdue / This week boxes; Month, Week and Agenda (overdue first, then the next 30
// days); filter chips per kind; "Calendar of" for owners and account managers; click a day to see
// its list. Times are Indian time (IST).
import { useEffect, useMemo, useRef, useState } from "react";
import { SearchSelect } from "@/components/common/SearchSelect";
import { DateInput } from "@/components/common/DateInput";
import { Link } from "@tanstack/react-router";
import { Plus, ChevronLeft, ChevronRight, Loader2, X, CalendarDays, Ship, Phone, IndianRupee, MessageSquare, Repeat, Wallet, Users } from "lucide-react";
import { calendarService } from "@/services/calendarService";
import { notify } from "@/lib/notify";
import { roleLabel } from "@/lib/roles";
import { useConfirm } from "@/hooks/useConfirm";
import { CallWindow } from "@/components/customers/CallWindow";
import { Modal } from "@/pages/tasks/Tasks";
import { ExportButton } from "@/components/common/ExportChooser";

const DAY = 24 * 60 * 60 * 1000;
const IST = 330 * 60 * 1000;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// Colour and icon per kind (the same tones as the rest of the admin).
const KIND = {
  call: { label: "Call", tone: "blue", icon: Phone },
  ptp: { label: "Promise to pay", tone: "pink", icon: IndianRupee },
  griev: { label: "Grievance", tone: "teal", icon: MessageSquare },
  follow: { label: "Usual follow-up", tone: "green", icon: Phone },
  repeat: { label: "Repeat order due", tone: "purple", icon: Repeat },
  pay: { label: "Payment due", tone: "orange", icon: Wallet },
  cheque: { label: "Cheque to deposit", tone: "purple", icon: Wallet },
  coll: { label: "Collector pay-in", tone: "orange", icon: Users },
  po: { label: "Purchase order", tone: "green", icon: Ship },
  own: { label: "My event", tone: "blue", icon: CalendarDays },
};

// ---------- dates in IST ----------
const parts = (ms) => { const d = new Date(ms + IST); return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), dow: d.getUTCDay() }; };
const dayMs = (y, m, d) => Date.UTC(y, m, d) - IST;
const dayOf = (ms) => { const p = parts(ms); return dayMs(p.y, p.m, p.d); };
const isoOf = (ms) => new Date(ms + IST).toISOString().slice(0, 10);
const mondayOf = (ms) => dayOf(ms) - ((parts(ms).dow + 6) % 7) * DAY;
const fmt = (ms, opts) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", ...opts }).format(new Date(ms));
const timeOf = (ms) => fmt(ms, { hour: "numeric", minute: "2-digit", hour12: true }).replace(" ", "").toLowerCase();

function Chip({ e, onClick }) {
  const k = KIND[e.kind] || KIND.own;
  return (
    <button type="button" onClick={onClick} title={`${k.label}: ${e.title}${e.sub ? ` · ${e.sub}` : ""}`}
      className={`w-full text-left truncate rounded-md px-1.5 py-0.5 text-[11px] font-medium border-l-[3px] ${e.done ? "line-through opacity-60" : ""}`}
      style={{ background: `var(--t-${e.overdue ? "pink" : k.tone}-bg)`, borderColor: `var(--t-${e.overdue ? "pink" : k.tone}-ic)`, color: "var(--ink)" }}>
      {!e.all_day ? `${timeOf(e.at)} ` : ""}{e.title}
    </button>
  );
}

function Item({ e, onDone, onDelete, onCall, busy }) {
  const k = KIND[e.kind] || KIND.own;
  const Icon = k.icon;
  return (
    <li className={`flex items-start gap-3 px-4 py-3 ${e.done ? "opacity-60" : ""}`}>
      <span className="grid place-items-center w-8 h-8 rounded-lg shrink-0" style={{ background: `var(--t-${k.tone}-bg)`, color: `var(--t-${k.tone}-ic)` }}><Icon size={15} /></span>
      <div className="min-w-0 flex-1">
        <div className={`text-[14px] font-semibold text-slate-800 break-words ${e.done ? "line-through" : ""}`}>{!e.all_day ? `${timeOf(e.at)} · ` : ""}{e.title}</div>
        <div className="text-[12px] text-slate-500">
          {k.label}
          {e.overdue && <b style={{ color: "var(--down)" }}> · overdue since {fmt(e.at, { day: "numeric", month: "short" })}</b>}
          {e.sub ? ` · ${e.sub}` : ""}
        </div>
      </div>
      <div className="flex gap-1.5 shrink-0 flex-wrap justify-end">
        {e.call && e.customer && onCall && (
          <button type="button" onClick={() => onCall(e)} className="h-8 px-3 rounded-lg bg-blue-600 text-white text-[12px] font-semibold hover:bg-blue-700 cursor-pointer inline-flex items-center gap-1"><Phone size={13} /> Call</button>
        )}
        {e.kind === "pay" && (
          <Link to="/payment-reminders" className="h-8 px-3 inline-flex items-center rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50">Reminders</Link>
        )}
        {e.customer && (
          <Link to="/customer/$id" params={{ id: String(e.customer._id) }} className="h-8 px-3 inline-flex items-center rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50">Open shop</Link>
        )}
        {e.kind === "own" && e.can_edit && (
          <>
            <button type="button" disabled={busy} onClick={() => onDone(e)} className="h-8 px-3 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer">{e.done ? "Not done" : "Done"}</button>
            <button type="button" disabled={busy} onClick={() => onDelete(e)} className="h-8 px-3 rounded-lg border border-rose-200 bg-white text-[12px] font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50 cursor-pointer">Delete</button>
          </>
        )}
      </div>
    </li>
  );
}

// The list behind Today ›, Overdue › and This week › (manual 8.2; columns in the 1.26 order, 8.3):
// Date, Party name, Type, Take follow-up, the task or follow-up, Open day. Same order in the download.
const BUCKET_SUB = { Today: "Due today.", Overdue: "Past the due date and not done (last 60 days).", "This week": "Today and the next 6 days." };
const dmy = (ms) => fmt(ms, { day: "2-digit", month: "2-digit", year: "numeric" });
function BucketList({ name, list, loading, today, onClose, onOpenDay, onCall }) {
  const late = (e) => (e.overdue ? Math.max(1, Math.round((today - dayOf(e.at)) / DAY)) : 0);
  const what = (e) => (e.customer ? e.sub || e.title : [e.title, e.sub].filter(Boolean).join(" · "));
  const build = () => ({
    head: ["Date", "Party name", "Type", "Task / follow-up"],
    rows: list.map((e) => [dmy(e.at), e.customer?.name || "", (KIND[e.kind] || KIND.own).label, what(e)]),
  });
  return (
    <Modal title={`${name} · ${list.length} ${list.length === 1 ? "item" : "items"}`} sub={BUCKET_SUB[name]} wide onClose={onClose}
      footer={<>
        <ExportButton title={`My Calendar · ${name}`} build={build} label="Excel · PDF · Print" disabled={!list.length} />
        <button type="button" onClick={onClose} className="vw-btn-primary h-9 px-4 text-[13px]">Close</button>
      </>}>
      {loading ? (
        <div className="py-10 grid place-items-center text-slate-400"><Loader2 className="animate-spin" size={22} /></div>
      ) : (
        <table className="w-full text-[13px]">
          <thead className="bg-slate-50 text-slate-500 text-[12px] sticky top-0">
            <tr>{["Date", "Party name", "Type", "Take follow-up", "Task / follow-up", ""].map((h) => <th key={h} className="text-left font-semibold px-3 py-2">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {list.map((e) => (
              <tr key={e.id}>
                <td className="px-3 py-2 whitespace-nowrap text-[12px]">{dmy(e.at)}{late(e) > 0 && <div style={{ color: "var(--down)" }}>{late(e)} days late</div>}</td>
                <td className="px-3 py-2">{e.customer ? <Link to="/customer/$id" params={{ id: String(e.customer._id) }} className="font-semibold text-blue-700 hover:underline">{e.customer.name}</Link> : <span className="text-slate-400">—</span>}</td>
                <td className="px-3 py-2 text-[12px]">{(KIND[e.kind] || KIND.own).label}</td>
                <td className="px-3 py-2">{e.customer && (
                  <button type="button" onClick={() => onCall(e)} className="h-8 px-3 rounded-lg bg-blue-600 text-white text-[12px] font-semibold hover:bg-blue-700 cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"><Phone size={13} /> Take follow-up</button>
                )}</td>
                <td className="px-3 py-2 text-[12px]"><b className="text-slate-800">{what(e)}</b></td>
                <td className="px-3 py-2 text-right"><button type="button" onClick={() => onOpenDay(dayOf(e.at))} className="h-8 px-3 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap">Open day</button></td>
              </tr>
            ))}
            {!list.length && <tr><td colSpan={6} className="px-3 py-10 text-center text-slate-400">Nothing here</td></tr>}
          </tbody>
        </table>
      )}
    </Modal>
  );
}

function AddEvent({ date, calendarUser, canForOthers, people, onClose, onAdded }) {
  const [form, setForm] = useState({ title: "", date, time: "11:00", all_day: false, for: calendarUser || "" });
  const [shop, setShop] = useState(null);
  const [shopQ, setShopQ] = useState("");
  const [shopList, setShopList] = useState([]);
  const [shopOpen, setShopOpen] = useState(false);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Shops in the chosen person's calendar.
  useEffect(() => {
    if (!shopOpen) return;
    let alive = true;
    const t = setTimeout(() => {
      calendarService.shops(form.for, shopQ).then((r) => { if (alive) setShopList(r.data || []); }).catch(() => { if (alive) setShopList([]); });
    }, 250);
    return () => { alive = false; clearTimeout(t); };
  }, [shopQ, shopOpen, form.for]);

  const set = (k, v) => { setForm((f) => ({ ...f, [k]: v })); setErrors((x) => ({ ...x, [k]: undefined })); };
  const inputCls = (bad) => `w-full h-10 px-3 rounded-lg border bg-white text-[14px] focus:outline-none ${bad ? "border-rose-400 bg-rose-50/40" : "border-slate-200 focus:border-blue-500"}`;

  const submit = async (ev) => {
    ev.preventDefault();
    const bad = {};
    if (form.title.trim().length < 2) bad.title = "Say what the event is.";
    if (!form.date) bad.date = "Choose the date.";
    if (!form.all_day && !form.time) bad.time = "Add a time, or tick All day.";
    if (Object.keys(bad).length) { setErrors(bad); return; }
    setSaving(true);
    try {
      const res = await calendarService.add({ title: form.title.trim(), date: form.date, time: form.all_day ? null : form.time, all_day: form.all_day, customer_id: shop?._id || null, for: form.for || null });
      notify.success(res.message || "Added.");
      onAdded(form.date);
    } catch (err) {
      notify.error(err.message || "Could not add the event.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="bg-white rounded-2xl shadow-xl w-full max-w-lg" role="dialog" aria-label="Add an event">
        <div className="px-5 py-4 border-b border-slate-100 flex items-start gap-3">
          <div className="flex-1">
            <h2 className="text-[17px] font-bold text-slate-900">Add an event</h2>
            <p className="text-[12px] text-slate-500">Only in the calendar of the person you pick. They are told if it is someone else.</p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer" aria-label="Close"><X size={18} /></button>
        </div>
        <div className="p-5 space-y-4">
          <label className="block">
            <span className="block text-[13px] font-semibold text-slate-700 mb-1">What <span className="text-rose-500">*</span></span>
            <input autoFocus maxLength={300} value={form.title} onChange={(e) => set("title", e.target.value)} placeholder="e.g. Visit Sharma Opticals with the new progressive range" className={inputCls(errors.title)} />
            {errors.title && <span role="alert" className="text-[12px] text-rose-600">{errors.title}</span>}
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 items-end">
            <label className="block">
              <span className="block text-[13px] font-semibold text-slate-700 mb-1">Date <span className="text-rose-500">*</span></span>
              <DateInput value={form.date} onChange={(v) => set("date", v)} error={!!errors.date} ariaLabel="Date" />
            </label>
            <label className="block">
              <span className="block text-[13px] font-semibold text-slate-700 mb-1">Time</span>
              <input type="time" value={form.time} disabled={form.all_day} onChange={(e) => set("time", e.target.value)} className={`${inputCls(errors.time)} disabled:bg-slate-50 disabled:text-slate-400`} />
            </label>
            <label className="flex items-center gap-2 h-10 text-[13px] text-slate-700 cursor-pointer">
              <input type="checkbox" checked={form.all_day} onChange={(e) => set("all_day", e.target.checked)} className="w-4 h-4" /> All day
            </label>
          </div>
          {(errors.date || errors.time) && <span role="alert" className="text-[12px] text-rose-600 block -mt-2">{errors.date || errors.time}</span>}
          <div className={`grid grid-cols-1 ${canForOthers ? "sm:grid-cols-2" : ""} gap-3`}>
            <div className="relative">
              <span className="block text-[13px] font-semibold text-slate-700 mb-1">Shop (optional)</span>
              {shop ? (
                <div className="h-10 px-3 rounded-lg border border-slate-200 flex items-center gap-2 text-[14px]">
                  <span className="truncate flex-1">{shop.name}{shop.city ? ` · ${shop.city}` : ""}</span>
                  <button type="button" onClick={() => setShop(null)} className="text-slate-400 hover:text-slate-700 cursor-pointer" aria-label="Remove shop"><X size={15} /></button>
                </div>
              ) : (
                <input value={shopQ} onChange={(e) => setShopQ(e.target.value)} onFocus={() => setShopOpen(true)} onBlur={() => setTimeout(() => setShopOpen(false), 150)} placeholder="Type a shop name or city" className={inputCls(false)} />
              )}
              {!shop && shopOpen && (
                <ul className="absolute z-10 left-0 right-0 mt-1 max-h-52 overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-lg">
                  {shopList.length === 0 && <li className="px-3 py-2 text-[12px] text-slate-400">No shops found.</li>}
                  {shopList.map((s) => (
                    <li key={s._id}>
                      <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { setShop(s); setShopOpen(false); }} className="w-full text-left px-3 py-2 text-[13px] hover:bg-slate-50 cursor-pointer">
                        {s.name}{s.city ? <span className="text-slate-400"> · {s.city}</span> : null}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {canForOthers && (
              <label className="block">
                <span className="block text-[13px] font-semibold text-slate-700 mb-1">For</span>
                <SearchSelect value={form.for} onChange={(v) => { set("for", v); setShop(null); }} inputClassName={inputCls(false)} ariaLabel="For"
                  options={people.map((p) => ({ value: p._id, label: `${p.name} · ${roleLabel(p.role)}` }))} />
              </label>
            )}
          </div>
        </div>
        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex justify-end gap-2 rounded-b-2xl">
          <button type="button" onClick={onClose} className="h-10 px-4 rounded-lg text-[13px] font-semibold text-slate-600 hover:bg-slate-200 cursor-pointer">Cancel</button>
          <button type="submit" disabled={saving} className="vw-btn-primary h-10 px-5 text-[13px] inline-flex items-center gap-1.5 disabled:opacity-60">{saving && <Loader2 size={15} className="animate-spin" />} Add</button>
        </div>
      </form>
    </div>
  );
}

export function MyCalendar() {
  const { confirm, confirmDialog } = useConfirm();
  const [view, setView] = useState("month");
  const [cursor, setCursor] = useState(() => Date.now()); // any moment inside the month / week shown
  const [selected, setSelected] = useState(() => dayOf(Date.now()));
  const [filter, setFilter] = useState("all");
  const [calUser, setCalUser] = useState("");
  const [people, setPeople] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [adding, setAdding] = useState(null); // date (YYYY-MM-DD) of the Add event window
  const [calling, setCalling] = useState(null); // shop id of the call window (manual 13)
  const [bucket, setBucket] = useState(null); // { name, list, loading } of a Today / Overdue / This week list
  const listRef = useRef(null);

  useEffect(() => { calendarService.people().then((r) => setPeople(r.data || [])).catch(() => setPeople([])); }, []);

  // The dates on screen.
  const range = useMemo(() => {
    const today = dayOf(Date.now());
    if (view === "month") {
      const p = parts(cursor);
      const first = dayMs(p.y, p.m, 1);
      const start = first - ((parts(first).dow + 6) % 7) * DAY;
      return { from: start, to: start + 42 * DAY, month: p.m, year: p.y };
    }
    if (view === "week") { const start = mondayOf(cursor); return { from: start, to: start + 7 * DAY }; }
    return { from: today - 60 * DAY, to: today + 30 * DAY };
  }, [view, cursor]);

  const load = async () => {
    setLoading(true);
    try {
      const res = await calendarService.get({ user: calUser, from: range.from, to: range.to });
      setData(res.data || null);
    } catch (err) {
      notify.error(err.message || "Could not load the calendar.");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [range.from, range.to, calUser]);

  const today = data?.today ?? dayOf(Date.now());
  const events = useMemo(() => (data?.events || []).filter((e) => filter === "all" || e.kind === filter), [data, filter]);
  const byDay = useMemo(() => {
    const m = {};
    events.forEach((e) => { const d = dayOf(e.at); (m[d] = m[d] || []).push(e); });
    return m;
  }, [events]);

  const move = (step) => {
    if (step === 0) { setCursor(Date.now()); setSelected(dayOf(Date.now())); return; }
    if (view === "month") { const p = parts(cursor); setCursor(dayMs(p.y, p.m + step, 1)); }
    else setCursor(cursor + step * 7 * DAY);
  };
  const openDay = (d) => {
    setSelected(d);
    if (view !== "month") { setView("month"); setCursor(d); }
    setTimeout(() => listRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 50);
  };

  // Today › / Overdue › / This week › (8.2): the same rules as the boxes (server: summary).
  const openBucket = async (name) => {
    setBucket({ name, list: [], loading: true });
    try {
      const t = dayOf(Date.now());
      const [a, b] = name === "This week" ? [t, t + 7 * DAY] : [t - 60 * DAY, t + DAY];
      const res = await calendarService.get({ user: calUser, from: a, to: b });
      const all = res.data?.events || [];
      const list = all.filter((e) => (name === "Today" ? e.at >= t && e.at < t + DAY : name === "Overdue" ? e.overdue : e.at >= t)).sort((x, y) => x.at - y.at);
      setBucket({ name, list, loading: false });
    } catch (err) {
      setBucket(null);
      notify.error(err.message || "Could not load the list.");
    }
  };

  const toggleDone = async (e) => {
    setBusyId(e.id);
    try { await calendarService.setDone(e.id, !e.done); await load(); }
    catch (err) { notify.error(err.message || "Could not update the event."); }
    finally { setBusyId(null); }
  };
  const remove = async (e) => {
    const ok = await confirm(`"${e.title}" is removed from the calendar.`, { title: "Delete this event?", acceptLabel: "Delete event", danger: true });
    if (!ok) return;
    setBusyId(e.id);
    try { await calendarService.remove(e.id); notify.success("Event deleted."); await load(); }
    catch (err) { notify.error(err.message || "Could not delete the event."); }
    finally { setBusyId(null); }
  };

  const title = view === "month" ? `${MONTHS[range.month]} ${range.year}` : view === "week" ? `Week of ${fmt(range.from, { day: "numeric", month: "short" })}` : "Next 30 days";
  const u = data?.user;
  const summary = data?.summary || { today: 0, overdue: 0, week: 0 };
  const itemProps = { onDone: toggleDone, onDelete: remove, onCall: (e) => setCalling(String(e.customer._id)) };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row sm:items-start gap-3 mt-1">
        <div className="flex-1">
          <h1 className="text-[22px] font-bold text-slate-900">{!u || u.self ? "My Calendar" : `${u.name}’s calendar`}</h1>
          <p className="text-[13px] text-slate-500 max-w-2xl">
            Fills itself from your work: calls you booked, promises to pay, grievances, follow-ups{u?.role === "accounts" ? ", instalments, cheques and collectors" : u?.role === "purchase" ? ", purchase orders on the way" : ", repeat orders"}. Add your own events too.
          </p>
        </div>
        <button type="button" onClick={() => setAdding(isoOf(view === "month" ? selected : today))} className="vw-btn-primary h-10 px-4 inline-flex items-center gap-1.5 text-[13px] self-start"><Plus size={16} /> Add event</button>
      </div>

      <div className="grid gap-3 grid-cols-3 max-w-2xl">
        {[["Today", summary.today, "on your calendar", "orange"], ["Overdue", summary.overdue, "past date, not done", "pink"], ["This week", summary.week, "", "purple"]].map(([l, n, sub, tone]) => (
          <button type="button" key={l} onClick={() => openBucket(l)} title="Open the list" className="vw-card p-3 sm:p-4 border-l-4 text-left cursor-pointer hover:shadow-md transition-shadow" style={{ borderLeftColor: `var(--t-${tone}-ic)` }}>
            <div className="text-[12px] text-slate-500">{l} ›</div>
            <div className="text-[22px] font-bold" style={{ color: n && tone !== "purple" ? `var(--t-${tone}-ic)` : "var(--ink)" }}>{n}</div>
            {sub && <div className="text-[11px] text-slate-400 hidden sm:block">{sub}</div>}
          </button>
        ))}
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="flex items-center gap-2 flex-wrap flex-1">
          <div className="flex gap-1">
            {[["month", "Month"], ["week", "Week"], ["agenda", "Agenda"]].map(([v, l]) => (
              <button key={v} type="button" onClick={() => setView(v)} className={`h-9 px-4 rounded-full text-[13px] font-semibold border cursor-pointer ${view === v ? "bg-blue-600 border-blue-600 text-white" : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"}`}>{l}</button>
            ))}
          </div>
          {view !== "agenda" && (
            <button type="button" onClick={() => move(-1)} className="h-9 w-9 grid place-items-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer" aria-label="Previous"><ChevronLeft size={16} /></button>
          )}
          <b className="text-[15px] text-slate-800 min-w-[150px] text-center">{title}</b>
          {view !== "agenda" && (
            <>
              <button type="button" onClick={() => move(1)} className="h-9 w-9 grid place-items-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer" aria-label="Next"><ChevronRight size={16} /></button>
              <button type="button" onClick={() => move(0)} className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">Today</button>
            </>
          )}
          {loading && <Loader2 size={16} className="animate-spin text-slate-400" />}
        </div>
        {people.length > 1 && (
          <label className="flex items-center gap-2 text-[13px] text-slate-600">
            Calendar of
            <span className="w-60"><SearchSelect value={calUser || (u ? String(u._id) : "")} onChange={(v) => setCalUser(v)} ariaLabel="Calendar of"
              options={people.map((p) => ({ value: p._id, label: `${p.name} · ${roleLabel(p.role)}` }))} /></span>
          </label>
        )}
      </div>

      <div className="flex gap-1.5 flex-wrap">
        {[{ key: "all", label: "Everything" }, ...(data?.kinds || [])].map((k) => (
          <button key={k.key} type="button" onClick={() => setFilter(k.key)} className={`h-8 px-3 rounded-full text-[12px] font-semibold border inline-flex items-center gap-1.5 cursor-pointer ${filter === k.key ? "border-blue-500 bg-blue-50 text-blue-700" : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
            {k.key !== "all" && <i className="w-2 h-2 rounded-full" style={{ background: `var(--t-${KIND[k.key]?.tone || "blue"}-ic)` }} />}
            {k.label}
          </button>
        ))}
      </div>

      {view === "month" && (
        <>
          <div className="vw-card overflow-hidden">
            <div className="grid grid-cols-7 border-b border-slate-100 bg-slate-50/60">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="px-2 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">{d}</div>)}
            </div>
            <div className="grid grid-cols-7">
              {Array.from({ length: 42 }, (_, i) => {
                const d = range.from + i * DAY;
                const p = parts(d);
                const L = byDay[d] || [];
                const out = p.m !== range.month;
                return (
                  <div key={d} role="button" tabIndex={0} onClick={() => openDay(d)} onKeyDown={(e) => { if (e.key === "Enter") openDay(d); }}
                    className={`min-h-[92px] sm:min-h-[104px] p-1 sm:p-1.5 border-b border-r border-slate-100 cursor-pointer flex flex-col gap-0.5 ${out ? "bg-slate-50/50" : "bg-white"} ${d === selected ? "ring-2 ring-inset ring-blue-500" : "hover:bg-slate-50"}`}>
                    <span className={`text-[12px] font-semibold w-6 h-6 grid place-items-center rounded-full ${d === today ? "bg-blue-600 text-white" : out ? "text-slate-300" : "text-slate-700"}`}>{p.d}</span>
                    <div className="hidden sm:flex flex-col gap-0.5 min-w-0">
                      {L.slice(0, 3).map((e) => <Chip key={e.id} e={e} onClick={(ev) => { ev.stopPropagation(); openDay(d); }} />)}
                      {L.length > 3 && <span className="text-[10px] text-slate-500 px-1">+{L.length - 3} more</span>}
                    </div>
                    {L.length > 0 && <span className="sm:hidden text-[10px] font-semibold text-blue-600 px-1">{L.length}</span>}
                  </div>
                );
              })}
            </div>
          </div>
          <div className="vw-card" ref={listRef}>
            <div className="px-4 py-3 border-b border-slate-100 flex items-center">
              <h3 className="text-[15px] font-semibold text-slate-800 flex-1">{fmt(selected, { weekday: "long", day: "numeric", month: "long" })}</h3>
              <button type="button" onClick={() => setAdding(isoOf(selected))} className="h-8 px-3 inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"><Plus size={14} /> Add event</button>
            </div>
            {(byDay[selected] || []).length === 0 ? (
              <div className="p-8 text-center text-[13px] text-slate-400">Nothing on this day.</div>
            ) : (
              <ul className="divide-y divide-slate-100">{byDay[selected].map((e) => <Item key={e.id} e={e} busy={busyId === e.id} {...itemProps} />)}</ul>
            )}
          </div>
        </>
      )}

      {view === "week" && (
        <div className="grid gap-3 grid-cols-1 md:grid-cols-2 xl:grid-cols-7">
          {Array.from({ length: 7 }, (_, i) => {
            const d = range.from + i * DAY;
            const L = byDay[d] || [];
            return (
              <div key={d} className={`vw-card overflow-hidden ${d === today ? "ring-2 ring-blue-500" : ""}`}>
                <div className="px-3 py-2 border-b border-slate-100 flex items-center">
                  <button type="button" onClick={() => openDay(d)} className="text-[13px] font-semibold text-slate-800 flex-1 text-left hover:underline cursor-pointer">{fmt(d, { weekday: "short", day: "numeric", month: "short" })}</button>
                  <button type="button" onClick={() => setAdding(isoOf(d))} className="p-1 rounded text-slate-400 hover:bg-slate-100 cursor-pointer" aria-label="Add event"><Plus size={14} /></button>
                </div>
                {L.length === 0 ? <p className="px-3 py-3 text-[12px] text-slate-400">Free</p> : (
                  <div className="p-2 flex flex-col gap-1">{L.map((e) => <Chip key={e.id} e={e} onClick={() => openDay(d)} />)}</div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {view === "agenda" && (() => {
        const over = events.filter((e) => e.overdue);
        const next = events.filter((e) => e.at >= today);
        const days = {};
        next.forEach((e) => { const d = dayOf(e.at); (days[d] = days[d] || []).push(e); });
        const keys = Object.keys(days).map(Number).sort((a, b) => a - b);
        return (
          <div className="flex flex-col gap-3">
            {over.length > 0 && (
              <div className="vw-card">
                <div className="px-4 py-3 border-b border-slate-100"><h3 className="text-[15px] font-semibold" style={{ color: "var(--down)" }}>Overdue ({over.length})</h3></div>
                <ul className="divide-y divide-slate-100">{over.map((e) => <Item key={e.id} e={e} busy={busyId === e.id} {...itemProps} />)}</ul>
              </div>
            )}
            {keys.map((d) => (
              <div key={d} className="vw-card">
                <div className="px-4 py-3 border-b border-slate-100 flex items-center">
                  <h3 className="text-[15px] font-semibold text-slate-800 flex-1">{d === today ? "Today" : d === today + DAY ? "Tomorrow" : fmt(d, { weekday: "long", day: "numeric", month: "short" })}</h3>
                  <span className="text-[12px] text-slate-400">{days[d].length}</span>
                </div>
                <ul className="divide-y divide-slate-100">{days[d].map((e) => <Item key={e.id} e={e} busy={busyId === e.id} {...itemProps} />)}</ul>
              </div>
            ))}
            {over.length === 0 && keys.length === 0 && <div className="vw-card p-10 text-center text-[13px] text-slate-400">Nothing in the next 30 days.</div>}
          </div>
        );
      })()}

      {adding && (
        <AddEvent
          date={adding}
          calendarUser={u && !u.self ? String(u._id) : people[0] ? String(people[0]._id) : ""}
          canForOthers={!!data?.can_add_for_others && people.length > 1}
          people={people}
          onClose={() => setAdding(null)}
          onAdded={(iso) => {
            setAdding(null);
            const [y, m, d] = iso.split("-").map(Number);
            const day = dayMs(y, m - 1, d);
            setSelected(day);
            if (view === "month" && (day < range.from || day >= range.to)) setCursor(day);
            else load();
          }}
        />
      )}
      {bucket && (
        <BucketList name={bucket.name} list={bucket.list} loading={bucket.loading} today={today}
          onClose={() => setBucket(null)}
          onOpenDay={(d) => { setBucket(null); setView("month"); setCursor(d); openDay(d); }}
          onCall={(e) => setCalling(String(e.customer._id))} />
      )}
      {calling && <CallWindow customerId={calling} onClose={() => setCalling(null)} onSaved={() => load()} />}
      {confirmDialog}
    </div>
  );
}
