"use client";

import { useState } from "react";
import styles from "./shopping.module.css";

export function CopyFeedLink({
  url,
  label,
  copy,
  copied,
  failed,
  open,
}: {
  url: string;
  label: string;
  copy: string;
  copied: string;
  failed: string;
  open: string;
}) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  async function onCopy() {
    try {
      await navigator.clipboard.writeText(url);
      setState("copied");
      window.setTimeout(() => setState("idle"), 2000);
    } catch {
      setState("failed");
    }
  }

  return (
    <div>
      <div className={styles.linkActions}>
        <button
          type="button"
          className={styles.copy}
          onClick={onCopy}
          aria-label={`${copy}: ${label}`}
          title={url}
        >
          <span aria-live="polite">{state === "copied" ? copied : copy}</span>
        </button>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${open}: ${label}`}
          title={url}
        >
          {open}
        </a>
      </div>
      {state === "failed" ? (
        <p className={styles.error} role="alert">
          {failed}
        </p>
      ) : null}
    </div>
  );
}
