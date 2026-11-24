import { Building2 } from "lucide-react";
import { getItem } from "@/services/storage";

// The two businesses (manual section 3): a page's data belongs to the signed-in person's business.
// Shows one short line under the page title, e.g. "Arsh Optical only. Sunshine Optical's customers,
// their sales and their cities are private to them." Shared staff see both businesses.
const BUSINESSES = ["Arsh Optical", "Sunshine Optical"];

export function BusinessScopeNote({ subject = "customers, their sales and their cities", className = "" }) {
  const entity = getItem("admin_user")?.entity;
  const shared = !entity || entity === "Shared";
  const other = BUSINESSES.find((b) => b !== entity);
  const text = shared
    ? `Both businesses: ${BUSINESSES.join(" and ")}.`
    : `${entity} only. ${other}'s ${subject} are private to them.`;

  return (
    <p className={`flex items-center gap-1.5 text-[11px] sm:text-[12px] text-slate-500 mt-1 ${className}`}>
      <Building2 size={13} className="shrink-0 text-slate-400" aria-hidden="true" />
      <span>{text}</span>
    </p>
  );
}
