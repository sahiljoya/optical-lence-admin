import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";

// Long lists show 50 rows at a time (manual section 5.3). Under the table: "Showing 50 of 256",
// then "Show 50 more" and "Show all 256". The page's own search and filters still look through
// every row, because they are sent to the server, not applied to the rows on screen.
export const PAGE_STEP = 50;

// How many rows a list asks the server for. Starts at 50; "Show 50 more" adds 50, "Show all"
// asks for every row. When a filter or the search changes (resetKeys) it goes back to 50.
// `growing` is true while more rows load, so the page can keep the rows it already shows.
// `step`: rows per load (50; the Orders list uses 100, as the simulator does).
export function useShowMore(resetKeys = [], step = PAGE_STEP) {
  const [limit, setLimit] = useState(step);
  const [growing, setGrowing] = useState(false);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    setLimit(step);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, resetKeys);
  return {
    limit,
    growing,
    more: () => { setGrowing(true); setLimit((l) => l + step); },
    all: (total) => { setGrowing(true); setLimit(Math.max(Number(total) || 0, step)); },
    done: () => setGrowing(false),
  };
}

// `compact`: for a narrow column (always stacked).
export function ShowMore({ shown, total, onMore, onAll, loading = false, noun = "", compact = false, step = PAGE_STEP }) {
  if (!total || shown >= total) {
    if (!total) return null;
    return (
      <div className="px-4 py-3 border-t border-slate-100 text-[12px] sm:text-[13px] text-slate-500">
        Showing all <b className="text-slate-700">{total.toLocaleString("en-IN")}</b>{noun ? ` ${noun}` : ""}.
      </div>
    );
  }
  const next = Math.min(step, total - shown);
  return (
    <div className={`px-4 py-3 border-t border-slate-100 flex flex-col gap-2 ${compact ? "" : "sm:flex-row sm:items-center sm:gap-3"}`}>
      <span className="text-[12px] sm:text-[13px] text-slate-500 flex-1">
        Showing <b className="text-slate-700">{shown.toLocaleString("en-IN")}</b> of <b className="text-slate-700">{total.toLocaleString("en-IN")}</b>{noun ? ` ${noun}` : ""}. Use the search box above to find one quickly.
      </span>
      <div className="flex gap-2 shrink-0">
        {loading && <Loader2 size={16} className="animate-spin text-slate-400 self-center" />}
        <button type="button" disabled={loading} onClick={onMore} className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer">
          Show {next.toLocaleString("en-IN")} more
        </button>
        <button type="button" disabled={loading} onClick={onAll} className="h-9 px-4 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer">
          Show all {total.toLocaleString("en-IN")}
        </button>
      </div>
    </div>
  );
}
