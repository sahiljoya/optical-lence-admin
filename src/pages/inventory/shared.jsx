import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { ChevronLeft, FileText, Info } from "lucide-react";
import { SearchSelect } from "@/components/common/SearchSelect";
import { num } from "@/lib/format";
import "@/styles/veriwide.css";

// Parts shared by the Inventory Management screens (manual 23), laid out as in the simulator.
export const inputCls = "h-10 px-3 rounded-lg border border-slate-200 bg-white text-[13px] text-slate-800 focus:outline-none focus:border-blue-500";
export const btnCls = "h-10 px-4 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed";
export const btnSm = "h-8 px-3 rounded-lg border border-slate-200 bg-white text-[12.5px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed";
export const btnPrimary = "vw-btn-primary h-9 px-4 rounded-lg text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50";
export const thCls = "px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 whitespace-nowrap";
export const tdCls = "px-4 py-3 text-[13px] text-slate-700 align-middle";

// Numbers as the simulator writes them; "—" for a figure only an owner may see.
export const show = (n) => (n === null || n === undefined ? "—" : num(n));

// back: the round arrow to Inventory Management, shown on the sub-screens; or { label, onClick }.
export function PageHead({ title, subtitle, actions, back = true }) {
  const round = "w-9 h-9 shrink-0 rounded-full border border-slate-200 bg-white grid place-items-center text-slate-600 hover:bg-slate-50 cursor-pointer";
  return (
    <div className="mt-1 sm:mt-2 mb-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
      <div className="flex items-start gap-3 min-w-0">
        {back === true && <Link to="/inventory" aria-label="Inventory Management" title="Inventory Management" className={round}><ChevronLeft size={17} /></Link>}
        {back && back !== true && <button type="button" aria-label={back.label} title={back.label} onClick={back.onClick} className={round}><ChevronLeft size={17} /></button>}
        <div className="min-w-0">
          <h1 className="text-base sm:text-xl md:text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
          <p className="text-[12px] sm:text-[13px] text-slate-500 mt-1 max-w-2xl">{subtitle}</p>
        </div>
      </div>
      {actions && <div className="flex gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

const ACCENT = { blue: "#2563eb", green: "#16a34a", purple: "#8b5cf6", orange: "#f59e0b", red: "#e11d48", teal: "#0d9488" };
const VALUE = { good: "text-emerald-700", warn: "text-amber-600", bad: "text-rose-600" };

// One top box. With onClick it is a button (it opens its list).
export function Kpi({ label, value, hint, accent = "blue", tone, on = false, onClick }) {
  const body = (
    <>
      <span aria-hidden="true" className="absolute left-0 top-3.5 bottom-3.5 w-[3px] rounded-r" style={{ background: ACCENT[accent] }} />
      <span className="block text-[12px] font-semibold text-slate-500">{label}</span>
      <b className={`block text-[22px] leading-tight my-1 tabular-nums ${VALUE[tone] || "text-slate-900"}`}>{value}</b>
      <small className="block text-[12px] text-slate-500">{hint || "\u00a0"}</small>
    </>
  );
  const cls = `vw-card relative flex flex-col items-start justify-center text-left w-full px-4 py-3.5 ${on ? "ring-2 ring-blue-500" : ""}`;
  return onClick
    ? <button type="button" aria-pressed={on} onClick={onClick} className={`${cls} cursor-pointer hover:bg-slate-50`}>{body}</button>
    : <div className={cls}>{body}</div>;
}

// A row of round tabs: [[value, label, count?], …].
export function Tabs({ items, value, onChange, label }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {items.map(([k, text, count]) => (
        <button key={k || "all"} type="button" aria-pressed={value === k} onClick={() => onChange(k)} className={`h-9 px-3.5 rounded-full text-[13px] font-semibold border whitespace-nowrap cursor-pointer ${value === k ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"}`}>
          {text}{count !== undefined && <span className={`ml-1.5 font-medium ${value === k ? "text-blue-100" : "text-slate-400"}`}>{num(count)}</span>}
        </button>
      ))}
    </div>
  );
}

export function ExportBtn({ exp, title, load, disabled }) {
  return (
    <button type="button" className={btnCls} disabled={disabled || exp.busy} onClick={() => exp.start(title, load)}>
      <FileText size={15} />Print · PDF · Excel
    </button>
  );
}

const Pick = ({ label, value, options, onChange }) => (
  <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={`${inputCls} max-w-[240px]`}>
    <option value="">{label}</option>
    {options.map((o) => <option key={o} value={o}>{o}</option>)}
  </select>
);
const Type = ({ label, value, options, onChange }) => (
  <span className="w-56"><SearchSelect ariaLabel={label} value={value} onChange={onChange} inputClassName={`${inputCls} w-full`} options={[{ value: "", label }, ...options.map((o) => ({ value: o, label: o }))]} /></span>
);

export const RangeFilter = ({ f, set, options }) => <Type label="All ranges" value={f.range} options={options?.ranges || []} onChange={(range) => set({ range })} />;
export const BrandFilter = ({ f, set, options }) => <Type label="All brands" value={f.brand} options={options?.brands || []} onChange={(brand) => set({ brand })} />;
export const CoatingFilter = ({ f, set, options }) => <Pick label="All coatings" value={f.coating} options={options?.coatings || []} onChange={(coating) => set({ coating })} />;
export const IndexFilter = ({ f, set, options }) => <Pick label="All indexes" value={f.index} options={options?.indexes || []} onChange={(index) => set({ index })} />;
export const BaseFilter = ({ f, set, options }) => <Pick label="All bases" value={f.base} options={options?.bases || []} onChange={(base) => set({ base })} />;

const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== "" && v !== null && v !== undefined));

// The screen's tab, filters and search are kept in its address, so Back and the menu open it as it
// was left (manual 5.2). keys: the names this screen uses. set({ … }) changes some of them.
export function useFilters(to, keys) {
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) || {};
  const f = Object.fromEntries(keys.map((k) => [k, search[k] === undefined || search[k] === null ? "" : String(search[k])]));
  const now = useRef(f);
  now.current = f;
  const set = (patch) => {
    now.current = { ...now.current, ...patch };
    // A filter leaves the page where it is; another record or another page of the list starts at the top.
    navigate({ to, search: clean(now.current), replace: true, resetScroll: "id" in patch || !!patch.page });
  };
  return [f, set];
}

// The text box: the letters show at once, the list is asked for a moment after the last key.
export function SearchBox({ value, onChange, placeholder, className = "" }) {
  const [text, setText] = useState(value);
  const timer = useRef(null);
  const sent = useRef(value);
  useEffect(() => { if (value !== sent.current) { sent.current = value; setText(value); } }, [value]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const type = (v) => {
    setText(v);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { sent.current = v.trim(); onChange(v.trim()); }, 300);
  };
  return <input type="search" aria-label={placeholder} placeholder={placeholder} value={text} maxLength={120} onChange={(e) => type(e.target.value)} className={`${inputCls} ${className}`} />;
}

// Loads `ask()` whenever deps change; an older answer never replaces a newer one. The rows on the
// screen stay until the new ones arrive.
export function useList(ask, deps) {
  const [state, setState] = useState({ data: null, loading: true, error: "" });
  const turn = useRef(0);
  const load = () => {
    const mine = ++turn.current;
    setState((s) => ({ ...s, loading: true, error: "" }));
    return ask()
      .then((data) => { if (mine === turn.current) setState({ data, loading: false, error: "" }); })
      .catch((e) => { if (mine === turn.current) setState((s) => ({ ...s, loading: false, error: e.message || "Could not load." })); });
  };
  useEffect(() => { load(); return () => { turn.current += 1; }; }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return { ...state, reload: load };
}

// "just now", "12 min ago", "Today 3:20 PM", "19 Dec 3:20 PM" (Indian time).
const ist = (d, o) => d.toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata", ...o });
const clock = (d) => d.toLocaleTimeString("en-US", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });
const DAY = { day: "numeric", month: "short", year: "numeric" };
export const dayOf = (at) => (at ? ist(new Date(at), DAY) : "");
export const whenOf = (at) => {
  if (!at) return "";
  const d = new Date(at), minutes = Math.floor((Date.now() - d) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  return `${ist(d, DAY) === ist(new Date(), DAY) ? "Today" : ist(d, DAY)} ${clock(d)}`;
};

// "How … works": the grey box that opens.
export const How = ({ title, children }) => (
  <details className="vw-card mb-4 px-4 py-3 text-[13px] text-slate-600">
    <summary className="cursor-pointer font-semibold text-slate-700"><Info size={15} className="inline mr-1.5 -mt-0.5 text-blue-600" />{title}</summary>
    <ul className="list-disc pl-5 mt-2 space-y-1">{children}</ul>
  </details>
);
export const Card = ({ title, children, className = "" }) => <section className={`vw-card p-4 sm:p-5 space-y-3 ${className}`}>{title && <h2 className="text-[14.5px] font-bold text-slate-900">{title}</h2>}{children}</section>;
export const Field = ({ label, children, className = "" }) => <label className={`block ${className}`}><span className="block text-[12px] font-semibold text-slate-600 mb-1">{label}</span>{children}</label>;
export const Note = ({ children, tone = "blue" }) => <div className={`rounded-xl border px-3 py-2.5 text-[13px] ${tone === "warn" ? "border-amber-200 bg-amber-50 text-amber-900" : "border-blue-200 bg-blue-50 text-blue-900"}`}>{children}</div>;
export const linkCls = "text-blue-600 font-semibold hover:underline cursor-pointer";
export const hintCls = "text-[12.5px] text-slate-500";
export const onlyDigits = (v) => v.replace(/\D/g, "");
export const plural = (n, one, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;

// A number that is saved when the person leaves the box or presses Enter; a refused number goes back.
export function SaveNumber({ value, onSave, className = "", ...rest }) {
  const [text, setText] = useState(String(value ?? ""));
  useEffect(() => { setText(String(value ?? "")); }, [value]);
  const save = async () => {
    if (text === String(value ?? "")) return;
    if ((await onSave(text)) === false) setText(String(value ?? ""));
  };
  return <input inputMode="numeric" maxLength={5} value={text} onChange={(e) => setText(onlyDigits(e.target.value))} onBlur={save} onKeyDown={(e) => { if (e.key === "Enter") e.target.blur(); }} className={`${inputCls} tabular-nums ${className}`} {...rest} />;
}

// Previous / Page 1 of 20 / Next under a list.
export const Pages = ({ data, loading, noun, onPage }) => (
  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-t border-slate-100">
    <span className="text-[12.5px] text-slate-500">{plural(data.count, noun)}</span>
    <span className="flex items-center gap-2.5">
      <button type="button" className={btnSm} disabled={loading || data.page <= 1} onClick={() => onPage(data.page - 1)}>Previous</button>
      <span className="text-[12.5px] text-slate-700">Page {num(data.page)} of {num(data.pages)}</span>
      <button type="button" className={btnSm} disabled={loading || data.page >= data.pages} onClick={() => onPage(data.page + 1)}>Next</button>
    </span>
  </div>
);

export const ErrorNote = ({ children }) => <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[13px] text-rose-800">{children}</div>;
export const EmptyRow = ({ cols, title }) => <tr><td colSpan={cols} className="py-12 text-center text-[13px] text-slate-500">{title}</td></tr>;
