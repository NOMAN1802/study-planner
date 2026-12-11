import type { Metadata } from "next";
import { MemberForm } from "@/components/office/forms";
import { Section } from "@/components/office/section";
import { MemberTable } from "@/components/office/views";
import { requireUser } from "@/lib/auth";
import { loadByMember } from "@/lib/office";
import { getOfficeData } from "@/lib/office-server";

export const metadata: Metadata = { title: "Team" };

export default async function OfficeTeamPage() {
  const user = await requireUser();
  const data = await getOfficeData(user);
  const load = Object.fromEntries(loadByMember(data.tasks, data.today, data.monthStart));
  return (
    <div className="enter mx-auto flex w-full max-w-page flex-col gap-4">
      <Section id="add-member" title="Add a team member">
        <MemberForm />
      </Section>
      <Section
        id="team"
        title="Team"
        aside="Only you use this app: team members are names you assign work to."
        index={1}
        flush
      >
        <MemberTable members={data.members} load={load} />
      </Section>
    </div>
  );
}
