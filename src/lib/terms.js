// Names the staff see for stored values, as written in the VOC ERP manual (section 2, Basic words).
// The database and the API keep their own values; only what is shown on screen changes here.

// Price grade (category). Stored as pricing_tier; best price first. The shop never sees its grade.
export const PRICE_GRADES = [
  { value: "stock_platinum", label: "Big wholesaler" },
  { value: "stock_a_plus", label: "Medium wholesaler" },
  { value: "stock_a", label: "Small wholesaler" },
  { value: "courier", label: "Retailer" },
];

const PRICE_GRADE_LABEL = Object.fromEntries(PRICE_GRADES.map((g) => [g.value, g.label]));

// Lists made later in Price List Management (manual 20) are learnt as screens load them.
const LEARNT = {};
export const learnPriceLists = (lists = []) => { lists.forEach((l) => { if (l?.key) LEARNT[l.key] = l.name; }); };

export const priceGradeLabel = (tier, fallback = "—") =>
  PRICE_GRADE_LABEL[tier] || LEARNT[tier] || (tier ? String(tier) : fallback);

// Lens type. Stored values stay as they are; Progressive is called "Progressive (V2)" on screen.
export const LENS_TYPES = [
  { value: "Single Vision", label: "Single vision" },
  { value: "KT", label: "KT" },
  { value: "Progressive", label: "Progressive (V2)" },
  { value: "RX", label: "RX" },
];

const LENS_TYPE_LABEL = Object.fromEntries(LENS_TYPES.map((t) => [t.value, t.label]));

export const lensTypeLabel = (type, fallback = "—") =>
  LENS_TYPE_LABEL[type] || (type ? String(type) : fallback);

// Payment grade (payment record): how well the shop pays.
export const PAYMENT_GRADES = ["Good", "Slow", "Risky", "Defaulter"];

// Role names as the manual writes them (section 4). Custom roles show their own name.
// Role names as the manual says them (section 4). "accounts" is the Reviewer.
export const ROLE_LABEL = {
  admin: "Owner",
  accounts: "Reviewer",
  account_manager: "Account manager",
  sales: "Salesperson",
  dispatch: "Dispatch",
  dispatch_reviewer: "Dispatch reviewer (Dispatch Head)",
  warehouse: "Warehouse lead",
  purchase: "Purchase",
  customer_care: "Customer care",
  maintenance: "Maintenance department",
  inventory_manager: "Inventory Management",
};

export const roleLabel = (name, fallback = "Unknown role") => ROLE_LABEL[name] || name || fallback;
