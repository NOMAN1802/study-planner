import { z } from "zod";

/** A browser PushSubscription as JSON (endpoint + keys). */
export const pushSubscriptionSchema = z.object({
  endpoint: z.url().max(1000),
  keys: z.object({
    p256dh: z.string().min(1).max(200),
    auth: z.string().min(1).max(100),
  }),
});

const time = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time like 05:20")
  .transform((t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)));

export const reminderTimesSchema = z
  .object({ morning: time, evening: time, on: z.boolean() })
  .refine((v) => v.morning < v.evening, {
    message: "The morning reminder must come before the evening one",
    path: ["evening"],
  });

export const officeDigestSchema = z.object({ time, on: z.boolean() });
