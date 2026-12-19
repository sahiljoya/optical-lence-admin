import { createFileRoute, redirect } from '@tanstack/react-router';

// Edit product details is a window on the product page (manual 21.5).
export const Route = createFileRoute('/_admin/products_/$id_/edit')({
  beforeLoad: ({ params }) => {
    throw redirect({ to: '/products/$id', params: { id: params.id }, search: { edit: 1 } });
  },
});
