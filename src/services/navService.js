import { makeRequestAuth } from "@/config/apiClient";

// Menu red numbers and the top-bar search (manual section 5).
export const navService = {
  getCounts: () => makeRequestAuth("get", "/admin/nav-counts"),
  search: (q) => makeRequestAuth("get", "/admin/search", { q }),
};
