"use client";

import { useEffect, useRef, useState } from "react";
import type { AlertSeverity } from "@/lib/order-production-alerts";

const SOUND_KEY = "sf-prod-alert-sound";

function beep(severity: AlertSeverity) {
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = severity === "critical" ? 880 : severity === "urgent" ? 660 : 520;
    gain.gain.value = 0.04;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    const pulses = severity === "critical" ? 3 : severity === "urgent" ? 2 : 1;
    let i = 0;
    const tick = () => {
      i += 1;
      gain.gain.setTargetAtTime(0.04, ctx.currentTime, 0.01);
      setTimeout(() => {
        gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05);
        if (i < pulses) setTimeout(tick, 180);
        else setTimeout(() => ctx.close(), 200);
      }, 120);
    };
    tick();
  } catch {
    /* browser blocked audio */
  }
}

export function AdminProductionSound({
  labels,
}: {
  labels: { enableSound: string; muteSound: string; soundHint: string };
}) {
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [worst, setWorst] = useState<AlertSeverity | null>(null);
  const lastBeep = useRef(0);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      try {
        setSoundEnabled(localStorage.getItem(SOUND_KEY) === "1");
      } catch {
        /* ignore */
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch("/api/admin/production-alerts", { cache: "no-store" });
        const json = (await res.json()) as { ok?: boolean; worst?: AlertSeverity | null };
        if (active && json.ok) setWorst(json.worst ?? null);
      } catch {
        /* keep last known severity */
      }
    };
    void load();
    const id = window.setInterval(() => void load(), 50_000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, []);

  useEffect(() => {
    function tick() {
      if (!soundEnabled || !worst || worst === "reminder") return;
      const now = Date.now();
      if (now - lastBeep.current < 45_000) return;
      lastBeep.current = now;
      beep(worst);
    }
    tick();
    const id = window.setInterval(tick, 50_000);
    return () => window.clearInterval(id);
  }, [soundEnabled, worst]);

  function toggleSound() {
    const next = !soundEnabled;
    setSoundEnabled(next);
    try {
      localStorage.setItem(SOUND_KEY, next ? "1" : "0");
    } catch {
      /* ignore */
    }
    if (next && worst && worst !== "reminder") beep(worst);
  }

  return (
    <div className="admin-sound">
      <button
        type="button"
        className={`admin-btn admin-btn-sm ${soundEnabled ? "" : "secondary"} admin-sound-btn`}
        aria-pressed={soundEnabled}
        title={labels.soundHint}
        onClick={toggleSound}
      >
        {soundEnabled ? labels.muteSound : labels.enableSound}
      </button>
    </div>
  );
}
