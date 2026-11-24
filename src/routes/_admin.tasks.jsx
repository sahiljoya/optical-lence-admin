import { createFileRoute } from "@tanstack/react-router";
import { Tasks } from "@/pages/tasks/Tasks";

// Dashboard › Tasks (manual section 7). Every staff role has Tasks (Appendix A).
export const Route = createFileRoute("/_admin/tasks")({
  head: () => ({ meta: [{ title: "Tasks — VOC ERP" }] }),
  component: Tasks,
});
