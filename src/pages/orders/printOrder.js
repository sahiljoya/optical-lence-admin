// Print order (manual 17.8 and 17.11): the order itself, not an invoice, whatever its stage.
// The customer name large with CREDIT or CASH in a large box; customer, delivery, who placed it
// and when, the shop's reference, invoice and tracking; every line with the complete product
// name (smaller letters), range, power, eye and quantity (rate and amount for logins that see
// prices); ★ special price on lines that are not at the price-list rate (17.12); boxes and cancelled powers; Checked by / Approved by (senior) at the bottom. No OK column.
import { whoPrinted } from "@/lib/exporter";
import { signedPower } from "@/lib/power";

const esc = (v) => String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const inr = (n) => `₹${(Math.round((Number(n) || 0) * 100) / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const when = (t) => (t ? new Date(t).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }) : "");
const power = (l) => `${signedPower(l.sph)}${l.cyl ? ` / ${signedPower(l.cyl)}${l.axis ? ` × ${l.axis}°` : ""}` : ""}${l.add ? ` · ADD ${signedPower(l.add)}` : ""}`;
const qty = (it) => {
  const pcs = Number(it.requested_quantity) || 0;
  return it.unit === "pair" ? `${pcs / 2} pr` : `${pcs} pcs`;
};

export function printOrder(o, { seesMoney = false, stage = "" } = {}) {
  const c = o.customer_card || {};
  const pt = String(c.payment_type || "Credit").toUpperCase();
  const lines = (o.items || []).map((it, i) => `<tr>
    <td class="n">${i + 1}</td>
    <td class="pr">${esc(it.product_name_text)}${it.range_text ? `<br><span class="mu">${esc(it.range_text)}</span>` : ""}</td>
    <td class="nw">${esc(power(it))}</td>
    <td>${esc(it.eye || "")}</td>
    <td class="n">${esc(qty(it))}</td>
    ${seesMoney ? `<td class="n">${it.single_lens ? `${inr(it.single_lens.rate)}/lens<br><span class="mu">½ pair ${inr(it.single_lens.half_price)} + premium ${inr(it.single_lens.lens_premium)}</span>` : `${inr(it.pair_price)}/pr`}${it.special ? `<br><b>★ special price</b>` : ""}</td><td class="n">${inr((it.unit_price || 0) * (it.requested_quantity || 0))}</td>` : ""}
  </tr>`).join("") + (seesMoney ? (o.different_power || []).map((c) => `<tr><td></td><td class="pr">Different power charge<br><span class="mu">${esc(c.name)}</span></td><td></td><td></td><td class="n">${c.pairs} pr</td><td class="n">${inr(c.charge)}</td><td class="n">${inr(c.amount)}</td></tr>`).join("") : "");
  const gone = (o.cancelled_lines || []).map((l) => `<li>${esc(l.product_name || "Lens")} · ${esc(power(l))} · ${l.quantity} pcs · ${esc(l.reason)}</li>`).join("");
  const kv = (k, v) => (v ? `<div><b>${esc(k)}:</b> ${esc(v)}</div>` : "");
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(o.order_number)}</title><style>
  @page{size:A4 portrait;margin:10mm}body{font:11px Arial,sans-serif;color:#000;margin:0}
  h1{font-size:16px;margin:0}.top{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:1px solid #999;padding-bottom:4px}
  .c33{display:flex;justify-content:space-between;align-items:center;gap:10px;border:2.5px solid #000;padding:6px 10px;margin:8px 0}
  .c33 .nm{font-size:22px;font-weight:800;line-height:1.15}.c33 .ct{font-size:11px}
  .c33 .ac{font-size:20px;font-weight:800;border:3px solid #000;padding:2px 12px;letter-spacing:.04em}.c33 .ac.cash{background:#000;color:#fff}
  .two{display:flex;gap:16px;margin:6px 0}.two>div{flex:1;border:1px solid #999;padding:5px 7px}.two h3{font-size:11px;margin:0 0 3px;text-transform:uppercase;color:#444}
  table{width:100%;border-collapse:collapse;margin-top:6px}thead{display:table-header-group}tr{page-break-inside:avoid}
  th,td{border:1px solid #999;padding:3px 4px;vertical-align:top;text-align:left}th{background:#e8edf6}
  td.n{text-align:right;white-space:nowrap}td.nw{white-space:nowrap}td.pr{font-size:9.5px;line-height:1.25}.mu{color:#444}
  .sign{display:flex;gap:30px;margin-top:28px}.sign div{flex:1;border-top:1px solid #000;padding-top:3px;font-weight:700}
  .meta{font-size:9px;color:#444;text-align:right}</style></head><body>
  <div class="top"><div><h1>Order ${esc(o.order_number)}${c.company_code ? ` · ${esc(c.company_code)}` : ""}</h1><div>${esc(stage)} · ${o.order_type === "parcel" ? "Parcel" : "Stock"} order</div></div><div class="meta">${esc(whoPrinted())}</div></div>
  <div class="c33"><div><div class="nm">${esc(c.name)}</div><div class="ct">${esc([c.city, c.state].filter(Boolean).join(", "))}${c.phone ? " · " + esc(c.phone) : ""}${c.customer_code ? " · " + esc(c.customer_code) : ""}</div></div><div class="ac ${pt === "CASH" ? "cash" : ""}">${esc(pt)}</div></div>
  <div class="two">
    <div><h3>Customer</h3>${kv("Name", c.name)}${kv("City", c.city)}${kv("Phone", c.phone)}${kv("GSTIN", c.gst_no || "Unregistered")}${kv("Account", c.customer_code)}${c.business ? kv("Business", c.business) : ""}</div>
    <div><h3>Delivery</h3>${o.dispatch_to?.kind === "new" ? `${kv("Dispatch to", `${o.dispatch_to.name} · ${o.dispatch_to.text}${o.dispatch_to.phone ? " · " + o.dispatch_to.phone : ""} (new address for this order)`)}` : kv("Address", c.address)}${kv("Courier", `${o.delivery_partner || c.courier || ""}${o.courier_mode ? " · By " + o.courier_mode : ""}`)}${kv("Placed by", `${o.placed_by_name || ""}${o.channel_label ? " (" + o.channel_label + ")" : ""}`)}${kv("When", when(o.createdAt))}${kv("Their reference", o.customer_ref)}${kv("Invoice", o.invoice?.number)}${kv("Tracking", o.tracking_number)}</div>
  </div>
  ${o.confirm_note || (o.reasons || []).length ? `<div><b>Notes:</b> ${esc([...(o.reasons || []), o.status === "CANCELLED" ? o.cancel_label : ""].filter(Boolean).join(" · ") || o.confirm_note)}</div>` : ""}
  <table><thead><tr><th>#</th><th>Product</th><th>Power</th><th>Eye</th><th>Qty</th>${seesMoney ? "<th>Rate</th><th>Amount</th>" : ""}</tr></thead><tbody>${lines}</tbody></table>
  <div style="margin-top:5px"><b>Pairs:</b> ${esc(o.pairs)} · <b>Boxes:</b> ${o.cartons_count ? esc(o.cartons_count) : "—"}${seesMoney && o.value ? ` · <b>Value before GST:</b> ${inr(o.value.before_gst)}` : ""}</div>
  ${seesMoney && o.price_card?.note ? `<div style="margin-top:5px"><b>Note on the Proforma ${esc(o.price_card.pi)}:</b> ${esc(o.price_card.note)}</div>` : ""}
  ${gone ? `<div style="margin-top:5px"><b>Cancelled powers</b><ul style="margin:2px 0 0 16px;padding:0">${gone}</ul></div>` : ""}
  <div class="sign"><div>Checked by</div><div>Approved by (senior)</div></div>
  </body></html>`;
  let f = document.getElementById("voc-print-frame");
  if (f) f.remove();
  f = document.createElement("iframe");
  f.id = "voc-print-frame";
  f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(f);
  f.srcdoc = html;
  f.onload = () => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch { /* the browser blocked printing */ } };
}
