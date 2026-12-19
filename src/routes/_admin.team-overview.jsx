import { createFileRoute } from "@tanstack/react-router";
import { TeamOverview } from "@/pages/tasks/TeamOverview";

// Interaction › Team Overview (manual 7.6). Owners and reviewers (the server checks).
export const Route = createFileRoute("/_admin/team-overview")({
  head: () => ({ meta: [{ title: "Team Overview — VOC ERP" }] }),
  component: TeamOverview,
});
