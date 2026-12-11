"use client";

import { BellOff, BellRing, Smartphone } from "lucide-react";
import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import {
  removePushSubscription,
  savePushSubscription,
  saveOfficeDigest,
  saveReminderTimes,
  sendTestNotification,
} from "@/actions/notifications";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { SESSION_LEAD_MIN } from "@/lib/workstation/session-reminders";

export type PhoneDevice = { endpoint: string; device: string | null; lastError: string | null };

type Props = {
  publicKey: string | null;
  devices: PhoneDevice[];
  morning: string;
  evening: string;
  on: boolean;
  officeTime: string;
  officeOn: boolean;
};

type Support = "checking" | "supported" | "unsupported";

const noSubscribe = () => () => {};
const browserSupport = (): Support =>
  "serviceWorker" in navigator && "PushManager" in window && "Notification" in window
    ? "supported"
    : "unsupported";
const browserPermission = (): NotificationPermission =>
  "Notification" in window ? Notification.permission : "default";

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** A short name for this device, e.g. "Android · Chrome". */
function deviceLabel(): string {
  const ua = navigator.userAgent;
  const os = /Android/i.test(ua)
    ? "Android"
    : /iPhone|iPad/i.test(ua)
      ? "iPhone"
      : /Mac/i.test(ua)
        ? "Mac"
        : /Windows/i.test(ua)
          ? "Windows"
          : "Device";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /Firefox\//.test(ua)
      ? "Firefox"
      : /Chrome\//.test(ua)
        ? "Chrome"
        : /Safari\//.test(ua)
          ? "Safari"
          : "Browser";
  return `${os} · ${browser}`;
}

/**
 * Settings → Phone notifications: turn study reminders on for this phone,
 * send a test, set the two daily times, and see the phones that get them.
 */
export function PhoneNotifications({
  publicKey,
  devices,
  morning,
  evening,
  on,
  officeTime,
  officeOn,
}: Props) {
  const detected = useSyncExternalStore(noSubscribe, browserSupport, () => "checking" as const);
  const initialPermission = useSyncExternalStore(
    noSubscribe,
    browserPermission,
    () => "default" as const,
  );
  const [failed, setFailed] = useState(false);
  const support: Support = failed ? "unsupported" : detected;
  const [asked, setPermission] = useState<NotificationPermission | null>(null);
  const permission = asked ?? initialPermission;
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (detected !== "supported") return;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then((reg) => reg.pushManager.getSubscription())
      .then((sub) => setEndpoint(sub?.endpoint ?? null))
      .catch(() => setFailed(true));
  }, [detected]);

  const thisPhoneOn = endpoint !== null && devices.some((d) => d.endpoint === endpoint);
  const say = (tone: "ok" | "error", text: string) => setMessage({ tone, text });

  function turnOn() {
    if (!publicKey) return say("error", "Push is not set up on the server yet.");
    startTransition(async () => {
      try {
        const result = await Notification.requestPermission();
        setPermission(result);
        if (result !== "granted") {
          return say(
            "error",
            "Notifications are blocked. Allow them for this site in Chrome, then try again.",
          );
        }
        const reg = await navigator.serviceWorker.ready;
        const sub =
          (await reg.pushManager.getSubscription()) ??
          (await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(publicKey),
          }));
        const r = await savePushSubscription(sub.toJSON(), deviceLabel());
        if (r.error) return say("error", r.error);
        setEndpoint(sub.endpoint);
        say("ok", "Reminders are on for this phone. Send a test to check.");
      } catch (e) {
        say("error", e instanceof Error ? e.message : "Could not turn notifications on.");
      }
    });
  }

  function turnOff() {
    startTransition(async () => {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await removePushSubscription(sub.endpoint);
        await sub.unsubscribe();
      }
      setEndpoint(null);
      say("ok", "Reminders are off for this phone.");
    });
  }

  function test() {
    startTransition(async () => {
      const r = await sendTestNotification();
      if (r.error) say("error", r.error);
      else say("ok", "Test sent. It should appear within a few seconds.");
    });
  }

  function remove(target: string) {
    startTransition(async () => {
      await removePushSubscription(target);
      if (target === endpoint) setEndpoint(null);
    });
  }

  function saveTimes(form: FormData) {
    startTransition(async () => {
      const r = await saveReminderTimes({
        morning: String(form.get("morning") ?? ""),
        evening: String(form.get("evening") ?? ""),
        on: form.get("on") === "on",
      });
      if (r.error) say("error", r.error);
      else say("ok", "Reminder times saved.");
    });
  }

  function saveOffice(form: FormData) {
    startTransition(async () => {
      const r = await saveOfficeDigest({
        time: String(form.get("time") ?? ""),
        on: form.get("on") === "on",
      });
      if (r.error) say("error", r.error);
      else say("ok", "Office reminder saved.");
    });
  }

  return (
    <div className="flex flex-col gap-5" data-testid="phone-notifications">
      <p className="text-sm text-fg-muted">
        Study reminders arrive on your phone even when the app is closed: the morning one lists
        today&apos;s lectures (or the subject final / Friday&apos;s weekly exam), the evening one
        what is still open, including the daily, weekly and final exams. A push also comes{" "}
        {SESSION_LEAD_MIN} minutes before every study session in the routine: vocabulary, math, the
        lecture video and book, the next morning&apos;s question bank, the daily exam, and
        Friday&apos;s weekly revision and weekly exam.
      </p>

      <div className="flex flex-col gap-3 rounded-sm border border-border p-4">
        <p className="flex items-center gap-2 text-sm font-medium" data-testid="push-status">
          {thisPhoneOn ? (
            <>
              <BellRing className="size-4 text-accent" aria-hidden /> On for this phone
            </>
          ) : (
            <>
              <BellOff className="size-4 text-fg-muted" aria-hidden />
              {support === "unsupported"
                ? "This browser can't receive notifications"
                : permission === "denied"
                  ? "Notifications are blocked for this site"
                  : "Off for this phone"}
            </>
          )}
        </p>
        <div className="flex flex-wrap gap-2">
          {thisPhoneOn ? (
            <>
              <Button type="button" onClick={test} loading={pending}>
                Send a test notification
              </Button>
              <Button type="button" variant="secondary" onClick={turnOff} disabled={pending}>
                Turn off for this phone
              </Button>
            </>
          ) : (
            <Button
              type="button"
              onClick={turnOn}
              loading={pending}
              disabled={support !== "supported" || !publicKey}
            >
              Turn on for this phone
            </Button>
          )}
        </div>
        {message ? (
          <p
            role={message.tone === "error" ? "alert" : "status"}
            className={message.tone === "error" ? "text-sm text-danger" : "text-sm text-fg-muted"}
          >
            {message.text}
          </p>
        ) : null}
        {permission === "denied" ? (
          <p className="text-xs text-fg-muted">
            In Chrome: tap the icon left of the address → Permissions → Notifications → Allow.
          </p>
        ) : null}
      </div>

      <form action={saveTimes} className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-4">
          <Field id="reminder-morning" label="Morning reminder" hint="Today's lectures">
            <Input
              id="reminder-morning"
              name="morning"
              type="time"
              defaultValue={morning}
              required
            />
          </Field>
          <Field id="reminder-evening" label="Evening reminder" hint="What is still open">
            <Input
              id="reminder-evening"
              name="evening"
              type="time"
              defaultValue={evening}
              required
            />
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="on"
            defaultChecked={on}
            className="size-4 rounded-sm accent-(--accent)"
          />
          Send the daily reminders and a push {SESSION_LEAD_MIN} minutes before every session
        </label>
        <div>
          <Button type="submit" variant="secondary" disabled={pending}>
            Save times
          </Button>
        </div>
      </form>

      <form
        action={saveOffice}
        aria-label="Office reminder"
        className="flex flex-col gap-4 border-t border-border pt-4"
      >
        <Field
          id="office-digest-time"
          label="Office reminder"
          hint="Today's meetings, tasks due and overdue, and who is responsible. Not on Fridays; nothing is sent on a day with nothing due."
        >
          <Input
            id="office-digest-time"
            name="time"
            type="time"
            defaultValue={officeTime}
            required
            className="max-w-40"
          />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="on"
            defaultChecked={officeOn}
            className="size-4 rounded-sm accent-(--accent)"
          />
          Send the office reminder
        </label>
        <div>
          <Button type="submit" variant="secondary" disabled={pending}>
            Save office reminder
          </Button>
        </div>
      </form>

      {devices.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">Phones getting reminders</h3>
          <ul className="divide-y divide-border rounded-sm border border-border">
            {devices.map((d) => (
              <li key={d.endpoint} className="flex items-center gap-3 px-3 py-2 text-sm">
                <Smartphone className="size-4 shrink-0 text-fg-muted" aria-hidden />
                <span className="min-w-0 flex-1">
                  {d.device ?? "Phone"}
                  {d.endpoint === endpoint ? (
                    <span className="ml-2 text-xs text-fg-muted">(this one)</span>
                  ) : null}
                  {d.lastError ? (
                    <span className="block truncate text-xs text-danger">
                      Last error: {d.lastError}
                    </span>
                  ) : null}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => remove(d.endpoint)}
                  disabled={pending}
                >
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <details className="text-sm text-fg-muted">
        <summary className="cursor-pointer text-fg">How to set it up on Android</summary>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          <li>Open this site in Chrome on your phone and sign in.</li>
          <li>
            Chrome menu (⋮) → Install app (or Add to Home screen), then open it from the icon.
          </li>
          <li>Come back here and tap Turn on for this phone, then Allow.</li>
          <li>Tap Send a test notification: it appears at the top of the screen.</li>
        </ol>
      </details>
    </div>
  );
}
