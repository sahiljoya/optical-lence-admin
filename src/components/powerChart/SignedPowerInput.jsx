import { useState } from "react";
import { signedValue } from "@/lib/powerChart";

// Every box where a sphere or cylinder value is typed (manual 21.6, release 1.21): the number only,
// with a − / + switch on its left. Typing − or + flips the switch; at 0 the switch is grey, because
// 0.00 has no sign. value / onChange carry the signed value ("-2", "+0.75", "0"). ADD has no switch.
const numberOf = (v) => String(v ?? "").trim().replace(/^[+\-−]\s*/, "");
const signOf = (v) => (/^\s*[-−]/.test(String(v ?? "")) ? -1 : Number(v) > 0 ? 1 : 0);

export function SignedPowerInput({ value, onChange, defaultSign = -1, label, className = "" }) {
  const [kept, setKept] = useState(signOf(value) || defaultSign); // the sign while the box is empty or 0
  const sign = signOf(value) || kept;
  const text = numberOf(value);
  const zero = text !== "" && Number(text) === 0;
  const flip = (s) => { setKept(s); onChange(signedValue(s, text)); };
  const type = (raw) => {
    const typed = /^\s*[-−]/.test(raw) ? -1 : /^\s*\+/.test(raw) ? 1 : sign;
    setKept(typed);
    onChange(signedValue(typed, raw.replace(/[^\d.]/g, "")));
  };
  return (
    <div className={`flex items-stretch h-9 rounded-lg border border-slate-200 bg-white overflow-hidden focus-within:border-blue-500 ${className}`}>
      <div role="radiogroup" aria-label={`${label}: sign`} title={zero ? "0.00 needs no sign" : sign < 0 ? "Minus" : "Plus"} className={`flex shrink-0 border-r border-slate-200 ${zero ? "opacity-40" : ""}`}>
        {[[-1, "−", "minus"], [1, "+", "plus"]].map(([s, t, name]) => (
          <button key={s} type="button" role="radio" aria-checked={!zero && sign === s} aria-label={name} disabled={zero} onClick={() => flip(s)}
            className={`w-7 text-[14px] font-bold ${!zero && sign === s ? "bg-blue-600 text-white" : "bg-slate-50 text-slate-500 hover:bg-slate-100"}`}>{t}</button>
        ))}
      </div>
      <input value={text} onChange={(e) => type(e.target.value)} inputMode="decimal" autoComplete="off" aria-label={label}
        onKeyDown={(e) => { if (["-", "−", "+"].includes(e.key)) { e.preventDefault(); flip(e.key === "+" ? 1 : -1); } }}
        className="w-full min-w-0 px-2 text-[13px] tabular-nums bg-transparent outline-none" />
    </div>
  );
}
