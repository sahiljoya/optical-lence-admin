// Money and numbers the Indian way (manual section 5.7).
//   inr(100000)        -> ₹1,00,000
//   inrShort(990000)   -> ₹9.9 L
//   inrShort(13900000) -> ₹1.39 Cr
//   num(25600)         -> 25,600
const toNumber = (n) => {
  const v = Number(n);
  return Number.isFinite(v) ? v : 0;
};

export const num = (n) => toNumber(n).toLocaleString("en-IN");

export const inr = (n) => {
  const v = Math.round(toNumber(n));
  return (v < 0 ? "−₹" : "₹") + Math.abs(v).toLocaleString("en-IN");
};

// Big amounts in lakh (L) and crore (Cr); below one lakh the full amount is shown.
export const inrShort = (n) => {
  const v = toNumber(n);
  const a = Math.abs(v);
  const sign = v < 0 ? "−" : "";
  if (a >= 1e7) return `${sign}₹${(a / 1e7).toFixed(2)} Cr`;
  if (a >= 1e5) return `${sign}₹${(a / 1e5).toFixed(1)} L`;
  return inr(v);
};
