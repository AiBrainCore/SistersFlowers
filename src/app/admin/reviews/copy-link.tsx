"use client";

import { useState } from "react";
import styles from "./reviews.module.css";

export function CopyReviewFeedLink({
  url,
  copy,
  copied,
  failed,
}: {
  url: string;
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
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        try {
          area.select();
          if (!document.execCommand("copy")) throw new Error("Copy failed");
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
    <>
      <button type="button" className={styles.primary} onClick={onCopy}>
        <span aria-live="polite">{state === "copied" ? copied : copy}</span>
      </button>
      {state === "failed" ? (
        <span className={styles.error} role="alert">
          {failed}
        </span>
      ) : null}
    </>
  );
}
