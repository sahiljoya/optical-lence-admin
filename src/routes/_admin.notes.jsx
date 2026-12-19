import { createFileRoute } from "@tanstack/react-router";
import { Notes } from "@/pages/tasks/Notes";

// Interaction › Notes (manual 7.5). Every staff role.
export const Route = createFileRoute("/_admin/notes")({
  head: () => ({ meta: [{ title: "Notes — VOC ERP" }] }),
  component: Notes,
});
