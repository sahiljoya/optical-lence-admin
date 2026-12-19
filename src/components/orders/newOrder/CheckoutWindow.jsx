import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { orderApi } from "@/services/orderApi";

// The checkout window (manual 18.6, release 1.26). It opens on "Place parcel order" / "Place stock
// order", before the order is made:
// - Quantity check (parcel orders): pairs now against this shop's own history of the same product
//   and range (6 months, 1 year, 5 years; average · normal · most) and the last purchase date.
//   Warning: write the reason (logged on the order). Critical: the order goes on Auto Hold.
// - Dispatch address: registered, or a new address for this order (bill and box label use it).
// - Courier and By Surface / By Air: the shop's own are filled in.
// The server checks everything again when the order is placed.
const dmy = (d) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "never");
const hist = (w) => (w ? `${w.avg} avg · ${w.normal} normal · ${w.most} most` : "—");
const LEVEL_PILL = {
  Normal: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Warning: "bg-amber-50 text-amber-800 border-amber-200",
  Critical: "bg-rose-50 text-rose-700 border-rose-200",
};
const inputCls = "w-full h-9 px-2.5 border border-slate-200 rounded-lg text-[13px] outline-none focus:border-blue-500";

const Field = ({ label, req, children }) => (
  <label className="block">
    <span className="block text-[11px] font-bold text-slate-500 uppercase tracking-wide mb-1">
      {label}
      {req && <i className="text-rose-500 not-italic"> *</i>}
    </span>
    {children}
  </label>
);

export function CheckoutWindow({ shop, kind, lines, placing, onPlace, onClose }) {
  const [info, setInfo] = useState(null);
  const [err, setErr] = useState("");
  const [why, setWhy] = useState("");
  const [addr, setAddr] = useState("registered");
  const [ship, setShip] = useState({ name: "", phone: "", address: "", city: "", state: "", pincode: "" });
  const [courier, setCourier] = useState("");
  const [mode, setMode] = useState("Surface");

  useEffect(() => {
    let live = true;
    orderApi
      .newOrderCheckout({ customerId: shop._id, orderType: kind, lines })
      .then((r) => {
        if (!live) return;
        const d = r?.data;
        setInfo(d);
        setCourier(d.courier.default || d.courier.list[0] || "");
        setMode(d.courier.mode || "Surface");
        setShip((s) => ({ ...s, name: d.registered_address.name, phone: d.registered_address.phone, state: d.registered_address.state }));
      })
      .catch((e) => live && setErr(e.message || "Could not open the checkout."));
    return () => {
      live = false;
    };
  }, [shop._id, kind, lines]);

  const qc = info?.qty_check;
  const unusual = qc?.level === "Warning" || qc?.level === "Critical";
  const parcel = kind !== "bulk";

  const go = () => {
    setErr("");
    if (unusual && !why.trim()) return setErr("Write the reason for the quantity. It is logged on the order.");
    if (addr === "new") {
      if (!ship.name.trim() || !ship.phone.trim() || !ship.address.trim() || !ship.city.trim()) return setErr("New dispatch address: fill in the name, phone, address and city.");
      if (ship.pincode.trim() && !/^\d{6}$/.test(ship.pincode.trim())) return setErr("The PIN code has 6 digits.");
    }
    onPlace({ address: addr, ...(addr === "new" ? { ship } : {}), courier, courier_mode: mode, qty_reason: why.trim() });
  };
  const setS = (k) => (e) => setShip((s) => ({ ...s, [k]: e.target.value }));

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[80] flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="font-bold text-[15px] text-slate-800">
            Place the {parcel ? "parcel" : "stock"} order · {shop.company_name || shop.name}
          </h3>
          <p className="text-[12px] text-slate-500 mt-1">
            {parcel ? "Check the quantity against the shop’s history, then confirm where it goes and by which courier." : "Confirm where it goes and by which courier."}
          </p>
        </div>

        <div className="p-5 flex flex-col gap-4 overflow-y-auto">
          {!info && !err && (
            <div className="py-10 text-center text-slate-500 text-[13px]">
              <Loader2 size={16} className="inline animate-spin mr-2" />
              Checking the order…
            </div>
          )}
          {info && (
            <>
              {info.lines_to_save > 0 && (
                <div className="rounded-lg p-2.5 bg-sky-50 text-sky-900 text-[12px]">
                  {info.lines_to_order ? `${info.lines_to_order} line${info.lines_to_order === 1 ? "" : "s"} go on the order. ` : "Nothing is in stock now: no order is made. "}
                  {info.lines_to_save} line{info.lines_to_save === 1 ? "" : "s"} not in stock go to the shop’s Saved for later list.
                </div>
              )}

              {parcel && qc && qc.lines.length > 0 && (
                <section className="flex flex-col gap-2">
                  <h4 className="text-[12px] font-bold text-slate-500 uppercase tracking-wide">Quantity check (this shop, this product and range)</h4>
                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-[12px]">
                      <thead className="bg-slate-50 text-slate-500">
                        <tr>
                          <th className="text-left px-2.5 py-2 font-semibold">Lens and range</th>
                          <th className="text-right px-2.5 py-2 font-semibold">Pairs now</th>
                          <th className="text-left px-2.5 py-2 font-semibold">Last 6 months</th>
                          <th className="text-left px-2.5 py-2 font-semibold">Last 1 year</th>
                          <th className="text-left px-2.5 py-2 font-semibold">Last 5 years</th>
                          <th className="text-left px-2.5 py-2 font-semibold">Last purchase</th>
                          <th className="text-left px-2.5 py-2 font-semibold">Level</th>
                        </tr>
                      </thead>
                      <tbody>
                        {qc.lines.map((l) => (
                          <tr key={l.product_id} className="border-t border-slate-100">
                            <td className="px-2.5 py-2">
                              <div className="font-medium text-slate-800">{l.name}</div>
                              <div className="text-[11px] text-slate-500">{l.range}</div>
                            </td>
                            <td className="px-2.5 py-2 text-right font-bold">{l.pairs}</td>
                            <td className="px-2.5 py-2 text-slate-600">{hist(l.m6)}</td>
                            <td className="px-2.5 py-2 text-slate-600">{hist(l.y1)}</td>
                            <td className="px-2.5 py-2 text-slate-600">{hist(l.y5)}</td>
                            <td className="px-2.5 py-2 text-slate-600">{dmy(l.last)}</td>
                            <td className="px-2.5 py-2">
                              <span className={`inline-flex text-[11px] font-semibold px-2 py-0.5 rounded-full border ${LEVEL_PILL[l.level]}`}>{l.level}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {qc.level === "Critical" ? (
                    <div className="rounded-lg p-2.5 bg-rose-50 text-rose-800 text-[12px]">
                      <b>Critical quantity:</b> the order goes on Auto Hold. It is not picked or dispatched until an authorised person accepts it in Orders (the reason is shown there).
                    </div>
                  ) : qc.level === "Warning" ? (
                    <div className="rounded-lg p-2.5 bg-amber-50 text-amber-900 text-[12px]">
                      <b>Warning:</b> more than this shop usually buys. Write why; the reason is logged on the order.
                    </div>
                  ) : (
                    <div className="rounded-lg p-2.5 bg-emerald-50 text-emerald-800 text-[12px]">Normal quantities for this shop.</div>
                  )}
                  {unusual && (
                    <Field label="Reason for the quantity" req>
                      <input value={why} onChange={(e) => setWhy(e.target.value)} maxLength={300} placeholder="e.g. New branch opening, confirmed on the phone" className={inputCls} />
                    </Field>
                  )}
                </section>
              )}

              <section className="flex flex-col gap-2">
                <h4 className="text-[12px] font-bold text-slate-500 uppercase tracking-wide">Dispatch address</h4>
                <label className={`flex items-start gap-2.5 p-3 border rounded-xl cursor-pointer ${addr === "registered" ? "border-blue-300 bg-blue-50/40" : "border-slate-200"}`}>
                  <input type="radio" name="co-addr" checked={addr === "registered"} onChange={() => setAddr("registered")} className="mt-0.5" />
                  <span>
                    <b className="block text-[13px] text-slate-800">Registered (permanent) address</b>
                    <span className="text-[12px] text-slate-500">{info.registered_address.text || "No address on the account"}</span>
                  </span>
                </label>
                <label className={`flex items-start gap-2.5 p-3 border rounded-xl cursor-pointer ${addr === "new" ? "border-blue-300 bg-blue-50/40" : "border-slate-200"}`}>
                  <input type="radio" name="co-addr" checked={addr === "new"} onChange={() => setAddr("new")} className="mt-0.5" />
                  <span>
                    <b className="block text-[13px] text-slate-800">New dispatch address for this order</b>
                    <span className="text-[12px] text-slate-500">Used on the bill and the box label of this order only.</span>
                  </span>
                </label>
                {addr === "new" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Field label="Name / shop" req>
                      <input value={ship.name} onChange={setS("name")} maxLength={120} className={inputCls} />
                    </Field>
                    <Field label="Phone" req>
                      <input value={ship.phone} onChange={setS("phone")} maxLength={20} inputMode="tel" className={inputCls} />
                    </Field>
                    <Field label="Address" req>
                      <input value={ship.address} onChange={setS("address")} maxLength={300} placeholder="Building, street, area" className={inputCls} />
                    </Field>
                    <Field label="City" req>
                      <input value={ship.city} onChange={setS("city")} maxLength={80} className={inputCls} />
                    </Field>
                    <Field label="State">
                      <input value={ship.state} onChange={setS("state")} maxLength={80} className={inputCls} />
                    </Field>
                    <Field label="PIN code">
                      <input value={ship.pincode} onChange={setS("pincode")} maxLength={6} inputMode="numeric" className={inputCls} />
                    </Field>
                  </div>
                )}
              </section>

              <section className="flex flex-col gap-2">
                <h4 className="text-[12px] font-bold text-slate-500 uppercase tracking-wide">Courier</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Field label={`Courier (default ${info.courier.default || "—"})`}>
                    <select value={courier} onChange={(e) => setCourier(e.target.value)} className={inputCls}>
                      {info.courier.default && !info.courier.list.includes(info.courier.default) && <option value={info.courier.default}>{info.courier.default}</option>}
                      {info.courier.list.map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label={`Courier type (default ${info.courier.mode})`}>
                    <select value={mode} onChange={(e) => setMode(e.target.value)} className={inputCls}>
                      <option value="Surface">By Surface</option>
                      <option value="Air">By Air</option>
                    </select>
                  </Field>
                </div>
              </section>
            </>
          )}
          {err && <div className="rounded-lg p-2.5 bg-rose-50 text-rose-800 text-[12px]">{err}</div>}
        </div>

        <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 text-[13px] font-medium text-slate-600 hover:bg-slate-200 rounded-lg">
            Back to the cart
          </button>
          <button type="button" onClick={go} disabled={!info || !!placing} className="px-4 py-2 text-[13px] font-medium text-white rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 inline-flex items-center gap-2">
            {placing && <Loader2 size={14} className="animate-spin" />}
            Place the order
          </button>
        </div>
      </div>
    </div>
  );
}
