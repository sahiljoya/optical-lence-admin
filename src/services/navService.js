import { makeRequestAuth } from "@/config/apiClient";

// Menu red numbers and the top-bar search (manual section 5).
export const navService = {
  getCounts: () => makeRequestAuth("get", "/admin/nav-counts"),
  search: (q) => makeRequestAuth("get", "/admin/search", { q }),
  // The signed-in person's rights now (manual 33: removed rights stop at once).
  myAccess: () => makeRequestAuth("get", "/admin/my-access"),
};
