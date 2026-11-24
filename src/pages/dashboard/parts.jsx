// Small pieces shared by the dashboard, its detail pages and "My work" (manual section 6).
import { ArrowUp, ArrowDown } from "lucide-react";

export const PERIOD_OPTIONS = [
  ["today", "Today"],
  ["d7", "Last 7 days"],
  ["d30", "Last 30 days"],
  ["month", "This month"],
  ["last", "Last month"],
  ["d90", "Last 3 months"],
];
export const PERIOD_KEYS = PERIOD_OPTIONS.map(([k]) => k);

// Order types: Parcel and Stock (bulk), manual 2.4. "" = all orders.
export const TYPE_OPTIONS = [
  ["", "All orders"],
  ["parcel", "Parcel"],
  ["bulk", "Stock (bulk)"],
];
export const TYPE_LABEL = { "": "All orders", parcel: "Parcel", bulk: "Stock (bulk)" };

// Order status words and badge colours (manual 5.6: green done, orange waiting, red problem, grey closed).
const ST = {
  PLACED: ["Waiting for staff", "wait"],
  RECEIVED: ["Waiting for staff", "wait"],
  AVAILABILITY_CHECKED: ["Waiting for staff", "wait"],
  AWAITING_STOCK: ["Waiting for stock", "wait"],
  CONFIRMED: ["Confirmed", "proc"],
  PICKING: ["Picking", "proc"],
  PACKING: ["Packed", "proc"],
  DISPATCHED: ["Handed over", "done"],
  DELIVERED: ["Delivered", "done"],
  CANCELLED: ["Cancelled", "closed"],
};
const TONE = {
  wait: { background: "var(--p-pending-bg)", color: "var(--p-pending)" },
  proc: { background: "var(--p-process-bg)", color: "var(--p-process)" },
  done: { background: "var(--p-delivered-bg)", color: "var(--p-delivered)" },
  closed: { background: "var(--p-packed-bg)", color: "var(--p-packed)" },
  bad: { background: "var(--p-overdue-bg)", color: "var(--p-overdue)" },
};
export function OrderBadge({ status }) {
  const [label, tone] = ST[status] || [status ? status.charAt(0) + status.slice(1).toLowerCase().replace(/_/g, " ") : "—", "closed"];
  return <span className="vw-pill whitespace-nowrap" style={TONE[tone]}>{label}</span>;
}
export function Badge({ tone = "wait", children }) {
  return <span className="vw-pill whitespace-nowrap" style={TONE[tone]}>{children}</span>;
}

// "↑ 3.5%" in green or "↓ 3.1%" in red; "—" when there is nothing to compare.
export function Delta({ value, invert = false }) {
  if (value === null || value === undefined || !Number.isFinite(value)) return <span className="text-[11px] sm:text-xs font-semibold text-slate-400">—</span>;
  const up = value >= 0;
  const good = invert ? !up : up;
  return (
    <span className="inline-flex items-center gap-0.5 text-[11px] sm:text-xs font-semibold" style={{ color: good ? "var(--up)" : "var(--down)" }}>
      {up ? <ArrowUp size={12} /> : <ArrowDown size={12} />}
      {Math.abs(value).toFixed(1)}%
    </span>
  );
}
export const pctChange = (cur, prev) => (prev ? ((cur - prev) / prev) * 100 : null);

export function Spark({ data, color }) {
  if (!data || data.length < 2) return null;
  const w = 96, h = 30, max = Math.max(...data), min = Math.min(...data);
  const pts = data.map((v, i) => [(i / (data.length - 1)) * w, h - 3 - ((v - min) / (max - min || 1)) * (h - 8)]);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  return (
    <svg width={w} height={h} className="shrink-0" aria-hidden="true">
      <path d={`${line} L${w},${h} L0,${h} Z`} style={{ fill: color, opacity: 0.16 }} />
      <path d={line} fill="none" strokeWidth={2} strokeLinejoin="round" style={{ stroke: color }} />
    </svg>
  );
}

export function CardHead({ icon: Icon, tone = "blue", title, note, right }) {
  return (
    <div className="flex items-center gap-2 mb-3">
      {Icon && (
        <span className="grid place-items-center rounded-lg shrink-0 w-7 h-7" style={{ background: `var(--t-${tone}-bg)`, color: `var(--t-${tone}-ic)` }}>
          <Icon size={15} />
        </span>
      )}
      <span className="text-[14px] sm:text-[15px] font-semibold text-slate-800">{title}</span>
      {note && <span className="text-[11px] sm:text-xs text-slate-400">{note}</span>}
      <div className="ml-auto flex items-center gap-2">{right}</div>
    </div>
  );
}

export const greeting = (date = new Date()) => {
  const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "numeric", hour12: false }).format(date));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};

// 12 Nov 2026 (IST)
export const dmy = (ms) => (ms ? new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" }).format(new Date(ms)) : "");
export const timeAgo = (ms) => {
  const m = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (m < 60) return `${m} min ago`;
  if (m < 24 * 60) return `${Math.round(m / 60)} h ago`;
  return `${Math.round(m / (24 * 60))} days ago`;
};
