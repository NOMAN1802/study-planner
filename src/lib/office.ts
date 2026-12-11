/**
 * Office: pure logic for the team work tracker. Statuses that depend on the
 * date (overdue, expired, paid) and every total are worked out here, never
 * stored. Days are `YYYY-MM-DD` keys in the user's timezone.
 */

export type OfficeTaskKind = "QUOTATION" | "CHALLAN" | "INVOICE" | "MEETING" | "OTHER";
export type ClientStatus = "PROSPECT" | "ACTIVE" | "INACTIVE";
export type DocKind = "QUOTATION" | "CHALLAN" | "INVOICE";
export type DocStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "ACCEPTED"
  | "REJECTED"
  | "PENDING"
  | "DELIVERED"
  | "ISSUED"
  | "CANCELLED";

export const TASK_KIND_LABEL: Record<OfficeTaskKind, string> = {
  QUOTATION: "Quotation",
  CHALLAN: "Challan",
  INVOICE: "Invoice",
  MEETING: "Meeting follow-up",
  OTHER: "Other",
};
export const TASK_KINDS = Object.keys(TASK_KIND_LABEL) as OfficeTaskKind[];

export const CLIENT_STATUS_LABEL: Record<ClientStatus, string> = {
  PROSPECT: "Prospect",
  ACTIVE: "Active",
  INACTIVE: "Inactive",
};
export const CLIENT_STATUSES = Object.keys(CLIENT_STATUS_LABEL) as ClientStatus[];

export const DOC_KIND_LABEL: Record<DocKind, string> = {
  QUOTATION: "Quotation",
  CHALLAN: "Challan",
  INVOICE: "Invoice",
};
export const DOC_KINDS = Object.keys(DOC_KIND_LABEL) as DocKind[];

/** The statuses a document of each kind can be set to (an invoice's paid state is worked out). */
export const DOC_STATUSES: Record<DocKind, readonly DocStatus[]> = {
  QUOTATION: ["DRAFT", "SUBMITTED", "ACCEPTED", "REJECTED"],
  CHALLAN: ["PENDING", "DELIVERED"],
  INVOICE: ["ISSUED", "CANCELLED"],
};
export const DOC_STATUS_LABEL: Record<DocStatus, string> = {
  DRAFT: "Draft",
  SUBMITTED: "Submitted",
  ACCEPTED: "Accepted",
  REJECTED: "Rejected",
  PENDING: "Pending",
  DELIVERED: "Delivered",
  ISSUED: "Issued",
  CANCELLED: "Cancelled",
};
/** A new document's status. */
export const FIRST_STATUS: Record<DocKind, DocStatus> = {
  QUOTATION: "SUBMITTED",
  CHALLAN: "PENDING",
  INVOICE: "ISSUED",
};
/** Number prefix per kind: Q-2026-001, CH-2026-001, INV-2026-001. */
export const DOC_PREFIX: Record<DocKind, string> = {
  QUOTATION: "Q",
  CHALLAN: "CH",
  INVOICE: "INV",
};

// ---------------------------------------------------------------------------
// Tasks

/** The four states a manager sees: To do, In progress, Waiting on client, Done. */
export type TaskState = "TODO" | "IN_PROGRESS" | "WAITING" | "DONE";
export const TASK_STATE_LABEL: Record<TaskState, string> = {
  TODO: "To do",
  IN_PROGRESS: "In progress",
  WAITING: "Waiting on client",
  DONE: "Done",
};
export const TASK_STATES = Object.keys(TASK_STATE_LABEL) as TaskState[];

export function taskState(t: {
  status: "TODO" | "IN_PROGRESS" | "DONE";
  waiting: boolean;
}): TaskState {
  if (t.status === "DONE") return "DONE";
  return t.waiting ? "WAITING" : t.status;
}

/** The stored fields for a state ("waiting" is in progress, waiting on the client). */
export function stateFields(state: TaskState): {
  status: "TODO" | "IN_PROGRESS" | "DONE";
  waiting: boolean;
} {
  if (state === "WAITING") return { status: "IN_PROGRESS", waiting: true };
  return { status: state, waiting: false };
}

export type DueBucket = "overdue" | "today" | "week" | "later" | "none" | "done";
export const DUE_LABEL: Record<DueBucket, string> = {
  overdue: "Overdue",
  today: "Due today",
  week: "This week",
  later: "Later",
  none: "No due date",
  done: "Done",
};

/** When an open task is due, relative to today and the last day of this week. */
export function dueBucket(
  task: { dueDay: string | null; done: boolean },
  today: string,
  weekEnd: string,
): DueBucket {
  if (task.done) return "done";
  if (!task.dueDay) return "none";
  if (task.dueDay < today) return "overdue";
  if (task.dueDay === today) return "today";
  if (task.dueDay <= weekEnd) return "week";
  return "later";
}

export type OfficeTask = {
  id: string;
  title: string;
  kind: OfficeTaskKind;
  state: TaskState;
  priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  dueDay: string | null;
  /** Day it was marked done. */
  doneDay: string | null;
  assigneeId: string | null;
  clientId: string | null;
  meetingId: string | null;
  documentId: string | null;
  note: string | null;
};

const PRIORITY_RANK = { URGENT: 0, HIGH: 1, MEDIUM: 2, LOW: 3 } as const;

/** Open first (earliest due, no due day last, then priority), done last (newest first). */
export function sortTasks(tasks: readonly OfficeTask[]): OfficeTask[] {
  return [...tasks].sort((a, b) => {
    const ad = a.state === "DONE";
    const bd = b.state === "DONE";
    if (ad !== bd) return ad ? 1 : -1;
    if (ad) return (b.doneDay ?? "").localeCompare(a.doneDay ?? "");
    if (a.dueDay !== b.dueDay) {
      if (!a.dueDay) return 1;
      if (!b.dueDay) return -1;
      return a.dueDay.localeCompare(b.dueDay);
    }
    return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
  });
}

export type MemberLoad = {
  open: number;
  overdue: number;
  dueToday: number;
  waiting: number;
  /** Done from `since` on (e.g. this month). */
  doneSince: number;
};

export const EMPTY_LOAD: MemberLoad = {
  open: 0,
  overdue: 0,
  dueToday: 0,
  waiting: 0,
  doneSince: 0,
};

/** Open, overdue, due-today, waiting and recently done tasks per assignee ("" = nobody). */
export function loadByMember(
  tasks: readonly OfficeTask[],
  today: string,
  since: string,
): Map<string, MemberLoad> {
  const out = new Map<string, MemberLoad>();
  for (const t of tasks) {
    const key = t.assigneeId ?? "";
    const m = { ...(out.get(key) ?? EMPTY_LOAD) };
    if (t.state === "DONE") {
      if (t.doneDay && t.doneDay >= since) m.doneSince += 1;
    } else {
      m.open += 1;
      if (t.state === "WAITING") m.waiting += 1;
      if (t.dueDay && t.dueDay < today) m.overdue += 1;
      if (t.dueDay === today) m.dueToday += 1;
    }
    out.set(key, m);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Documents

export type Payment = { id: string; day: string; amountMinor: number; note: string | null };

export type OfficeDoc = {
  id: string;
  kind: DocKind;
  number: string;
  clientId: string;
  day: string;
  untilDay: string | null;
  statusDay: string | null;
  amountMinor: number | null;
  status: DocStatus;
  linkedId: string | null;
  memberId: string | null;
  link: string | null;
  note: string | null;
  payments: Payment[];
};

/** What a document's badge says, including the worked-out states. */
export type DocState = DocStatus | "EXPIRED" | "UNPAID" | "PARTLY_PAID" | "PAID" | "OVERDUE";
export const DOC_STATE_LABEL: Record<DocState, string> = {
  ...DOC_STATUS_LABEL,
  EXPIRED: "Expired",
  UNPAID: "Unpaid",
  PARTLY_PAID: "Partly paid",
  PAID: "Paid",
  OVERDUE: "Overdue",
};

export type InvoiceInfo = {
  amount: number;
  paid: number;
  balance: number;
  state: "UNPAID" | "PARTLY_PAID" | "PAID" | "CANCELLED";
  overdue: boolean;
};

/** An invoice's payments, balance and paid state; overdue once past the due day with money left. */
export function invoiceInfo(
  doc: Pick<OfficeDoc, "amountMinor" | "untilDay" | "status" | "payments">,
  today: string,
): InvoiceInfo {
  const amount = doc.amountMinor ?? 0;
  const paid = doc.payments.reduce((n, p) => n + p.amountMinor, 0);
  if (doc.status === "CANCELLED")
    return { amount, paid, balance: 0, state: "CANCELLED", overdue: false };
  const balance = Math.max(0, amount - paid);
  const state = paid <= 0 && amount > 0 ? "UNPAID" : balance > 0 ? "PARTLY_PAID" : "PAID";
  const overdue = balance > 0 && doc.untilDay !== null && doc.untilDay < today;
  return { amount, paid, balance, state, overdue };
}

/** The state shown for a document today. */
export function docState(doc: OfficeDoc, today: string): DocState {
  if (doc.kind === "INVOICE") {
    const info = invoiceInfo(doc, today);
    if (info.state === "CANCELLED") return "CANCELLED";
    return info.overdue ? "OVERDUE" : info.state;
  }
  if (
    doc.kind === "QUOTATION" &&
    (doc.status === "SUBMITTED" || doc.status === "DRAFT") &&
    doc.untilDay !== null &&
    doc.untilDay < today
  )
    return "EXPIRED";
  return doc.status;
}

/** Whether a document still waits on something: an answer, a delivery or a payment. */
export function docOpen(doc: OfficeDoc, today: string): boolean {
  return ["DRAFT", "SUBMITTED", "PENDING", "UNPAID", "PARTLY_PAID", "OVERDUE"].includes(
    docState(doc, today),
  );
}

/** The next number for a kind in a year: Q-2026-001, then Q-2026-002, … */
export function nextDocNumber(kind: DocKind, year: number, existing: readonly string[]): string {
  const prefix = `${DOC_PREFIX[kind]}-${year}-`;
  let max = 0;
  for (const n of existing) {
    if (!n.startsWith(prefix)) continue;
    const seq = Number(n.slice(prefix.length));
    if (Number.isInteger(seq) && seq > max) max = seq;
  }
  return `${prefix}${String(max + 1).padStart(3, "0")}`;
}

// ---------------------------------------------------------------------------
// Report

export type MemberReport = {
  memberId: string;
  done: number;
  doneOnTime: number;
  /** Done on or before the due day, of those done that had one (null when none). */
  onTimeRate: number | null;
  open: number;
  overdue: number;
};

export type OfficeReport = {
  members: MemberReport[];
  tasksDone: number;
  tasksOverdue: number;
  quotations: {
    submitted: number;
    submittedAmount: number;
    accepted: number;
    acceptedAmount: number;
    rejected: number;
    /** Accepted of those answered (accepted + rejected); null when none were answered. */
    winRate: number | null;
  };
  invoices: { issued: number; invoiced: number; received: number; outstanding: number };
  challans: { made: number; delivered: number };
  meetings: { held: number; nextStepsOpen: number };
};

/**
 * Office numbers for `from`…`to` (inclusive): work done per member and on
 * time, quotations submitted and answered, money invoiced and received; what
 * is overdue, outstanding or open is as of today.
 */
export function officeReport(input: {
  from: string;
  to: string;
  today: string;
  memberIds: readonly string[];
  tasks: readonly OfficeTask[];
  docs: readonly OfficeDoc[];
  meetings: readonly { id: string; day: string }[];
}): OfficeReport {
  const { from, to, today } = input;
  const inRange = (d: string | null) => d !== null && d >= from && d <= to;
  const overdue = (t: OfficeTask) => t.state !== "DONE" && t.dueDay !== null && t.dueDay < today;

  const members = input.memberIds.map((memberId): MemberReport => {
    const mine = input.tasks.filter((t) => t.assigneeId === memberId);
    const done = mine.filter((t) => t.state === "DONE" && inRange(t.doneDay));
    const withDue = done.filter((t) => t.dueDay);
    const doneOnTime = withDue.filter((t) => t.doneDay! <= t.dueDay!).length;
    return {
      memberId,
      done: done.length,
      doneOnTime,
      onTimeRate: withDue.length ? doneOnTime / withDue.length : null,
      open: mine.filter((t) => t.state !== "DONE").length,
      overdue: mine.filter(overdue).length,
    };
  });

  const sum = (ds: readonly OfficeDoc[]) => ds.reduce((n, d) => n + (d.amountMinor ?? 0), 0);
  const quotes = input.docs.filter((d) => d.kind === "QUOTATION");
  const submitted = quotes.filter((d) => d.status !== "DRAFT" && inRange(d.day));
  const answered = (status: DocStatus) =>
    quotes.filter((d) => d.status === status && inRange(d.statusDay ?? d.day));
  const accepted = answered("ACCEPTED");
  const rejected = answered("REJECTED");

  const invoices = input.docs.filter((d) => d.kind === "INVOICE" && d.status !== "CANCELLED");
  const issued = invoices.filter((d) => inRange(d.day));
  const challans = input.docs.filter((d) => d.kind === "CHALLAN");

  return {
    members,
    tasksDone: input.tasks.filter((t) => t.state === "DONE" && inRange(t.doneDay)).length,
    tasksOverdue: input.tasks.filter(overdue).length,
    quotations: {
      submitted: submitted.length,
      submittedAmount: sum(submitted),
      accepted: accepted.length,
      acceptedAmount: sum(accepted),
      rejected: rejected.length,
      winRate:
        accepted.length + rejected.length
          ? accepted.length / (accepted.length + rejected.length)
          : null,
    },
    invoices: {
      issued: issued.length,
      invoiced: sum(issued),
      received: invoices
        .flatMap((d) => d.payments)
        .filter((p) => inRange(p.day))
        .reduce((n, p) => n + p.amountMinor, 0),
      outstanding: invoices.reduce((n, d) => n + invoiceInfo(d, today).balance, 0),
    },
    challans: {
      made: challans.filter((d) => inRange(d.day)).length,
      delivered: challans.filter((d) => d.status === "DELIVERED" && inRange(d.statusDay ?? d.day))
        .length,
    },
    meetings: {
      held: input.meetings.filter((m) => inRange(m.day) && m.day <= today).length,
      nextStepsOpen: input.tasks.filter((t) => t.meetingId && t.state !== "DONE").length,
    },
  };
}

// ---------------------------------------------------------------------------
// Morning digest push

/** The office digest's default time (09:00) and how long after it a late run still sends it. */
export const DEFAULT_DIGEST_MIN = 9 * 60;
export const DIGEST_WINDOW_MIN = 120;
/** Friday is the weekly off day: no digest. */
export const DIGEST_OFF_WEEKDAY = 5;
export const DIGEST_KIND = "office-digest";

/** Whether today's digest should go out now (weekday 0 = Sunday). */
export function digestDue(minute: number, digestMin: number, weekday: number, sent: boolean) {
  return (
    !sent &&
    weekday !== DIGEST_OFF_WEEKDAY &&
    minute >= digestMin &&
    minute < digestMin + DIGEST_WINDOW_MIN
  );
}

/** At most this many tasks are named per line; the rest are counted. */
const DIGEST_LIST = 3;

/**
 * The morning office push: today's meetings, tasks due today and overdue
 * (with who is responsible), and how many wait on a client. Null when there
 * is nothing to say.
 */
export function officeDigest(input: {
  today: string;
  tasks: readonly OfficeTask[];
  meetings: readonly { day: string; time: string; title: string; clientId: string | null }[];
  memberName: (id: string) => string | undefined;
  clientName: (id: string) => string | undefined;
}): { title: string; body: string; url: string } | null {
  const { today } = input;
  const open = sortTasks(input.tasks.filter((t) => t.state !== "DONE"));
  const due = open.filter((t) => t.dueDay === today);
  const overdue = open.filter((t) => t.dueDay !== null && t.dueDay < today);
  const waiting = open.filter((t) => t.state === "WAITING").length;
  const meetings = input.meetings
    .filter((m) => m.day === today)
    .sort((a, b) => a.time.localeCompare(b.time));
  if (!due.length && !overdue.length && !meetings.length) return null;

  const who = (t: OfficeTask) => {
    const name = t.assigneeId ? input.memberName(t.assigneeId) : undefined;
    return name ? `${t.title} (${name})` : t.title;
  };
  const list = (ts: readonly OfficeTask[]) =>
    ts.slice(0, DIGEST_LIST).map(who).join(", ") +
    (ts.length > DIGEST_LIST ? `, +${ts.length - DIGEST_LIST} more` : "");

  const lines: string[] = [];
  for (const m of meetings) {
    const client = m.clientId ? input.clientName(m.clientId) : undefined;
    lines.push(`📅 ${m.time} ${m.title}${client ? ` · ${client}` : ""}`);
  }
  if (due.length) lines.push(`Due today (${due.length}): ${list(due)}`);
  if (overdue.length) lines.push(`Overdue (${overdue.length}): ${list(overdue)}`);
  if (waiting) lines.push(`Waiting on client: ${waiting}`);

  const parts = [
    meetings.length ? `${meetings.length} meeting${meetings.length === 1 ? "" : "s"}` : null,
    due.length ? `${due.length} due` : null,
    overdue.length ? `${overdue.length} overdue` : null,
  ].filter(Boolean);
  return { title: `🏢 Office today: ${parts.join(" · ")}`, body: lines.join("\n"), url: "/office" };
}
