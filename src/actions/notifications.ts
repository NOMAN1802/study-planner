"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { pushConfigured } from "@/lib/push";
import { pushToUser } from "@/lib/workstation/reminder-server";
import {
  officeDigestSchema,
  pushSubscriptionSchema,
  reminderTimesSchema,
} from "@/schemas/notifications";

type Result = { error?: string; ok?: boolean };

/** Saves this phone's push subscription for the signed-in user. */
export async function savePushSubscription(subscription: unknown, device: string): Promise<Result> {
  const user = await requireUser();
  const parsed = pushSubscriptionSchema.safeParse(subscription);
  if (!parsed.success) return { error: "This browser sent an invalid subscription." };
  const { endpoint, keys } = parsed.data;
  const label = device.slice(0, 80) || null;
  await prisma.pushSubscription.upsert({
    where: { endpoint },
    create: { userId: user.id, endpoint, p256dh: keys.p256dh, auth: keys.auth, device: label },
    update: {
      userId: user.id,
      p256dh: keys.p256dh,
      auth: keys.auth,
      device: label,
      lastError: null,
    },
  });
  revalidatePath("/settings");
  return { ok: true };
}

/** Removes a phone (this one, or one listed in Settings). */
export async function removePushSubscription(endpoint: string): Promise<Result> {
  const user = await requireUser();
  await prisma.pushSubscription.deleteMany({ where: { userId: user.id, endpoint } });
  revalidatePath("/settings");
  return { ok: true };
}

export async function saveReminderTimes(input: {
  morning: string;
  evening: string;
  on: boolean;
}): Promise<Result> {
  const user = await requireUser();
  const parsed = reminderTimesSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the times." };
  await prisma.profile.update({
    where: { id: user.id },
    data: {
      morningMin: parsed.data.morning,
      eveningMin: parsed.data.evening,
      remindersOn: parsed.data.on,
    },
  });
  revalidatePath("/settings");
  return { ok: true };
}

/** The morning office digest: on/off and its time. */
export async function saveOfficeDigest(input: { time: string; on: boolean }): Promise<Result> {
  const user = await requireUser();
  const parsed = officeDigestSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the time." };
  await prisma.profile.update({
    where: { id: user.id },
    data: { officeDigestMin: parsed.data.time, officeDigestOn: parsed.data.on },
  });
  revalidatePath("/settings");
  return { ok: true };
}

const hhmm = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** Sends a test notification to every phone of the signed-in user. */
export async function sendTestNotification(): Promise<Result> {
  const user = await requireUser();
  if (!pushConfigured()) return { error: "Push is not set up on the server yet." };
  const profile = await prisma.profile.findUniqueOrThrow({
    where: { id: user.id },
    select: { morningMin: true, eveningMin: true, remindersOn: true },
  });
  const r = await pushToUser(user.id, {
    title: "🔔 Study Station",
    body: profile.remindersOn
      ? `Test notification. Reminders are on (${hhmm(profile.morningMin)} and ${hhmm(profile.eveningMin)}).`
      : "Test notification. Daily reminders are off.",
    url: "/work-station",
    tag: "test",
  });
  revalidatePath("/settings");
  if (r.devices === 0) return { error: "No phone is turned on yet." };
  if (r.sent === 0) return { error: `Sending failed: ${r.errors[0] ?? "the phone was removed"}` };
  return { ok: true };
}
