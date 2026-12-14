"use client";

import { useSyncExternalStore, useState } from "react";

type PlayerState = {
  activeId: string | null;
  status: "idle" | "loading" | "playing";
  error: string | null;
  durationMs: number | null;
  fitsCue: boolean | null;
};

let player: PlayerState = {
  activeId: null,
  status: "idle",
  error: null,
  durationMs: null,
  fitsCue: null,
};
let current: HTMLAudioElement | null = null;
let currentUrl: string | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function setPlayer(next: PlayerState) {
  player = next;
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function snapshot() {
  return player;
}

function stopPlayback() {
  current?.pause();
  current = null;
  if (currentUrl) URL.revokeObjectURL(currentUrl);
  currentUrl = null;
  setPlayer({ activeId: null, status: "idle", error: null, durationMs: null, fitsCue: null });
}

export function ReadAloudButton({
  id,
  text,
  language,
  cueDurationMs,
  labels,
}: {
  id: string;
  text: string;
  language: string;
  cueDurationMs?: number;
  labels: {
    speak: string;
    stop: string;
    loading: string;
    disabled: string;
    failed: string;
    fits: string;
    overflows: string;
    duration: string;
  };
}) {
  const state = useSyncExternalStore(subscribe, snapshot, snapshot);
  const [localError, setLocalError] = useState<string | null>(null);
  const active = state.activeId === id;
  const loading = active && state.status === "loading";
  const playing = active && state.status === "playing";

  async function onClick() {
    setLocalError(null);
    if (playing || loading) {
      stopPlayback();
      return;
    }
    stopPlayback();
    setPlayer({ activeId: id, status: "loading", error: null, durationMs: null, fitsCue: null });
    try {
      const response = await fetch("/api/admin/animation/read-aloud", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          language,
          voiceId: "eve",
          cueDurationMs: cueDurationMs || undefined,
        }),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        const message =
          payload?.error === "paid_generation_disabled" || payload?.error === "voice_key_missing"
            ? labels.disabled
            : labels.failed;
        setPlayer({ activeId: id, status: "idle", error: message, durationMs: null, fitsCue: null });
        setLocalError(message);
        return;
      }
      const durationHeader = response.headers.get("X-Voice-Duration-Ms");
      const fitsHeader = response.headers.get("X-Voice-Fits-Cue");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      current = audio;
      currentUrl = url;
      audio.addEventListener("ended", () => {
        if (current === audio) stopPlayback();
      });
      setPlayer({
        activeId: id,
        status: "playing",
        error: null,
        durationMs: durationHeader ? Number(durationHeader) : null,
        fitsCue: fitsHeader == null ? null : fitsHeader === "1",
      });
      await audio.play();
    } catch {
      stopPlayback();
      setLocalError(labels.failed);
      setPlayer({ activeId: id, status: "idle", error: labels.failed, durationMs: null, fitsCue: null });
    }
  }

  const shownError = localError || (active ? state.error : null);

  return (
    <div className="admin-animation-inline">
      <button
        className="admin-btn secondary admin-animation-speak"
        type="button"
        onClick={() => void onClick()}
        aria-label={playing || loading ? labels.stop : labels.speak}
        disabled={!text.trim()}
      >
        <span aria-hidden="true">{loading ? "…" : playing ? "■" : "▶"}</span>
        <span>{loading ? labels.loading : playing ? labels.stop : labels.speak}</span>
      </button>
      {active && state.durationMs != null ? (
        <span>
          {labels.duration}: {state.durationMs} ms
          {state.fitsCue == null ? "" : ` · ${state.fitsCue ? labels.fits : labels.overflows}`}
        </span>
      ) : null}
      {shownError ? <span className="admin-animation-error">{shownError}</span> : null}
    </div>
  );
}

export function ReadAloudForm({
  labels,
}: {
  labels: {
    speak: string;
    stop: string;
    loading: string;
    disabled: string;
    failed: string;
    fits: string;
    overflows: string;
    duration: string;
    text: string;
    language: string;
    cue: string;
    hint: string;
  };
}) {
  const [text, setText] = useState("");
  const [language, setLanguage] = useState("vi");
  const [cue, setCue] = useState("");
  const cueDurationMs = cue ? Number(cue) : undefined;

  return (
    <div className="admin-animation-stack">
      <p>{labels.hint}</p>
      <label className="admin-field">
        <span>{labels.text}</span>
        <textarea value={text} onChange={(event) => setText(event.target.value)} maxLength={15000} />
      </label>
      <label className="admin-field">
        <span>{labels.language}</span>
        <select value={language} onChange={(event) => setLanguage(event.target.value)}>
          <option value="vi">VI</option>
          <option value="en">EN</option>
          <option value="ru">RU</option>
          <option value="ko">KO</option>
          <option value="zh">ZH</option>
        </select>
      </label>
      <label className="admin-field">
        <span>{labels.cue}</span>
        <input
          type="number"
          min={200}
          max={45000}
          value={cue}
          onChange={(event) => setCue(event.target.value)}
        />
      </label>
      <ReadAloudButton
        id="episode-preview"
        text={text}
        language={language}
        cueDurationMs={Number.isFinite(cueDurationMs) ? cueDurationMs : undefined}
        labels={labels}
      />
    </div>
  );
}
