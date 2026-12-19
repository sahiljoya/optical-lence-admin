import {
  Tag,
  MessageSquare,
  PhoneCall,
  Glasses,
  MonitorSmartphone,
  MapPin,
  Home,
  Users,
  BadgeCheck,
  ClipboardList,
  Package,
  Receipt,
  Truck,
  Undo2,
  BarChart3,
  LineChart,
  KeyRound,
  Search,
  ListChecks,
  RefreshCw,
  History,
  Scale,
  ShoppingCart,
  Image as ImageIcon,
  CheckCircle2,
  ShieldAlert,
  Plus,
  Lock,
  ListTodo,
  CalendarDays,
  MessagesSquare,
  BellRing,
  StickyNote,
  Hash,
  UsersRound,
  Grid3x3,
  LayoutGrid,
  ArrowUpDown,
} from "lucide-react";
import { hasPermission } from "@/lib/permissions";
import { homeKind, canOpenSalesIntel, isWorkHomeUser, canOpenPaymentReminders, canOpenInventory, currentUser } from "@/lib/roles";

// The side menu (manual section 5.1). An item shows only when the role has the right for it.
// `badge` names a count from GET /admin/nav-counts (the red number: something is waiting there).
// `also` lists other paths that belong to the item (e.g. a shop's own page belongs to Customers).
// Sub-items are added only for screens that are already built; the rest come with their sections.
export const NAV = [
  {
    key: "home", label: "Dashboard", icon: Home, to: "/", exact: true,
    children: [
      // Sales Intelligence (manual 6.3): owners, sales reviewers, salespeople (it is their home) and account managers.
      { key: "salesintel", label: "Sales Intelligence", icon: LineChart, to: "/sales-intelligence", gate: "salesintel" },
    ],
  },
  // My Calendar (manual section 8): not warehouse or dispatch. Red number = today's + overdue events.
  { key: "calendar", label: "My Calendar", icon: CalendarDays, to: "/calendar", perm: "USE_CALENDAR", badge: "calendar" },
  // Interaction (manual 7): Tasks, Follow-ups & calls, Payment reminders, Approvals, Notes, Hashtag
  // Library, Team Overview. Everyone has Tasks, so everyone has the group.
  {
    key: "interaction",
    label: "Interaction",
    icon: MessagesSquare,
    to: "/tasks",
    children: [
      // Tasks: every role (manual section 7); the red number = open tasks given to me.
      { key: "tasks", label: "Tasks", icon: ListTodo, to: "/tasks", badge: "tasks" },
      { key: "followups", label: "Follow-ups & calls", icon: PhoneCall, to: "/followups", perm: "VIEW_CUSTOMERS", badge: "followups" },
      { key: "reminders", label: "Payment reminders", icon: BellRing, to: "/payment-reminders", gate: "reminders", badge: "reminders" },
      {
        key: "ix-approvals",
        label: "Approvals",
        icon: CheckCircle2,
        to: "/approvals",
        perm: ["APPROVE_CUSTOMER", "APPROVE_CREDIT_LIMIT", "APPROVE_DISCOUNT", "REQUEST_CREDIT_LIMIT", "REQUEST_DISCOUNT", "VIEW_PURCHASING", "MANAGE_SUPER_MASTER"],
        badge: "approvals",
      },
      // Notes, Hashtag Library: everyone. Team Overview: owners and reviewers (manual 7.5, 7.6).
      // Cancelled Power joins with section 26.6 (Dispatch Desk).
      { key: "notes", label: "Notes", icon: StickyNote, to: "/notes" },
      { key: "hashtags", label: "Hashtag Library", icon: Hash, to: "/hashtags" },
      { key: "team", label: "Team Overview", icon: UsersRound, to: "/team-overview", gate: "team" },
    ],
  },
  {
    key: "customers",
    label: "Customers",
    icon: Users,
    to: "/customers",
    perm: "VIEW_CUSTOMERS",
    badge: "customers",
    also: ["/customer/", "/customer-onboard"],
    children: [
      {
        key: "approvals",
        label: "Approvals",
        icon: CheckCircle2,
        to: "/approvals",
        perm: ["APPROVE_CUSTOMER", "APPROVE_CREDIT_LIMIT", "APPROVE_DISCOUNT", "REQUEST_CREDIT_LIMIT", "REQUEST_DISCOUNT", "VIEW_PURCHASING", "MANAGE_SUPER_MASTER"],
        badge: "approvals",
      },
      {
        key: "devices",
        label: "Customer devices",
        icon: MonitorSmartphone,
        to: "/devices",
        perm: "VIEW_CUSTOMERS",
        badge: "devices",
      },
      {
        key: "exclusives",
        label: "City Exclusives",
        icon: MapPin,
        to: "/city-exclusives",
        perm: "VIEW_CUSTOMERS",
      },
      {
        key: "review",
        label: "Review Queue",
        icon: ShieldAlert,
        to: "/review-queue",
        perm: "APPROVE_CUSTOMER",
        badge: "review",
      },
    ],
  },
  {
    key: "orders",
    label: "Orders",
    icon: ClipboardList,
    to: "/orders",
    perm: "VIEW_ORDERS",
    badge: "orders",
    children: [
      { key: "new-order", label: "New Order", icon: Plus, to: "/orders/new", perm: "PLACE_ORDER" },
      { key: "shop-requests", label: "Shop Requests", icon: MessageSquare, to: "/shop-requests", perm: "VIEW_ORDERS", badge: "requests" },
      { key: "rx-requests", label: "RX requests", icon: Glasses, to: "/rx-requests", perm: "VIEW_ORDERS", badge: "rx" },
      { key: "price-confirmations", label: "Stock Price Confirmations", icon: BadgeCheck, to: "/price-confirmations", perm: "VIEW_PRICES" },
      { key: "disputed-orders", label: "Disputed Orders", icon: ShieldAlert, to: "/disputed-orders", perm: "VIEW_ORDERS" },
    ],
  },
  {
    key: "products",
    label: "Products",
    icon: Package,
    to: "/products",
    perm: "VIEW_PRODUCTS",
    also: ["/aging-stock"],
    children: [
      {
        key: "supermasters",
        label: "Super Masters",
        icon: Lock,
        to: "/purchasing/super-masters",
        // Manual 22: owners, purchase reviewers and the purchase team.
        perm: "VIEW_PURCHASING",
      },
      // Manual 21.6: for everyone who sees products.
      { key: "pcgen", label: "Power Chart Generator", icon: Grid3x3, to: "/power-chart-generator", perm: "VIEW_PRODUCTS" },
    ],
  },
  // Manual 23 / simulator NAV: right after Products. Not for account managers.
  {
    key: "inventory",
    label: "Inventory Management",
    icon: LayoutGrid,
    to: "/inventory",
    gate: "inventory",
    children: [
      { key: "running", label: "Running Stock", icon: Grid3x3, to: "/inventory/running", gate: "inventory" },
      { key: "refill", label: "Reserve Stock", icon: RefreshCw, to: "/replenishment", gate: "inventory" },
      { key: "rmbuild", label: "Rack Master Builder", icon: LayoutGrid, to: "/inventory/rack-builder", gate: "inventory" },
      { key: "rackm", label: "Rack Masters", icon: LayoutGrid, to: "/inventory/rack-masters", gate: "inventory" },
      { key: "placements", label: "Placements", icon: MapPin, to: "/inventory/placements", gate: "inventory" },
      { key: "movements", label: "Stock Movements", icon: ArrowUpDown, to: "/inventory/movements", gate: "inventory" },
      { key: "locations", label: "Locations", icon: MapPin, to: "/inventory/locations", gate: "inventory" },
      { key: "racks", label: "Rack view", icon: LayoutGrid, to: "/inventory/racks", gate: "inventory" },
      { key: "stockkinds", label: "Stock kinds & boxes", icon: Package, to: "/inventory/stock-kinds", gate: "inventory" },
    ],
  },
  { key: "media", label: "Marketing Media", icon: ImageIcon, to: "/media", perm: "VIEW_PRODUCTS" },
  {
    key: "findlens",
    label: "Find My Lens",
    icon: Search,
    to: "/find-my-lens",
    perm: ["VIEW_INVENTORY", "FIND_LENS"],
  },
  // Manual 20 / simulator NAV: right after Find My Lens; salespeople and everyone who may see prices.
  {
    key: "pricelists",
    label: "Price List Management",
    icon: Tag,
    to: "/price-lists",
    perm: "VIEW_PRICES",
    children: [
      { key: "pricelists-home", label: "Price List Management", icon: Tag, to: "/price-lists", perm: "VIEW_PRICES" },
      { key: "dpcharge", label: "Different power charge", icon: Glasses, to: "/power-charge", perm: "VIEW_PRICES" },
    ],
  },
  {
    key: "billing",
    label: "Billing",
    icon: Receipt,
    to: "/billing",
    perm: "VIEW_BILLING",
    badge: "billing",
  },
  {
    key: "dispatch",
    label: "Dispatch",
    icon: Truck,
    to: "/dispatch",
    perm: "MANAGE_DISPATCH",
    badge: "dispatch",
  },
  {
    key: "logistics",
    label: "Logistics & Courier Billing",
    icon: Scale,
    to: "/courier-reconciliation",
    perm: "MANAGE_COURIER_BILLING",
  },
  {
    key: "pick",
    label: "Pick List",
    icon: ListChecks,
    to: "/pick-list",
    perm: ["PICK_ORDERS", "MANAGE_DISPATCH"],
    badge: "pick",
  },
  {
    key: "purchasing",
    label: "Purchasing",
    icon: ShoppingCart,
    to: "/purchasing",
    perm: ["VIEW_PURCHASING", "VIEW_PURCHASE_ORDERS"],
  },
  {
    key: "returns",
    label: "Returns",
    icon: Undo2,
    to: "/returns",
    perm: "VIEW_RETURNS",
    badge: "returns",
  },
  { key: "reports", label: "Reports", icon: BarChart3, to: "/reports", perm: "VIEW_REPORTS" },
  {
    key: "access",
    label: "Access",
    icon: KeyRound,
    to: "/settings",
    perm: ["MANAGE_USERS", "MANAGE_ROLES"],
  },
  // Activity Logs: Owner and Accounts (manual section 4).
  { key: "activity", label: "Activity Logs", icon: History, to: "/logs", perm: "VIEW_AUDIT_LOG" },
];

const GATES = { salesintel: () => canOpenSalesIntel() && homeKind() !== "sales", reminders: canOpenPaymentReminders, inventory: canOpenInventory, team: () => ["admin", "accounts"].includes(currentUser()?.role?.name) };
const allowed = (item) => (!item.perm || hasPermission(item.perm)) && (!item.gate || GATES[item.gate]());

// The menu this user may see: top items and, under each, the sub-items they may open.
// Staff whose home is "My work" (manual 6.2) see that name instead of Dashboard.
export function visibleNav() {
  const work = isWorkHomeUser();
  return NAV.filter(allowed).map((item) => ({
    ...item,
    ...(item.key === "home" && work ? { label: "My work" } : {}),
    children: (item.children || []).filter(allowed),
  }));
}

const matches = (path, to, exact) => {
  if (exact) return path === to;
  return path === to || path.startsWith(to.endsWith("/") ? to : `${to}/`);
};

// The menu item for this page: the one whose path fits best (longest match), so
// /orders/new opens "New Order" under Orders and /customer/123 opens Customers.
export function activeNav(nav, pathname) {
  let best = { top: null, item: null, len: -1 };
  for (const top of nav) {
    const candidates = [{ item: top, paths: [top.to, ...(top.also || [])], exact: top.exact }];
    for (const child of top.children || [])
      candidates.push({ item: child, paths: [child.to], exact: false });
    for (const c of candidates) {
      for (const p of c.paths) {
        const ok =
          p.endsWith("/") && p !== "/" ? pathname.startsWith(p) : matches(pathname, p, c.exact);
        // A sub-item with the same path as its own top item wins (Interaction › Tasks opens /tasks);
        // otherwise the first, longest match (Approvals sits under Interaction and Customers).
        const childOfSameTop = p.length === best.len && best.top === top && best.item === top;
        if (ok && (p.length > best.len || childOfSameTop)) best = { top, item: c.item, len: p.length };
      }
    }
  }
  return best;
}

// Pages open from the menu as they were left (manual 5.2): the tab, filters and search a page keeps
// in its address are remembered per menu item for this browser tab, and the menu link opens them
// again. Only the page itself (not a shop or order opened from it).
const LAST_KEY = "voc_menu_last";
const lastPages = () => {
  try { return JSON.parse(sessionStorage.getItem(LAST_KEY) || "{}"); } catch { return {}; }
};
export function rememberPage(item, pathname, search) {
  if (!item || pathname !== item.to) return;
  const all = lastPages();
  const has = search && typeof search === "object" && Object.keys(search).length > 0;
  if (has) all[item.key] = search; else delete all[item.key];
  try { sessionStorage.setItem(LAST_KEY, JSON.stringify(all)); } catch { /* storage full or blocked */ }
}
// Props for a menu <Link>: { to, search } with the remembered tab and filters, if any.
export function menuLink(item) {
  const search = lastPages()[item.key];
  return search ? { to: item.to, search } : { to: item.to };
}
