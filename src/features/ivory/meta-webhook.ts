import { metaAppSecret, metaMessengerEnabled, metaVerifyToken, verifyMetaSignature } from "./channels";
import { danangMessengerEvents } from "./meta";

type Events = ReturnType<typeof danangMessengerEvents>;
export type ScheduleMessengerWork = (work: () => Promise<void>) => void;

/**
 * Authenticate and validate first; schedule only the approved page events.
 * The route must never await catalog queries or Meta outbound network requests.
 */
export async function handleMetaWebhookPost(
  request: Request,
  schedule: ScheduleMessengerWork,
  processEvents: (events: Events) => Promise<void>,
): Promise<Response> {
  const secret = metaAppSecret();
  if (!secret || !metaVerifyToken()) return Response.json({ ok: false, error: "not_configured" }, { status: 503 });
  const rawBody = await request.text();
  if (!verifyMetaSignature(rawBody, request.headers.get("x-hub-signature-256"), secret)) {
    return Response.json({ ok: false, error: "bad_signature" }, { status: 401 });
  }

  let payload: unknown;
  try { payload = JSON.parse(rawBody); }
  catch { return Response.json({ ok: false, error: "bad_json" }, { status: 400 }); }

  if (!metaMessengerEnabled()) return Response.json({ ok: true, ignored: true });
  const events = danangMessengerEvents(payload);
  if (events.length) {
    // Next.js after() runs on the self-hosted server after the HTTP response.
    // Database provider-ID claims inside the worker still suppress replays.
    schedule(async () => {
      try { await processEvents(events); }
      catch { console.error("[ivory] Messenger post-response processing failed"); }
    });
  }
  return Response.json({ ok: true });
}
