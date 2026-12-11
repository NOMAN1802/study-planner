"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { parseLocalDateTime } from "@/lib/dates";
import { parseAmount } from "@/lib/money";
import {
  CLIENT_STATUSES,
  DOC_KINDS,
  DOC_STATUSES,
  FIRST_STATUS,
  TASK_KINDS,
  TASK_STATES,
  invoiceInfo,
  stateFields,
  type DocKind,
  type DocStatus,
  type OfficeTaskKind,
  type TaskState,
} from "@/lib/office";
import { dayKeyOf, isDayKey } from "@/lib/planner";
import { prisma } from "@/lib/prisma";

export type OfficeResult = { error?: string; fieldErrors?: Record<string, string>; id?: string };

const SHORT_MAX = 120;
const LONG_MAX = 4000;
const PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;

function revalidate() {
  revalidatePath("/office", "layout");
  revalidatePath("/tasks");
  revalidatePath("/planner");
  revalidatePath("/dashboard");
}

const uuid = z.uuid();
const isId = (v: unknown): v is string => typeof v === "string" && uuid.safeParse(v).success;

/** Trimmed text, null when empty, undefined when too long or not text. */
function text(v: unknown, max: number): string | null | undefined {
  if (v === undefined || v === null) return null;
  if (typeof v !== "string") return undefined;
  const t = v.trim();
  return t.length > max ? undefined : t || null;
}

/** An optional day: null when empty, undefined when invalid. */
function optionalDay(v: unknown): string | null | undefined {
  if (v === undefined || v === null || v === "") return null;
  return isDayKey(v) ? v : undefined;
}

/** A due day as the end of that local day, so it stays "due today" all day. */
function dueAt(day: string | null, timezone: string): Date | null {
  return day ? parseLocalDateTime(`${day}T23:59`, timezone) : null;
}

const has = (fieldErrors: Record<string, string>) => Object.keys(fieldErrors).length > 0;

async function owned<T>(
  find: (where: { id: string; userId: string }) => Promise<T | null>,
  userId: string,
  id: unknown,
): Promise<T | null> {
  return isId(id) ? find({ id, userId }) : null;
}

const findMember = (where: { id: string; userId: string }) =>
  prisma.teamMember.findFirst({ where });
const findClient = (where: { id: string; userId: string }) => prisma.client.findFirst({ where });

/** An optional member or client id: null when empty, undefined when not the user's. */
async function optionalRef(
  find: (where: { id: string; userId: string }) => Promise<unknown>,
  userId: string,
  id: unknown,
): Promise<string | null | undefined> {
  if (id === undefined || id === null || id === "") return null;
  return (await owned(find, userId, id)) ? (id as string) : undefined;
}

// ---------------------------------------------------------------------------
// Team

export type MemberInput = {
  id?: string;
  name: string;
  role?: string | null;
  phone?: string | null;
  email?: string | null;
};

export async function saveMember(input: MemberInput): Promise<OfficeResult> {
  const user = await requireUser();
  const fieldErrors: Record<string, string> = {};
  const name = text(input.name, 60);
  if (!name) fieldErrors.name = "Enter a name (up to 60 characters).";
  const role = text(input.role, 60);
  if (role === undefined) fieldErrors.role = "Keep the role under 60 characters.";
  const phone = text(input.phone, 30);
  if (phone === undefined) fieldErrors.phone = "Keep the phone under 30 characters.";
  const email = text(input.email, SHORT_MAX);
  if (email === undefined || (email && !z.email().safeParse(email).success))
    fieldErrors.email = "Enter a valid email, or leave it empty.";
  if (has(fieldErrors)) return { fieldErrors };
  const data = { name: name!, role: role!, phone: phone!, email: email! };
  if (input.id) {
    const m = await owned(findMember, user.id, input.id);
    if (!m) return { error: "Team member not found." };
    await prisma.teamMember.update({ where: { id: m.id }, data });
    revalidate();
    return { id: m.id };
  }
  const count = await prisma.teamMember.count({ where: { userId: user.id } });
  const m = await prisma.teamMember.create({
    data: { ...data, userId: user.id, sortOrder: count },
  });
  revalidate();
  return { id: m.id };
}

/** An inactive member keeps their history but leaves the pickers. */
export async function setMemberActive(id: string, active: boolean): Promise<OfficeResult> {
  const user = await requireUser();
  const m = await owned(findMember, user.id, id);
  if (!m) return { error: "Team member not found." };
  await prisma.teamMember.update({ where: { id: m.id }, data: { active } });
  revalidate();
  return {};
}

// ---------------------------------------------------------------------------
// Clients

export type ClientInput = {
  id?: string;
  name: string;
  contactName?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  status?: string;
  note?: string | null;
};

export async function saveClient(input: ClientInput): Promise<OfficeResult> {
  const user = await requireUser();
  const fieldErrors: Record<string, string> = {};
  const name = text(input.name, SHORT_MAX);
  if (!name) fieldErrors.name = "Enter the client's name.";
  const contactName = text(input.contactName, 80);
  if (contactName === undefined) fieldErrors.contactName = "Keep it under 80 characters.";
  const phone = text(input.phone, 30);
  if (phone === undefined) fieldErrors.phone = "Keep the phone under 30 characters.";
  const email = text(input.email, SHORT_MAX);
  if (email === undefined || (email && !z.email().safeParse(email).success))
    fieldErrors.email = "Enter a valid email, or leave it empty.";
  const address = text(input.address, 300);
  if (address === undefined) fieldErrors.address = "Keep the address under 300 characters.";
  const note = text(input.note, LONG_MAX);
  if (note === undefined) fieldErrors.note = "The note is too long.";
  const status = input.status ?? "ACTIVE";
  if (!(CLIENT_STATUSES as string[]).includes(status)) fieldErrors.status = "Pick a status.";
  if (has(fieldErrors)) return { fieldErrors };
  const data = {
    name: name!,
    contactName: contactName!,
    phone: phone!,
    email: email!,
    address: address!,
    note: note!,
    status: status as (typeof CLIENT_STATUSES)[number],
  };
  if (input.id) {
    const c = await owned(findClient, user.id, input.id);
    if (!c) return { error: "Client not found." };
    await prisma.client.update({ where: { id: c.id }, data });
    revalidate();
    return { id: c.id };
  }
  const c = await prisma.client.create({ data: { ...data, userId: user.id } });
  revalidate();
  return { id: c.id };
}

// ---------------------------------------------------------------------------
// Tasks

export type OfficeTaskInput = {
  id?: string;
  title: string;
  kind: string;
  state?: string;
  priority?: string;
  dueDay?: string | null;
  assigneeId?: string | null;
  clientId?: string | null;
  meetingId?: string | null;
  documentId?: string | null;
  note?: string | null;
};

export async function saveOfficeTask(input: OfficeTaskInput): Promise<OfficeResult> {
  const user = await requireUser();
  const fieldErrors: Record<string, string> = {};
  const title = text(input.title, 200);
  if (!title) fieldErrors.title = "Say what needs doing (up to 200 characters).";
  if (!(TASK_KINDS as string[]).includes(input.kind)) fieldErrors.kind = "Pick a type.";
  const state = (input.state ?? "TODO") as TaskState;
  if (!TASK_STATES.includes(state)) fieldErrors.state = "Pick a status.";
  const priority = input.priority ?? "MEDIUM";
  if (!(PRIORITIES as readonly string[]).includes(priority))
    fieldErrors.priority = "Pick a priority.";
  const dueDay = optionalDay(input.dueDay);
  if (dueDay === undefined) fieldErrors.dueDay = "Pick a valid date.";
  const note = text(input.note, LONG_MAX);
  if (note === undefined) fieldErrors.note = "The note is too long.";
  const assigneeId = await optionalRef(findMember, user.id, input.assigneeId);
  if (assigneeId === undefined) fieldErrors.assigneeId = "Pick a team member.";
  const clientId = await optionalRef(findClient, user.id, input.clientId);
  if (clientId === undefined) fieldErrors.clientId = "Pick a client.";
  const meetingId = await optionalRef(
    (where) => prisma.meeting.findFirst({ where }),
    user.id,
    input.meetingId,
  );
  const documentId = await optionalRef(
    (where) => prisma.officeDocument.findFirst({ where }),
    user.id,
    input.documentId,
  );
  if (meetingId === undefined || documentId === undefined) return { error: "Link not found." };
  if (has(fieldErrors)) return { fieldErrors };

  const existing = input.id
    ? await owned(
        (where) => prisma.task.findFirst({ where: { ...where, category: "OFFICE" } }),
        user.id,
        input.id,
      )
    : null;
  if (input.id && !existing) return { error: "Task not found." };
  const { status, waiting } = stateFields(state);
  const data = {
    title: title!,
    officeKind: input.kind as OfficeTaskKind,
    status,
    waiting,
    priority: priority as (typeof PRIORITIES)[number],
    dueAt: dueAt(dueDay!, user.timezone),
    note: note!,
    assigneeId,
    clientId,
    meetingId,
    documentId,
    completedAt: status === "DONE" ? (existing?.completedAt ?? new Date()) : null,
  };
  if (existing) {
    await prisma.task.update({ where: { id: existing.id }, data });
    revalidate();
    return { id: existing.id };
  }
  const t = await prisma.task.create({ data: { ...data, userId: user.id, category: "OFFICE" } });
  revalidate();
  return { id: t.id };
}

export async function setOfficeTaskState(id: string, state: string): Promise<OfficeResult> {
  const user = await requireUser();
  if (!TASK_STATES.includes(state as TaskState)) return { error: "Pick a status." };
  const t = await owned(
    (where) => prisma.task.findFirst({ where: { ...where, category: "OFFICE" } }),
    user.id,
    id,
  );
  if (!t) return { error: "Task not found." };
  const { status, waiting } = stateFields(state as TaskState);
  await prisma.task.update({
    where: { id: t.id },
    data: {
      status,
      waiting,
      completedAt: status === "DONE" ? (t.completedAt ?? new Date()) : null,
    },
  });
  revalidate();
  return {};
}

export async function deleteOfficeTask(id: string): Promise<OfficeResult> {
  const user = await requireUser();
  const { count } = await prisma.task.deleteMany({
    where: { id: isId(id) ? id : "", userId: user.id, category: "OFFICE" },
  });
  if (count === 0) return { error: "Task not found." };
  revalidate();
  return {};
}

// ---------------------------------------------------------------------------
// Meetings

export type NextStepInput = { title: string; assigneeId?: string | null; dueDay?: string | null };

export type MeetingInput = {
  id?: string;
  title: string;
  clientId?: string | null;
  day: string;
  time: string;
  place?: string | null;
  agenda?: string | null;
  output?: string | null;
  attendeeIds?: string[];
  /** New next steps: each becomes an office task for its member. */
  nextSteps?: NextStepInput[];
};

export async function saveMeeting(input: MeetingInput): Promise<OfficeResult> {
  const user = await requireUser();
  const fieldErrors: Record<string, string> = {};
  const title = text(input.title, 200);
  if (!title) fieldErrors.title = "Give the meeting a title.";
  const clientId = await optionalRef(findClient, user.id, input.clientId);
  if (clientId === undefined) fieldErrors.clientId = "Pick a client.";
  const startsAt =
    isDayKey(input.day) && /^\d{2}:\d{2}$/.test(input.time ?? "")
      ? parseLocalDateTime(`${input.day}T${input.time}`, user.timezone)
      : null;
  if (!startsAt) fieldErrors.day = "Pick the date and time.";
  const place = text(input.place, SHORT_MAX);
  if (place === undefined) fieldErrors.place = "Keep the place under 120 characters.";
  const agenda = text(input.agenda, LONG_MAX);
  if (agenda === undefined) fieldErrors.agenda = "The agenda is too long.";
  const output = text(input.output, LONG_MAX);
  if (output === undefined) fieldErrors.output = "The output is too long.";

  const attendeeIds = [...new Set(input.attendeeIds ?? [])];
  const members = await prisma.teamMember.findMany({
    where: { userId: user.id, id: { in: attendeeIds.filter(isId) } },
    select: { id: true },
  });
  if (members.length !== attendeeIds.length) fieldErrors.attendeeIds = "Pick team members.";

  const steps: { title: string; assigneeId: string | null; dueDay: string | null }[] = [];
  for (const [i, step] of (input.nextSteps ?? []).entries()) {
    const stepTitle = text(step.title, 200);
    if (!stepTitle && !step.assigneeId && !step.dueDay) continue; // an empty row
    const assigneeId = await optionalRef(findMember, user.id, step.assigneeId);
    const dueDay = optionalDay(step.dueDay);
    if (!stepTitle) fieldErrors[`step-${i}`] = "Say what the next step is.";
    else if (assigneeId === undefined) fieldErrors[`step-${i}`] = "Pick who does it.";
    else if (dueDay === undefined) fieldErrors[`step-${i}`] = "Pick a valid date.";
    else steps.push({ title: stepTitle, assigneeId, dueDay });
  }
  if (has(fieldErrors)) return { fieldErrors };

  const existing = input.id
    ? await owned((where) => prisma.meeting.findFirst({ where }), user.id, input.id)
    : null;
  if (input.id && !existing) return { error: "Meeting not found." };
  const data = {
    title: title!,
    clientId,
    startsAt: startsAt!,
    place: place!,
    agenda: agenda!,
    output: output!,
  };
  const id = await prisma.$transaction(async (tx) => {
    const meeting = existing
      ? await tx.meeting.update({ where: { id: existing.id }, data })
      : await tx.meeting.create({ data: { ...data, userId: user.id } });
    await tx.meetingAttendee.deleteMany({ where: { meetingId: meeting.id } });
    if (attendeeIds.length)
      await tx.meetingAttendee.createMany({
        data: attendeeIds.map((memberId) => ({ meetingId: meeting.id, memberId })),
      });
    if (steps.length)
      await tx.task.createMany({
        data: steps.map((s) => ({
          userId: user.id,
          category: "OFFICE" as const,
          officeKind: "MEETING" as const,
          title: s.title,
          assigneeId: s.assigneeId,
          dueAt: dueAt(s.dueDay, user.timezone),
          clientId,
          meetingId: meeting.id,
        })),
      });
    return meeting.id;
  });
  revalidate();
  return { id };
}

/** Deletes a meeting; its next steps stay as tasks. */
export async function deleteMeeting(id: string): Promise<OfficeResult> {
  const user = await requireUser();
  const { count } = await prisma.meeting.deleteMany({
    where: { id: isId(id) ? id : "", userId: user.id },
  });
  if (count === 0) return { error: "Meeting not found." };
  revalidate();
  return {};
}

// ---------------------------------------------------------------------------
// Documents: quotations, challans, invoices

export type DocumentInput = {
  id?: string;
  kind: string;
  number: string;
  clientId: string;
  day: string;
  untilDay?: string | null;
  amount?: string | null;
  status?: string;
  linkedId?: string | null;
  memberId?: string | null;
  link?: string | null;
  note?: string | null;
  /** A follow-up task for the responsible member, made with a new document. */
  task?: { title: string; dueDay?: string | null } | null;
};

export async function saveDocument(input: DocumentInput): Promise<OfficeResult> {
  const user = await requireUser();
  const fieldErrors: Record<string, string> = {};
  if (!(DOC_KINDS as string[]).includes(input.kind)) return { error: "Pick a document type." };
  const kind = input.kind as DocKind;
  const number = text(input.number, 40);
  if (!number) fieldErrors.number = "Enter the number.";
  const clientId = await optionalRef(findClient, user.id, input.clientId);
  if (!clientId) fieldErrors.clientId = "Pick a client.";
  if (!isDayKey(input.day)) fieldErrors.day = "Pick a date.";
  const untilDay = optionalDay(input.untilDay);
  if (untilDay === undefined || (untilDay && isDayKey(input.day) && untilDay < input.day))
    fieldErrors.untilDay = "Pick a date on or after the document's date.";
  let amountMinor: number | null = null;
  if (input.amount && String(input.amount).trim()) {
    amountMinor = parseAmount(String(input.amount));
    if (!amountMinor) fieldErrors.amount = "Enter an amount above ৳0, with at most 2 decimals.";
  } else if (kind === "INVOICE") fieldErrors.amount = "Enter the invoice amount.";
  const status = (input.status ?? FIRST_STATUS[kind]) as DocStatus;
  if (!DOC_STATUSES[kind].includes(status)) fieldErrors.status = "Pick a status.";
  const memberId = await optionalRef(findMember, user.id, input.memberId);
  if (memberId === undefined) fieldErrors.memberId = "Pick a team member.";
  const linkedId = await optionalRef(
    (where) => prisma.officeDocument.findFirst({ where }),
    user.id,
    input.linkedId,
  );
  if (linkedId === undefined || (linkedId && linkedId === input.id))
    fieldErrors.linkedId = "Pick another document.";
  const link = text(input.link, 500);
  if (link === undefined || (link && !/^https?:\/\/\S+$/i.test(link)))
    fieldErrors.link = "Paste a full link starting with https://, or leave it empty.";
  const note = text(input.note, LONG_MAX);
  if (note === undefined) fieldErrors.note = "The note is too long.";
  const taskTitle = input.task ? text(input.task.title, 200) : null;
  const taskDue = input.task ? optionalDay(input.task.dueDay) : null;
  if (input.task && (!taskTitle || taskDue === undefined))
    fieldErrors.task = "Say what the follow-up is, with a valid date.";
  if (has(fieldErrors)) return { fieldErrors };

  const existing = input.id
    ? await owned((where) => prisma.officeDocument.findFirst({ where }), user.id, input.id)
    : null;
  if (input.id && !existing) return { error: "Document not found." };
  if (existing && existing.kind !== kind) return { error: "A document's type can't change." };
  const clash = await prisma.officeDocument.findFirst({
    where: {
      userId: user.id,
      kind,
      number: number!,
      NOT: existing ? { id: existing.id } : undefined,
    },
    select: { id: true },
  });
  if (clash) return { fieldErrors: { number: "Another document of this type has this number." } };

  const today = dayKeyOf(new Date(), user.timezone);
  const data = {
    number: number!,
    clientId: clientId!,
    day: input.day,
    untilDay: untilDay!,
    amountMinor,
    status,
    statusDay:
      existing && existing.status === status
        ? existing.statusDay
        : status === FIRST_STATUS[kind]
          ? null
          : today,
    linkedId,
    memberId,
    link: link!,
    note: note!,
  };
  const id = await prisma.$transaction(async (tx) => {
    const doc = existing
      ? await tx.officeDocument.update({ where: { id: existing.id }, data })
      : await tx.officeDocument.create({ data: { ...data, kind, userId: user.id } });
    if (!existing && taskTitle)
      await tx.task.create({
        data: {
          userId: user.id,
          category: "OFFICE",
          officeKind: kind,
          title: taskTitle,
          assigneeId: memberId,
          clientId,
          documentId: doc.id,
          dueAt: dueAt(taskDue ?? null, user.timezone),
        },
      });
    return doc.id;
  });
  revalidate();
  return { id };
}

/** Moves a document on (submitted → accepted, pending → delivered, …), dated today or `day`. */
export async function setDocumentStatus(
  id: string,
  status: string,
  day?: string,
): Promise<OfficeResult> {
  const user = await requireUser();
  const doc = await owned((where) => prisma.officeDocument.findFirst({ where }), user.id, id);
  if (!doc) return { error: "Document not found." };
  if (!DOC_STATUSES[doc.kind as DocKind].includes(status as DocStatus))
    return { error: "Pick a status." };
  const statusDay = day && isDayKey(day) ? day : dayKeyOf(new Date(), user.timezone);
  await prisma.officeDocument.update({
    where: { id: doc.id },
    data: { status: status as DocStatus, statusDay },
  });
  revalidate();
  return {};
}

export async function deleteDocument(id: string): Promise<OfficeResult> {
  const user = await requireUser();
  const { count } = await prisma.officeDocument.deleteMany({
    where: { id: isId(id) ? id : "", userId: user.id },
  });
  if (count === 0) return { error: "Document not found." };
  revalidate();
  return {};
}

export type PaymentInput = {
  documentId: string;
  day: string;
  amount: string;
  note?: string | null;
};

/** Records money received on an invoice; part payments add up to the amount. */
export async function addPayment(input: PaymentInput): Promise<OfficeResult> {
  const user = await requireUser();
  const doc = await prisma.officeDocument.findFirst({
    where: { id: isId(input.documentId) ? input.documentId : "", userId: user.id, kind: "INVOICE" },
    include: { payments: true },
  });
  if (!doc) return { error: "Invoice not found." };
  const fieldErrors: Record<string, string> = {};
  const amountMinor = parseAmount(String(input.amount ?? ""));
  const today = dayKeyOf(new Date(), user.timezone);
  const { balance } = invoiceInfo(
    { ...doc, status: doc.status as DocStatus, payments: doc.payments },
    today,
  );
  if (!amountMinor) fieldErrors.amount = "Enter an amount above ৳0, with at most 2 decimals.";
  else if (amountMinor > balance) fieldErrors.amount = "That is more than is left to pay.";
  if (!isDayKey(input.day) || input.day > today)
    fieldErrors.day = "Pick a date that isn't in the future.";
  const note = text(input.note, 200);
  if (note === undefined) fieldErrors.note = "Keep the note under 200 characters.";
  if (has(fieldErrors)) return { fieldErrors };
  await prisma.invoicePayment.create({
    data: { documentId: doc.id, day: input.day, amountMinor: amountMinor!, note: note! },
  });
  revalidate();
  return {};
}

export async function deletePayment(id: string): Promise<OfficeResult> {
  const user = await requireUser();
  const { count } = await prisma.invoicePayment.deleteMany({
    where: { id: isId(id) ? id : "", document: { userId: user.id } },
  });
  if (count === 0) return { error: "Payment not found." };
  revalidate();
  return {};
}
