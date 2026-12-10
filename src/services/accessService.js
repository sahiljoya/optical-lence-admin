import { makeRequestAuth } from "@/config/apiClient";

const d = (p) => p.then((r) => r?.data);

// Access (manual 4.2 and 33). Owners only.
export const accessService = {
  // Every reviewer with the ticked modules and the last change.
  reviewerModules: () => d(makeRequestAuth("get", "/admin/access/reviewer-modules")).then((r) => r?.list || []),
  // modules: ["sales", "purchase", "stock"], at least one.
  setReviewerModules: (userId, modules) => d(makeRequestAuth("post", "/admin/access/reviewer-modules", { userId, modules })),
};
