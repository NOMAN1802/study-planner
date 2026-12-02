import { sendNotification, setVapidDetails, WebPushError } from "web-push";

/** A stored push subscription (what the browser's PushSubscription serialises to). */
export type PushTarget = { endpoint: string; p256dh: string; auth: string };
export type PushPayload = { title: string; body: string; url: string; tag?: string };
export type PushResult = { ok: true } | { ok: false; gone: boolean; error: string };

let configured = false;

/** Whether the VAPID keys are set (push is off without them, e.g. in tests). */
export function pushConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

function configure() {
  if (configured) return;
  setVapidDetails(
    process.env.VAPID_SUBJECT ?? "https://habit-tracker-rose-nine.vercel.app",
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!,
  );
  configured = true;
}

/** Sends one notification. `gone` means the subscription no longer exists and should be removed. */
export async function sendPush(target: PushTarget, payload: PushPayload): Promise<PushResult> {
  if (!pushConfigured()) return { ok: false, gone: false, error: "Push keys are not set" };
  configure();
  try {
    await sendNotification(
      { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
      JSON.stringify(payload),
      { TTL: 4 * 60 * 60, urgency: "high" },
    );
    return { ok: true };
  } catch (e) {
    if (e instanceof WebPushError) {
      return {
        ok: false,
        gone: e.statusCode === 404 || e.statusCode === 410,
        error: `${e.statusCode}: ${e.body || e.message}`.slice(0, 300),
      };
    }
    return { ok: false, gone: false, error: e instanceof Error ? e.message : String(e) };
  }
}
