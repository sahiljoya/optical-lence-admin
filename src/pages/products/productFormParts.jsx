import { useState } from "react";
import { FileText, Loader2 } from "lucide-react";
import { SearchSelect } from "@/components/common/SearchSelect";
import { productApi } from "@/services/productApi";
import { notify } from "@/lib/notify";

// Fields shared by New product and Edit product details (manual 21.2 / 21.5).
export const inCls = "w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-[13px] focus:outline-none focus:border-blue-500 disabled:bg-slate-50 disabled:text-slate-500";
export const btnCls = "h-9 px-4 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 inline-flex items-center gap-1.5";
export const priCls = "vw-btn-primary h-9 px-4 rounded-lg text-[13px] font-semibold disabled:opacity-50 inline-flex items-center gap-1.5";
export const grid4 = "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3";
export const UNITS = [["pair", "Pairs"], ["piece", "Pieces"]];
export const GST = [0, 5, 12, 18];
// Decision Q21.1 A: the product's GST is data only until the client and the CA confirm.
export const GST_HINT = "Kept as information. The bill uses the customer's GST rate.";

export const signed = (v) => `${Number(v) > 0 ? "+" : Number(v) < 0 ? "−" : ""}${Math.abs(Number(v) || 0).toFixed(2)}`;
export const toOptions = (list) => (list || []).map((o) => (Array.isArray(o) ? { value: o[0], label: o[1] } : { value: o, label: String(o) }));
export const people = (list) => (list || []).map((p) => ({ value: String(p._id), label: p.name }));

export function Field({ label, req, hint, children, className = "" }) {
  return (
    <div className={`block min-w-0 ${className}`}>
      <span className="block text-[12px] font-semibold text-slate-600 mb-1">{label}{req && <i className="text-rose-600 not-italic"> *</i>}</span>
      {children}
      {hint && <span className="block text-[11px] text-slate-500 mt-1">{hint}</span>}
    </div>
  );
}

export function TextField({ label, req, hint, className, ...rest }) {
  return <Field label={label} req={req} hint={hint} className={className}><input className={inCls} aria-label={label} {...rest} /></Field>;
}

export function NumberField(props) {
  return <TextField type="number" min="0" step="any" onWheel={(e) => e.target.blur()} {...props} />;
}

export function SelectField({ label, req, hint, options, className, ...rest }) {
  return <Field label={label} req={req} hint={hint} className={className}><SearchSelect inputClassName={inCls} ariaLabel={label} placeholder="Choose…" options={options} {...rest} /></Field>;
}

// Envelope design: the PDF is uploaded when it is chosen; the form keeps its name and link.
export function EnvelopeField({ value, onChange, req }) {
  const [busy, setBusy] = useState(false);
  const choose = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) {
      return;
    }
    if (file.type !== "application/pdf") {
      notify.error("Envelope design: choose a PDF file.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      notify.error("The PDF must be smaller than 10 MB.");
      return;
    }
    setBusy(true);
    try {
      const r = await productApi.uploadImage(file);
      const url = r.data?.imageUrl || r.imageUrl;
      if (!url) {
        throw new Error("The PDF was not uploaded. Please try again.");
      }
      onChange({ name: file.name, url });
    } catch (err) {
      notify.error(err.message || "The PDF was not uploaded.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Field label="Envelope design (PDF)" req={req}>
      <label className={`${inCls} flex items-center gap-2 cursor-pointer`}>
        {busy ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} className="text-slate-400 shrink-0" />}
        <span className="truncate">{busy ? "Uploading…" : value?.name || "Choose a PDF"}</span>
        <input type="file" accept="application/pdf" className="hidden" onChange={choose} disabled={busy} />
      </label>
      {value?.url && <a href={value.url} target="_blank" rel="noreferrer" className="text-[11px] text-blue-600 hover:underline">Open the PDF</a>}
    </Field>
  );
}
