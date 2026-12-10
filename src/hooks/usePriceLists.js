import { useEffect, useState } from "react";
import { priceListApi } from "@/services/priceListApi";
import { PRICE_GRADES, learnPriceLists } from "@/lib/terms";

// The main price lists of one business as select options (manual 20: up to six, made in Price
// List Management). Falls back to the four built-in ones when the person cannot read them.
export function usePriceLists(entity) {
  const [opts, setOpts] = useState(PRICE_GRADES);
  useEffect(() => {
    let alive = true;
    priceListApi.overview(entity || undefined)
      .then((r) => { const L = r.data?.lists || []; learnPriceLists(L); if (alive && L.length) setOpts(L.map((l) => ({ value: l.key, label: l.name }))); })
      .catch(() => {});
    return () => { alive = false; };
  }, [entity]);
  return opts;
}
