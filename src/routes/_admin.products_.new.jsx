import { createFileRoute, redirect } from '@tanstack/react-router';

// The new product form is a window on the Products page (manual 21.2).
export const Route = createFileRoute('/_admin/products_/new')({
  beforeLoad: () => {
    throw redirect({ to: '/products', search: { new: 1 } });
  },
});
