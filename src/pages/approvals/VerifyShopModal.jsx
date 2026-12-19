import { usePriceLists } from "@/hooks/usePriceLists";
import { useState } from "react";
import { ShieldCheck, X, User, Building, Image as ImageIcon, FileText, Eye, XCircle, Loader2, Lock, AlertTriangle } from "lucide-react";
import { customerService } from "@/services/customerService";
import { notify } from "@/lib/notify";
import { businessLabel } from "@/lib/roles";
import { PRICE_GRADES } from "@/lib/terms";
import { AllowedGradesPicker } from "@/components/customers/AllowedGradesPicker";
import { CustomerPicker } from "@/components/customers/CustomerPicker";
import { getItem } from "@/services/storage";

// Manual 12.2: Customer Verification & Sign-Off. Step 1 (Accounts) chooses every term; nothing is
// filled in. Step 2 (owner) checks what Accounts chose and approves. An owner may also do step 1,
// which approves the shop at once (section 4 decision). KYC must be complete for either step.
const BUSINESSES = ["Arsh Optical", "Sunshine Optical"];
const STATUSES = ["Credit", "Short", "Cash", "Hold", "Review"];
const TERMS = [["1_month", "1 month"], ["1_week", "1 week"], ["credit_on_bills", "Credit on bills"], ["one_time", "One time"], ["adjustment", "Adjustment"], ["cash", "Cash"]];
const GST = [0.5, 1, 1.5, 2, 2.5, 3, 5, 12, 18];
const SWITCHES = [["prices", "Show prices"], ["availability", "Show availability"], ["cart", "Add to cart"], ["order", "Place order"]];
const DIRECT_SW = { prices: true, availability: true, cart: true, order: true };
const RETAILER_SW = { prices: false, availability: true, cart: true, order: false }; // client, 25 Nov
const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString("en-IN")}`;
const termLabel = (v) => (TERMS.find(([k]) => k === v) || [, v || "—"])[1];

const Field = ({ label, required, children, hint }) => (
  <label className="block">
    <span className="block text-xs sm:text-[13px] font-semibold text-slate-700 mb-1">{label}{required && <span className="text-rose-500"> *</span>}</span>
    {children}
    {hint && <span className="block text-[11px] text-slate-500 mt-1">{hint}</span>}
  </label>
);
const selCls = (bad) => `w-full h-9 sm:h-10 px-3 border rounded-xl text-xs sm:text-sm bg-white focus:outline-none focus:border-blue-500 ${bad ? "border-rose-400 ring-2 ring-rose-500/15" : "border-slate-200"}`;

export function VerifyShopModal({ item, onClose, onDecline, onDone }) {
  const me = getItem("admin_user");
  const isOwner = me?.role?.name === "admin" || me?.role === "admin";
  const myEntity = me?.entity && me.entity !== "Shared" ? me.entity : null;
  const shop = item.shop;
  const accountsStep = item.step === "accounts";
  const missing = item.kyc_missing || [];
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(null);
  const [aadhaar, setAadhaar] = useState(null);
  const [dist, setDist] = useState(null); // distributor of a retailer
  const [tried, setTried] = useState(false);
  const [f, setF] = useState({
    entity: myEntity || "", customer_type: "", distributor_id: "", pricing_tier: "", account_status: "", payment_term: "",
    credit_limit: "", gst_rate: "", switches: { ...DIRECT_SW }, allowed_stock_grades: [], note: "",
  });
  // The chosen business's main price lists (manual 20).
  const gradeOpts = usePriceLists(f.entity);
  const set = (k, v) => {
    if (k === "entity" && dist && dist.entity !== v) setDist(null); // a distributor of the other business
    setF((p) => ({ ...p, [k]: v }));
  };


  const retailer = f.customer_type === "retailer";
  const cash = f.account_status === "Cash";
  const pickType = (v) => {
    if (v !== "retailer") setDist(null);
    setF((p) => ({ ...p, customer_type: v, switches: v === "retailer" ? { ...RETAILER_SW } : { ...DIRECT_SW } }));
  };

  const required = ["entity", "customer_type", "pricing_tier", "account_status", ...(cash ? [] : ["payment_term"]), ...(retailer || cash ? [] : ["credit_limit"]), "gst_rate"];
  const empty = required.filter((k) => f[k] === "" || f[k] === null || f[k] === undefined);
  const bad = (k) => tried && empty.includes(k);

  const signOff = async () => {
    if (missing.length) {
      // Refused on the server, which also reminds the shop in its app (manual 12.2).
      setBusy(true);
      try { await customerService.approveAccounts({ customerId: item.id }); }
      catch (err) { notify.error(err.message || "KYC incomplete."); }
      finally { setBusy(false); }
      return;
    }
    setTried(true);
    if (empty.length) { notify.warning("Fill the highlighted fields: nothing is preset."); return; }
    if (retailer && !dist) { notify.warning("Choose the distributor for this retailer."); return; }
    setBusy(true);
    try {
      const body = {
        customerId: item.id,
        entity: f.entity,
        customer_type: retailer ? "retailer" : "direct",
        ...(retailer ? { distributor_id: dist._id } : {}),
        pricing_tier: f.pricing_tier,
        account_status: f.account_status,
        payment_term: cash ? "cash" : f.payment_term,
        credit_limit: retailer || cash ? 0 : Number(f.credit_limit) || 0,
        gst_rate: Number(f.gst_rate),
        switches: f.switches,
        allowed_stock_grades: f.allowed_stock_grades,
        note: f.note,
      };
      const res = await customerService.approveAccounts(body);
      notify.success(res?.message || (isOwner ? "Approved: the account is live." : "Signed off and sent to an owner."));
      onDone();
    } catch (err) {
      notify.error(err.message || "Could not sign off.");
    } finally {
      setBusy(false);
    }
  };

  const approve = async () => {
    setBusy(true);
    try {
      const res = await customerService.approveOwner(item.id);
      notify.success(res?.message || "Approved: the account is live.");
      onDone();
    } catch (err) {
      notify.error(err.message || "Could not approve.");
    } finally {
      setBusy(false);
    }
  };

  const showAadhaar = async () => {
    try { const r = await customerService.revealAadhaar(item.id); setAadhaar(r.data?.adhar_number || "—"); }
    catch (err) { notify.error(err.message || "Could not load the number."); }
  };

  const st = item.setup;
  const blocked = !!item.block;
  const docs = [
    ["GST certificate", shop.gst_image, true], ["PAN card", shop.pan_image, true], ["Aadhaar card", shop.adhar_image, true],
    ["Visiting card", shop.visiting_card, false], ["Shop / owner photo", shop.profilePic, true],
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl flex flex-col overflow-hidden max-h-[92vh] border border-slate-100">
        <div className="flex items-start justify-between px-4 sm:px-6 py-3 sm:py-4 border-b border-slate-100 bg-slate-50/80 gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <ShieldCheck className="text-blue-600 shrink-0 mt-0.5" size={22} />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-lg font-bold text-slate-900">Customer Verification &amp; Sign-Off</h2>
              <p className="text-[11px] sm:text-xs text-slate-500">{accountsStep ? "Check the documents and choose the terms. An owner approves next." : "Check what Accounts chose, then approve to make the account live."}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded-lg" title="Close"><X size={18} /></button>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 sm:space-y-5">
          <div className="p-3 bg-indigo-50/80 border border-indigo-100 rounded-xl flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0"><User size={17} /></div>
            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-bold tracking-wider text-indigo-700">{item.by ? "ONBOARDED BY (SALESPERSON / STAFF)" : "SELF-REGISTERED"}</div>
              <div className="font-semibold text-slate-900 text-[13px]">{item.by_label}</div>
              {shop.salesperson && <div className="text-[11px] text-indigo-700">Salesperson: {shop.salesperson.name}{shop.salesperson.phone ? ` · ${shop.salesperson.phone}` : ""}</div>}
            </div>
          </div>

          <div className="p-3.5 sm:p-4 bg-slate-50/80 border border-slate-200/80 rounded-xl">
            <h3 className="text-[11px] font-bold text-slate-800 uppercase tracking-wider mb-3 flex items-center gap-1.5"><Building size={14} className="text-blue-600" /> Customer information</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-[12px] sm:text-[13px]">
              {[
                ["Company / Shop", shop.company_name || "—"], ["Contact person", shop.name], ["Phone (login)", shop.phone],
                ["Email", shop.email || "Not given"], ["GST number", shop.gst_no || <span className="text-rose-600">Not given</span>], ["PAN number", shop.pan_number || <span className="text-rose-600">Not given</span>],
                ["Aadhaar", <>{aadhaar || shop.adhar_number || "—"}{shop.adhar_number && !aadhaar && (isOwner || me?.role?.name === "accounts") && <button type="button" onClick={showAadhaar} className="ml-2 text-[11px] font-semibold text-blue-600 hover:underline">Show</button>}</>],
                ["City / State", [shop.city, shop.state].filter(Boolean).join(", ") || "—"], ["Premises", shop.premises ? (shop.premises === "own" ? "Owned" : "Rented") : "—"],
              ].map(([l, v]) => (
                <div key={l}><span className="block text-[10px] uppercase font-medium text-slate-500">{l}</span><span className="font-semibold text-slate-800 break-words">{v}</span></div>
              ))}
              <div className="sm:col-span-2 md:col-span-3 pt-2 border-t border-slate-200/60">
                <span className="block text-[10px] uppercase font-medium text-slate-500">Full address</span>
                <span className="font-medium text-slate-700">{shop.address || "Address not given"}{shop.pincode ? ` (${shop.pincode})` : ""}</span>
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-[11px] font-bold text-slate-800 uppercase tracking-wider mb-2 flex items-center gap-1.5"><ImageIcon size={14} className="text-emerald-600" /> KYC documents &amp; images</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2 sm:gap-3">
              {docs.map(([label, img, req]) => (
                <div key={label} className="border border-slate-200 rounded-xl p-2 bg-slate-50 flex flex-col items-center text-center min-h-[110px]">
                  <span className="text-[11px] font-semibold text-slate-700 mb-1">{label}{req && <span className="text-rose-500"> *</span>}</span>
                  {img ? (
                    <button type="button" onClick={() => setPreview({ url: img, title: label })} className="relative group w-full h-16 rounded-lg overflow-hidden border border-slate-200 bg-white">
                      <img src={img} alt={label} className="w-full h-full object-cover" />
                      <span className="absolute inset-0 bg-slate-900/60 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white gap-1 text-[11px] font-bold"><Eye size={13} /> View</span>
                    </button>
                  ) : (
                    <div className={`w-full h-16 rounded-lg border border-dashed flex flex-col items-center justify-center bg-white ${req ? "border-rose-200 text-rose-400" : "border-slate-200 text-slate-400"}`}>
                      <FileText size={16} className="mb-0.5 opacity-50" /><span className="text-[10px]">Not uploaded</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
            {missing.length > 0 && (
              <div className="mt-2.5 p-3 rounded-xl bg-rose-50 border border-rose-200 text-[12px] text-rose-800 flex gap-2">
                <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                <span><b>Approval blocked:</b> {missing.join(", ")} missing. Press Sign-Off to send the shop a reminder in its app, or ask the shop to upload them.</span>
              </div>
            )}
          </div>

          {accountsStep ? (
            <div className="space-y-3.5 pt-3 border-t border-slate-100">
              <h3 className="text-[11px] font-bold text-slate-900 uppercase tracking-wider">Assign price grade &amp; terms</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                <Field label="Business" required>
                  <select className={selCls(bad("entity"))} value={f.entity} onChange={(e) => set("entity", e.target.value)}>
                    <option value="">Choose…</option>
                    {BUSINESSES.filter((b) => !myEntity || b === myEntity).map((b) => <option key={b} value={b}>{businessLabel(b)}</option>)}
                  </select>
                </Field>
                <Field label="Customer type" required>
                  <select className={selCls(bad("customer_type"))} value={f.customer_type} onChange={(e) => pickType(e.target.value)}>
                    <option value="">Choose…</option>
                    <option value="direct">Direct customer</option>
                    <option value="retailer">Retailer under a distributor</option>
                  </select>
                </Field>
                <Field label="Price grade" required>
                  <select className={selCls(bad("pricing_tier"))} value={f.pricing_tier} onChange={(e) => set("pricing_tier", e.target.value)}>
                    <option value="">Choose…</option>
                    {gradeOpts.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
                  </select>
                </Field>
                <Field label="Initial account status" required>
                  <select className={selCls(bad("account_status"))} value={f.account_status} onChange={(e) => set("account_status", e.target.value)}>
                    <option value="">Choose…</option>
                    {STATUSES.map((x) => <option key={x} value={x}>{x}</option>)}
                  </select>
                </Field>
                <Field label="Payment term" required={!cash} hint={cash ? "Cash accounts pay before each order." : null}>
                  <select className={selCls(bad("payment_term"))} value={cash ? "cash" : f.payment_term} disabled={cash} onChange={(e) => set("payment_term", e.target.value)}>
                    <option value="">Choose…</option>
                    {TERMS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  </select>
                </Field>
                <Field label="Credit limit (₹)" required={!retailer && !cash} hint={retailer ? "Vishal bills the distributor: no limit of its own." : cash ? "No credit on Cash accounts." : null}>
                  <input type="number" min="0" inputMode="numeric" className={selCls(bad("credit_limit"))} value={retailer || cash ? 0 : f.credit_limit} disabled={retailer || cash} onChange={(e) => set("credit_limit", e.target.value)} placeholder="e.g. 50000" />
                </Field>
                <Field label="GST rate %" required>
                  <select className={selCls(bad("gst_rate"))} value={f.gst_rate} onChange={(e) => set("gst_rate", e.target.value)}>
                    <option value="">Choose…</option>
                    {GST.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                </Field>
              </div>
              {retailer && (
                <Field label="Distributor" required hint={f.entity ? `Approved distributors of ${businessLabel(f.entity)}.` : "Choose the business first."}>
                  <CustomerPicker
                    value={dist}
                    onChange={setDist}
                    params={{ kind: "dist", entity: f.entity || undefined }}
                    disabled={!f.entity}
                    error={tried && !dist ? "Choose the distributor." : null}
                    placeholder="Search distributor"
                  />
                </Field>
              )}
              <div>
                <span className="block text-xs sm:text-[13px] font-semibold text-slate-700 mb-1.5">Account switches</span>
                <div className="flex flex-wrap gap-x-5 gap-y-2">
                  {SWITCHES.map(([k, l]) => (
                    <label key={k} className="inline-flex items-center gap-2 text-[13px] text-slate-700">
                      <input type="checkbox" checked={!!f.switches[k]} onChange={(e) => set("switches", { ...f.switches, [k]: e.target.checked })} className="w-4 h-4" /> {l}
                    </label>
                  ))}
                </div>
                <span className="block text-[11px] text-slate-500 mt-1">A retailer under a distributor starts with prices off and place order off.</span>
              </div>
              <Field label="Stock grades the shop may order">
                <AllowedGradesPicker value={f.allowed_stock_grades} onChange={(list) => set("allowed_stock_grades", list)} />
              </Field>
              <Field label={isOwner ? "Note" : "Note for the owner"}>
                <input className={selCls(false)} value={f.note} onChange={(e) => set("note", e.target.value)} placeholder="e.g. GST verified on the portal" maxLength={300} />
              </Field>
            </div>
          ) : (
            <div className="p-3.5 sm:p-4 bg-emerald-50/60 border border-emerald-100 rounded-xl space-y-2.5">
              <h3 className="text-[11px] font-bold text-emerald-900 uppercase tracking-wider">Accounts sign-off</h3>
              {item.accounts_step && <div className="text-[12px] text-emerald-900">{item.accounts_step.by_name} · {new Date(item.accounts_step.at).toLocaleString("en-IN")}{item.accounts_step.note ? `: ${item.accounts_step.note}` : ""}</div>}
              {st && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[12px] sm:text-[13px]">
                  {[
                    ["Business", st.business], ["Customer type", st.distributor ? `Retailer under ${st.distributor.name}` : "Direct"], ["Price grade", st.grade], ["Status", st.account_status],
                    ["Credit limit", inr(st.credit_limit)], ["Payment term", termLabel(st.payment_term)], ["GST", st.gst_rate !== null ? `${st.gst_rate}%` : "—"],
                    ["Switches", SWITCHES.filter(([k]) => st.switches?.[k] !== false).map(([, l]) => l.replace(/^(Show|Add to|Place) /, "")).join(", ") || "all off"],
                  ].map(([l, v]) => <div key={l}><span className="block text-[10px] uppercase font-medium text-emerald-800/70">{l}</span><b className="text-slate-900">{v}</b></div>)}
                </div>
              )}
            </div>
          )}

          {blocked && (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[12px] text-slate-600 flex items-center gap-2"><Lock size={14} /> {item.block}</div>
          )}
        </div>

        <div className="px-4 sm:px-6 py-3 sm:py-4 border-t border-slate-100 bg-slate-50/80 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5">
          <button type="button" disabled={blocked} onClick={onDecline} className="px-4 py-2 text-xs sm:text-[13px] font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl flex items-center justify-center gap-1.5 disabled:opacity-50">
            <XCircle size={15} /> Reject Application
          </button>
          <div className="flex flex-col-reverse sm:flex-row gap-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-xs sm:text-[13px] font-semibold text-slate-600 hover:bg-slate-200 rounded-xl">Cancel</button>
            <button
              type="button"
              disabled={busy || blocked || (!accountsStep && missing.length > 0)}
              onClick={accountsStep ? signOff : approve}
              className="vw-btn-primary h-9 sm:h-10 px-5 text-xs sm:text-[13px] font-semibold flex items-center justify-center gap-2 rounded-xl shadow-xs disabled:opacity-60"
            >
              {busy ? <Loader2 size={15} className="animate-spin" /> : <ShieldCheck size={15} />}
              {accountsStep ? (isOwner ? "Check & Approve (owner)" : "Sign-Off & Send to Owner") : "Approve & Activate"}
            </button>
          </div>
        </div>
      </div>

      {preview && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-3 sm:p-4" onClick={() => setPreview(null)}>
          <div className="relative max-w-3xl w-full max-h-[90vh] bg-white rounded-2xl overflow-hidden p-2 sm:p-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-3 py-2 border-b border-slate-100">
              <span className="font-bold text-sm text-slate-800">{preview.title}</span>
              <button onClick={() => setPreview(null)} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"><X size={18} /></button>
            </div>
            <div className="p-2 flex items-center justify-center max-h-[75vh] overflow-auto">
              <img src={preview.url} alt={preview.title} className="max-w-full max-h-[70vh] object-contain rounded-xl" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
