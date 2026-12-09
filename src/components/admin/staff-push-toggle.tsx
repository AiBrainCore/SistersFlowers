"use client";

import { useEffect, useState, useTransition } from "react";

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
  testSendFailed: string;
  testError: string;
  sessionExpired: string;
  reenableHint: string;
};

type PushApiResult = {
  ok: boolean;
  error?: string;
  sent?: number;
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

async function postJson(url: string, body?: unknown): Promise<PushApiResult> {
  const res = await fetch(url, {
    method: "POST",
    cache: "no-store",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  try {
    return (await res.json()) as PushApiResult;
  } catch {
    return { ok: false, error: "server" };
  }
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
    if (!ok) return;

    setPermission(Notification.permission);

    // Trust this browser’s real subscription — DB alone can look “on” after a
    // VAPID key change while this phone is no longer bound.
    void (async () => {
      try {
        const reg = await navigator.serviceWorker.getRegistration("/");
        const sub = await reg?.pushManager.getSubscription();
        const live = Boolean(sub);
        setEnabled(live);
        if (initiallyEnabled && !live) {
          setHint(labels.reenableHint);
        }
      } catch {
        setEnabled(false);
      }
    })();
  }, [initiallyEnabled, labels.reenableHint]);

  async function enable() {
    setHint(null);
    try {
      if (!supported) {
        setHint(labels.unsupported);
        return;
      }

      const keyRes = await fetch("/api/admin/push/vapid", { cache: "no-store" });
      const keyJson = (await keyRes.json()) as {
        publicKey?: string | null;
        error?: string | null;
      };
      if (keyRes.status === 401 || keyJson.error === "auth") {
        setHint(labels.sessionExpired);
        return;
      }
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
      const replaceEndpoint = existing?.endpoint;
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
            const result = await postJson("/api/admin/push/subscribe", {
              endpoint: json.endpoint,
              p256dh: json.keys!.p256dh,
              auth: json.keys!.auth,
              userAgent: navigator.userAgent,
              replaceEndpoint,
            });
            if (!result.ok) {
              setHint(
                result.error === "missing_vapid"
                  ? labels.missingKeys
                  : result.error === "auth"
                    ? labels.sessionExpired
                    : labels.error,
              );
              return;
            }
            setEnabled(true);
            setHint(null);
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
            const result = await postJson(
              "/api/admin/push/unsubscribe",
              endpoint ? { endpoint } : { clearAll: true },
            );
            if (!result.ok && result.error !== "auth") {
              setHint(labels.error);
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
          // Ping only THIS phone — DB may still list old browsers/devices.
          const reg = await navigator.serviceWorker.getRegistration("/");
          const sub = await reg?.pushManager.getSubscription();
          if (!sub?.endpoint) {
            setEnabled(false);
            setHint(labels.testNoDevice);
            return;
          }

          const result = await postJson("/api/admin/push/test", {
            endpoint: sub.endpoint,
          });
          if (!result.ok) {
            if (result.error === "missing_vapid") {
              setHint(labels.missingKeys);
            } else if (result.error === "no_device") {
              setEnabled(false);
              setHint(labels.testNoDevice);
            } else if (result.error === "no_subscribers") {
              setEnabled(false);
              setHint(labels.testNoSubscribers);
            } else if (result.error === "send_failed") {
              setEnabled(false);
              setHint(labels.testSendFailed);
            } else if (result.error === "auth") {
              setHint(labels.sessionExpired);
            } else {
              setHint(labels.testError);
            }
            return;
          }
          setHint(labels.testOk);
        } catch {
          setHint(labels.testError);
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
