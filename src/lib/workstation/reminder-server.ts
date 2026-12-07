/**
 * Sends the study reminders that are due, for every user with a phone
 * subscribed. Called by the scheduler route every few minutes; each reminder
 * goes out at most once a day (ReminderSent).
 */
import type { CurrentUser } from "@/lib/auth";
import type { WeekStart } from "@/lib/dates";
import { prisma } from "@/lib/prisma";
import { sendPush, type PushPayload } from "@/lib/push";
import {
  dueReminders,
  reminderMessage,
  type ReminderContext,
  type ReminderKind,
} from "@/lib/workstation/reminders";
import { getExamChoices } from "@/lib/workstation/exam-server";
import { FRIDAY, localNow } from "@/lib/workstation/routine";
import { isTwoLectureFriday } from "@/lib/workstation/schedule";
import { getWorkstationData, type WorkstationData } from "@/lib/workstation/server";
import {
  SESSION_LEAD_MIN,
  dayType,
  dueSessions,
  nearSession,
  sessionKey,
  sessionMessage,
} from "@/lib/workstation/session-reminders";

/** Today's reminder context from the Study Station data. */
export function reminderContext(data: WorkstationData): ReminderContext {
  const today = data.now.dayKey;
  const day = data.schedule.days.find((d) => d.day === today);
  const phase: ReminderContext["phase"] =
    today < data.plan.startDay || !day
      ? "before"
      : today > data.schedule.planEnd && data.schedule.days.every((d) => d.day !== today)
        ? "after"
        : day.phase === "revision"
          ? "revision"
          : "learning";
  const week = data.progress.find((w) => w.status === "current");
  return {
    weekday: data.now.weekday,
    phase,
    items: data.today,
    dailyExamTaken: data.exams.some((e) => e.kind === "DAILY" && e.day === today),
    bufferDays: data.schedule.bufferDays,
    week: week
      ? { done: week.done, plannedToDate: week.plannedToDate, planned: week.planned }
      : null,
  };
}

/** Sends a payload to all of a user's phones; drops subscriptions that no longer exist. */
export async function pushToUser(userId: string, payload: PushPayload) {
  const subs = await prisma.pushSubscription.findMany({ where: { userId } });
  let sent = 0;
  const errors: string[] = [];
  for (const s of subs) {
    const r = await sendPush(s, payload);
    if (r.ok) {
      sent += 1;
      if (s.lastError) {
        await prisma.pushSubscription.update({ where: { id: s.id }, data: { lastError: null } });
      }
    } else if (r.gone) {
      await prisma.pushSubscription.delete({ where: { id: s.id } }).catch(() => undefined);
    } else {
      errors.push(r.error);
      await prisma.pushSubscription.update({ where: { id: s.id }, data: { lastError: r.error } });
    }
  }
  return { devices: subs.length, sent, errors };
}

export type RunResult = { users: number; sent: { userId: string; kind: ReminderKind | string }[] };

export async function runReminders(at = new Date()): Promise<RunResult> {
  const profiles = await prisma.profile.findMany({
    where: { remindersOn: true, pushSubscriptions: { some: {} } },
    select: {
      id: true,
      email: true,
      timezone: true,
      weekStartsOn: true,
      morningMin: true,
      eveningMin: true,
    },
  });
  const result: RunResult = { users: profiles.length, sent: [] };
  for (const p of profiles) {
    const now = localNow(at, p.timezone);
    const sentToday = await prisma.reminderSent.findMany({
      where: { userId: p.id, day: now.dayKey },
      select: { kind: true },
    });
    const due = dueReminders(now.minute, p, new Set(sentToday.map((r) => r.kind)));
    const user: CurrentUser = {
      id: p.id,
      email: p.email,
      timezone: p.timezone,
      weekStartsOn: p.weekStartsOn as WeekStart,
    };
    result.sent.push(...(await sendSessionReminders(user, at)));
    if (due.length === 0) continue;

    const data = await getWorkstationData(user, at);
    if (!data) continue;
    const ctx = reminderContext(data);
    // Only the latest due reminder: a late run never sends the morning one at night.
    const kind = due.at(-1)!;
    const message = reminderMessage(kind, ctx);
    // Claim the reminder first, so two overlapping runs cannot both send it.
    const claimed = await prisma.reminderSent
      .createMany({
        data: due.map((k) => ({ userId: p.id, kind: k, day: now.dayKey })),
        skipDuplicates: true,
      })
      .then((r) => r.count > 0);
    if (!claimed || !message) continue;
    await pushToUser(p.id, { ...message, tag: `${kind}-${now.dayKey}` });
    result.sent.push({ userId: p.id, kind });
  }
  return result;
}

/**
 * Pushes SESSION_LEAD_MIN minutes before each study session of the day's
 * timetable. The plan is read as it will be when the session starts, so the
 * 5:20 am question bank and the 8:30 am exams find the right study day.
 */
async function sendSessionReminders(user: CurrentUser, at: Date) {
  const start = new Date(at.getTime() + SESSION_LEAD_MIN * 60_000);
  const now = localNow(start, user.timezone);
  if (!nearSession(now.minute)) return [];
  const data = await getWorkstationData(user, start);
  if (!data) return [];
  const ctx = reminderContext(data);
  if (ctx.phase !== "learning" && ctx.phase !== "revision") return [];
  const type = dayType({
    phase: ctx.phase,
    holiday: data.isHoliday,
    friday: now.weekday === FRIDAY,
    twoLectureFriday: isTwoLectureFriday(now.dayKey, data.plan.startDay),
  });
  const sent = await prisma.reminderSent.findMany({
    where: { userId: user.id, day: now.dayKey, kind: { startsWith: "session-" } },
    select: { kind: true },
  });
  const due = dueSessions(type, now.minute, new Set(sent.map((r) => r.kind)));
  const out: { userId: string; kind: string }[] = [];
  for (const session of due) {
    const dailyExamsDue =
      session.kind === "exams"
        ? (await getExamChoices(user, data.plan.id, start)).topics
            .filter((t) => t.dailyDue)
            .map((t) => t.lecture)
        : [];
    const message = sessionMessage(session, { type, items: data.today, dailyExamsDue });
    const kind = sessionKey(session);
    // Claim it first (also when there is nothing to send), so overlapping runs cannot both send it.
    const claimed = await prisma.reminderSent
      .createMany({ data: [{ userId: user.id, kind, day: now.dayKey }], skipDuplicates: true })
      .then((r) => r.count > 0);
    if (!claimed || !message) continue;
    await pushToUser(user.id, { ...message, tag: `${kind}-${now.dayKey}` });
    out.push({ userId: user.id, kind });
  }
  return out;
}
