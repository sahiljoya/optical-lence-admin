import { makeRequestAuth } from "@/config/apiClient";

// Home page part 2 (manual 6.3, 6.4, 6.6).
export const salesIntelService = {
  // Account manager Business Dashboard. period: d2 | d7 | month | d90 | m4 | m6 | y1 | custom (+ from, to); overN = "Over N days" bucket.
  business: (q) => makeRequestAuth("get", "/admin/dashboard/business", q),
  // Payment and sale trend. range: 1M | 2M | 6M | 1Y | custom (+ from, to)
  payTrend: (q) => makeRequestAuth("get", "/admin/dashboard/pay-trend", q),
  // Sales Intelligence. q: { p: 1|3|6|12|c, from, to, cmp: prev|ly|c, cf, ct, years }
  number: (q) => makeRequestAuth("get", "/admin/sales-intel/number", q),
  byCustomer: (q) => makeRequestAuth("get", "/admin/sales-intel/by-customer", q),
  // 2. Sales by Customer: q + g / dl (1|3|6|12|c) with gf, gt / dlf, dlt for the growth and declining lists.
  customerTab: (q) => makeRequestAuth("get", "/admin/sales-intel/customer", q),
  // 3. Sales by Orders: q + ork = 3|6|y|c (orf, ort) for Order receipt comparison.
  ordersTab: (q) => makeRequestAuth("get", "/admin/sales-intel/orders", q),
  // 5. Credit & Receivables: q + pd (payment days 30–365) + sv = 1|3|6|12|c (svf, svt).
  creditTab: (q) => makeRequestAuth("get", "/admin/sales-intel/credit", q),
  // 4. Sales by Product: q + ix, it, lt, bs, co (brand table), glt, th (short %), det = brk|conf|nor|short|late.
  productTab: (q) => makeRequestAuth("get", "/admin/sales-intel/product", q),
  setPstDays: (value) => makeRequestAuth("post", "/admin/sales-intel/pst-days", { value }),
  setStable: (value) => makeRequestAuth("post", "/admin/sales-intel/stable", { value }),
  component: (kind, q) => makeRequestAuth("get", `/admin/sales-intel/component/${kind}`, q),
  myTarget: () => makeRequestAuth("get", "/admin/my-target"),
  setMyTarget: (amount) => makeRequestAuth("post", "/admin/my-target", { amount }),
};
