import { useEffect, useMemo } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { X, Headphones } from "lucide-react";
import { hasPermission } from "@/lib/permissions";
import { visibleNav, activeNav, menuLink } from "./navConfig";

const count = (n) => (n ? <span className="ml-auto min-w-[20px] h-5 px-1.5 rounded-full bg-rose-600 text-white text-[11px] font-bold grid place-items-center leading-none shrink-0">{n > 99 ? "99+" : n}</span> : null);

// ≡ at the top left: every module and its screens on one page. Click one to go there
// (manual section 5.1). The footer also switches the side menu (full, icons only, hidden).
export function AllModules({ onClose, counts = {}, mode, onMode, accessVersion = 0 }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const nav = useMemo(() => visibleNav(), [accessVersion]);
  const { item: active } = activeNav(nav, pathname);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const linkCls = (key, sub = false) =>
    `flex items-center gap-2.5 rounded-lg transition-colors ${sub ? "h-8 pl-8 pr-2 text-[13px]" : "h-10 px-2.5 text-[14px] font-semibold"} ${active?.key === key ? "bg-[var(--primary-tint)] text-[var(--primary-pressed)]" : "text-slate-700 hover:bg-slate-50"}`;

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center p-3 sm:p-6 bg-slate-900/50 backdrop-blur-sm overflow-y-auto" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl my-auto flex flex-col max-h-[92vh] overflow-hidden" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="All modules">
        <div className="px-5 py-4 border-b border-slate-100 flex items-start gap-3">
          <div className="flex-1">
            <h2 className="text-[18px] font-bold text-slate-900">All modules</h2>
            <p className="text-[13px] text-slate-500">Click any module or screen to go there.</p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 cursor-pointer" title="Close" aria-label="Close">
            <X size={20} />
          </button>
        </div>
        <div className="p-4 sm:p-5 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {nav.map((top) => {
            const Icon = top.icon;
            return (
              <div key={top.key} className="rounded-xl border border-slate-100 p-2">
                <Link {...menuLink(top)} onClick={onClose} className={linkCls(top.key)}>
                  <Icon size={18} className="shrink-0 text-[var(--primary)]" />
                  <span className="truncate">{top.label}</span>
                  {count(counts[top.badge])}
                </Link>
                {top.children.map((child) => {
                  const CIcon = child.icon;
                  return (
                    <Link key={child.key} {...menuLink(child)} onClick={onClose} className={linkCls(child.key, true)}>
                      <CIcon size={14} className="shrink-0 text-slate-400" />
                      <span className="truncate">{child.label}</span>
                      {count(counts[child.badge])}
                    </Link>
                  );
                })}
              </div>
            );
          })}
          {hasPermission("MANAGE_SUPPORT") && (
            <div className="rounded-xl border border-slate-100 p-2">
              <Link to="/support" onClick={onClose} className={linkCls("support")}>
                <Headphones size={18} className="shrink-0 text-[var(--primary)]" />
                <span className="truncate">Support · Manage Tickets</span>
                {count(counts.support)}
              </Link>
            </div>
          )}
        </div>
        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 hidden lg:flex items-center gap-2">
          <span className="text-[12px] text-slate-500 mr-1">Side menu:</span>
          {[["full", "Full"], ["icons", "Icons only"], ["hidden", "Hidden"]].map(([v, label]) => (
            <button
              key={v}
              type="button"
              onClick={() => { onMode(v); onClose(); }}
              className={`h-8 px-3 rounded-lg text-[12px] font-semibold border cursor-pointer ${mode === v ? "bg-blue-600 border-blue-600 text-white" : "bg-white border-slate-200 text-slate-600 hover:bg-slate-100"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
