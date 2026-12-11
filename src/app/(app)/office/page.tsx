import type { Metadata } from "next";
import Link from "next/link";
import { TaskForm } from "@/components/office/forms";
import { Section } from "@/components/office/section";
import { DocumentList, MeetingList, MemberTable, TaskList } from "@/components/office/views";
import { Stat } from "@/components/money/views";
import { requireUser } from "@/lib/auth";
import { formatMoney } from "@/lib/money";
import { docOpen, docState, dueBucket, invoiceInfo, loadByMember, sortTasks } from "@/lib/office";
import { getOfficeData, lookupsOf, suggestNumbers } from "@/lib/office-server";

export const metadata: Metadata = { title: "Office" };

export default async function OfficeOverviewPage() {
  const user = await requireUser();
  const data = await getOfficeData(user);
  const { today, weekEnd } = data;
  const lookups = lookupsOf(data);
  const open = data.tasks.filter((t) => t.state !== "DONE");
  const bucket = (t: (typeof open)[number]) =>
    dueBucket({ dueDay: t.dueDay, done: false }, today, weekEnd);
  const overdue = open.filter((t) => bucket(t) === "overdue");
  const dueToday = open.filter((t) => bucket(t) === "today");
  const waiting = open.filter((t) => t.state === "WAITING");
  const quotesWaiting = data.docs.filter(
    (d) => d.kind === "QUOTATION" && docState(d, today) === "SUBMITTED",
  );
  const challans = data.docs.filter((d) => d.kind === "CHALLAN" && d.status === "PENDING");
  const invoices = data.docs.filter((d) => d.kind === "INVOICE");
  const toCollect = invoices.reduce((n, d) => n + invoiceInfo(d, today).balance, 0);
  const invoicesOverdue = invoices.filter((d) => invoiceInfo(d, today).overdue).length;
  const meetings = data.meetings
    .filter((m) => m.day >= today && m.day <= weekEnd)
    .sort((a, b) => `${a.day}${a.time}`.localeCompare(`${b.day}${b.time}`));
  const load = Object.fromEntries(loadByMember(data.tasks, today, data.monthStart));
  const openDocs = data.docs.filter((d) => docOpen(d, today)).slice(0, 10);
  const empty = data.members.length === 0 && data.clients.length === 0 && data.tasks.length === 0;

  return (
    <div className="enter mx-auto flex w-full max-w-page flex-col gap-4">
      {empty ? (
        <p className="rounded-sm border border-dashed border-border-strong bg-surface p-4 text-sm text-fg-muted">
          Start with your{" "}
          <Link href="/office/team" className="text-fg underline underline-offset-2">
            team
          </Link>{" "}
          and{" "}
          <Link href="/office/clients" className="text-fg underline underline-offset-2">
            clients
          </Link>
          , then add tasks, meetings, quotations, challans and invoices.
        </p>
      ) : null}
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <Stat id="due-today" label="Due today" value={String(dueToday.length)} />
        <Stat
          id="overdue"
          label="Overdue"
          value={String(overdue.length)}
          tone={overdue.length ? "bad" : undefined}
        />
        <Stat id="waiting" label="Waiting on client" value={String(waiting.length)} />
        <Stat id="quotes" label="Quotations awaiting answer" value={String(quotesWaiting.length)} />
        <Stat id="challans" label="Challans to deliver" value={String(challans.length)} />
        <Stat
          id="to-collect"
          label="To collect"
          value={formatMoney(toCollect)}
          hint={invoicesOverdue ? `${invoicesOverdue} invoice(s) overdue` : undefined}
          tone={invoicesOverdue ? "bad" : undefined}
        />
      </dl>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section id="attention" title="Overdue and due today" flush>
          <TaskList
            tasks={sortTasks([...overdue, ...dueToday])}
            lookups={lookups}
            empty="Nothing overdue or due today."
          />
        </Section>
        <Section id="add-task" title="Add a task" index={1}>
          <TaskForm members={data.members} clients={data.clients} />
        </Section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section id="week-meetings" title="Meetings this week" index={2} flush>
          <MeetingList
            meetings={meetings}
            tasks={data.tasks}
            lookups={lookups}
            empty="No meetings for the rest of this week."
          />
        </Section>
        <Section id="open-docs" title="Waiting on an answer, delivery or payment" index={3} flush>
          <DocumentList
            docs={openDocs}
            lookups={lookups}
            suggest={suggestNumbers(data)}
            empty="No open quotations, challans or invoices."
          />
        </Section>
      </div>

      <Section id="team-load" title="Team" index={4} flush>
        <MemberTable members={data.members.filter((m) => m.active)} load={load} />
      </Section>
    </div>
  );
}
