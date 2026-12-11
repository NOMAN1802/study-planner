"use client";

import { Plus, X } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import {
  addPayment,
  saveClient,
  saveDocument,
  saveMeeting,
  saveMember,
  saveOfficeTask,
} from "@/actions/office";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { amountInput } from "@/lib/money";
import {
  CLIENT_STATUSES,
  CLIENT_STATUS_LABEL,
  DOC_KINDS,
  DOC_KIND_LABEL,
  DOC_STATUSES,
  DOC_STATUS_LABEL,
  FIRST_STATUS,
  TASK_KINDS,
  TASK_KIND_LABEL,
  TASK_STATES,
  TASK_STATE_LABEL,
  type DocKind,
  type OfficeDoc,
  type OfficeTask,
  type OfficeTaskKind,
} from "@/lib/office";
import type { Member, OfficeClient, OfficeMeeting } from "@/lib/office-server";
import {
  AmountInput,
  FormError,
  Segmented,
  iconButton,
  str,
  useOfficeAction,
} from "@/components/office/parts";

const PRIORITY_LABEL = { LOW: "Low", MEDIUM: "Medium", HIGH: "High", URGENT: "Urgent" } as const;

/** Options for active people or clients, keeping an inactive one that is already picked. */
function PeopleOptions({
  people,
  keep,
  none,
}: {
  people: readonly { id: string; name: string; active?: boolean; status?: string }[];
  keep?: string | null;
  none: string;
}) {
  const live = people.filter(
    (p) => p.id === keep || ((p.active ?? true) !== false && p.status !== "INACTIVE"),
  );
  return (
    <>
      <option value="">{none}</option>
      {live.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
    </>
  );
}

// ---------------------------------------------------------------------------
// Team member

export function MemberForm({ member, onDone }: { member?: Member; onDone?: () => void }) {
  const id = useId();
  const [formKey, setFormKey] = useState(0);
  const { pending, result, run } = useOfficeAction();
  const fe = result.fieldErrors ?? {};
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    run(
      () =>
        saveMember({
          id: member?.id,
          name: str(f, "name"),
          role: str(f, "role"),
          phone: str(f, "phone"),
          email: str(f, "email"),
        }),
      () => (member ? onDone?.() : setFormKey((k) => k + 1)),
    );
  }
  return (
    <form
      key={formKey}
      onSubmit={submit}
      noValidate
      className="flex flex-col gap-4"
      aria-label={member ? `Edit ${member.name}` : "Add team member"}
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field id={`${id}-name`} label="Name" error={fe.name}>
          <Input
            id={`${id}-name`}
            name="name"
            maxLength={60}
            defaultValue={member?.name}
            invalid={Boolean(fe.name)}
            required
          />
        </Field>
        <Field id={`${id}-role`} label="Role (optional)" error={fe.role}>
          <Input id={`${id}-role`} name="role" maxLength={60} defaultValue={member?.role ?? ""} />
        </Field>
        <Field id={`${id}-phone`} label="Phone (optional)" error={fe.phone}>
          <Input
            id={`${id}-phone`}
            name="phone"
            type="tel"
            maxLength={30}
            defaultValue={member?.phone ?? ""}
          />
        </Field>
        <Field id={`${id}-email`} label="Email (optional)" error={fe.email}>
          <Input
            id={`${id}-email`}
            name="email"
            type="email"
            defaultValue={member?.email ?? ""}
            invalid={Boolean(fe.email)}
          />
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={pending}>
          {member ? "Save" : "Add team member"}
        </Button>
        {member && onDone ? (
          <Button type="button" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        ) : null}
        <FormError result={result} okText={member ? undefined : "Added."} />
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Client

export function ClientForm({ client, onDone }: { client?: OfficeClient; onDone?: () => void }) {
  const id = useId();
  const [formKey, setFormKey] = useState(0);
  const { pending, result, run } = useOfficeAction();
  const fe = result.fieldErrors ?? {};
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    run(
      () =>
        saveClient({
          id: client?.id,
          name: str(f, "name"),
          contactName: str(f, "contactName"),
          phone: str(f, "phone"),
          email: str(f, "email"),
          address: str(f, "address"),
          status: str(f, "status"),
          note: str(f, "note"),
        }),
      () => (client ? onDone?.() : setFormKey((k) => k + 1)),
    );
  }
  return (
    <form
      key={formKey}
      onSubmit={submit}
      noValidate
      className="flex flex-col gap-4"
      aria-label={client ? `Edit ${client.name}` : "Add client"}
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field id={`${id}-name`} label="Client or company" error={fe.name}>
          <Input
            id={`${id}-name`}
            name="name"
            maxLength={120}
            defaultValue={client?.name}
            invalid={Boolean(fe.name)}
            required
          />
        </Field>
        <Field id={`${id}-contact`} label="Contact person (optional)" error={fe.contactName}>
          <Input
            id={`${id}-contact`}
            name="contactName"
            maxLength={80}
            defaultValue={client?.contactName ?? ""}
          />
        </Field>
        <Field id={`${id}-status`} label="Status" error={fe.status}>
          <Select id={`${id}-status`} name="status" defaultValue={client?.status ?? "ACTIVE"}>
            {CLIENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {CLIENT_STATUS_LABEL[s]}
              </option>
            ))}
          </Select>
        </Field>
        <Field id={`${id}-phone`} label="Phone (optional)" error={fe.phone}>
          <Input
            id={`${id}-phone`}
            name="phone"
            type="tel"
            maxLength={30}
            defaultValue={client?.phone ?? ""}
          />
        </Field>
        <Field id={`${id}-email`} label="Email (optional)" error={fe.email}>
          <Input
            id={`${id}-email`}
            name="email"
            type="email"
            defaultValue={client?.email ?? ""}
            invalid={Boolean(fe.email)}
          />
        </Field>
        <Field id={`${id}-address`} label="Address (optional)" error={fe.address}>
          <Input
            id={`${id}-address`}
            name="address"
            maxLength={300}
            defaultValue={client?.address ?? ""}
          />
        </Field>
      </div>
      <Field id={`${id}-note`} label="Note (optional)" error={fe.note}>
        <Textarea id={`${id}-note`} name="note" rows={2} defaultValue={client?.note ?? ""} />
      </Field>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={pending}>
          {client ? "Save" : "Add client"}
        </Button>
        {client && onDone ? (
          <Button type="button" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        ) : null}
        <FormError result={result} okText={client ? undefined : "Added."} />
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Task

export function TaskForm({
  task,
  members,
  clients,
  defaults,
  onDone,
}: {
  task?: OfficeTask;
  members: readonly Member[];
  clients: readonly OfficeClient[];
  /** Pre-filled member or client (e.g. on their page). */
  defaults?: { assigneeId?: string; clientId?: string; kind?: OfficeTaskKind };
  onDone?: () => void;
}) {
  const id = useId();
  const [formKey, setFormKey] = useState(0);
  const { pending, result, run } = useOfficeAction();
  const fe = result.fieldErrors ?? {};
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    run(
      () =>
        saveOfficeTask({
          id: task?.id,
          title: str(f, "title"),
          kind: str(f, "kind"),
          state: str(f, "state") || "TODO",
          priority: str(f, "priority"),
          dueDay: str(f, "dueDay") || null,
          assigneeId: str(f, "assigneeId") || null,
          clientId: str(f, "clientId") || null,
          meetingId: task?.meetingId ?? null,
          documentId: task?.documentId ?? null,
          note: str(f, "note"),
        }),
      () => (task ? onDone?.() : setFormKey((k) => k + 1)),
    );
  }
  return (
    <form
      key={formKey}
      onSubmit={submit}
      noValidate
      className="flex flex-col gap-4"
      aria-label={task ? `Edit task ${task.title}` : "Add office task"}
    >
      <Field id={`${id}-title`} label="Task" error={fe.title}>
        <Input
          id={`${id}-title`}
          name="title"
          maxLength={200}
          placeholder="e.g. Submit quotation for 20 laptops"
          defaultValue={task?.title}
          invalid={Boolean(fe.title)}
          required
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field id={`${id}-member`} label="Responsible" error={fe.assigneeId}>
          <Select
            id={`${id}-member`}
            name="assigneeId"
            defaultValue={task?.assigneeId ?? defaults?.assigneeId ?? ""}
          >
            <PeopleOptions people={members} keep={task?.assigneeId} none="Nobody yet" />
          </Select>
        </Field>
        <Field id={`${id}-kind`} label="Type" error={fe.kind}>
          <Select
            id={`${id}-kind`}
            name="kind"
            defaultValue={task?.kind ?? defaults?.kind ?? "OTHER"}
          >
            {TASK_KINDS.map((k) => (
              <option key={k} value={k}>
                {TASK_KIND_LABEL[k]}
              </option>
            ))}
          </Select>
        </Field>
        <Field id={`${id}-client`} label="Client (optional)" error={fe.clientId}>
          <Select
            id={`${id}-client`}
            name="clientId"
            defaultValue={task?.clientId ?? defaults?.clientId ?? ""}
          >
            <PeopleOptions people={clients} keep={task?.clientId} none="No client" />
          </Select>
        </Field>
        <Field id={`${id}-due`} label="Due date (optional)" error={fe.dueDay}>
          <Input id={`${id}-due`} name="dueDay" type="date" defaultValue={task?.dueDay ?? ""} />
        </Field>
        <Field id={`${id}-priority`} label="Priority" error={fe.priority}>
          <Select id={`${id}-priority`} name="priority" defaultValue={task?.priority ?? "MEDIUM"}>
            {Object.entries(PRIORITY_LABEL).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </Select>
        </Field>
        <Field id={`${id}-state`} label="Status" error={fe.state}>
          <Select id={`${id}-state`} name="state" defaultValue={task?.state ?? "TODO"}>
            {TASK_STATES.map((s) => (
              <option key={s} value={s}>
                {TASK_STATE_LABEL[s]}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field id={`${id}-note`} label="Note (optional)" error={fe.note}>
        <Textarea id={`${id}-note`} name="note" rows={2} defaultValue={task?.note ?? ""} />
      </Field>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={pending}>
          {task ? "Save" : "Add task"}
        </Button>
        {task && onDone ? (
          <Button type="button" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        ) : null}
        <FormError result={result} okText={task ? undefined : "Task added."} />
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Meeting, with its output and next steps

type StepRow = { key: number };

export function MeetingForm({
  meeting,
  members,
  clients,
  today,
  defaultClientId,
  onDone,
}: {
  meeting?: OfficeMeeting;
  members: readonly Member[];
  clients: readonly OfficeClient[];
  today: string;
  defaultClientId?: string;
  onDone?: () => void;
}) {
  const id = useId();
  const [formKey, setFormKey] = useState(0);
  const [steps, setSteps] = useState<StepRow[]>([{ key: 0 }]);
  const { pending, result, run } = useOfficeAction();
  const fe = result.fieldErrors ?? {};
  const people = members.filter((m) => m.active || meeting?.attendeeIds.includes(m.id));
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    run(
      () =>
        saveMeeting({
          id: meeting?.id,
          title: str(f, "title"),
          clientId: str(f, "clientId") || null,
          day: str(f, "day"),
          time: str(f, "time"),
          place: str(f, "place"),
          agenda: str(f, "agenda"),
          output: str(f, "output"),
          attendeeIds: f.getAll("attendee").map(String),
          nextSteps: steps.map((s) => ({
            title: str(f, `step-${s.key}-title`),
            assigneeId: str(f, `step-${s.key}-member`) || null,
            dueDay: str(f, `step-${s.key}-due`) || null,
          })),
        }),
      () => {
        setSteps([{ key: 0 }]);
        if (meeting) onDone?.();
        else setFormKey((k) => k + 1);
      },
    );
  }
  return (
    <form
      key={formKey}
      onSubmit={submit}
      noValidate
      className="flex flex-col gap-4"
      aria-label={meeting ? `Edit meeting ${meeting.title}` : "Add meeting"}
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:col-span-2">
          <Field id={`${id}-title`} label="Meeting" error={fe.title}>
            <Input
              id={`${id}-title`}
              name="title"
              maxLength={200}
              placeholder="e.g. Price discussion"
              defaultValue={meeting?.title}
              invalid={Boolean(fe.title)}
              required
            />
          </Field>
        </div>
        <Field id={`${id}-day`} label="Date" error={fe.day}>
          <Input
            id={`${id}-day`}
            name="day"
            type="date"
            defaultValue={meeting?.day ?? today}
            invalid={Boolean(fe.day)}
            required
          />
        </Field>
        <Field id={`${id}-time`} label="Time">
          <Input
            id={`${id}-time`}
            name="time"
            type="time"
            defaultValue={meeting?.time ?? "11:00"}
            required
          />
        </Field>
        <Field id={`${id}-client`} label="Client (optional)" error={fe.clientId}>
          <Select
            id={`${id}-client`}
            name="clientId"
            defaultValue={meeting?.clientId ?? defaultClientId ?? ""}
          >
            <PeopleOptions people={clients} keep={meeting?.clientId} none="No client" />
          </Select>
        </Field>
        <Field id={`${id}-place`} label="Place (optional)" error={fe.place}>
          <Input
            id={`${id}-place`}
            name="place"
            maxLength={120}
            defaultValue={meeting?.place ?? ""}
          />
        </Field>
      </div>
      {people.length ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium text-fg">From the team</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {people.map((m) => (
              <label key={m.id} className="inline-flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="attendee"
                  value={m.id}
                  defaultChecked={meeting?.attendeeIds.includes(m.id)}
                  className="size-4 rounded-sm accent-(--accent)"
                />
                {m.name}
              </label>
            ))}
          </div>
          {fe.attendeeIds ? (
            <p role="alert" className="text-xs text-danger">
              {fe.attendeeIds}
            </p>
          ) : null}
        </fieldset>
      ) : null}
      <div className="grid gap-4 lg:grid-cols-2">
        <Field id={`${id}-agenda`} label="Agenda (optional)" error={fe.agenda}>
          <Textarea
            id={`${id}-agenda`}
            name="agenda"
            rows={3}
            defaultValue={meeting?.agenda ?? ""}
          />
        </Field>
        <Field
          id={`${id}-output`}
          label="Output (optional)"
          hint="What was discussed and decided"
          error={fe.output}
        >
          <Textarea
            id={`${id}-output`}
            name="output"
            rows={3}
            defaultValue={meeting?.output ?? ""}
          />
        </Field>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium text-fg">
          {meeting ? "Add next steps" : "Next steps"}
        </legend>
        <p className="text-xs text-fg-muted">
          Each next step becomes a task for the person who does it.
        </p>
        {steps.map((s, i) => (
          <div key={s.key} className="flex flex-col gap-1" data-testid="next-step">
            <div className="grid gap-2 sm:grid-cols-[1fr_12rem_10rem_auto]">
              <Input
                name={`step-${s.key}-title`}
                aria-label={`Next step ${i + 1}`}
                placeholder="What"
                maxLength={200}
              />
              <Select name={`step-${s.key}-member`} aria-label={`Who does next step ${i + 1}`}>
                <PeopleOptions people={members} none="Who" />
              </Select>
              <Input
                name={`step-${s.key}-due`}
                type="date"
                aria-label={`Next step ${i + 1} due by`}
              />
              <button
                type="button"
                className={iconButton}
                aria-label={`Remove next step ${i + 1}`}
                onClick={() => setSteps((r) => r.filter((x) => x.key !== s.key))}
                disabled={steps.length === 1}
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>
            {fe[`step-${i}`] ? (
              <p role="alert" className="text-xs text-danger">
                {fe[`step-${i}`]}
              </p>
            ) : null}
          </div>
        ))}
        <div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setSteps((r) => [...r, { key: Math.max(...r.map((x) => x.key)) + 1 }])}
          >
            <Plus className="size-4" aria-hidden />
            Another next step
          </Button>
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={pending}>
          {meeting ? "Save meeting" : "Add meeting"}
        </Button>
        {meeting && onDone ? (
          <Button type="button" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        ) : null}
        <FormError result={result} okText={meeting ? undefined : "Meeting saved."} />
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Quotation, challan, invoice

const FOLLOW_UP: Record<DocKind, (n: string) => string> = {
  QUOTATION: (n) => `Follow up quotation ${n}`,
  CHALLAN: (n) => `Deliver challan ${n}`,
  INVOICE: (n) => `Collect payment for invoice ${n}`,
};
const UNTIL_LABEL: Record<DocKind, string | null> = {
  QUOTATION: "Valid until (optional)",
  CHALLAN: null,
  INVOICE: "Payment due (optional)",
};
const DAY_LABEL: Record<DocKind, string> = {
  QUOTATION: "Submitted on",
  CHALLAN: "Challan date",
  INVOICE: "Issued on",
};

export function DocumentForm({
  doc,
  kind: initialKind,
  members,
  clients,
  docs,
  suggest,
  today,
  defaultClientId,
  onDone,
}: {
  doc?: OfficeDoc;
  kind?: DocKind;
  members: readonly Member[];
  clients: readonly OfficeClient[];
  /** For the "linked to" picker. */
  docs: readonly OfficeDoc[];
  /** Next free number per kind. */
  suggest: Record<DocKind, string>;
  today: string;
  defaultClientId?: string;
  onDone?: () => void;
}) {
  const id = useId();
  const [kind, setKind] = useState<DocKind>(doc?.kind ?? initialKind ?? "QUOTATION");
  const [formKey, setFormKey] = useState(0);
  const [followUp, setFollowUp] = useState(true);
  const { pending, result, run, clear } = useOfficeAction();
  const fe = result.fieldErrors ?? {};
  const clientName = new Map(clients.map((c) => [c.id, c.name]));
  const linkable = docs.filter((d) => d.kind !== kind && d.id !== doc?.id);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const number = str(f, "number");
    run(
      () =>
        saveDocument({
          id: doc?.id,
          kind,
          number,
          clientId: str(f, "clientId"),
          day: str(f, "day"),
          untilDay: str(f, "untilDay") || null,
          amount: str(f, "amount"),
          status: str(f, "status") || undefined,
          linkedId: str(f, "linkedId") || null,
          memberId: str(f, "memberId") || null,
          link: str(f, "link"),
          note: str(f, "note"),
          task:
            !doc && followUp
              ? {
                  title: str(f, "taskTitle") || FOLLOW_UP[kind](number),
                  dueDay: str(f, "taskDue") || null,
                }
              : null,
        }),
      () => (doc ? onDone?.() : setFormKey((k) => k + 1)),
    );
  }
  if (clients.length === 0)
    return (
      <p className="text-sm text-fg-muted">
        Add a client first, on the Clients page: every quotation, challan and invoice belongs to
        one.
      </p>
    );
  return (
    <form
      key={`${formKey}-${kind}`}
      onSubmit={submit}
      noValidate
      className="flex flex-col gap-4"
      aria-label={doc ? `Edit ${DOC_KIND_LABEL[doc.kind]} ${doc.number}` : "Add document"}
    >
      {doc ? null : (
        <Segmented
          label="Document type"
          value={kind}
          onChange={(k) => {
            setKind(k);
            clear();
          }}
          options={DOC_KINDS.map((k) => ({ value: k, label: DOC_KIND_LABEL[k] }))}
        />
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field id={`${id}-number`} label="Number" error={fe.number}>
          <Input
            id={`${id}-number`}
            name="number"
            maxLength={40}
            defaultValue={doc?.number ?? suggest[kind]}
            invalid={Boolean(fe.number)}
            className="font-mono"
            required
          />
        </Field>
        <Field id={`${id}-client`} label="Client" error={fe.clientId}>
          <Select
            id={`${id}-client`}
            name="clientId"
            defaultValue={doc?.clientId ?? defaultClientId ?? ""}
            invalid={Boolean(fe.clientId)}
          >
            <PeopleOptions people={clients} keep={doc?.clientId} none="Pick a client" />
          </Select>
        </Field>
        <Field id={`${id}-day`} label={DAY_LABEL[kind]} error={fe.day}>
          <Input
            id={`${id}-day`}
            name="day"
            type="date"
            defaultValue={doc?.day ?? today}
            invalid={Boolean(fe.day)}
            required
          />
        </Field>
        {UNTIL_LABEL[kind] ? (
          <Field id={`${id}-until`} label={UNTIL_LABEL[kind]!} error={fe.untilDay}>
            <Input
              id={`${id}-until`}
              name="untilDay"
              type="date"
              defaultValue={doc?.untilDay ?? ""}
              invalid={Boolean(fe.untilDay)}
            />
          </Field>
        ) : null}
        <Field
          id={`${id}-amount`}
          label={kind === "INVOICE" ? "Amount" : "Amount (optional)"}
          error={fe.amount}
        >
          <AmountInput
            id={`${id}-amount`}
            name="amount"
            defaultValue={doc?.amountMinor ? amountInput(doc.amountMinor) : undefined}
            invalid={Boolean(fe.amount)}
          />
        </Field>
        <Field id={`${id}-member`} label="Responsible" error={fe.memberId}>
          <Select id={`${id}-member`} name="memberId" defaultValue={doc?.memberId ?? ""}>
            <PeopleOptions people={members} keep={doc?.memberId} none="Nobody yet" />
          </Select>
        </Field>
        <Field id={`${id}-status`} label="Status" error={fe.status}>
          <Select
            id={`${id}-status`}
            name="status"
            defaultValue={doc?.status ?? FIRST_STATUS[kind]}
          >
            {DOC_STATUSES[kind].map((s) => (
              <option key={s} value={s}>
                {DOC_STATUS_LABEL[s]}
              </option>
            ))}
          </Select>
        </Field>
        <Field id={`${id}-linked`} label="Linked to (optional)" error={fe.linkedId}>
          <Select id={`${id}-linked`} name="linkedId" defaultValue={doc?.linkedId ?? ""}>
            <option value="">Nothing</option>
            {linkable.map((d) => (
              <option key={d.id} value={d.id}>
                {DOC_KIND_LABEL[d.kind]} {d.number} · {clientName.get(d.clientId) ?? ""}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Field
          id={`${id}-link`}
          label="File link (optional)"
          hint="e.g. the PDF on Google Drive"
          error={fe.link}
        >
          <Input
            id={`${id}-link`}
            name="link"
            type="url"
            placeholder="https://"
            defaultValue={doc?.link ?? ""}
            invalid={Boolean(fe.link)}
          />
        </Field>
        <Field id={`${id}-note`} label="Note (optional)" error={fe.note}>
          <Input id={`${id}-note`} name="note" defaultValue={doc?.note ?? ""} />
        </Field>
      </div>
      {doc ? null : (
        <div className="flex flex-col gap-2 rounded-sm border border-border p-3">
          <label className="inline-flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={followUp}
              onChange={(e) => setFollowUp(e.currentTarget.checked)}
              className="size-4 rounded-sm accent-(--accent)"
            />
            Add a follow-up task for the responsible person
          </label>
          {followUp ? (
            <div className="grid gap-2 sm:grid-cols-[1fr_10rem]">
              <Input
                name="taskTitle"
                aria-label="Follow-up task"
                placeholder={FOLLOW_UP[kind]("…")}
                maxLength={200}
              />
              <Input name="taskDue" type="date" aria-label="Follow-up due by" />
            </div>
          ) : null}
          {fe.task ? (
            <p role="alert" className="text-xs text-danger">
              {fe.task}
            </p>
          ) : null}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={pending}>
          {doc ? "Save" : `Add ${DOC_KIND_LABEL[kind].toLowerCase()}`}
        </Button>
        {doc && onDone ? (
          <Button type="button" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        ) : null}
        <FormError result={result} okText={doc ? undefined : "Saved."} />
      </div>
    </form>
  );
}

/** Money received on an invoice. */
export function PaymentForm({
  documentId,
  number,
  balance,
  today,
  onDone,
}: {
  documentId: string;
  number: string;
  balance: number;
  today: string;
  onDone?: () => void;
}) {
  const id = useId();
  const { pending, result, run } = useOfficeAction();
  const fe = result.fieldErrors ?? {};
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    run(
      () =>
        addPayment({
          documentId,
          day: str(f, "day"),
          amount: str(f, "amount"),
          note: str(f, "note"),
        }),
      () => onDone?.(),
    );
  }
  return (
    <form
      onSubmit={submit}
      noValidate
      className="flex flex-col gap-3"
      aria-label={`Payment received for invoice ${number}`}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <Field id={`${id}-amount`} label="Received" error={fe.amount}>
          <AmountInput
            id={`${id}-amount`}
            name="amount"
            defaultValue={amountInput(balance)}
            invalid={Boolean(fe.amount)}
          />
        </Field>
        <Field id={`${id}-day`} label="Date" error={fe.day}>
          <Input id={`${id}-day`} name="day" type="date" max={today} defaultValue={today} />
        </Field>
        <Field id={`${id}-note`} label="Note (optional)" error={fe.note}>
          <Input id={`${id}-note`} name="note" maxLength={200} placeholder="e.g. cheque, bKash" />
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" loading={pending}>
          Record payment
        </Button>
        {onDone ? (
          <Button type="button" size="sm" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
        ) : null}
        <FormError result={result} />
      </div>
    </form>
  );
}
