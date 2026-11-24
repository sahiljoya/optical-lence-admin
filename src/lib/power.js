// One way to write a power everywhere in the admin (same rule as the voc-dev-kit formatPower).
// Single vision: "−2.00 / −0.50". KT and progressive: "+1.00 / −0.75 × 90° · ADD +2.00".
// PLANO (0.00) is written "0.00"; a cylinder of 0 is left out.

const num = (v) => (v === null || v === undefined || v === "" || Number.isNaN(Number(v)) ? null : Number(v));

// One value with its sign: +1.25, −2.00, 0.00.
export const signedPower = (v) => {
  const n = num(v);
  if (n === null) return "";
  return (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n).toFixed(2);
};

// A whole power from { sph, cyl, axis, add }.
export const formatPower = (p) => {
  if (!p) return "—";
  const sph = num(p.sph);
  const cyl = num(p.cyl);
  const axis = num(p.axis);
  const add = num(p.add);
  if (sph === null && cyl === null && add === null) return "—";
  let text = signedPower(sph ?? 0);
  if (cyl) text += ` / ${signedPower(cyl)}`;
  if (cyl && axis) text += ` × ${axis}°`;
  if (add) text += ` · ADD ${signedPower(add)}`;
  return text;
};
