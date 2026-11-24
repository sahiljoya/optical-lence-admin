import { makeRequestAuth } from "@/config/apiClient";

// Home page (manual section 6).
export const dashboardService = {
  // period: today | d7 | d30 | month | last | d90
  getStats: (period = "month") => makeRequestAuth("get", "/admin/dashboard/stats", { period }),
  // kind: orders | aov | dispatch; type: "" (all) | parcel | bulk
  getInsight: (kind, period = "month", type = "") => makeRequestAuth("get", `/admin/dashboard/insight/${kind}`, { period, type }),
  getMyWork: () => makeRequestAuth("get", "/admin/my-work"),
};
