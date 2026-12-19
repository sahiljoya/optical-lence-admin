// KT / Progressive "CYL values (comma between)" (manual 21.6): the numbers only, with one − / + switch
// for all of them. Typing − or + flips the switch. 0 has no sign.
export function SignedListInput({ text, sign, onText, onSign, label, placeholder }) {
  const zero = !String(text).split(",").some((v) => Number(v) > 0);
  const type = (raw) => {
    if (/[-−]/.test(raw)) onSign(-1);
    else if (raw.includes("+")) onSign(1);
    onText(raw.replace(/[^\d.,\s]/g, ""));
  };
  return (
    <div className="flex items-stretch h-9 rounded-lg border border-slate-200 bg-white overflow-hidden focus-within:border-blue-500">
      <div role="radiogroup" aria-label={`${label}: sign`} title={zero ? "0.00 needs no sign" : "One sign for all the values"} className={`flex shrink-0 border-r border-slate-200 ${zero ? "opacity-40" : ""}`}>
        {[[-1, "−", "minus"], [1, "+", "plus"]].map(([s, t, name]) => (
          <button key={s} type="button" role="radio" aria-checked={!zero && sign === s} aria-label={name} disabled={zero} onClick={() => onSign(s)}
            className={`w-7 text-[14px] font-bold ${!zero && sign === s ? "bg-blue-600 text-white" : "bg-slate-50 text-slate-500 hover:bg-slate-100"}`}>{t}</button>
        ))}
      </div>
      <input value={text} onChange={(e) => type(e.target.value)} autoComplete="off" aria-label={label} placeholder={placeholder}
        className="w-full min-w-0 px-2 text-[13px] tabular-nums bg-transparent outline-none" />
    </div>
  );
}
