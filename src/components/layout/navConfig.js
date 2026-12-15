import {
  Tag,
  MessageSquare,
  PhoneCall,
  Glasses,
  MonitorSmartphone,
  MapPin,
  Home,
  Users,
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
} from "lucide-react";
import { hasPermission } from "@/lib/permissions";
import { homeKind, canOpenSalesIntel, isWorkHomeUser } from "@/lib/roles";

// The side menu (manual section 5.1). An item shows only when the role has the right for it.
// `badge` names a count from GET /admin/nav-counts (the red number: something is waiting there).
// `also` lists other paths that belong to the item (e.g. a shop's own page belongs to Customers).
// Sub-items are added only for screens that are already built; the rest come with their sections.
export const NAV = [
  {
    key: "home", label: "Dashboard", icon: Home, to: "/", exact: true,
    // Tasks: every role (manual section 7); the red number = open tasks given to me.
    children: [
      // Sales Intelligence (manual 6.3): owners, sales reviewers, salespeople (it is their home) and account managers.
      { key: "salesintel", label: "Sales Intelligence", icon: LineChart, to: "/sales-intelligence", gate: "salesintel" },
      { key: "tasks", label: "Tasks", icon: ListTodo, to: "/tasks", badge: "tasks" },
    ],
  },
  // My Calendar (manual section 8): not warehouse or dispatch. Red number = today's + overdue events.
  { key: "calendar", label: "My Calendar", icon: CalendarDays, to: "/calendar", perm: "USE_CALENDAR", badge: "calendar" },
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
        key: "followups",
        label: "Order follow-ups",
        icon: PhoneCall,
        to: "/followups",
        perm: "VIEW_CUSTOMERS",
        badge: "followups",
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
        // Manual 22: owners, reviewers (PURCHASE_REVIEW), the Super Masters & N/A person, purchase.
        perm: ["VIEW_PURCHASING", "PURCHASE_REVIEW", "MARK_NA"],
      },
    ],
  },
  { key: "media", label: "Marketing Media", icon: ImageIcon, to: "/media", perm: "VIEW_PRODUCTS" },
  // Manual 20: one top-level item; salespeople and everyone who may see prices can open it.
  { key: "pricelists", label: "Price List Management", icon: Tag, to: "/price-lists", perm: "VIEW_PRICES" },
  {
    key: "findlens",
    label: "Find My Lens",
    icon: Search,
    to: "/find-my-lens",
    perm: ["VIEW_INVENTORY", "FIND_LENS"],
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
    key: "refill",
    label: "Reserve Stock",
    icon: RefreshCw,
    to: "/replenishment",
    perm: "VIEW_INVENTORY",
  },
  {
    key: "purchasing",
    label: "Purchasing",
    icon: ShoppingCart,
    to: "/purchasing",
    perm: ["VIEW_PURCHASING", "VIEW_PURCHASE_ORDERS", "PURCHASE_REVIEW", "MARK_NA"],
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

const GATES = { salesintel: () => canOpenSalesIntel() && homeKind() !== "sales" };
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
        if (ok && p.length > best.len) best = { top, item: c.item, len: p.length };
      }
    }
  }
  return best;
}
