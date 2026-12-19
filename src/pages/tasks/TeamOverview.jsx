// Interaction › Team Overview (manual 7.6; simulator ROUTES.team + its department change).
// Owners and reviewers only. The team by department and, for each person, open, overdue, in
// progress, dispute and done-waiting-to-close tasks. A reviewer sees only their modules' departments.
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { taskService } from "@/services/taskService";
import { notify } from "@/lib/notify";
import { roleLabel } from "@/lib/roles";

export function TeamOverview() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => { taskService.team().then((r) => setD(r.data)).catch((e) => { setErr(e.message || "Could not load the team."); notify.error(e.message || "Could not load the team."); }); }, []);
  if (err) return <div className="vw-card p-8 text-center text-[13px] text-slate-500">{err}</div>;
  if (!d) return <div className="vw-card p-8 flex items-center justify-center gap-2 text-[13px] text-slate-500"><Loader2 size={15} className="animate-spin" /> Loading…</div>;
  const head = ["ID", "Role", "Open (assigned)", "Overdue", "In progress", "Dispute", "Done · waiting to close", "Open tasks they created"];
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-[22px] font-bold text-slate-900">Team Overview</h1>
        <p className="text-[13px] text-slate-500">Every ID and its open work. Done means the person finished it and the creator still has to close it.</p>
      </div>
      <div className="vw-card p-4 flex flex-wrap gap-6">
        {d.departments.map((dep) => <div key={dep}><b className="text-[13px]">{dep}</b><div className="text-[12px] text-slate-500">{d.rows.filter((r) => r.department === dep).map((r) => r.name).join(", ")}</div></div>)}
      </div>
      <div className="vw-card overflow-auto">
        <table className="w-full text-[13px]">
          <thead className="bg-slate-50"><tr>{head.map((h, i) => <th key={h} className={`px-3 py-2 text-[12px] text-slate-500 font-semibold whitespace-nowrap ${i > 1 ? "text-right" : "text-left"}`}>{h}</th>)}</tr></thead>
          <tbody>
            {d.rows.map((r) => (
              <tr key={r._id} className="border-t border-slate-100">
                <td className="px-3 py-2"><div className="flex items-center gap-2"><span className="grid place-items-center w-7 h-7 rounded-full bg-blue-50 text-blue-700 text-[11px] font-bold">{r.name.slice(0, 1).toUpperCase()}</span><b>{r.name}</b></div></td>
                <td className="px-3 py-2 text-[12px]">{roleLabel(r.role)} · {r.department}</td>
                <td className="px-3 py-2 text-right tabular-nums">{r.open}</td>
                <td className="px-3 py-2 text-right tabular-nums" style={r.overdue ? { color: "var(--down)", fontWeight: 700 } : undefined}>{r.overdue}</td>
                <td className="px-3 py-2 text-right tabular-nums">{r.progress}</td>
                <td className="px-3 py-2 text-right tabular-nums">{r.dispute}</td>
                <td className="px-3 py-2 text-right tabular-nums">{r.done}</td>
                <td className="px-3 py-2 text-right tabular-nums">{r.made}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="rounded-lg bg-slate-50 border border-slate-100 p-3 text-[12px] text-slate-600">{d.only ? `You see your own department's team: ${d.only.join(", ")}.` : "Organised by department. Reviewers see only their own department."}</div>
    </div>
  );
}
