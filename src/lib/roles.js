import { getItem, setItem } from "@/services/storage";
import { hasPermission } from "@/lib/permissions";
import { ROLE_LABEL } from "@/lib/terms";

// Role and business names as people say them (manual sections 3, 4 and 5.2): one list, in lib/terms.
export const roleLabel = (name) =>
  ROLE_LABEL[name] || (name ? name.charAt(0).toUpperCase() + name.slice(1).replace(/_/g, " ") : "Staff");
// The two businesses as the simulator shows them (section 3), with the company code of release
// 1.19: CC = Sunshine Opticals (Rajat), LN = Arsh Opticals (Rahul). The stored value stays as it is.
const BUSINESS_NAME = { "Arsh Optical": "Arsh Opticals", "Sunshine Optical": "Sunshine Opticals" };
export const COMPANY_CODE = { "Arsh Optical": "LN", "Sunshine Optical": "CC" };
export const businessLabel = (entity) => (!entity || entity === "Shared" ? "Both businesses" : BUSINESS_NAME[entity] || entity);

export const currentUser = () => {
  try {
    return getItem("admin_user") || {};
  } catch {
    return {};
  }
};

// Manual 33: a removed right or reviewer module stops at once, also on screen. The server sends the
// rights it holds now (GET /admin/my-access); they replace the ones saved at sign-in.
// Returns true when something changed, so the menu can redraw.
export const applyLiveAccess = (access) => {
  if (!access || !Array.isArray(access.permissions)) return false;
  const user = currentUser();
  if (!user?.role) return false;
  const before = JSON.stringify([user.role.permissions || [], user.reviewer_modules || []]);
  const next = {
    ...user,
    role: { ...user.role, permissions: access.permissions },
    reviewer_modules: access.reviewer_modules || [],
  };
  if (JSON.stringify([next.role.permissions, next.reviewer_modules]) === before) return false;
  setItem("admin_user", next);
  return true;
};

// Which home page a person opens (manual 6): "owner" (owner and reviewer dashboard, 6.1),
// "am" (account manager: Business Dashboard, no My work, 6.6), "sales" (salesperson: Sales
// Intelligence with a customer search and My target, 6.4) or "work" (everyone else: My work, 6.2).
export const homeKind = () => {
  const name = currentUser()?.role?.name;
  if (name === "admin" || name === "accounts") return "owner";
  if (name === "account_manager") return "am";
  if (name === "sales") return "sales";
  return "work";
};
export const isWorkHomeUser = () => homeKind() === "work";

// Sales Intelligence (manual 6.3, 4.1): owners, reviewers with the Sales module, salespeople and
// account managers. The Purchase ID does not.
export const canOpenSalesIntel = () => {
  const u = currentUser();
  const name = u?.role?.name;
  if (name === "admin" || name === "sales" || name === "account_manager") return true;
  if (name === "accounts") return !Array.isArray(u.reviewer_modules) || !u.reviewer_modules.length || u.reviewer_modules.includes("sales");
  return false;
};

// Customer Intelligence Dashboard, the customer page (manual 4.1, 2 Dec; Appendix A): the same
// people as Sales Intelligence. Anyone else gets the shop's details panel (section 11). The server
// refuses the page's data to anyone else too.
export const canOpenCustomerDashboard = canOpenSalesIntel;

// Who may open the business dashboard from My work: roles that see prices, dues or reports.
export const canOpenBusinessDashboard = () => hasPermission(["VIEW_REPORTS", "VIEW_BILLING", "VIEW_PRICES"]);

// Interaction › Payment reminders (manual 4.1, release 1.25): only account managers, Accounts
// reviewers and owners. The server also needs the right to record payments.
export const canOpenPaymentReminders = () => {
  const name = currentUser()?.role?.name;
  return ["admin", "accounts", "account_manager"].includes(name) && hasPermission(["VIEW_BILLING", "APPROVE_CREDIT_LIMIT"]);
};

// Inventory Management (manual 4.1, 23): everyone who sees stock except account managers.
export const canOpenInventory = () => hasPermission("VIEW_INVENTORY") && currentUser()?.role?.name !== "account_manager";
