import { Link } from "@tanstack/react-router";
import { ArrowUpDown, ChevronRight, Info, LayoutGrid, MapPin, RefreshCw } from "lucide-react";
import { inventoryApi } from "@/services/inventoryApi";
import { num } from "@/lib/format";
import { ErrorNote, Kpi, PageHead, useList } from "./shared";

// Inventory Management (manual 23.1): all stock in two groups, running (floors 1–3) and reserve (the
// two godowns). Pairs on the racks, in the godowns and available to sell are for owners only.
// A screen is listed here once it is built.
export function InventoryHome() {
  const { data, error } = useList(() => inventoryApi.home(), []);
  const own = (n) => (!data ? "…" : data.owner ? num(n) : "Owner only");
  const any = (n) => (!data ? "…" : num(n));
  const list = [
    ["/inventory/running", LayoutGrid, "Running Stock", "Pairs on the racks by range, powers empty or low on the floors, and refills", data?.empty_powers],
    ["/replenishment", RefreshCw, "Reserve Stock", "Godown 1 and Godown 2, low-stock alerts and refill tasks", data?.open_refills],
    ["/inventory/movements", ArrowUpDown, "Stock Movements", "Every change to stock, with who, when and why"],
    ["/inventory/locations", MapPin, "Locations", "Which range lives on which rack and shelves"],
  ];
  const cards = [["/inventory/rack-masters", LayoutGrid, "Rack Masters", data ? `${num(data.rack_masters)} ranges with a Rack Master` : "…"], ["/inventory/placements", MapPin, "Placements", "Floor, rack, shelf from–to"]];

  return (
    <>
      <PageHead back={false} title="Inventory Management" subtitle="All stock in the building, split into running stock (picked from) and reserve stock (the two godowns). Every change is a movement with a reason." />
      <details className="vw-card mb-4 px-4 py-3 text-[13px] text-slate-600">
        <summary className="cursor-pointer font-semibold text-slate-700"><Info size={15} className="inline mr-1.5 -mt-0.5 text-blue-600" />How inventory is split</summary>
        <ul className="list-disc pl-5 mt-2 space-y-1">
          <li><b>Running stock</b> sits on the racks on floors 1–3, a block of shelves per range. Orders are picked from here.</li>
          <li><b>Reserve stock</b> is in Godown 1 (4th floor) and Godown 2 (ground floor), in the same building. It refills running stock.</li>
          <li>Available to sell = running + reserve − pairs reserved for confirmed orders.</li>
          <li>Refillers check reserve once a day; a power that runs out on the floors is usually refilled the same day.</li>
        </ul>
      </details>
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3 mb-4">
        <Kpi label="Running stock · floors 1–3" value={own(data?.running)} hint="pairs on the picking racks" accent="blue" />
        <Kpi label="Reserve stock · godowns" value={own(data?.reserve)} hint={!data ? "" : data.owner ? `Godown 1 ${num(data.godown1)} · Godown 2 ${num(data.godown2)}` : "quantities are shown to the owner only"} accent="green" />
        <Kpi label="Reserved for orders" value={any(data?.reserved)} hint="confirmed, not yet picked" accent="purple" />
        <Kpi label="Available to sell" value={own(data?.available)} hint="running + reserve − reserved" accent="green" tone="good" />
        <Kpi label="Empty on the floors" value={any(data?.empty_powers)} hint="powers with pairs only in reserve" accent="orange" tone="warn" />
      </div>
      <div className="vw-card overflow-hidden divide-y divide-slate-100 mb-3" style={{ padding: 0 }}>
        {list.map(([to, Icon, title, text, count]) => (
          <Link key={to} to={to} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50">
            <Icon size={17} className="text-blue-600 shrink-0" />
            <span className="flex-1 min-w-0"><span className="block text-[14px] font-semibold text-slate-900">{title}</span><span className="block text-[12.5px] text-slate-500">{text}</span></span>
            {count > 0 && <span className="text-[14px] font-semibold text-slate-700 tabular-nums">{num(count)}</span>}
            <ChevronRight size={16} className="text-slate-300 shrink-0" />
          </Link>
        ))}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {cards.map(([to, Icon, title, text]) => (
          <Link key={to} to={to} className="vw-card px-4 py-4 hover:bg-slate-50 block">
            <span className="flex items-center gap-3"><span className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 grid place-items-center"><Icon size={16} /></span><b className="text-[14.5px] text-slate-900">{title}</b></span>
            <span className="block text-[12.5px] text-slate-500 mt-3">{text}</span>
          </Link>
        ))}
      </div>
    </>
  );
}
