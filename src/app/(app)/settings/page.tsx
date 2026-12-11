import type { Metadata } from "next";
import { PhoneNotifications } from "@/components/settings/phone-notifications";
import { SettingsForm } from "@/components/settings/settings-form";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const hhmm = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser();
  const timezones = Intl.supportedValuesOf("timeZone");
  const [profile, devices] = await Promise.all([
    prisma.profile.findUniqueOrThrow({
      where: { id: user.id },
      select: {
        morningMin: true,
        eveningMin: true,
        remindersOn: true,
        officeDigestOn: true,
        officeDigestMin: true,
      },
    }),
    prisma.pushSubscription.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "asc" },
      select: { endpoint: true, device: true, lastError: true },
    }),
  ]);

  return (
    <div className="enter mx-auto w-full max-w-2xl">
      <section
        aria-labelledby="prefs-heading"
        className="rounded-sm border border-border bg-surface p-4 sm:p-6"
      >
        <h2 id="prefs-heading" className="mb-1 text-base font-medium">
          Preferences
        </h2>
        <p className="mb-5 text-sm text-fg-muted">
          Changing these moves period boundaries for future check-ins; past check-ins keep the
          period they were logged in.
        </p>
        <SettingsForm
          timezone={user.timezone}
          weekStartsOn={user.weekStartsOn}
          timezones={timezones}
        />
      </section>

      <section
        aria-labelledby="notifications-heading"
        className="mt-4 rounded-sm border border-border bg-surface p-4 sm:p-6"
        id="notifications"
      >
        <h2 id="notifications-heading" className="mb-1 text-base font-medium">
          Phone notifications
        </h2>
        <PhoneNotifications
          publicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? null}
          devices={devices}
          morning={hhmm(profile.morningMin)}
          evening={hhmm(profile.eveningMin)}
          on={profile.remindersOn}
          officeTime={hhmm(profile.officeDigestMin)}
          officeOn={profile.officeDigestOn}
        />
      </section>
    </div>
  );
}
