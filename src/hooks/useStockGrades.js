import { useEffect, useState } from "react";
import { settingsService } from "@/services/settingsService";

// Stock grades from Settings › Stock grades, in order: [{ code, name, note }].
export function useStockGrades() {
  const [grades, setGrades] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    settingsService
      .getStockGrades()
      .then((res) => {
        if (!cancelled && res.error === false) setGrades(res.data || []);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return { grades, loading };
}

export const gradeLabel = (g) => (g.name && g.name !== g.code ? `${g.code} · ${g.name}` : g.code);
