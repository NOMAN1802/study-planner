import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DocumentForm, MeetingForm, TaskForm } from "@/components/office/forms";
import { Section } from "@/components/office/section";
import { ClientDetails, DocumentList, MeetingList, TaskList } from "@/components/office/views";
import { Stat } from "@/components/money/views";
import { requireUser } from "@/lib/auth";
import { formatMoney } from "@/lib/money";
import { invoiceInfo, sortTasks } from "@/lib/office";
import { getOfficeData, lookupsOf, suggestNumbers } from "@/lib/office-server";

export const metadata: Metadata = { title: "Client" };

export default async function OfficeClientPage({ params }: PageProps<"/office/clients/[id]">) {
  const { id } = await params;
  const user = await requireUser();
  const data = await getOfficeData(user);
  const client = data.clients.find((c) => c.id === id);
  if (!client) notFound();
  const lookups = lookupsOf(data);
  const tasks = sortTasks(data.tasks.filter((t) => t.clientId === id));
  const docs = data.docs.filter((d) => d.clientId === id);
  const meetings = data.meetings.filter((m) => m.clientId === id);
  const invoices = docs.filter((d) => d.kind === "INVOICE").map((d) => invoiceInfo(d, data.today));
  const invoiced = invoices.reduce((n, i) => n + (i.state === "CANCELLED" ? 0 : i.amount), 0);
  const received = invoices.reduce((n, i) => n + i.paid, 0);
  const balance = invoices.reduce((n, i) => n + i.balance, 0);
  const accepted = docs.filter((d) => d.kind === "QUOTATION" && d.status === "ACCEPTED").length;
  const quotes = docs.filter((d) => d.kind === "QUOTATION").length;

  return (
    <div className="enter mx-auto flex w-full max-w-page flex-col gap-4">
      <p className="text-sm text-fg-muted">
        <Link href="/office/clients" className="hover:text-fg">
          Clients
        </Link>{" "}
        / <span className="text-fg">{client.name}</span>
      </p>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat id="client-quotes" label="Quotations accepted" value={`${accepted} of ${quotes}`} />
        <Stat id="client-invoiced" label="Invoiced" value={formatMoney(invoiced)} />
        <Stat id="client-received" label="Received" value={formatMoney(received)} />
        <Stat
          id="client-balance"
          label="To collect"
          value={formatMoney(balance)}
          tone={balance ? "bad" : undefined}
        />
      </dl>
      <div className="grid gap-4 lg:grid-cols-2">
        <Section id="client-details" title={client.name}>
          <ClientDetails client={client} />
        </Section>
        <Section id="client-tasks" title="Tasks" index={1} flush>
          <TaskList tasks={tasks} lookups={lookups} hideClient empty="No tasks for this client." />
        </Section>
      </div>
      <Section id="client-docs" title="Quotations, challans and invoices" index={2} flush>
        <DocumentList docs={docs} lookups={lookups} suggest={suggestNumbers(data)} hideClient />
      </Section>
      <Section id="client-meetings" title="Meetings" index={3} flush>
        <MeetingList meetings={meetings} tasks={data.tasks} lookups={lookups} />
      </Section>
      <div className="grid gap-4 lg:grid-cols-2">
        <Section id="client-add-task" title="Add a task" index={4}>
          <TaskForm members={data.members} clients={data.clients} defaults={{ clientId: id }} />
        </Section>
        <Section id="client-add-doc" title="Add a quotation, challan or invoice" index={5}>
          <DocumentForm
            members={data.members}
            clients={data.clients}
            docs={data.docs}
            suggest={suggestNumbers(data)}
            today={data.today}
            defaultClientId={id}
          />
        </Section>
      </div>
      <Section id="client-add-meeting" title="Add a meeting" index={6}>
        <MeetingForm
          members={data.members}
          clients={data.clients}
          today={data.today}
          defaultClientId={id}
        />
      </Section>
    </div>
  );
}
