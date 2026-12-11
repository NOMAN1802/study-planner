import type { CurrentUser } from "@/lib/auth";
import { toLocalDateTimeInput } from "@/lib/dates";
import {
  docOpen,
  invoiceInfo,
  nextDocNumber,
  taskState,
  type ClientStatus,
  type DocKind,
  type DocStatus,
  type OfficeDoc,
  type OfficeTask,
  type OfficeTaskKind,
} from "@/lib/office";
import { addDays, dayKeyOf, startOfWeekKey } from "@/lib/planner";
import { prisma } from "@/lib/prisma";
import type { WeekStart } from "@/lib/dates";

export type Member = {
  id: string;
  name: string;
  role: string | null;
  phone: string | null;
  email: string | null;
  active: boolean;
};

export type OfficeClient = {
  id: string;
  name: string;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  status: ClientStatus;
  note: string | null;
};

export type OfficeMeeting = {
  id: string;
  title: string;
  clientId: string | null;
  /** Local day and time, `YYYY-MM-DD` and `HH:mm`. */
  day: string;
  time: string;
  place: string | null;
  agenda: string | null;
  output: string | null;
  attendeeIds: string[];
};

export type OfficeData = {
  today: string;
  /** Last day of this week (the user's week start). */
  weekEnd: string;
  monthStart: string;
  members: Member[];
  clients: OfficeClient[];
  meetings: OfficeMeeting[];
  docs: OfficeDoc[];
  tasks: OfficeTask[];
};

/**
 * Everything in the office tracker. One manager's office is small (dozens of
 * clients, hundreds of documents), so it is loaded whole and the pages work
 * out their views from it.
 */
export async function getOfficeData(user: CurrentUser, at = new Date()): Promise<OfficeData> {
  const tz = user.timezone;
  const today = dayKeyOf(at, tz);
  const [members, clients, meetings, docs, tasks] = await Promise.all([
    prisma.teamMember.findMany({
      where: { userId: user.id },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    }),
    prisma.client.findMany({ where: { userId: user.id }, orderBy: { name: "asc" } }),
    prisma.meeting.findMany({
      where: { userId: user.id },
      orderBy: { startsAt: "desc" },
      include: { attendees: { select: { memberId: true } } },
    }),
    prisma.officeDocument.findMany({
      where: { userId: user.id },
      orderBy: [{ day: "desc" }, { number: "desc" }],
      include: { payments: { orderBy: { day: "asc" } } },
    }),
    prisma.task.findMany({
      where: { userId: user.id, category: "OFFICE" },
      orderBy: { createdAt: "asc" },
    }),
  ]);
  const weekStart = startOfWeekKey(today, user.weekStartsOn as WeekStart);
  return {
    today,
    weekEnd: addDays(weekStart, 6),
    monthStart: `${today.slice(0, 7)}-01`,
    members: members.map((m) => ({
      id: m.id,
      name: m.name,
      role: m.role,
      phone: m.phone,
      email: m.email,
      active: m.active,
    })),
    clients: clients.map((c) => ({
      id: c.id,
      name: c.name,
      contactName: c.contactName,
      phone: c.phone,
      email: c.email,
      address: c.address,
      status: c.status as ClientStatus,
      note: c.note,
    })),
    meetings: meetings.map((m) => {
      const local = toLocalDateTimeInput(m.startsAt, tz);
      return {
        id: m.id,
        title: m.title,
        clientId: m.clientId,
        day: local.slice(0, 10),
        time: local.slice(11, 16),
        place: m.place,
        agenda: m.agenda,
        output: m.output,
        attendeeIds: m.attendees.map((a) => a.memberId),
      };
    }),
    docs: docs.map((d) => ({
      id: d.id,
      kind: d.kind as DocKind,
      number: d.number,
      clientId: d.clientId,
      day: d.day,
      untilDay: d.untilDay,
      statusDay: d.statusDay,
      amountMinor: d.amountMinor,
      status: d.status as DocStatus,
      linkedId: d.linkedId,
      memberId: d.memberId,
      link: d.link,
      note: d.note,
      payments: d.payments.map((p) => ({
        id: p.id,
        day: p.day,
        amountMinor: p.amountMinor,
        note: p.note,
      })),
    })),
    tasks: tasks.map((t) => ({
      id: t.id,
      title: t.title,
      kind: (t.officeKind ?? "OTHER") as OfficeTaskKind,
      state: taskState(t),
      priority: t.priority,
      dueDay: t.dueAt ? dayKeyOf(t.dueAt, tz) : null,
      doneDay: t.completedAt ? dayKeyOf(t.completedAt, tz) : null,
      assigneeId: t.assigneeId,
      clientId: t.clientId,
      meetingId: t.meetingId,
      documentId: t.documentId,
      note: t.note,
    })),
  };
}

/** Next free document number per kind, this year. */
export function suggestNumbers(data: OfficeData): Record<DocKind, string> {
  const year = Number(data.today.slice(0, 4));
  const numbers = (k: DocKind) => data.docs.filter((d) => d.kind === k).map((d) => d.number);
  return {
    QUOTATION: nextDocNumber("QUOTATION", year, numbers("QUOTATION")),
    CHALLAN: nextDocNumber("CHALLAN", year, numbers("CHALLAN")),
    INVOICE: nextDocNumber("INVOICE", year, numbers("INVOICE")),
  };
}

/** What the list views need to show names and dates. */
export function lookupsOf(data: OfficeData) {
  return {
    members: data.members,
    clients: data.clients,
    meetings: data.meetings,
    docs: data.docs,
    today: data.today,
    weekEnd: data.weekEnd,
  };
}

export type OfficeSummary = {
  dueToday: number;
  overdue: number;
  waiting: number;
  quotesOpen: number;
  toCollect: number;
  meetingsToday: number;
};

/** The dashboard's office figures, or null before anything is tracked. */
export async function getOfficeSummary(
  user: CurrentUser,
  at = new Date(),
): Promise<OfficeSummary | null> {
  const data = await getOfficeData(user, at);
  if (!data.members.length && !data.clients.length && !data.tasks.length) return null;
  const open = data.tasks.filter((t) => t.state !== "DONE");
  return {
    dueToday: open.filter((t) => t.dueDay === data.today).length,
    overdue: open.filter((t) => t.dueDay !== null && t.dueDay < data.today).length,
    waiting: open.filter((t) => t.state === "WAITING").length,
    quotesOpen: data.docs.filter((d) => d.kind === "QUOTATION" && docOpen(d, data.today)).length,
    toCollect: data.docs
      .filter((d) => d.kind === "INVOICE")
      .reduce((n, d) => n + invoiceInfo(d, data.today).balance, 0),
    meetingsToday: data.meetings.filter((m) => m.day === data.today).length,
  };
}
