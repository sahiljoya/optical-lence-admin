import { getItem } from "@/services/storage";
import { hasPermission } from "@/lib/permissions";

// Role and business names as people say them (manual sections 3, 4 and 5.2).
const ROLE_LABEL = {
  admin: "Owner",
  accounts: "Accounts",
  account_manager: "Account manager",
  sales: "Salesperson",
  warehouse: "Warehouse",
  dispatch: "Dispatch",
  purchase: "Purchase",
  customer_care: "Customer care",
};
export const roleLabel = (name) =>
  ROLE_LABEL[name] || (name ? name.charAt(0).toUpperCase() + name.slice(1).replace(/_/g, " ") : "Staff");
export const businessLabel = (entity) => (!entity || entity === "Shared" ? "Both businesses" : entity);

export const currentUser = () => {
  try {
    return getItem("admin_user") || {};
  } catch {
    return {};
  }
};

// Staff whose home is "My work" (manual 6.2): everyone except the Owner, Accounts and roles
// that may see reports. Owners and Accounts open the business dashboard and can open My work too.
export const isWorkHomeUser = () => {
  const name = currentUser()?.role?.name;
  if (name === "admin" || name === "accounts") return false;
  return !hasPermission("VIEW_REPORTS");
};

// Who may open the business dashboard from My work: roles that see prices, dues or reports.
export const canOpenBusinessDashboard = () => hasPermission(["VIEW_REPORTS", "VIEW_BILLING", "VIEW_PRICES"]);
