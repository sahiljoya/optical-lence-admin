import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, X } from "lucide-react";
import { notify } from "@/lib/notify";

// Every date box works the same way (manual 5.11, release 1.14), as in the simulator:
// 1. Type the day, month and year as numbers (05122026): the slashes appear by themselves and the
//    cursor moves from DD to MM to YYYY.
// 2. Or press the calendar button: pick the month and the year from the two lists, then the day.
//    Today fills today's date.
// 3. × (Clear) empties the date.
// noFuture: payments, notes, cheque received / clear / bounce dates cannot be in the future; the
// calendar greys those days out. The cheque date (PDC) may be in the future (leave noFuture off).
//
// Drop-in for <input type="date">: value and onChange use "YYYY-MM-DD" ("" when empty).
//   <DateInput value={date} onChange={setDate} noFuture />

const MN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const p2 = (n) => String(n).padStart(2, "0");
const isoOf = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const todayISO = () => isoOf(new Date());

const toTxt = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");
const mask = (v) => {
  const padded = /^(\d)\/$/.test(v) ? "0" + v[0] : /^(\d{2})\/(\d)\/$/.test(v) ? v.slice(0, 3) + "0" + v[3] : v;
  const d = padded.replace(/\D/g, "").slice(0, 8);
  if (d.length < 2) return d;
  if (d.length < 4) return d.slice(0, 2) + "/" + d.slice(2);
  return d.slice(0, 2) + "/" + d.slice(2, 4) + "/" + d.slice(4);
};
const parse = (t) => {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(t).trim());
  if (!m) return null;
  const d = +m[1], mo = +m[2], y = +m[3];
  const x = new Date(y, mo - 1, d);
  if (x.getFullYear() !== y || x.getMonth() !== mo - 1 || x.getDate() !== d) return null;
  return `${y}-${p2(mo)}-${p2(d)}`;
};

function Calendar({ anchor, value, min, max, onPick, onClose }) {
  const base = value ? new Date(value + "T00:00") : new Date();
  const [y, setY] = useState(base.getFullYear());
  const [m, setM] = useState(base.getMonth());
  const ref = useRef(null);
  const r = anchor.getBoundingClientRect();
  const top = r.bottom + 4 + 300 > window.innerHeight ? Math.max(4, r.top - 300) : r.bottom + 4;
  const left = Math.min(r.left, window.innerWidth - 270);
  const tdy = todayISO();
  const Y0 = new Date().getFullYear();

  useEffect(() => {
    const off = (e) => { if (ref.current && !ref.current.contains(e.target) && e.target !== anchor) onClose(); };
    const esc = (e) => { if (e.key === "Escape") onClose(); };
    const t = setTimeout(() => document.addEventListener("mousedown", off), 0);
    window.addEventListener("keydown", esc);
    return () => { clearTimeout(t); document.removeEventListener("mousedown", off); window.removeEventListener("keydown", esc); };
  }, [anchor, onClose]);

  const move = (d) => {
    let mm = m + d, yy = y;
    if (mm < 0) { mm = 11; yy--; }
    if (mm > 11) { mm = 0; yy++; }
    setM(mm); setY(yy);
  };
  const first = new Date(y, m, 1).getDay();
  const n = new Date(y, m + 1, 0).getDate();
  const days = Array.from({ length: n }, (_, i) => `${y}-${p2(m + 1)}-${p2(i + 1)}`);
  const off = (iso) => (max && iso > max) || (min && iso < min);
  const sel = "flex-1 px-1 py-1 border border-slate-200 rounded-lg bg-white text-[12.5px]";
  const nav = "border-0 bg-slate-100 hover:bg-slate-200 rounded-lg px-2 py-1 cursor-pointer";
  const foot = "border-0 bg-transparent text-blue-600 font-semibold cursor-pointer text-[12.5px]";

  return createPortal(
    <div ref={ref} role="dialog" aria-label="Choose a date" className="fixed z-[9999] bg-white border border-slate-200 rounded-xl shadow-xl p-2.5 w-[258px] text-[12.5px]" style={{ top, left }}>
      <div className="flex gap-1.5 items-center mb-1.5">
        <button type="button" className={nav} onClick={() => move(-1)} aria-label="Previous month">‹</button>
        <select className={sel} value={m} onChange={(e) => setM(+e.target.value)} aria-label="Month">
          {MN.map((x, i) => <option key={x} value={i}>{x}</option>)}
        </select>
        <select className={sel} value={y} onChange={(e) => setY(+e.target.value)} aria-label="Year">
          {Array.from({ length: 31 }, (_, i) => Y0 - 20 + i).map((v) => <option key={v} value={v}>{v}</option>)}
        </select>
        <button type="button" className={nav} onClick={() => move(1)} aria-label="Next month">›</button>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center">
        {["S", "M", "T", "W", "T", "F", "S"].map((x, i) => <span key={i} className="text-[10.5px] text-slate-400 py-0.5">{x}</span>)}
        {Array.from({ length: first }, (_, i) => <i key={"b" + i} />)}
        {days.map((iso, i) => (
          <button
            key={iso}
            type="button"
            disabled={off(iso)}
            onClick={() => onPick(iso)}
            className={`border-0 py-1.5 rounded-lg cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${iso === value ? "bg-blue-600 text-white" : "bg-transparent hover:bg-blue-50"} ${iso === tdy && iso !== value ? "outline outline-1 outline-blue-600" : ""}`}
          >
            {i + 1}
          </button>
        ))}
      </div>
      <div className="flex justify-between mt-2">
        <button type="button" className={foot} onClick={() => { if (!off(tdy)) onPick(tdy); }}>Today</button>
        <button type="button" className={foot} onClick={() => onPick("")}>Clear</button>
        <button type="button" className={foot} onClick={onClose}>Close</button>
      </div>
    </div>,
    document.body
  );
}

export function DateInput({ value = "", onChange, noFuture = false, min, max, disabled = false, readOnly = false, className = "", inputClassName = "", ariaLabel = "Date", id, title, error = false }) {
  const maxIso = noFuture ? (max && max < todayISO() ? max : todayISO()) : max;
  const [txt, setTxt] = useState(toTxt(value));
  const [bad, setBad] = useState(false);
  const [cal, setCal] = useState(false);
  const inRef = useRef(null);
  const wrapRef = useRef(null);

  useEffect(() => { setTxt(toTxt(value)); setBad(false); }, [value]);

  const set = (iso) => { if (iso !== value) onChange?.(iso); };

  const onType = (e) => {
    const del = e.nativeEvent?.inputType?.startsWith("delete");
    const t = del ? e.target.value : mask(e.target.value);
    setTxt(t);
    const iso = parse(t);
    if (iso) {
      if (maxIso && iso > maxIso) { setBad(true); notify.error("This date cannot be in the future"); return; }
      if (min && iso < min) { setBad(true); return; }
      setBad(false);
      set(iso);
    } else if (!t) {
      setBad(false);
      set("");
    }
  };

  const btn = "border-0 bg-transparent cursor-pointer px-1.5 py-0.5 rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 leading-none";
  return (
    <span ref={wrapRef} className={`relative flex items-center w-full max-w-[240px] ${className}`}>
      <input
        ref={inRef}
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder="DD/MM/YYYY"
        aria-label={`${ariaLabel} (DD/MM/YYYY)`}
        title={title}
        disabled={disabled}
        readOnly={readOnly}
        value={txt}
        onChange={onType}
        onBlur={() => { if (txt && !parse(txt)) setBad(true); }}
        className={`${inputClassName || "h-9 w-full pl-3 rounded-lg border bg-white text-[13px] focus:outline-none focus:ring-1"} pr-[54px] tabular-nums ${bad || error ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500" : "border-slate-200 focus:border-blue-500 focus:ring-blue-500"}`}
      />
      {!disabled && !readOnly && (
        <span className="absolute right-1 top-1/2 -translate-y-1/2 flex gap-0.5">
          <button type="button" tabIndex={-1} title="Calendar" aria-label="Open the calendar" className={btn} onClick={() => setCal((c) => !c)}><CalendarDays size={14} /></button>
          <button type="button" tabIndex={-1} title="Clear" aria-label="Clear the date" className={btn} onClick={() => { setTxt(""); setBad(false); set(""); inRef.current?.focus(); }}><X size={14} /></button>
        </span>
      )}
      {cal && wrapRef.current && (
        <Calendar
          anchor={inRef.current}
          value={value}
          min={min}
          max={maxIso}
          onPick={(iso) => { setTxt(toTxt(iso)); setBad(false); set(iso); setCal(false); }}
          onClose={() => setCal(false)}
        />
      )}
    </span>
  );
}
