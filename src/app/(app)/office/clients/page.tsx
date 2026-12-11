import type { Metadata } from "next";
import { ClientForm } from "@/components/office/forms";
import { Section } from "@/components/office/section";
import { ClientTable } from "@/components/office/views";
import { requireUser } from "@/lib/auth";
import { invoiceInfo } from "@/lib/office";
import { getOfficeData } from "@/lib/office-server";

export const metadata: Metadata = { title: "Clients" };

export default async function OfficeClientsPage() {
  const user = await requireUser();
  const data = await getOfficeData(user);
  const openTasks: Record<string, number> = {};
  for (const t of data.tasks)
    if (t.clientId && t.state !== "DONE") openTasks[t.clientId] = (openTasks[t.clientId] ?? 0) + 1;
  const balance: Record<string, number> = {};
  for (const d of data.docs)
    if (d.kind === "INVOICE")
      balance[d.clientId] = (balance[d.clientId] ?? 0) + invoiceInfo(d, data.today).balance;
  const active = data.clients.filter((c) => c.status !== "INACTIVE");
  const inactive = data.clients.filter((c) => c.status === "INACTIVE");

  return (
    <div className="enter mx-auto flex w-full max-w-page flex-col gap-4">
      <Section id="add-client" title="Add a client">
        <ClientForm />
      </Section>
      <Section id="clients" title="Clients" aside={`${active.length}`} index={1} flush>
        <ClientTable clients={active} openTasks={openTasks} balance={balance} />
      </Section>
      {inactive.length ? (
        <Section id="inactive-clients" title="Inactive" index={2} flush>
          <ClientTable clients={inactive} openTasks={openTasks} balance={balance} />
        </Section>
      ) : null}
    </div>
  );
}
