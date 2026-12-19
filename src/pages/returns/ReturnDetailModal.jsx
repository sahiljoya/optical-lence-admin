import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { FileText, XCircle, Loader2, Download } from "lucide-react";
import { returnService } from "@/services/returnService";
import { downloadFileAuth } from "@/config/apiClient";
import { notify } from "@/lib/notify";
import { businessLabel } from "@/lib/roles";
import { powerText } from "./ReturnOrderPicker";

// Returns › view: everything about one return, read fresh from the server: the shop, the order it
// came from (with its bill), each lens with its condition and shelf, every step with who and when,
// how the credit note is made up, its ledger entry, and the activity log of this return.
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const when = (v) => {
  if (!v) return "";
  const d = new Date(typeof v === "number" ? v : v);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}, ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};
const inr = (n) => `₹${(Math.round((Number(n) || 0) * 100) / 100).toLocaleString("en-IN")}`;
const STATUS = {
  PENDING_OWNER_APPROVAL: ["Pending owner call", "bg-amber-50 text-amber-800 border-amber-200"],
  APPROVED: ["Pending inspection", "bg-blue-50 text-blue-700 border-blue-200"],
  INSPECTED: ["Ready for credit note", "bg-purple-50 text-purple-700 border-purple-200"],
  COMPLETED: ["Credited & closed", "bg-emerald-50 text-emerald-700 border-emerald-200"],
  REJECTED: ["Rejected", "bg-rose-50 text-rose-700 border-rose-200"],
};
const ACTION = {
  RETURN_INITIATED: "Return logged",
  RETURN_APPROVED: "Approved by owner",
  RETURN_REJECTED: "Rejected by owner",
  RETURN_INSPECTED: "Inspected",
  CREDIT_NOTE_ISSUED: "Credit note issued",
  CREDIT_NOTE_REVERSED: "Credit note reversed",
};
const CONDITION = { GOOD: "Good", DAMAGED: "Damaged", SCRAP: "Scrap", PENDING_INSPECTION: "Not inspected yet" };

const Section = ({ title, children }) => (
  <div>
    <div className="font-bold text-slate-700 text-[11px] mb-1.5 uppercase tracking-wider">{title}</div>
    {children}
  </div>
);
const Row = ({ k, v, strong }) => (
  <div className="flex justify-between gap-3 py-0.5">
    <span className="text-slate-500">{k}</span>
    <span className={`text-right ${strong ? "font-bold text-slate-900" : "text-slate-800"}`}>{v}</span>
  </div>
);

function Step({ n, done, tone, title, children }) {
  const cls = done ? tone : "bg-slate-100 text-slate-400";
  return (
    <div className="flex items-start gap-2.5">
      <div className={`w-5 h-5 rounded-full flex items-center justify-center font-bold text-[10px] mt-0.5 shrink-0 ${cls}`}>{n}</div>
      <div className="min-w-0 flex-1">
        <div className="font-bold text-slate-800">{title}</div>
        <div className="text-slate-500 text-[11px] space-y-0.5">{children}</div>
      </div>
    </div>
  );
}

export function ReturnDetailModal({ returnId, seesMoney, onClose }) {
  const [r, setR] = useState(null);
  const [err, setErr] = useState("");
  const [pdfBusy, setPdfBusy] = useState(false);

  useEffect(() => {
    setR(null); setErr("");
    returnService.getReturnDetail(returnId).then((res) => setR(res.data || null)).catch((e) => setErr(e.message || "Could not load the return."));
  }, [returnId]);

  const downloadPdf = async () => {
    setPdfBusy(true);
    try {
      await downloadFileAuth(r.credit_note_pdf, `CreditNote-${r.credit_note.credit_note_number}.pdf`);
    } catch (e) {
      notify.error(e.message || "The PDF could not be downloaded.");
    } finally {
      setPdfBusy(false);
    }
  };

  const shop = r?.customer_id || {};
  const order = r?.order_id && typeof r.order_id === "object" ? r.order_id : null;
  const cn = r?.credit_note || {};
  const st = STATUS[r?.status] || [r?.status, "bg-slate-50 text-slate-600 border-slate-200"];
  const totalPcs = (r?.items || []).reduce((s, i) => s + (i.quantity || 0), 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-3 sm:p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[92vh]">
        <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-slate-50 gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="text-slate-600 shrink-0" size={18} />
            <h2 className="font-bold text-[15px] text-slate-800 truncate">Return {r?.return_number || ""}</h2>
            {r && <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${st[1]}`}>{st[0]}</span>}
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700"><XCircle size={18} /></button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto text-[12px] sm:text-[13px]">
          {err && <div className="text-rose-600">{err}</div>}
          {!r && !err && <div className="text-slate-400 py-6 text-center"><Loader2 className="inline animate-spin mr-2" size={16} />Loading…</div>}
          {r && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
                  <Section title="Shop">
                    <Link to={`/customer/${shop._id}`} className="font-bold text-blue-600 hover:underline">{shop.company_name || shop.name}</Link>
                    <div className="text-slate-500 text-[12px]">{shop.name}{shop.phone ? ` · ${shop.phone}` : ""}</div>
                    <div className="text-slate-500 text-[12px]">{[shop.city, shop.state].filter(Boolean).join(", ")}{shop.customer_code ? ` · ${shop.customer_code}` : ""} · {businessLabel(r.entity)}</div>
                    {seesMoney && <div className="text-[12px] mt-1">Outstanding now: <b>{inr(shop.used_balance)}</b></div>}
                  </Section>
                </div>
                <div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
                  <Section title="Order">
                    {order ? (
                      <>
                        <Link to={`/orders/${order._id}`} className="font-bold font-mono text-blue-600 hover:underline">{order.order_number}</Link>
                        <span className="text-slate-500"> · {order.status}</span>
                        <div className="text-slate-500 text-[12px]">Placed {when(order.createdAt)}{order.tracking_number ? ` · ${order.delivery_partner} ${order.tracking_number}` : ""}</div>
                        {seesMoney && (
                          <div className="mt-1 text-[12px]">
                            <Row k="Lenses" v={inr(order.subtotal)} />
                            <Row k={`GST ${order.gst_rate}%`} v={inr(order.gst_amount)} />
                            {order.cartage_charge > 0 && <Row k="Cartage" v={inr(order.cartage_charge)} />}
                            {order.urgent_surcharge > 0 && <Row k="Urgent" v={inr(order.urgent_surcharge)} />}
                            <Row k="Bill total" v={inr(order.total_amount)} strong />
                          </div>
                        )}
                      </>
                    ) : <div className="text-slate-500">{r.order_number || "Not linked to an order (logged before 26 Nov 2026)"}</div>}
                  </Section>
                </div>
              </div>

              <Section title={`Returned lenses · ${totalPcs} pcs`}>
                <div className="border border-slate-200 rounded-lg overflow-hidden divide-y divide-slate-100">
                  {r.items.map((it, idx) => (
                    <div key={idx} className="p-2.5 flex justify-between gap-3 text-[12px]">
                      <div className="min-w-0">
                        <div className="font-bold text-slate-800">{it.product_label || it.product_name || "Lens"}{it.product_id?.product_code ? <span className="font-normal text-slate-500"> · {it.product_id.product_code}</span> : null}</div>
                        <div className="font-mono text-slate-500 text-[11px]">{powerText(it)} · {it.quantity} pcs</div>
                        <div className="text-[11px] text-slate-500">
                          Condition: <b className={it.condition === "GOOD" ? "text-emerald-700" : it.condition === "PENDING_INSPECTION" ? "text-slate-500" : "text-rose-700"}>{CONDITION[it.condition] || it.condition}</b>
                          {it.restocked ? ` · back on the shelf${it.restocked_location_id?.location_code ? ` (${it.restocked_location_id.location_code})` : ""}${it.restocked_at ? `, ${when(it.restocked_at)}` : ""}` : it.condition && it.condition !== "PENDING_INSPECTION" ? " · not put back in stock" : ""}
                        </div>
                      </div>
                      {seesMoney && (
                        <div className="text-right shrink-0 text-[11px]">
                          <div className="text-slate-600">Billed {inr(it.original_unit_price)}/pc</div>
                          {cn.credit_note_number && <div className="font-bold text-purple-700">Credited {inr(it.credited_unit_price)}/pc</div>}
                          <div className="text-slate-500">= {inr((cn.credit_note_number ? it.credited_unit_price : it.original_unit_price) * it.quantity)}</div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </Section>

              <Section title="Reason">
                <div className="text-slate-800"><b>{r.return_reason}</b>{r.reason_details ? <span className="text-slate-600"> · “{r.reason_details}”</span> : null}</div>
              </Section>

              <Section title="Steps">
                <div className="space-y-3">
                  <Step n={1} done tone="bg-blue-100 text-blue-700" title="Return logged">
                    <div>{r.created_by?.name || "Staff"} · {when(r.created_at)}</div>
                  </Step>
                  <Step n={2} done={!!r.owner_approval?.status || r.status === "REJECTED"} tone={r.status === "REJECTED" ? "bg-rose-100 text-rose-700" : "bg-emerald-100 text-emerald-700"} title={r.status === "REJECTED" ? "Rejected by owner" : "Owner call & approval"}>
                    {r.owner_approval?.status || r.status === "REJECTED"
                      ? <><div>{r.owner_approval?.approved_by?.name || "Owner"}{r.owner_approval?.approved_at ? ` · ${when(r.owner_approval.approved_at)}` : ""}</div>{r.owner_approval?.remarks && <div>“{r.owner_approval.remarks}”</div>}</>
                      : <div>Waiting for the owner</div>}
                  </Step>
                  <Step n={3} done={!!r.inspection?.inspected_at} tone="bg-emerald-100 text-emerald-700" title="Inspection & restock">
                    {r.inspection?.inspected_at
                      ? <><div>{r.inspection?.inspected_by?.name || "Warehouse"} · {when(r.inspection.inspected_at)} · overall {CONDITION[r.inspection.overall_condition] || r.inspection.overall_condition}</div>{r.inspection?.remarks && <div>“{r.inspection.remarks}”</div>}</>
                      : <div>Waiting for the lenses to arrive</div>}
                  </Step>
                  <Step n={4} done={!!cn.credit_note_number} tone="bg-purple-100 text-purple-700" title="Credit note">
                    {cn.credit_note_number ? (
                      <div className="text-slate-700">
                        <div><b>{cn.credit_note_number}</b> · {cn.issued_by?.name || "Owner"} · {when(cn.issued_at)}</div>
                        {seesMoney && (
                          <div className="mt-1.5 bg-purple-50/60 border border-purple-100 rounded-lg p-2.5 text-[12px] max-w-sm">
                            <Row k={`Lenses${cn.percent ? ` at ${cn.percent}%` : ""}`} v={inr(cn.lens_amount || (cn.gst_amount || cn.cartage_refund ? 0 : cn.credit_amount))} />
                            {cn.gst_amount > 0 && <Row k={`GST ${cn.gst_rate}%`} v={inr(cn.gst_amount)} />}
                            {cn.cartage_refund > 0 && <Row k="Cartage refund (Vishal's fault)" v={inr(cn.cartage_refund)} />}
                            {cn.urgent_refund > 0 && <Row k="Urgent charge refund" v={inr(cn.urgent_refund)} />}
                            {cn.vishal_fault && !cn.cartage_refund && <div className="text-[11px] text-slate-500">Marked Vishal's fault; no cartage to refund.</div>}
                            <Row k="Credit given" v={inr(cn.credit_amount)} strong />
                            {r.credit_note_ledger && <div className="text-[11px] text-slate-500 mt-1">Ledger: CREDIT {inr(r.credit_note_ledger.amount)} on {when(r.credit_note_ledger.payment_date)}</div>}
                          </div>
                        )}
                        {cn.remarks && <div className="mt-1">“{cn.remarks}”</div>}
                      </div>
                    ) : <div>{r.status === "INSPECTED" ? "Ready: the owner sets the credit %" : r.status === "REJECTED" ? "No credit note (rejected)" : "After inspection"}</div>}
                  </Step>
                </div>
              </Section>

              {r.history?.length > 0 && (
                <Section title="Activity log">
                  <ul className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                    {r.history.map((h, i) => (
                      <li key={i} className="px-3 py-2 text-[12px]">
                        <div className="flex justify-between gap-2"><b className={h.action === "CREDIT_NOTE_REVERSED" ? "text-rose-700" : "text-slate-800"}>{ACTION[h.action] || h.action}</b><span className="text-slate-400 shrink-0">{when(h.at)}</span></div>
                        <div className="text-slate-600">{h.description}</div>
                        <div className="text-slate-400 text-[11px]">{h.by}</div>
                      </li>
                    ))}
                  </ul>
                </Section>
              )}
            </>
          )}
        </div>

        <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
          {r?.credit_note_pdf && seesMoney && (
            <button onClick={downloadPdf} disabled={pdfBusy} className="vw-btn-secondary h-9 px-3 text-[13px] inline-flex items-center gap-1.5 disabled:opacity-60">
              {pdfBusy ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} Credit note PDF
            </button>
          )}
          <button onClick={onClose} className="vw-btn-secondary h-9 px-4 text-[13px]">Close</button>
        </div>
      </div>
    </div>
  );
}
