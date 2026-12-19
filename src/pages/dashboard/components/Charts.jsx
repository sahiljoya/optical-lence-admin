// Charts of the home page and its detail pages (manual section 6), in the admin's own colours.
import { useEffect, useRef, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, LabelList, Legend, Line, LineChart, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const KEYS = ["c-line", "c-bar-a", "c-bar-b", "c-grid", "c-d1", "c-d2", "c-d3", "c-d4", "c-d5", "muted", "card"];

function useTokens() {
  const ref = useRef(null);
  const [t, setT] = useState(null);
  useEffect(() => {
    if (!ref.current) return;
    const cs = getComputedStyle(ref.current);
    const o = {};
    KEYS.forEach((k) => (o[k] = cs.getPropertyValue(`--${k}`).trim()));
    setT(o);
  }, []);
  return [ref, t];
}

const Tip = ({ active, payload, label, fmt }) =>
  active && payload?.length ? (
    <div className="text-xs p-2 rounded-lg shadow-md border border-slate-100 bg-white">
      <div className="text-slate-400 font-medium text-[11px]">{label ?? payload[0].payload?.name}</div>
      <div className="font-semibold text-slate-800 text-[13px]">{fmt(payload[0].value)}</div>
    </div>
  ) : null;

// Line (area) chart. data: [{ label, value }]. fmt formats a value; short formats the axis.
export function TrendChart({ data, fmt, short = fmt, height = 220, labelEvery = 0, showLast = true }) {
  const [ref, t] = useTokens();
  const tick = { fontSize: 10, fill: t?.muted ?? "#94a3b8" };
  const last = data.length - 1;
  return (
    <div ref={ref} style={{ height }} className="w-full">
      {t && (
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 18, right: 12, left: 4, bottom: 0 }}>
            <defs>
              <linearGradient id="vwTrend" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={t["c-line"]} stopOpacity={0.28} />
                <stop offset="100%" stopColor={t["c-line"]} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} strokeDasharray="4 4" stroke={t["c-grid"]} />
            <XAxis dataKey="label" tick={tick} axisLine={false} tickLine={false} interval={labelEvery || "preserveStartEnd"} minTickGap={8} />
            <YAxis tick={tick} axisLine={false} tickLine={false} width={56} tickFormatter={(v) => short(v)} domain={[0, "auto"]} allowDecimals={false} />
            <Tooltip content={<Tip fmt={fmt} />} />
            <Area type="monotone" dataKey="value" stroke={t["c-line"]} strokeWidth={2.4} fill="url(#vwTrend)" dot={data.length <= 31 ? { r: 3, fill: t.card, stroke: t["c-line"], strokeWidth: 2 } : false}>
              {showLast && (
                <LabelList dataKey="value" content={({ x, y, value, index }) => (index === last ? <text x={x} y={y - 8} textAnchor="end" fontSize={10} fill={t.muted}>{short(value)}</text> : null)} />
              )}
            </Area>
          </AreaChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}

// Bar chart. data: [{ label, value, dim? }]; a dim bar (this month so far) is lighter.
// strong: the side amounts, month names and column values dark and bold (manual 6.8).
// splitBefore: the label a dashed line stands in front of (forecast months start there).
const STRONG = "#0f172a";
export function BarsChart({ data, fmt, short = fmt, height = 220, showValues = true, strong = false, splitBefore = null }) {
  const [ref, t] = useTokens();
  const tick = strong ? { fontSize: 11, fill: STRONG, fontWeight: 700 } : { fontSize: 10, fill: t?.muted ?? "#94a3b8" };
  return (
    <div ref={ref} style={{ height }} className="w-full">
      {t && (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 18, right: 6, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="vwBars" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={t["c-bar-a"]} />
                <stop offset="100%" stopColor={t["c-bar-b"]} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} strokeDasharray="4 4" stroke={t["c-grid"]} />
            <XAxis dataKey="label" tick={tick} axisLine={false} tickLine={false} interval={0} minTickGap={0} />
            <YAxis tick={tick} axisLine={false} tickLine={false} width={40} tickFormatter={(v) => short(v)} allowDecimals={false} />
            <Tooltip cursor={{ fill: t["c-grid"], opacity: 0.4 }} content={<Tip fmt={fmt} />} />
            <Bar dataKey="value" radius={[5, 5, 0, 0]} maxBarSize={28}>
              {data.map((d, i) => (
                <Cell key={i} fill="url(#vwBars)" opacity={d.dim ? 0.5 : 1} />
              ))}
              {showValues && <LabelList dataKey="value" position="top" formatter={(v) => short(Number(v))} style={strong ? { fontSize: 10, fill: STRONG, fontWeight: 700 } : { fontSize: 9, fill: t.muted }} />}
            </Bar>
            {splitBefore && <ReferenceLine x={splitBefore} position="start" stroke={t.muted} strokeDasharray="5 4" />}
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}

// Donut with a total in the middle and a legend with shares. parts: [{ name, value }].
export function Donut({ parts, center, sub }) {
  const [ref, t] = useTokens();
  const cols = t ? [t["c-d1"], t["c-d2"], t["c-d3"], t["c-d4"], t["c-d5"]] : [];
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  return (
    <div ref={ref} className="flex flex-col sm:flex-row items-center gap-4">
      <div className="relative shrink-0 w-[170px] h-[170px]">
        {t && (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={parts} dataKey="value" nameKey="name" innerRadius={52} outerRadius={78} paddingAngle={2} stroke="none">
                {parts.map((_, i) => (
                  <Cell key={i} fill={cols[i % cols.length]} />
                ))}
              </Pie>
              <Tooltip content={<Tip fmt={(v) => `${Math.round((v / total) * 100)}%`} />} />
            </PieChart>
          </ResponsiveContainer>
        )}
        <div className="absolute inset-0 grid place-items-center pointer-events-none text-center">
          <div>
            <div className="text-[15px] font-bold text-slate-800 leading-tight">{center}</div>
            <div className="text-[11px] text-slate-400">{sub}</div>
          </div>
        </div>
      </div>
      <ul className="w-full sm:flex-1 space-y-2">
        {parts.length === 0 && <li className="text-[13px] text-slate-400">No sales in this period.</li>}
        {parts.map((p, i) => (
          <li key={p.name} className="flex items-center gap-2 text-[13px]">
            <span className="rounded-full shrink-0 w-2.5 h-2.5" style={{ background: cols[i % cols.length] }} />
            <span className="text-slate-600 truncate flex-1">{p.name}</span>
            <span className="font-semibold text-slate-800">{Math.round((p.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Horizontal bars for a ranked list. rows: [{ name, value, sub? }].
export function BarList({ rows, fmt }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <div className="text-[13px] text-slate-400 py-4 text-center">Nothing to show.</div>;
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.name}>
          <div className="flex items-center justify-between text-[13px] mb-1">
            <span className="text-slate-700 truncate">{r.name}</span>
            <span className="font-semibold text-slate-800 shrink-0 ml-2">{fmt(r.value)}{r.sub ? <span className="text-slate-400 font-normal"> · {r.sub}</span> : null}</span>
          </div>
          <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
            <div className="h-full rounded-full" style={{ width: `${(r.value / max) * 100}%`, background: "var(--primary-gradient)" }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

// Bars for this period with a line for the period it is compared with (customer page, Sales
// growth view). data: [{ label, value, before, dim? }].
export function ComboChart({ data, fmt, short = fmt, height = 240, barName = "This period", lineName = "Compared with" }) {
  const [ref, t] = useTokens();
  const tick = { fontSize: 10, fill: t?.muted ?? "#94a3b8" };
  return (
    <div ref={ref} style={{ height }} className="w-full">
      {t && (
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 12, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} strokeDasharray="4 4" stroke={t["c-grid"]} />
            <XAxis dataKey="label" tick={tick} axisLine={false} tickLine={false} interval={0} />
            <YAxis tick={tick} axisLine={false} tickLine={false} width={52} tickFormatter={(v) => short(v)} allowDecimals={false} />
            <Tooltip cursor={{ fill: t["c-grid"], opacity: 0.4 }} formatter={(v, n) => [fmt(v), n]} contentStyle={{ fontSize: 12, borderRadius: 8 }} />
            <Legend wrapperStyle={{ fontSize: 11 }} iconSize={10} />
            <Bar name={barName} dataKey="value" fill={t["c-bar-a"]} radius={[5, 5, 0, 0]} maxBarSize={28}>
              {data.map((d, i) => <Cell key={i} fill={t["c-bar-a"]} opacity={d.dim ? 0.5 : 1} />)}
            </Bar>
            <Line name={lineName} type="monotone" dataKey="before" stroke={t["c-d3"] || t.muted} strokeWidth={2} dot={{ r: 2.5 }} />
          </ComposedChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}

// Standing bars side by side (manual 6.6 Payment and sale trend, 6.3 Average order value and Year-wise
// sales trend). data: [{ label, <key>: value }]; series: [{ key, name, tone }] where tone is a
// chart colour token (c-d1 … c-d5, c-bar-a, c-line). valueLabel(v) prints a value on each bar.
export function GroupBars({ data, series, fmt, short = fmt, height = 240, valueLabel, strong = false }) {
  const [ref, t] = useTokens();
  const tick = strong ? { fontSize: 11, fill: STRONG, fontWeight: 700 } : { fontSize: 10, fill: t?.muted ?? "#94a3b8" };
  return (
    <div ref={ref} style={{ height }} className="w-full">
      {t && (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: valueLabel ? 18 : 8, right: 6, left: 0, bottom: 0 }} barGap={2}>
            <CartesianGrid vertical={false} strokeDasharray="4 4" stroke={t["c-grid"]} />
            <XAxis dataKey="label" tick={tick} axisLine={false} tickLine={false} interval={0} minTickGap={0} />
            <YAxis tick={tick} axisLine={false} tickLine={false} width={46} tickFormatter={(v) => short(v)} allowDecimals={false} />
            <Tooltip
              cursor={{ fill: t["c-grid"], opacity: 0.4 }}
              content={({ active, payload, label }) =>
                active && payload?.length ? (
                  <div className="text-xs p-2 rounded-lg shadow-md border border-slate-100 bg-white">
                    <div className="text-slate-400 font-medium text-[11px]">{label}</div>
                    {payload.map((p) => (
                      <div key={p.dataKey} className="font-semibold text-slate-800 text-[12px]">
                        <span style={{ color: p.color }}>■</span> {p.name}: {fmt(p.value)}
                      </div>
                    ))}
                  </div>
                ) : null
              }
            />
            <Legend iconType="square" iconSize={9} wrapperStyle={{ fontSize: 11 }} />
            {series.map((s) => (
              <Bar key={s.key} dataKey={s.key} name={s.name} fill={(t[s.tone] || s.tone || t["c-bar-a"])} radius={[4, 4, 0, 0]} maxBarSize={22}>
                {valueLabel && <LabelList dataKey={s.key} position="top" formatter={(v) => (Number(v) ? valueLabel(Number(v)) : "")} style={strong ? { fontSize: 9, fill: STRONG, fontWeight: 700 } : { fontSize: 8, fill: t.muted }} />}
              </Bar>
            ))}
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}

// Two or more lines over the same months (manual 21.3: orders placed vs sales, master trend).
// data: [{ label, <key>: value | null }]; series: [{ key, name, tone, dash }].
export function LinesChart({ data, series, fmt, short = fmt, height = 220 }) {
  const [ref, t] = useTokens();
  const tick = { fontSize: 10, fill: t?.muted ?? "#94a3b8" };
  return (
    <div ref={ref} style={{ height }} className="w-full">
      {t && (
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 12, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} strokeDasharray="4 4" stroke={t["c-grid"]} />
            <XAxis dataKey="label" tick={tick} axisLine={false} tickLine={false} interval="preserveStartEnd" />
            <YAxis tick={tick} axisLine={false} tickLine={false} width={52} tickFormatter={(v) => short(v)} domain={[0, "auto"]} allowDecimals={false} />
            <Tooltip formatter={(v, n) => [fmt(v), n]} contentStyle={{ fontSize: 12, borderRadius: 8 }} />
            <Legend wrapperStyle={{ fontSize: 11 }} iconSize={10} />
            {series.map((x) => <Line key={x.key} dataKey={x.key} name={x.name} stroke={t[x.tone]} strokeWidth={2.2} strokeDasharray={x.dash ? "5 4" : undefined} dot={{ r: 2.5 }} />)}
          </LineChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
