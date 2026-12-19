import { useEffect, useMemo, useRef } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { Headphones, X, List, LayoutGrid, ChevronLeft } from "lucide-react";
import { hasPermission } from "@/lib/permissions";
import { visibleNav, activeNav, rememberPage, menuLink } from "./navConfig";
import "@/styles/veriwide.css";

export const SIDE_MIN = 160;
export const SIDE_MAX = 420;

// Red number next to a menu item: something is waiting there (manual section 5.1).
function Badge({ n, dot = false }) {
  if (!n) return null;
  const text = n > 99 ? "99+" : n;
  if (dot) {
    return (
      <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold grid place-items-center leading-none">
        {text}
      </span>
    );
  }
  return <span className="ml-auto min-w-[20px] h-5 px-1.5 rounded-full bg-rose-600 text-white text-[11px] font-bold grid place-items-center leading-none shrink-0">{text}</span>;
}

function Logo({ small = false }) {
  return (
    <svg width={small ? 28 : 34} height={small ? 16 : 19} viewBox="0 0 36 20" fill="none" style={{ stroke: "var(--ink)" }} strokeWidth={small ? 2.2 : 2} className="shrink-0">
      <rect x="1" y="3" width="13" height="13" rx="5" /><rect x="22" y="3" width="13" height="13" rx="5" />
      <path d="M14 8 q4 -3 8 0" />
    </svg>
  );
}

// The three small buttons at the top of the menu: full menu, icons only, hide the menu.
function ModeButtons({ mode, onMode, vertical = false }) {
  const btn = (v, Icon, label) => (
    <button
      key={v}
      type="button"
      onClick={() => onMode(v)}
      title={label}
      aria-label={label}
      aria-pressed={mode === v}
      className={`grid place-items-center rounded-lg h-7 ${vertical ? "w-9" : "flex-1"} transition-colors cursor-pointer ${mode === v ? "bg-white shadow-sm text-[var(--primary)]" : "text-slate-400 hover:text-slate-700"}`}
    >
      <Icon size={15} />
    </button>
  );
  return (
    <div className={`flex ${vertical ? "flex-col" : ""} gap-1 p-1 rounded-xl`} style={{ background: "var(--soft-bg)" }}>
      {btn("full", List, "Full menu")}
      {btn("icons", LayoutGrid, "Icons only")}
      {btn("hidden", ChevronLeft, "Hide the menu (full-screen page)")}
    </div>
  );
}

export function Rail({ mobileOpen = false, onMobileClose, mode = "full", onMode, onWidth, counts = {}, accessVersion = 0 }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const search = useRouterState({ select: (s) => s.location.search });
  const nav = useMemo(() => visibleNav(), [accessVersion]); // redrawn when the live rights change (manual 33)
  const { top: activeTop, item: activeItem } = activeNav(nav, pathname);
  const railRef = useRef(null);
  // Remember this page's tab and filters for its menu item (manual 5.2).
  useEffect(() => { rememberPage(activeItem, pathname, search); }, [activeItem, pathname, search]);

  // Close the phone menu with Esc.
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e) => { if (e.key === "Escape" && onMobileClose) onMobileClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen, onMobileClose]);

  // Drag the menu's right edge to make it wider or narrower (remembered in this browser).
  const startDrag = (e) => {
    e.preventDefault();
    const left = railRef.current ? railRef.current.getBoundingClientRect().left : 0;
    document.body.classList.add("vw-side-drag");
    const move = (ev) => onWidth && onWidth(Math.max(SIDE_MIN, Math.min(SIDE_MAX, Math.round(ev.clientX - left))));
    const up = () => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", up);
      document.body.classList.remove("vw-side-drag");
    };
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", up);
  };

  const renderLinks = (isMobile, iconsOnly) => (
    <>
      <nav className={`flex-1 ${iconsOnly ? "flex flex-col items-center" : ""}`}>
        {nav.map((top) => {
          const Icon = top.icon;
          const isOpen = activeTop?.key === top.key;
          const isActive = activeItem?.key === top.key;
          const close = () => { if (isMobile && onMobileClose) onMobileClose(); };
          return (
            <div key={top.key}>
              <Link
                {...menuLink(top)}
                className={`vw-nav ${iconsOnly ? "vw-nav-collapsed relative" : "w-full"} ${isActive ? "active" : isOpen ? "vw-nav-open" : ""}`}
                title={top.label}
                onClick={close}
              >
                <Icon size={iconsOnly ? 20 : 19} className="shrink-0" />
                {!iconsOnly && <span className="truncate">{top.label}</span>}
                <Badge n={counts[top.badge]} dot={iconsOnly} />
              </Link>
              {!iconsOnly && isOpen && top.children.length > 0 && (
                <div className="mb-1">
                  {top.children.map((child) => {
                    const CIcon = child.icon;
                    return (
                      <Link
                        key={child.key}
                        {...menuLink(child)}
                        title={child.label}
                        onClick={close}
                        className={`vw-nav vw-subnav w-full ${activeItem?.key === child.key ? "active" : ""}`}
                      >
                        <CIcon size={15} className="shrink-0" />
                        <span className="truncate">{child.label}</span>
                        <Badge n={counts[child.badge]} />
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>
      {/* Support: complaints from shops */}
      {hasPermission("MANAGE_SUPPORT") && (
        iconsOnly ? (
          <Link
            to="/support"
            className="mt-auto mx-auto grid place-items-center rounded-xl hover:bg-slate-100 transition-colors shrink-0 relative"
            style={{ width: 44, height: 44, background: "var(--soft-bg)", color: "var(--primary)" }}
            title="Support (Manage Tickets)"
          >
            <Headphones size={20} />
            <Badge n={counts.support} dot />
          </Link>
        ) : (
          <Link
            to="/support"
            className="mt-auto flex items-center gap-3 w-full hover:bg-slate-100 transition-colors"
            style={{ background: "var(--soft-bg)", borderRadius: 14, padding: 12 }}
            title="Support (Manage Tickets)"
            onClick={() => { if (isMobile && onMobileClose) onMobileClose(); }}
          >
            <span className="grid place-items-center rounded-full shrink-0" style={{ width: 36, height: 36, background: "var(--card)", color: "var(--primary)" }}><Headphones size={18} /></span>
            <div className="flex-1 min-w-0">
              <div style={{ fontSize: 14, fontWeight: 600 }} className="text-slate-800">Support</div>
              <div style={{ fontSize: 11, color: "var(--muted)" }} className="truncate">Manage Tickets</div>
            </div>
            <Badge n={counts.support} />
          </Link>
        )
      )}
    </>
  );

  const iconsOnly = mode === "icons";

  return (
    <>
      {/* Desktop menu (hidden on screens under 1024px, where the phone menu is used) */}
      {mode !== "hidden" && (
        <aside ref={railRef} className={`hidden lg:flex vw-rail ${iconsOnly ? "vw-rail-collapsed" : ""}`}>
          {!iconsOnly ? (
            <div className="mb-4 px-1">
              <div className="flex items-center gap-3 min-w-0 mb-3">
                <Logo />
                <div className="min-w-0">
                  <div style={{ fontSize: 17, fontWeight: 700, lineHeight: 1.1 }} className="truncate">VOC ERP</div>
                  <div style={{ fontSize: 11, color: "var(--muted)" }} className="truncate">Vishal Optical Co.</div>
                </div>
              </div>
              <ModeButtons mode={mode} onMode={onMode} />
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3 mb-4">
              <Logo small />
              <ModeButtons mode={mode} onMode={onMode} vertical />
            </div>
          )}
          {renderLinks(false, iconsOnly)}
          {!iconsOnly && (
            <div
              className="vw-side-grip"
              onPointerDown={startDrag}
              title="Drag to make the menu wider or narrower"
              aria-hidden="true"
            />
          )}
        </aside>
      )}

      {/* Phone / tablet menu: slides in from the left */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50">
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200 cursor-pointer" onClick={onMobileClose} aria-label="Close menu" />
          <aside className="fixed inset-y-0 left-0 w-72 max-w-[85vw] bg-white z-50 flex flex-col p-5 shadow-2xl overflow-y-auto animate-in slide-in-from-left duration-200 border-r border-slate-200">
            <div className="flex items-center justify-between mb-6 px-1">
              <div className="flex items-center gap-3">
                <Logo />
                <div>
                  <div style={{ fontSize: 18, fontWeight: 700, lineHeight: 1.1 }}>VOC ERP</div>
                  <div style={{ fontSize: 12, color: "var(--muted)" }}>Vishal Optical Co.</div>
                </div>
              </div>
              <button type="button" onClick={onMobileClose} className="p-1.5 rounded-xl text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer" aria-label="Close menu" title="Close menu">
                <X size={20} />
              </button>
            </div>
            {renderLinks(true, false)}
          </aside>
        </div>
      )}
    </>
  );
}
