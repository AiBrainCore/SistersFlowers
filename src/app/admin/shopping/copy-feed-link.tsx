"use client";

import { useState } from "react";
import styles from "./shopping.module.css";

export function CopyFeedLink({
  url,
  label,
  copy,
  copied,
  failed,
}: {
  url: string;
  label: string;
  copy: string;
  copied: string;
  failed: string;
}) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  async function onCopy() {
    try {
      try {
        await navigator.clipboard.writeText(url);
      } catch {
        const area = document.createElement("textarea");
        area.value = url;
        area.setAttribute("readonly", "");
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        try {
          area.select();
          if (!document.execCommand("copy")) {
            throw new Error("Copy failed");
          }
        } finally {
          area.remove();
        }
      }
      setState("copied");
      window.setTimeout(() => setState("idle"), 2000);
    } catch {
      setState("failed");
    }
  }

  return (
    <div className={styles.linkCell}>
      <a
        className={styles.url}
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        title={url}
      >
        {url.replace(/^https:\/\//, "")}
      </a>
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
      </div>
      {state === "failed" ? (
        <p className={styles.error} role="alert">
          {failed}
        </p>
      ) : null}
    </div>
  );
}
