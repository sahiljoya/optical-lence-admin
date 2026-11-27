import { createFileRoute } from "@tanstack/react-router";
import { OrderPage } from "../pages/orders/OrderPage";

// The order page (manual 17.1). Opens for everyone who sees orders.
export const Route = createFileRoute("/_admin/orders_/$id")({
  component: OrderPage,
});
