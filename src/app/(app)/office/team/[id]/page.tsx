import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TaskForm } from "@/components/office/forms";
import { Section } from "@/components/office/section";
import { DocumentList, MeetingList, TaskList } from "@/components/office/views";
import { Stat } from "@/components/money/views";
import { requireUser } from "@/lib/auth";
import { EMPTY_LOAD, docOpen, loadByMember, sortTasks } from "@/lib/office";
import { getOfficeData, lookupsOf, suggestNumbers } from "@/lib/office-server";

export const metadata: Metadata = { title: "Team member" };

export default async function OfficeMemberPage({ params }: PageProps<"/office/team/[id]">) {
  const { id } = await params;
  const user = await requireUser();
  const data = await getOfficeData(user);
  const member = data.members.find((m) => m.id === id);
  if (!member) notFound();
  const lookups = lookupsOf(data);
  const mine = data.tasks.filter((t) => t.assigneeId === id);
  const open = sortTasks(mine.filter((t) => t.state !== "DONE"));
  const done = sortTasks(mine.filter((t) => t.state === "DONE")).slice(0, 20);
  const load = loadByMember(mine, data.today, data.monthStart).get(id) ?? EMPTY_LOAD;
  const docs = data.docs.filter((d) => d.memberId === id && docOpen(d, data.today));
  const meetings = data.meetings.filter((m) => m.attendeeIds.includes(id)).slice(0, 10);

  return (
    <div className="enter mx-auto flex w-full max-w-page flex-col gap-4">
      <p className="text-sm text-fg-muted">
        <Link href="/office/team" className="hover:text-fg">
          Team
        </Link>{" "}
        / <span className="text-fg">{member.name}</span>
        {member.role ? ` · ${member.role}` : ""}
        {member.phone ? ` · ${member.phone}` : ""}
        {member.active ? "" : " · inactive"}
      </p>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Stat id="member-open" label="Open" value={String(load.open)} />
        <Stat id="member-today" label="Due today" value={String(load.dueToday)} />
        <Stat
          id="member-overdue"
          label="Overdue"
          value={String(load.overdue)}
          tone={load.overdue ? "bad" : undefined}
        />
        <Stat id="member-waiting" label="Waiting on client" value={String(load.waiting)} />
        <Stat id="member-done" label="Done this month" value={String(load.doneSince)} tone="good" />
      </dl>
      <div className="grid gap-4 lg:grid-cols-2">
        <Section id="member-open-tasks" title="Open tasks" flush>
          <TaskList tasks={open} lookups={lookups} hideMember empty="Nothing open." />
        </Section>
        <Section id="member-add-task" title={`Give ${member.name} a task`} index={1}>
          <TaskForm members={data.members} clients={data.clients} defaults={{ assigneeId: id }} />
        </Section>
      </div>
      <Section id="member-docs" title="Documents they are responsible for" index={2} flush>
        <DocumentList
          docs={docs}
          lookups={lookups}
          suggest={suggestNumbers(data)}
          empty="No open quotations, challans or invoices."
        />
      </Section>
      <div className="grid gap-4 lg:grid-cols-2">
        <Section id="member-meetings" title="Meetings" index={3} flush>
          <MeetingList meetings={meetings} tasks={data.tasks} lookups={lookups} />
        </Section>
        <Section id="member-done-tasks" title="Recently done" index={4} flush>
          <TaskList tasks={done} lookups={lookups} hideMember empty="Nothing done yet." />
        </Section>
      </div>
    </div>
  );
}
