import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

// One box for a long list (manual 5.3, release 1.24), as in the simulator:
// click it, or type one or two letters, and the matches open just below with the typed letters
// highlighted ("29 matches · ↓ ↑ to move · Enter to choose"). Any part of the name works; names that
// start with the letters come first. ↓ ↑ move, Enter chooses, Esc puts back what was there, Tab
// chooses the highlighted match. Click a name to choose it with the mouse.
//
//   <SearchSelect value={partyId} onChange={setPartyId}
//     options={[{ value: "", label: "All parties" }, { value: "c1", label: "Citizen Optical · Udaipur", group: "Jaipur" }]} />
//
// options: { value, label, group?, disabled? }. An option with value "" is the "nothing chosen" one;
// its label becomes the placeholder ("All parties · type to search").

const MAX = 120;

const highlight = (text, q) => {
  if (!q) return text;
  const i = text.toLowerCase().indexOf(q);
  if (i < 0) return text;
  return (
    <>
      {text.slice(0, i)}
      <mark className="bg-amber-200 text-inherit rounded-sm px-0">{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  );
};

export function SearchSelect({
  value,
  onChange,
  options = [],
  placeholder,
  disabled = false,
  className = "",
  inputClassName = "",
  ariaLabel,
  id,
  autoFocus = false,
}) {
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState(false);
  const [text, setText] = useState("");
  const [act, setAct] = useState(-1);
  const [pos, setPos] = useState(null);

  const current = options.find((o) => String(o.value) === String(value ?? ""));
  const currentText = current && current.value !== "" ? current.label : "";
  const blank = options.find((o) => o.value === "");
  const ph = placeholder ?? ((blank && !/^(—|-)/.test(blank.label) ? blank.label + " · " : "") + "type to search");

  // Show the chosen name while the box is not being typed in.
  useEffect(() => { if (!typed) setText(currentText); }, [currentText, typed]);

  const q = typed ? text.trim().toLowerCase() : "";
  const list = useMemo(() => {
    const words = q.split(/\s+/).filter(Boolean);
    const O = options.filter((o) => !(o.value === "" && words.length));
    if (!words.length) return O;
    return O
      .filter((o) => { const t = String(o.label).toLowerCase(); return words.every((w) => t.includes(w)); })
      .sort((a, b) => (String(b.label).toLowerCase().startsWith(q) ? 1 : 0) - (String(a.label).toLowerCase().startsWith(q) ? 1 : 0));
  }, [options, q]);

  const place = () => {
    const r = inputRef.current?.getBoundingClientRect();
    if (!r) return;
    const below = window.innerHeight - r.bottom - 12, up = below < 180 && r.top > below;
    const width = Math.max(r.width, 280);
    setPos({
      left: Math.max(6, Math.min(r.left, window.innerWidth - width - 6)),
      width,
      maxHeight: Math.max(140, Math.min(320, up ? r.top - 12 : below)),
      top: up ? undefined : r.bottom + 3,
      bottom: up ? window.innerHeight - r.top + 3 : undefined,
    });
  };

  const openList = (isTyped) => {
    place();
    setOpen(true);
    setAct(isTyped ? -2 : -3); // resolved below once the list is known
  };

  // Pick the highlighted row once the list changes: typed → first match; opened → the chosen one.
  useEffect(() => {
    if (!open) return;
    if (act === -2) setAct(list.findIndex((o) => !o.disabled));
    else if (act === -3) setAct(list.findIndex((o) => String(o.value) === String(value ?? "")));
  }, [open, act, list, value]);

  const close = (restore = true) => {
    setOpen(false);
    setTyped(false);
    if (restore) setText(currentText);
  };

  const pick = (k) => {
    const o = list[k];
    if (!o || o.disabled) return;
    setOpen(false);
    setTyped(false);
    setText(o.value === "" ? "" : o.label);
    if (String(o.value) !== String(value ?? "")) onChange?.(o.value, o);
  };

  // Close when the page scrolls (the list is fixed to the screen) or the window is resized.
  useEffect(() => {
    if (!open) return;
    const onScroll = (e) => { if (listRef.current && listRef.current.contains(e.target)) return; close(); };
    const onResize = () => close();
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => { window.removeEventListener("scroll", onScroll, true); window.removeEventListener("resize", onResize); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, currentText]);

  // Keep the highlighted row in view.
  useEffect(() => {
    if (!open || !listRef.current) return;
    listRef.current.querySelector('[data-on="1"]')?.scrollIntoView({ block: "nearest" });
  }, [act, open]);

  const onKeyDown = (e) => {
    const k = e.key;
    if (k === "ArrowDown" || k === "ArrowUp") {
      e.preventDefault();
      e.stopPropagation();
      if (!open) return openList(false);
      if (!list.length) return;
      const d = k === "ArrowDown" ? 1 : -1;
      let n = act;
      for (let s = 0; s < list.length; s++) { n = (n + d + list.length) % list.length; if (!list[n].disabled) break; }
      setAct(n);
      return;
    }
    if (k === "Enter") {
      if (open && act >= 0) { e.preventDefault(); e.stopPropagation(); pick(act); }
      return;
    }
    if (k === "Escape") {
      if (open) { e.preventDefault(); e.stopPropagation(); close(); }
      return;
    }
    if (k === "Tab" && open) {
      if (typed && act >= 0 && text.trim()) pick(act); else close();
    }
  };

  const listbox = open && pos ? createPortal(
    <ul
      ref={listRef}
      role="listbox"
      className="fixed z-[10050] bg-white text-slate-800 border border-slate-200 rounded-[10px] shadow-xl overflow-auto m-0 p-1 list-none text-[14px]"
      style={{ left: pos.left, width: pos.width, maxHeight: pos.maxHeight, top: pos.top, bottom: pos.bottom }}
      onMouseDown={(e) => {
        e.preventDefault();
        const li = e.target.closest("li[data-k]");
        if (li) pick(Number(li.dataset.k));
      }}
    >
      {typed && q && (
        <li aria-hidden="true" className="px-2.5 pt-1 pb-1.5 text-[11.5px] text-slate-500">
          {list.length} {list.length === 1 ? "match" : "matches"} · ↓ ↑ to move · Enter to choose
        </li>
      )}
      {list.length ? (
        list.slice(0, MAX).map((o, k) => (
          <li
            key={`${o.value}-${k}`}
            role="option"
            aria-selected={k === act}
            data-k={k}
            data-on={k === act ? "1" : "0"}
            className={`px-2.5 py-[7px] rounded-[7px] leading-snug ${o.disabled ? "opacity-45 cursor-not-allowed" : "cursor-pointer"} ${k === act ? "bg-blue-50" : "hover:bg-slate-50"}`}
          >
            {highlight(String(o.label), q)}
            {o.group ? <small className="block text-[11.5px] text-slate-500">{o.group}</small> : null}
          </li>
        ))
      ) : (
        <li className="px-2.5 py-[7px] text-slate-500 cursor-default">No match</li>
      )}
    </ul>,
    document.body
  ) : null;

  return (
    <span className={`relative block w-full ${className}`}>
      <input
        ref={inputRef}
        id={id}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-label={ariaLabel || ph}
        autoComplete="off"
        spellCheck={false}
        autoFocus={autoFocus}
        disabled={disabled}
        value={text}
        placeholder={ph}
        className={inputClassName || "h-9 w-full px-3 rounded-lg border border-slate-200 bg-white text-[13px] focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 disabled:bg-slate-50"}
        onFocus={(e) => { setTyped(false); e.target.select(); }}
        onMouseDown={() => { if (!open) setTimeout(() => openList(false), 0); }}
        onChange={(e) => {
          let v = e.target.value;
          // The first key replaces the chosen name (it was selected), as in the simulator.
          if (!typed) {
            const ne = e.nativeEvent || {};
            const it = ne.inputType || "";
            if (it.startsWith("insert") && ne.data && it !== "insertFromPaste") v = ne.data;
            else if (it.startsWith("delete")) v = "";
          }
          setText(v);
          setTyped(true);
          openList(true);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => setTimeout(() => { if (document.activeElement !== inputRef.current) close(); }, 120)}
      />
      {listbox}
    </span>
  );
}
