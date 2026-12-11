"use client";

import { ExternalLink, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  deleteDocument,
  deleteMeeting,
  deleteOfficeTask,
  deletePayment,
  setDocumentStatus,
  setMemberActive,
  setOfficeTaskState,
} from "@/actions/office";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { formatDay } from "@/components/workstation/format";
import {
  ClientForm,
  DocumentForm,
  MeetingForm,
  MemberForm,
  PaymentForm,
  TaskForm,
} from "@/components/office/forms";
import {
  Badge,
  DocStateBadge,
  iconButton,
  useOfficeAction,
  FormError,
} from "@/components/office/parts";
import { formatMoney } from "@/lib/money";
import {
  CLIENT_STATUS_LABEL,
  DOC_KIND_LABEL,
  DUE_LABEL,
  TASK_KIND_LABEL,
  TASK_STATES,
  TASK_STATE_LABEL,
  docState,
  dueBucket,
  invoiceInfo,
  type DocKind,
  type MemberLoad,
  type OfficeDoc,
  type OfficeTask,
} from "@/lib/office";
import type { Member, OfficeClient, OfficeMeeting } from "@/lib/office-server";
import { cn } from "@/lib/utils";

export type Lookups = {
  members: readonly Member[];
  clients: readonly OfficeClient[];
  meetings: readonly OfficeMeeting[];
  docs: readonly OfficeDoc[];
  today: string;
  weekEnd: string;
};

const link = "text-fg underline decoration-border-strong underline-offset-2 hover:decoration-fg";

function names(l: Lookups) {
  return {
    member: new Map(l.members.map((m) => [m.id, m.name])),
    client: new Map(l.clients.map((c) => [c.id, c.name])),
    meeting: new Map(l.meetings.map((m) => [m.id, m])),
    doc: new Map(l.docs.map((d) => [d.id, d])),
  };
}

/** Delete with a second click to confirm. */
function DeleteButton({ label, onDelete }: { label: string; onDelete: () => void }) {
  const [confirm, setConfirm] = useState(false);
  return confirm ? (
    <span className="inline-flex items-center gap-1">
      <Button size="sm" variant="danger" onClick={onDelete}>
        Delete
      </Button>
      <Button size="sm" variant="ghost" onClick={() => setConfirm(false)}>
        Keep
      </Button>
    </span>
  ) : (
    <button
      type="button"
      className={iconButton}
      aria-label={label}
      onClick={() => setConfirm(true)}
    >
      <Trash2 className="size-4" aria-hidden />
    </button>
  );
}

// ---------------------------------------------------------------------------
// Tasks

export function TaskList({
  tasks,
  lookups,
  hideMember,
  hideClient,
  empty = "No tasks here.",
}: {
  tasks: readonly OfficeTask[];
  lookups: Lookups;
  hideMember?: boolean;
  hideClient?: boolean;
  empty?: string;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const { result, run } = useOfficeAction();
  const n = names(lookups);
  if (tasks.length === 0) return <p className="px-4 py-3 text-sm text-fg-muted sm:px-5">{empty}</p>;
  return (
    <>
      <FormError result={result} />
      <ul className="divide-y divide-border" aria-label="Office tasks">
        {tasks.map((t) => {
          if (editing === t.id)
            return (
              <li key={t.id} className="px-4 py-3 sm:px-5">
                <TaskForm
                  task={t}
                  members={lookups.members}
                  clients={lookups.clients}
                  onDone={() => setEditing(null)}
                />
              </li>
            );
          const due = dueBucket(
            { dueDay: t.dueDay, done: t.state === "DONE" },
            lookups.today,
            lookups.weekEnd,
          );
          const meeting = t.meetingId ? n.meeting.get(t.meetingId) : undefined;
          const doc = t.documentId ? n.doc.get(t.documentId) : undefined;
          return (
            <li
              key={t.id}
              className="flex flex-wrap items-start gap-x-3 gap-y-2 px-4 py-3 sm:px-5"
              data-testid="office-task"
              data-state={t.state}
            >
              <div className="min-w-0 flex-1">
                <p
                  className={cn(
                    "text-sm font-medium",
                    t.state === "DONE" && "text-fg-muted line-through",
                  )}
                >
                  {t.title}
                </p>
                <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-fg-muted">
                  <Badge>{TASK_KIND_LABEL[t.kind]}</Badge>
                  {!hideMember ? (
                    <span>
                      {t.assigneeId ? (
                        <Link href={`/office/team/${t.assigneeId}`} className={link}>
                          {n.member.get(t.assigneeId)}
                        </Link>
                      ) : (
                        "Nobody yet"
                      )}
                    </span>
                  ) : null}
                  {!hideClient && t.clientId ? (
                    <Link href={`/office/clients/${t.clientId}`} className={link}>
                      {n.client.get(t.clientId)}
                    </Link>
                  ) : null}
                  {t.dueDay ? (
                    <span className={cn(due === "overdue" && "font-medium text-danger")}>
                      {due === "overdue" || due === "today" ? `${DUE_LABEL[due]} · ` : "Due "}
                      {formatDay(t.dueDay)}
                    </span>
                  ) : null}
                  {t.priority === "HIGH" || t.priority === "URGENT" ? (
                    <Badge tone="bad">{t.priority === "URGENT" ? "Urgent" : "High"}</Badge>
                  ) : null}
                  {meeting ? <span>From meeting: {meeting.title}</span> : null}
                  {doc ? (
                    <span>
                      {DOC_KIND_LABEL[doc.kind]} {doc.number}
                    </span>
                  ) : null}
                  {t.state === "DONE" && t.doneDay ? (
                    <span>Done {formatDay(t.doneDay)}</span>
                  ) : null}
                </p>
                {t.note ? (
                  <p className="mt-1 text-xs whitespace-pre-line text-fg-muted">{t.note}</p>
                ) : null}
              </div>
              <div className="flex items-center gap-1">
                <Select
                  aria-label={`Status of ${t.title}`}
                  value={t.state}
                  onChange={(e) => run(() => setOfficeTaskState(t.id, e.currentTarget.value))}
                  className="h-8 w-40"
                >
                  {TASK_STATES.map((s) => (
                    <option key={s} value={s}>
                      {TASK_STATE_LABEL[s]}
                    </option>
                  ))}
                </Select>
                <button
                  type="button"
                  className={iconButton}
                  aria-label={`Edit ${t.title}`}
                  onClick={() => setEditing(t.id)}
                >
                  <Pencil className="size-4" aria-hidden />
                </button>
                <DeleteButton
                  label={`Delete ${t.title}`}
                  onDelete={() => run(() => deleteOfficeTask(t.id))}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}

// ---------------------------------------------------------------------------
// Documents

const NEXT_STEP: Partial<Record<string, { status: string; label: string }[]>> = {
  "QUOTATION:DRAFT": [{ status: "SUBMITTED", label: "Submitted" }],
  "QUOTATION:SUBMITTED": [
    { status: "ACCEPTED", label: "Accepted" },
    { status: "REJECTED", label: "Rejected" },
  ],
  "CHALLAN:PENDING": [{ status: "DELIVERED", label: "Delivered" }],
};

export function DocumentList({
  docs,
  lookups,
  suggest,
  hideClient,
  empty = "Nothing here yet.",
}: {
  docs: readonly OfficeDoc[];
  lookups: Lookups;
  suggest: Record<DocKind, string>;
  hideClient?: boolean;
  empty?: string;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [paying, setPaying] = useState<string | null>(null);
  const { result, run } = useOfficeAction();
  const n = names(lookups);
  if (docs.length === 0) return <p className="px-4 py-3 text-sm text-fg-muted sm:px-5">{empty}</p>;
  return (
    <>
      <FormError result={result} />
      <ul className="divide-y divide-border" aria-label="Documents">
        {docs.map((d) => {
          if (editing === d.id)
            return (
              <li key={d.id} className="px-4 py-3 sm:px-5">
                <DocumentForm
                  doc={d}
                  members={lookups.members}
                  clients={lookups.clients}
                  docs={lookups.docs}
                  suggest={suggest}
                  today={lookups.today}
                  onDone={() => setEditing(null)}
                />
              </li>
            );
          const state = docState(d, lookups.today);
          const info = d.kind === "INVOICE" ? invoiceInfo(d, lookups.today) : null;
          const linked = d.linkedId ? n.doc.get(d.linkedId) : undefined;
          const steps = NEXT_STEP[`${d.kind}:${d.status}`] ?? [];
          return (
            <li
              key={d.id}
              className="flex flex-col gap-2 px-4 py-3 sm:px-5"
              data-testid="office-doc"
              data-state={state}
            >
              <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-medium">
                      {DOC_KIND_LABEL[d.kind]} <span className="font-mono">{d.number}</span>
                    </span>
                    <DocStateBadge state={state} />
                    {d.link ? (
                      <a
                        href={d.link}
                        target="_blank"
                        rel="noreferrer"
                        className={cn(link, "inline-flex items-center gap-1 text-xs")}
                      >
                        File <ExternalLink className="size-3" aria-hidden />
                      </a>
                    ) : null}
                  </p>
                  <p className="mt-1 flex flex-wrap gap-x-2 gap-y-1 text-xs text-fg-muted">
                    {!hideClient ? (
                      <Link href={`/office/clients/${d.clientId}`} className={link}>
                        {n.client.get(d.clientId)}
                      </Link>
                    ) : null}
                    <span>{formatDay(d.day, { year: "numeric" })}</span>
                    {d.untilDay ? (
                      <span>
                        {d.kind === "INVOICE" ? "Due" : "Valid until"} {formatDay(d.untilDay)}
                      </span>
                    ) : null}
                    {d.statusDay &&
                    d.status !== "SUBMITTED" &&
                    d.status !== "ISSUED" &&
                    d.status !== "PENDING" ? (
                      <span>
                        {d.status === "DELIVERED"
                          ? "Delivered"
                          : d.status === "ACCEPTED"
                            ? "Accepted"
                            : d.status === "REJECTED"
                              ? "Rejected"
                              : "Updated"}{" "}
                        {formatDay(d.statusDay)}
                      </span>
                    ) : null}
                    <span>{d.memberId ? n.member.get(d.memberId) : "Nobody responsible"}</span>
                    {linked ? (
                      <span>
                        Linked: {DOC_KIND_LABEL[linked.kind]} {linked.number}
                      </span>
                    ) : null}
                  </p>
                  {d.note ? <p className="mt-1 text-xs text-fg-muted">{d.note}</p> : null}
                </div>
                <div className="text-right">
                  {d.amountMinor ? (
                    <p className="font-mono text-sm tabular-nums">{formatMoney(d.amountMinor)}</p>
                  ) : null}
                  {info && info.state !== "CANCELLED" && info.paid > 0 ? (
                    <p className="font-mono text-xs text-fg-muted tabular-nums">
                      {info.balance > 0 ? `${formatMoney(info.balance)} left` : "Paid in full"}
                    </p>
                  ) : null}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {steps.map((s) => (
                  <Button
                    key={s.status}
                    size="sm"
                    variant="secondary"
                    onClick={() => run(() => setDocumentStatus(d.id, s.status))}
                  >
                    {s.label}
                  </Button>
                ))}
                {info && info.balance > 0 && paying !== d.id ? (
                  <Button size="sm" variant="secondary" onClick={() => setPaying(d.id)}>
                    Payment received
                  </Button>
                ) : null}
                <button
                  type="button"
                  className={iconButton}
                  aria-label={`Edit ${DOC_KIND_LABEL[d.kind]} ${d.number}`}
                  onClick={() => setEditing(d.id)}
                >
                  <Pencil className="size-4" aria-hidden />
                </button>
                <DeleteButton
                  label={`Delete ${DOC_KIND_LABEL[d.kind]} ${d.number}`}
                  onDelete={() => run(() => deleteDocument(d.id))}
                />
              </div>
              {paying === d.id && info ? (
                <PaymentForm
                  documentId={d.id}
                  number={d.number}
                  balance={info.balance}
                  today={lookups.today}
                  onDone={() => setPaying(null)}
                />
              ) : null}
              {d.payments.length ? (
                <ul
                  className="flex flex-col gap-1 text-xs text-fg-muted"
                  aria-label={`Payments for ${d.number}`}
                >
                  {d.payments.map((p) => (
                    <li key={p.id} className="flex items-center gap-2">
                      <span className="font-mono tabular-nums">{formatMoney(p.amountMinor)}</span>
                      <span>received {formatDay(p.day)}</span>
                      {p.note ? <span>· {p.note}</span> : null}
                      <DeleteButton
                        label={`Delete payment of ${formatMoney(p.amountMinor)}`}
                        onDelete={() => run(() => deletePayment(p.id))}
                      />
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ul>
    </>
  );
}

// ---------------------------------------------------------------------------
// Meetings

export function MeetingList({
  meetings,
  tasks,
  lookups,
  empty = "No meetings yet.",
}: {
  meetings: readonly OfficeMeeting[];
  tasks: readonly OfficeTask[];
  lookups: Lookups;
  empty?: string;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const { result, run } = useOfficeAction();
  const n = names(lookups);
  if (meetings.length === 0)
    return <p className="px-4 py-3 text-sm text-fg-muted sm:px-5">{empty}</p>;
  return (
    <>
      <FormError result={result} />
      <ul className="divide-y divide-border" aria-label="Meetings">
        {meetings.map((m) => {
          if (editing === m.id)
            return (
              <li key={m.id} className="px-4 py-3 sm:px-5">
                <MeetingForm
                  meeting={m}
                  members={lookups.members}
                  clients={lookups.clients}
                  today={lookups.today}
                  onDone={() => setEditing(null)}
                />
              </li>
            );
          const steps = tasks.filter((t) => t.meetingId === m.id);
          return (
            <li
              key={m.id}
              className="flex flex-col gap-2 px-4 py-3 sm:px-5"
              data-testid="office-meeting"
            >
              <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{m.title}</p>
                  <p className="mt-1 flex flex-wrap gap-x-2 text-xs text-fg-muted">
                    <span>
                      {formatDay(m.day, { year: "numeric" })}, {m.time}
                    </span>
                    {m.clientId ? (
                      <Link href={`/office/clients/${m.clientId}`} className={link}>
                        {n.client.get(m.clientId)}
                      </Link>
                    ) : null}
                    {m.place ? <span>{m.place}</span> : null}
                    {m.attendeeIds.length ? (
                      <span>With {m.attendeeIds.map((id) => n.member.get(id)).join(", ")}</span>
                    ) : null}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    className={iconButton}
                    aria-label={`Edit meeting ${m.title}`}
                    onClick={() => setEditing(m.id)}
                  >
                    <Pencil className="size-4" aria-hidden />
                  </button>
                  <DeleteButton
                    label={`Delete meeting ${m.title}`}
                    onDelete={() => run(() => deleteMeeting(m.id))}
                  />
                </div>
              </div>
              {m.agenda ? (
                <div className="text-sm">
                  <p className="text-xs font-medium text-fg-muted">Agenda</p>
                  <p className="whitespace-pre-line">{m.agenda}</p>
                </div>
              ) : null}
              {m.output ? (
                <div className="text-sm">
                  <p className="text-xs font-medium text-fg-muted">Output</p>
                  <p className="whitespace-pre-line">{m.output}</p>
                </div>
              ) : m.day <= lookups.today ? (
                <p className="text-xs text-warning">No output written yet.</p>
              ) : null}
              {steps.length ? (
                <div className="text-sm">
                  <p className="text-xs font-medium text-fg-muted">Next steps</p>
                  <ul
                    className="mt-1 flex flex-col gap-1"
                    aria-label={`Next steps from ${m.title}`}
                  >
                    {steps.map((t) => (
                      <li key={t.id} className="flex flex-wrap items-center gap-2">
                        <span className={cn(t.state === "DONE" && "text-fg-muted line-through")}>
                          {t.title}
                        </span>
                        <span className="text-xs text-fg-muted">
                          {t.assigneeId ? n.member.get(t.assigneeId) : "Nobody yet"}
                          {t.dueDay ? ` · by ${formatDay(t.dueDay)}` : ""}
                        </span>
                        <Badge
                          tone={
                            t.state === "DONE"
                              ? "good"
                              : t.dueDay && t.dueDay < lookups.today
                                ? "bad"
                                : "plain"
                          }
                        >
                          {TASK_STATE_LABEL[t.state]}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </>
  );
}

// ---------------------------------------------------------------------------
// Clients and team

export function ClientTable({
  clients,
  openTasks,
  balance,
}: {
  clients: readonly OfficeClient[];
  /** Open tasks per client id. */
  openTasks: Readonly<Record<string, number>>;
  /** Unpaid invoice balance per client id. */
  balance: Readonly<Record<string, number>>;
}) {
  if (clients.length === 0)
    return <p className="px-4 py-3 text-sm text-fg-muted sm:px-5">No clients yet.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border text-left text-xs text-fg-muted">
            <th className="px-4 py-2 font-medium sm:px-5">Client</th>
            <th className="px-2 py-2 font-medium">Contact</th>
            <th className="px-2 py-2 font-medium">Status</th>
            <th className="px-2 py-2 text-right font-medium">Open tasks</th>
            <th className="px-4 py-2 text-right font-medium sm:px-5">To collect</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {clients.map((c) => (
            <tr key={c.id} data-testid="office-client">
              <td className="px-4 py-2 sm:px-5">
                <Link href={`/office/clients/${c.id}`} className={cn(link, "font-medium")}>
                  {c.name}
                </Link>
              </td>
              <td className="px-2 py-2 text-fg-muted">
                {[c.contactName, c.phone].filter(Boolean).join(" · ") || "–"}
              </td>
              <td className="px-2 py-2">
                <Badge tone={c.status === "ACTIVE" ? "good" : "plain"}>
                  {CLIENT_STATUS_LABEL[c.status]}
                </Badge>
              </td>
              <td className="px-2 py-2 text-right font-mono tabular-nums">
                {openTasks[c.id] ?? 0}
              </td>
              <td className="px-4 py-2 text-right font-mono tabular-nums sm:px-5">
                {balance[c.id] ? formatMoney(balance[c.id]) : "–"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ClientDetails({ client }: { client: OfficeClient }) {
  const [editing, setEditing] = useState(false);
  if (editing) return <ClientForm client={client} onDone={() => setEditing(false)} />;
  const rows = [
    ["Contact", client.contactName],
    ["Phone", client.phone],
    ["Email", client.email],
    ["Address", client.address],
    ["Note", client.note],
  ].filter(([, v]) => v);
  return (
    <div className="flex flex-col gap-3">
      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[8rem_1fr]">
        <dt className="text-fg-muted">Status</dt>
        <dd>{CLIENT_STATUS_LABEL[client.status]}</dd>
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-fg-muted">{k}</dt>
            <dd className="whitespace-pre-line">{v}</dd>
          </div>
        ))}
      </dl>
      <div>
        <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
          <Pencil className="size-4" aria-hidden />
          Edit client
        </Button>
      </div>
    </div>
  );
}

export function MemberTable({
  members,
  load,
}: {
  members: readonly Member[];
  load: Readonly<Record<string, MemberLoad>>;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const { result, run } = useOfficeAction();
  if (members.length === 0)
    return (
      <p className="px-4 py-3 text-sm text-fg-muted sm:px-5">
        No team members yet. Add the people you assign work to.
      </p>
    );
  return (
    <>
      <FormError result={result} />
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-fg-muted">
              <th className="px-4 py-2 font-medium sm:px-5">Member</th>
              <th className="px-2 py-2 text-right font-medium">Open</th>
              <th className="px-2 py-2 text-right font-medium">Due today</th>
              <th className="px-2 py-2 text-right font-medium">Overdue</th>
              <th className="px-2 py-2 text-right font-medium">Waiting</th>
              <th className="px-2 py-2 text-right font-medium">Done this month</th>
              <th className="px-4 py-2 sm:px-5">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {members.map((m) =>
              editing === m.id ? (
                <tr key={m.id}>
                  <td colSpan={7} className="px-4 py-3 sm:px-5">
                    <MemberForm member={m} onDone={() => setEditing(null)} />
                  </td>
                </tr>
              ) : (
                <tr
                  key={m.id}
                  data-testid="office-member"
                  className={cn(!m.active && "text-fg-muted")}
                >
                  <td className="px-4 py-2 sm:px-5">
                    <Link href={`/office/team/${m.id}`} className={cn(link, "font-medium")}>
                      {m.name}
                    </Link>
                    <span className="block text-xs text-fg-muted">
                      {[m.role, m.phone, m.active ? null : "inactive"].filter(Boolean).join(" · ")}
                    </span>
                  </td>
                  <td className="px-2 py-2 text-right font-mono tabular-nums">
                    {load[m.id]?.open ?? 0}
                  </td>
                  <td className="px-2 py-2 text-right font-mono tabular-nums">
                    {load[m.id]?.dueToday ?? 0}
                  </td>
                  <td
                    className={cn(
                      "px-2 py-2 text-right font-mono tabular-nums",
                      (load[m.id]?.overdue ?? 0) > 0 && "text-danger",
                    )}
                  >
                    {load[m.id]?.overdue ?? 0}
                  </td>
                  <td className="px-2 py-2 text-right font-mono tabular-nums">
                    {load[m.id]?.waiting ?? 0}
                  </td>
                  <td className="px-2 py-2 text-right font-mono tabular-nums">
                    {load[m.id]?.doneSince ?? 0}
                  </td>
                  <td className="px-4 py-2 text-right whitespace-nowrap sm:px-5">
                    <button
                      type="button"
                      className={iconButton}
                      aria-label={`Edit ${m.name}`}
                      onClick={() => setEditing(m.id)}
                    >
                      <Pencil className="size-4" aria-hidden />
                    </button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => run(() => setMemberActive(m.id, !m.active))}
                    >
                      {m.active ? "Set inactive" : "Set active"}
                    </Button>
                  </td>
                </tr>
              ),
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
