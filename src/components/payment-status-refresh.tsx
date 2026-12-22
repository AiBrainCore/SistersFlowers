"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Recheck an unpaid pay page so a confirmed transfer can record purchase. */
export function PaymentStatusRefresh({ active }: { active: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const started = Date.now();
    const timer = window.setInterval(() => {
      if (Date.now() - started > 10 * 60 * 1000) {
        window.clearInterval(timer);
        return;
      }
      router.refresh();
    }, 8000);
    return () => window.clearInterval(timer);
  }, [active, router]);
  return null;
}
