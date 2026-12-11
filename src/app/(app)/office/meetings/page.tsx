import type { Metadata } from "next";
import { MeetingForm } from "@/components/office/forms";
import { Section } from "@/components/office/section";
import { MeetingList } from "@/components/office/views";
import { requireUser } from "@/lib/auth";
import { getOfficeData, lookupsOf } from "@/lib/office-server";

export const metadata: Metadata = { title: "Meetings" };

export default async function OfficeMeetingsPage() {
  const user = await requireUser();
  const data = await getOfficeData(user);
  const lookups = lookupsOf(data);
  const upcoming = data.meetings
    .filter((m) => m.day >= data.today)
    .sort((a, b) => `${a.day}${a.time}`.localeCompare(`${b.day}${b.time}`));
  const past = data.meetings.filter((m) => m.day < data.today);
  const openSteps = data.tasks.filter((t) => t.meetingId && t.state !== "DONE").length;

  return (
    <div className="enter mx-auto flex w-full max-w-page flex-col gap-4">
      <Section id="add-meeting" title="Add a meeting">
        <MeetingForm members={data.members} clients={data.clients} today={data.today} />
      </Section>
      <Section id="upcoming-meetings" title="Today and coming up" index={1} flush>
        <MeetingList
          meetings={upcoming}
          tasks={data.tasks}
          lookups={lookups}
          empty="No meetings coming up."
        />
      </Section>
      <Section
        id="past-meetings"
        title="Past meetings"
        aside={
          openSteps ? `${openSteps} next step${openSteps === 1 ? "" : "s"} still open` : undefined
        }
        index={2}
        flush
      >
        <MeetingList meetings={past} tasks={data.tasks} lookups={lookups} />
      </Section>
    </div>
  );
}
