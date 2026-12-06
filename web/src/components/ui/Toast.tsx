"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Icon } from "./icons";

interface ToastItem {
  id: number;
  tone: "success" | "danger";
  message: string;
}

interface ToastApi {
  success: (message: string) => void;
  error: (message: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const push = useCallback((tone: ToastItem["tone"], message: string) => {
    const id = nextId.current++;
    setItems((list) => [...list.slice(-2), { id, tone, message }]);
    window.setTimeout(() => setItems((list) => list.filter((item) => item.id !== id)), 5000);
  }, []);

  const value = useMemo<ToastApi>(
    () => ({ success: (m) => push("success", m), error: (m) => push("danger", m) }),
    [push],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex flex-col items-center gap-2 px-4 md:bottom-6"
      >
        {items.map((item) => (
          <div
            key={item.id}
            role="status"
            className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-lg border border-line bg-surface p-3.5 text-sm shadow-lg"
          >
            <span className={cn("mt-0.5", item.tone === "success" ? "text-accent-text" : "text-danger-text")}>
              <Icon name={item.tone === "success" ? "check" : "alert"} />
            </span>
            <p className="flex-1">{item.message}</p>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast doit être utilisé dans <ToastProvider>.");
  return context;
}
