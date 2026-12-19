import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { FileText } from "lucide-react";
import { runExport } from "@/lib/exporter";
import { notify } from "@/lib/notify";

// Print, Excel or PDF (manual 5.9), as in the simulator:
//   <title>
//   N rows. Choose how you want it.
//   [Print] [Excel] [PDF]
//   Print opens the print window straight away: …
//                                               [Close]
//
// Use <ExportButton> on a screen: it shows the button and opens this window.
//   <ExportButton title="Customers" sub="Jaipur · Credit" build={() => ({ head, rows })} />
// build() is called only when a choice is made, so it reads the rows the screen shows now
// (Print, PDF and Excel follow the filters on screen, release 1.13).

const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;

export function ExportChooser({ title, count, onPick, onClose }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const btn = "h-9 px-4 rounded-lg text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors";
  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[60] flex items-center justify-center p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="px-5 pt-5">
          <h3 className="font-bold text-[16px] text-slate-800">{title}</h3>
          <p className="text-[12.5px] text-slate-500 mt-0.5">{plural(Math.max(0, count), "row")}. Choose how you want it.</p>
        </div>
        <div className="px-5 py-4">
          <div className="flex flex-wrap gap-2.5">
            <button type="button" autoFocus onClick={() => onPick("print")} className={`${btn} bg-blue-600 text-white hover:bg-blue-700`}><FileText size={14} />Print</button>
            <button type="button" onClick={() => onPick("xlsx")} className={`${btn} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`}><FileText size={14} />Excel</button>
            <button type="button" onClick={() => onPick("pdf")} className={`${btn} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`}><FileText size={14} />PDF</button>
          </div>
          <p className="text-[12px] text-slate-500 mt-3 leading-relaxed">
            Print opens the print window straight away: choose the printer and press Print. Nothing is saved on the computer. Excel and PDF are for when a file is needed.
          </p>
        </div>
        <div className="px-5 py-3 border-t border-slate-100 flex justify-end">
          <button type="button" onClick={onClose} className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-[13px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">Close</button>
        </div>
      </div>
    </div>
  );
}

// build: () => ({ head: [...], rows: [[...], ...], sub?, landscape?, notes?, docDate?, copies?, paper? })
export function ExportButton({ title, build, label = "Print · PDF · Excel", className = "", disabled = false }) {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(0);
  const start = () => {
    try { setCount((build()?.rows || []).length); } catch { setCount(0); }
    setOpen(true);
  };
  const pick = (kind) => {
    setOpen(false);
    try {
      const { head, rows, ...o } = build() || {};
      const name = runExport(kind, title, head || [], rows || [], o);
      if (kind !== "print") notify.success("Downloaded " + name);
    } catch (e) {
      notify.error(e?.message || "Could not make the file");
    }
  };
  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={start}
        className={className || "h-8 px-3 rounded-lg bg-blue-600 text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5 hover:bg-blue-700 disabled:opacity-50 cursor-pointer"}
      >
        <FileText size={13} />{label}
      </button>
      {open && <ExportChooser title={title} count={count} onPick={pick} onClose={() => setOpen(false)} />}
    </>
  );
}

// For lists the screen loads in pages: the rows are fetched from the server first (all of this
// tab, search and filters), then the same Print / Excel / PDF window opens.
//   const exp = useExport();
//   <button onClick={() => exp.start("Customers · Credit", async () => ({ head, rows, sub }))} disabled={exp.busy}>…
//   {exp.dialog}
// load() returns null (after its own message) when there is nothing to export.
export function useExport() {
  const [job, setJob] = useState(null);
  const [busy, setBusy] = useState(false);
  const start = async (title, load) => {
    setBusy(true);
    try {
      const data = await load();
      if (data) setJob({ title, data });
    } catch (e) {
      notify.error(e?.message || "Could not load the rows");
    } finally {
      setBusy(false);
    }
  };
  const pick = (kind) => {
    const { title, data } = job;
    setJob(null);
    try {
      const { head, rows, ...o } = data;
      const name = runExport(kind, title, head || [], rows || [], o);
      if (kind !== "print") notify.success("Downloaded " + name);
    } catch (e) {
      notify.error(e?.message || "Could not make the file");
    }
  };
  const dialog = job ? <ExportChooser title={job.title} count={(job.data.rows || []).length} onPick={pick} onClose={() => setJob(null)} /> : null;
  return { start, busy, dialog };
}

// The same window from plain code (no hook): openExport("Price change history", head, rows, { sub }).
export function openExport(title, head, rows, o = {}) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  const close = () => { root.unmount(); host.remove(); };
  const pick = (kind) => {
    close();
    try {
      const name = runExport(kind, title, head || [], rows || [], o);
      if (kind !== "print") notify.success("Downloaded " + name);
    } catch (e) {
      notify.error(e?.message || "Could not make the file");
    }
  };
  root.render(<ExportChooser title={title} count={(rows || []).length} onPick={pick} onClose={close} />);
}
