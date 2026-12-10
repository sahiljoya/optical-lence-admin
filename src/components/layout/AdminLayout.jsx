import { useState, useEffect, useCallback, useRef } from "react";
import { Outlet, useRouterState } from "@tanstack/react-router";
import { Rail, SIDE_MIN, SIDE_MAX } from "./Rail";
import { TopBar, TEXT_SIZES } from "./TopBar";
import { AllModules } from "./AllModules";
import { navService } from "@/services/navService";
import { notify } from "@/lib/notify";
import { applyLiveAccess } from "@/lib/roles";
import { installFormKeyboard } from "@/lib/formKeyboard";
import "@/styles/veriwide.css";

// How the screen works (manual section 5): side menu (full, icons only, hidden, drag to resize),
// ≡ All modules, text size (AA), red numbers, and names on icon-only buttons.
// The menu and text size are remembered in this browser only.
const PREFS_KEY = "voc_admin_ui";
const ZOOMS = [1, 1.1, 1.2];
const COUNTS_POLL_MS = 60000;

const loadPrefs = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}");
    // Older setting: the collapsed menu becomes "icons only".
    if (!saved.mode && localStorage.getItem("voc_sidebar_collapsed") === "true") saved.mode = "icons";
    return saved;
  } catch {
    return {};
  }
};
const savePrefs = (patch) => {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ ...loadPrefs(), ...patch }));
  } catch {
    // private window or blocked storage: the choice lasts for this visit only
  }
};

// Buttons that show only a picture get their name as a tooltip (manual 5.3).
const nameIconButtons = (root) => {
  root.querySelectorAll("button[aria-label]:not([title]), a[aria-label]:not([title])").forEach((el) => {
    el.setAttribute("title", el.getAttribute("aria-label"));
  });
};

export function AdminLayout() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [modulesOpen, setModulesOpen] = useState(false);
  const [mode, setMode] = useState(() => (typeof window === "undefined" ? "full" : loadPrefs().mode || "full"));
  const [width, setWidth] = useState(() => (typeof window === "undefined" ? 236 : loadPrefs().width || 236));
  const [textSize, setTextSize] = useState(() => (typeof window === "undefined" ? 0 : loadPrefs().textSize || 0));
  const [counts, setCounts] = useState({});
  const [accessTick, setAccessTick] = useState(0); // redraws the menu when the live rights change
  const rootRef = useRef(null);

  const changeMode = useCallback((next) => {
    setMode(next);
    savePrefs({ mode: next });
    if (next === "hidden") notify.success("Menu hidden. ≡ at the top opens all modules and can bring the menu back.");
  }, []);

  const changeWidth = useCallback((w) => {
    const next = Math.max(SIDE_MIN, Math.min(SIDE_MAX, w));
    setWidth(next);
    savePrefs({ width: next });
  }, []);

  const nextTextSize = useCallback(() => {
    setTextSize((t) => {
      const next = (t + 1) % ZOOMS.length;
      savePrefs({ textSize: next });
      notify.success(`Text size: ${TEXT_SIZES[next]}`);
      return next;
    });
  }, []);

  // ≡: the All modules window on a computer; the slide-in menu on a phone or tablet.
  const onMenu = useCallback(() => {
    if (typeof window !== "undefined" && window.innerWidth < 1024) setMobileMenuOpen((o) => !o);
    else setModulesOpen(true);
  }, []);

  // Forms marked data-kbnav: Enter / ↓ next field, ↑ previous, Enter on the last presses the main button (manual 5.11).
  useEffect(() => { installFormKeyboard(); }, []);

  // Text size: the whole page is zoomed; the menu keeps the screen height (see veriwide.css).
  useEffect(() => {
    const z = ZOOMS[textSize] || 1;
    document.body.style.zoom = z === 1 ? "" : String(z);
    document.documentElement.style.setProperty("--ui-zoom", String(z));
    // Leaving the admin (sign out): the login page is shown at normal size.
    return () => {
      document.body.style.zoom = "";
      document.documentElement.style.removeProperty("--ui-zoom");
    };
  }, [textSize]);

  // Red numbers: on every page change and every minute.
  useEffect(() => {
    let alive = true;
    const load = () => {
      navService.getCounts().then((res) => { if (alive && res?.data) setCounts(res.data); }).catch(() => {});
      // Manual 33: a right or reviewer module the owner takes away leaves the menu at once.
      navService.myAccess().then((res) => { if (alive && applyLiveAccess(res?.data)) setAccessTick((n) => n + 1); }).catch(() => {});
    };
    load();
    const id = setInterval(load, COUNTS_POLL_MS);
    return () => { alive = false; clearInterval(id); };
  }, [pathname]);

  // Close the phone menu when the screen becomes wide.
  useEffect(() => {
    const onResize = () => { if (window.innerWidth >= 1024 && mobileMenuOpen) setMobileMenuOpen(false); };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [mobileMenuOpen]);

  // Tooltips for icon-only buttons, also on screens that render later.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    nameIconButtons(document.body);
    let frame = 0;
    const obs = new MutationObserver(() => {
      if (frame) return;
      frame = requestAnimationFrame(() => { frame = 0; nameIconButtons(document.body); });
    });
    obs.observe(document.body, { childList: true, subtree: true });
    return () => { obs.disconnect(); if (frame) cancelAnimationFrame(frame); };
  }, []);

  const rootStyle = mode === "full" ? { "--sidebar-width": `${width}px` } : undefined;

  return (
    <div ref={rootRef} className={`veriwide-root ${mode === "icons" ? "sidebar-collapsed" : ""} ${mode === "hidden" ? "sidebar-hidden" : ""}`} style={rootStyle}>
      <Rail accessVersion={accessTick}
        mobileOpen={mobileMenuOpen}
        onMobileClose={() => setMobileMenuOpen(false)}
        mode={mode}
        onMode={changeMode}
        onWidth={changeWidth}
        counts={counts}
      />
      <main className="min-w-0 flex flex-col gap-4 flex-1 px-3.5 sm:px-5 lg:px-7 pb-3 sm:pb-4 overflow-x-clip">
        <TopBar onMenu={onMenu} menuHidden={mode === "hidden"} textSize={textSize} onTextSize={nextTextSize} />
        <Outlet />
      </main>
      {modulesOpen && <AllModules accessVersion={accessTick} onClose={() => setModulesOpen(false)} counts={counts} mode={mode} onMode={changeMode} />}
    </div>
  );
}
