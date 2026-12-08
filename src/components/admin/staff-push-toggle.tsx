"use client";

import { useEffect, useState, useTransition } from "react";
import {
  saveStaffPushSubscriptionAction,
  removeStaffPushSubscriptionAction,
  sendStaffPushTestAction,
} from "@/app/admin/push-actions";

export type StaffPushLabels = {
  enable: string;
  enabled: string;
  disable: string;
  unsupported: string;
  denied: string;
  iosHint: string;
  error: string;
  missingKeys: string;
  test: string;
  testOk: string;
  testNoDevice: string;
  testNoSubscribers: string;
  reenableHint: string;
};

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

function isIosSafari() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const iOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const webkit = /WebKit/.test(ua);
  return iOS && webkit;
}

export function StaffPushToggle({
  labels,
  initiallyEnabled,
}: {
  labels: StaffPushLabels;
  initiallyEnabled: boolean;
}) {
  const [supported, setSupported] = useState(true);
  const [permission, setPermission] = useState<
    NotificationPermission | "unknown"
  >("unknown");
  const [enabled, setEnabled] = useState(initiallyEnabled);
  const [hint, setHint] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const ok =
      typeof window !== "undefined" &&
      "serviceWorker" in navigator &&
      "PushManager" in window &&
      "Notification" in window;
    setSupported(ok);
    if (ok) {
      setPermission(Notification.permission);
    }
  }, []);

  async function enable() {
    setHint(null);
    try {
      if (!supported) {
        setHint(labels.unsupported);
        return;
      }

      const keyRes = await fetch("/api/admin/push/vapid", { cache: "no-store" });
      const keyJson = (await keyRes.json()) as { publicKey?: string | null };
      if (!keyJson.publicKey) {
        setHint(labels.missingKeys);
        return;
      }

      const permissionResult = await Notification.requestPermission();
      setPermission(permissionResult);
      if (permissionResult !== "granted") {
        setHint(labels.denied);
        return;
      }

      const reg = await navigator.serviceWorker.register("/admin-sw.js", {
        scope: "/",
      });
      await navigator.serviceWorker.ready;

      // Drop any old subscription so we always bind to the current VAPID public key.
      const existing = await reg.pushManager.getSubscription();
      if (existing) {
        try {
          await existing.unsubscribe();
        } catch {
          /* ignore */
        }
      }

      const subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(keyJson.publicKey),
      });

      const json = subscription.toJSON();
      if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
        setHint(labels.error);
        return;
      }

      startTransition(() => {
        void (async () => {
          try {
            const result = await saveStaffPushSubscriptionAction({
              endpoint: json.endpoint!,
              p256dh: json.keys!.p256dh!,
              auth: json.keys!.auth!,
              userAgent: navigator.userAgent,
            });
            if (!result.ok) {
              setHint(
                result.error === "missing_vapid"
                  ? labels.missingKeys
                  : labels.error,
              );
              return;
            }
            setEnabled(true);
            setHint(labels.reenableHint);
            if (
              isIosSafari() &&
              !window.matchMedia("(display-mode: standalone)").matches
            ) {
              setHint(labels.iosHint);
            }
          } catch {
            setHint(labels.error);
          }
        })();
      });
    } catch {
      setHint(labels.error);
    }
  }

  async function disable() {
    setHint(null);
    setEnabled(false);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/");
      const subscription = await reg?.pushManager.getSubscription();
      const endpoint = subscription?.endpoint;
      if (subscription) {
        try {
          await subscription.unsubscribe();
        } catch {
          /* browser may already be unsubscribed */
        }
      }

      startTransition(() => {
        void (async () => {
          try {
            if (endpoint) {
              const result = await removeStaffPushSubscriptionAction({
                endpoint,
              });
              if (!result.ok && result.error !== "auth") {
                setHint(labels.error);
              }
            }
          } catch {
            setHint(labels.error);
          }
        })();
      });
    } catch {
      setHint(labels.error);
    }
  }

  function sendTest() {
    setHint(null);
    startTransition(() => {
      void (async () => {
        try {
          const result = await sendStaffPushTestAction();
          if (!result.ok) {
            if (result.error === "missing_vapid") {
              setHint(labels.missingKeys);
            } else if (result.error === "no_device") {
              setHint(labels.testNoDevice);
            } else if (result.error === "no_subscribers") {
              setHint(labels.testNoSubscribers);
            } else {
              setHint(labels.error);
            }
            return;
          }
          setHint(labels.testOk.replace("{n}", String(result.sent)));
        } catch {
          setHint(labels.error);
        }
      })();
    });
  }

  if (!supported) {
    return (
      <div className="admin-push">
        <p className="admin-push-hint">{labels.unsupported}</p>
      </div>
    );
  }

  return (
    <div className="admin-push">
      {enabled ? (
        <>
          <p className="admin-push-status">{labels.enabled}</p>
          <div className="admin-push-actions">
            <button
              type="button"
              className="admin-btn admin-btn-sm admin-push-btn"
              disabled={pending}
              onClick={() => void sendTest()}
            >
              {labels.test}
            </button>
            <button
              type="button"
              className="admin-btn secondary admin-btn-sm admin-push-btn"
              disabled={pending}
              onClick={() => void disable()}
            >
              {labels.disable}
            </button>
          </div>
        </>
      ) : (
        <button
          type="button"
          className="admin-btn secondary admin-btn-sm admin-push-btn"
          disabled={pending || permission === "denied"}
          onClick={() => void enable()}
        >
          {labels.enable}
        </button>
      )}
      {permission === "denied" ? (
        <p className="admin-push-hint">{labels.denied}</p>
      ) : null}
      {hint ? <p className="admin-push-hint">{hint}</p> : null}
    </div>
  );
}
