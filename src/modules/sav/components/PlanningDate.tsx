"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

const DateContext = createContext<{ displayed: string; setDate: (date: string | null) => void } | null>(null);

function localDate(): string {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function PlanningDateProvider({ children }: { children: ReactNode }) {
  const [date, setDate] = useState<string | null>(null);
  const [today, setToday] = useState("");
  useEffect(() => {
    setToday(localDate());
    const timer = window.setInterval(() => setToday(localDate()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return <DateContext.Provider value={{ displayed: date ?? today, setDate }}>{children}</DateContext.Provider>;
}

export function PlanningDateLabel() {
  const displayed = useContext(DateContext)?.displayed;
  return <span className="text-slate-300">Date active : {displayed ? new Date(`${displayed}T12:00:00`).toLocaleDateString("fr-FR") : "…"}</span>;
}

export function usePlanningDate(date: string) {
  const setDate = useContext(DateContext)?.setDate;
  useEffect(() => {
    if (!setDate) return;
    setDate(date || null);
    return () => setDate(null);
  }, [date, setDate]);
}
