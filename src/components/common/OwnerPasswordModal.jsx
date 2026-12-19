import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Modal, btnPrimary, btnSecondary, inputCls, labelCls } from "@/pages/purchasing/shared";

// Asks for the owner's password before something that is expensive to get wrong: N/A powers, Stop
// using a Super Master (manual 22.4). An owner sets it in Settings › Access › Purchasing rights.
// onConfirm(password) saves; it returns "" when done, else the message to show in the window.
export function OwnerPasswordModal({ title, button = "Confirm", cancel = "Cancel", danger = false, onClose, onConfirm, children }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!password) return setError("Type the owner’s password");
    setBusy(true);
    const message = await onConfirm(password);
    setBusy(false);
    if (message) { setError(message); setPassword(""); }
  };

  return (
    <Modal title={title} onClose={onClose}
      footer={(
        <>
          <button type="button" className={btnSecondary + " px-4"} onClick={onClose}>{cancel}</button>
          <button type="submit" form="owner-password-form" className={btnPrimary + ` px-4 ${danger ? "!bg-rose-600" : ""}`} disabled={busy}>{busy && <Loader2 size={14} className="animate-spin" />}{button}</button>
        </>
      )}>
      <div className="text-[13px] text-slate-700 space-y-2">{children}</div>
      <form id="owner-password-form" onSubmit={submit} className="mt-3">
        <label className="block"><span className={labelCls}>Owner’s password *</span>
          <input className={inputCls} type="password" autoComplete="off" autoFocus value={password} onChange={(e) => { setPassword(e.target.value); setError(""); }} aria-invalid={!!error} />
        </label>
        {error && <p className="mt-1 text-[12.5px] font-semibold text-rose-700" role="alert">{error}</p>}
        <p className="mt-1 text-[12px] text-slate-500">An owner sets it in Settings › Access › Purchasing rights. It is not your login password.</p>
      </form>
    </Modal>
  );
}
