import { describe, expect, it } from "vitest";
import {
  digestDue,
  docOpen,
  docState,
  dueBucket,
  invoiceInfo,
  loadByMember,
  nextDocNumber,
  officeDigest,
  officeReport,
  sortTasks,
  stateFields,
  taskState,
  type OfficeDoc,
  type OfficeTask,
} from "@/lib/office";

const TODAY = "2026-12-11";

function task(over: Partial<OfficeTask> = {}): OfficeTask {
  return {
    id: "t",
    title: "Task",
    kind: "OTHER",
    state: "TODO",
    priority: "MEDIUM",
    dueDay: null,
    doneDay: null,
    assigneeId: null,
    clientId: null,
    meetingId: null,
    documentId: null,
    note: null,
    ...over,
  };
}

function doc(over: Partial<OfficeDoc> = {}): OfficeDoc {
  return {
    id: "d",
    kind: "INVOICE",
    number: "INV-2026-001",
    clientId: "c",
    day: "2026-12-01",
    untilDay: null,
    statusDay: null,
    amountMinor: 100_000,
    status: "ISSUED",
    linkedId: null,
    memberId: null,
    link: null,
    note: null,
    payments: [],
    ...over,
  };
}

const pay = (day: string, amountMinor: number) => ({ id: day, day, amountMinor, note: null });

describe("task states", () => {
  it("maps stored fields to what the manager sees, and back", () => {
    expect(taskState({ status: "IN_PROGRESS", waiting: true })).toBe("WAITING");
    expect(taskState({ status: "DONE", waiting: true })).toBe("DONE");
    expect(taskState({ status: "TODO", waiting: false })).toBe("TODO");
    expect(stateFields("WAITING")).toEqual({ status: "IN_PROGRESS", waiting: true });
    expect(stateFields("DONE")).toEqual({ status: "DONE", waiting: false });
  });

  it("buckets due days around today and the week's end", () => {
    const b = (dueDay: string | null, done = false) =>
      dueBucket({ dueDay, done }, TODAY, "2026-12-17");
    expect(b("2026-12-10")).toBe("overdue");
    expect(b(TODAY)).toBe("today");
    expect(b("2026-12-17")).toBe("week");
    expect(b("2026-12-18")).toBe("later");
    expect(b(null)).toBe("none");
    expect(b("2026-12-01", true)).toBe("done");
  });

  it("sorts open by due day then priority, no due day after, done last", () => {
    const sorted = sortTasks([
      task({ id: "done", state: "DONE", doneDay: "2026-12-10" }),
      task({ id: "nodue" }),
      task({ id: "later", dueDay: "2026-12-20" }),
      task({ id: "soon-low", dueDay: "2026-12-12", priority: "LOW" }),
      task({ id: "soon-urgent", dueDay: "2026-12-12", priority: "URGENT" }),
    ]);
    expect(sorted.map((t) => t.id)).toEqual(["soon-urgent", "soon-low", "later", "nodue", "done"]);
  });

  it("counts each member's load", () => {
    const load = loadByMember(
      [
        task({ assigneeId: "a", dueDay: "2026-12-01" }),
        task({ assigneeId: "a", dueDay: TODAY, state: "WAITING" }),
        task({ assigneeId: "a", state: "DONE", doneDay: "2026-12-05" }),
        task({ assigneeId: "a", state: "DONE", doneDay: "2026-11-30" }),
        task({}),
      ],
      TODAY,
      "2026-12-01",
    );
    expect(load.get("a")).toEqual({ open: 2, overdue: 1, dueToday: 1, waiting: 1, doneSince: 1 });
    expect(load.get("")?.open).toBe(1);
  });
});

describe("documents", () => {
  it("works out an invoice's balance and paid state", () => {
    expect(invoiceInfo(doc(), TODAY)).toMatchObject({ balance: 100_000, state: "UNPAID" });
    const part = doc({ payments: [pay("2026-12-05", 40_000)], untilDay: "2026-12-10" });
    expect(invoiceInfo(part, TODAY)).toMatchObject({
      paid: 40_000,
      balance: 60_000,
      state: "PARTLY_PAID",
      overdue: true,
    });
    expect(docState(part, TODAY)).toBe("OVERDUE");
    const paid = doc({ payments: [pay("2026-12-05", 100_000)], untilDay: "2026-12-10" });
    expect(docState(paid, TODAY)).toBe("PAID");
    expect(docOpen(paid, TODAY)).toBe(false);
    expect(invoiceInfo(doc({ status: "CANCELLED" }), TODAY).balance).toBe(0);
  });

  it("expires a quotation past its valid-until day, and keeps open ones open", () => {
    const q = doc({ kind: "QUOTATION", status: "SUBMITTED", number: "Q-2026-001" });
    expect(docState(q, TODAY)).toBe("SUBMITTED");
    expect(docOpen(q, TODAY)).toBe(true);
    expect(docState({ ...q, untilDay: "2026-12-10" }, TODAY)).toBe("EXPIRED");
    expect(docOpen({ ...q, status: "ACCEPTED" }, TODAY)).toBe(false);
    const ch = doc({ kind: "CHALLAN", status: "PENDING", amountMinor: null });
    expect(docOpen(ch, TODAY)).toBe(true);
    expect(docOpen({ ...ch, status: "DELIVERED" }, TODAY)).toBe(false);
  });

  it("numbers documents per kind and year", () => {
    expect(nextDocNumber("QUOTATION", 2026, [])).toBe("Q-2026-001");
    expect(nextDocNumber("QUOTATION", 2026, ["Q-2026-009", "Q-2025-040", "INV-2026-050"])).toBe(
      "Q-2026-010",
    );
    expect(nextDocNumber("INVOICE", 2026, ["INV-2026-x", "INV-2026-002"])).toBe("INV-2026-003");
  });
});

describe("officeReport", () => {
  it("sums the range's work, quotations and money", () => {
    const report = officeReport({
      from: "2026-12-01",
      to: "2026-12-31",
      today: TODAY,
      memberIds: ["a", "b"],
      tasks: [
        task({ assigneeId: "a", state: "DONE", dueDay: "2026-12-05", doneDay: "2026-12-04" }),
        task({ assigneeId: "a", state: "DONE", dueDay: "2026-12-05", doneDay: "2026-12-07" }),
        task({ assigneeId: "a", state: "DONE", doneDay: "2026-11-20" }),
        task({ assigneeId: "b", dueDay: "2026-12-09", meetingId: "m" }),
      ],
      docs: [
        doc({
          id: "q1",
          kind: "QUOTATION",
          status: "ACCEPTED",
          amountMinor: 50_000,
          statusDay: "2026-12-03",
        }),
        doc({
          id: "q2",
          kind: "QUOTATION",
          status: "REJECTED",
          amountMinor: 20_000,
          statusDay: "2026-12-04",
        }),
        doc({ id: "q3", kind: "QUOTATION", status: "SUBMITTED", amountMinor: 10_000 }),
        doc({ id: "i1", payments: [pay("2026-12-06", 30_000), pay("2026-11-28", 10_000)] }),
        doc({ id: "i2", status: "CANCELLED", amountMinor: 999_999 }),
        doc({ id: "c1", kind: "CHALLAN", status: "DELIVERED", statusDay: "2026-12-02" }),
      ],
      meetings: [
        { id: "m", day: "2026-12-02" },
        { id: "m2", day: "2026-12-20" },
      ],
    });
    expect(report.members[0]).toMatchObject({
      memberId: "a",
      done: 2,
      doneOnTime: 1,
      onTimeRate: 0.5,
    });
    expect(report.members[1]).toMatchObject({ memberId: "b", open: 1, overdue: 1 });
    expect(report.tasksDone).toBe(2);
    expect(report.quotations).toMatchObject({
      submitted: 3,
      submittedAmount: 80_000,
      accepted: 1,
      acceptedAmount: 50_000,
      rejected: 1,
      winRate: 0.5,
    });
    expect(report.invoices).toEqual({
      issued: 1,
      invoiced: 100_000,
      received: 30_000,
      outstanding: 60_000,
    });
    expect(report.challans).toEqual({ made: 1, delivered: 1 });
    expect(report.meetings).toEqual({ held: 1, nextStepsOpen: 1 });
  });
});

describe("office digest", () => {
  it("is due from its time for two hours, once, never on Friday", () => {
    // 2026-12-10 is a Thursday (4), 2026-12-11 a Friday (5).
    expect(digestDue(540, 540, 4, false)).toBe(true);
    expect(digestDue(539, 540, 4, false)).toBe(false);
    expect(digestDue(659, 540, 4, false)).toBe(true);
    expect(digestDue(660, 540, 4, false)).toBe(false);
    expect(digestDue(545, 540, 4, true)).toBe(false);
    expect(digestDue(545, 540, 5, false)).toBe(false);
  });

  it("lists meetings, due and overdue tasks with who is responsible", () => {
    const names: Record<string, string> = { a: "Rahim", c: "ABC Ltd" };
    const msg = officeDigest({
      today: TODAY,
      tasks: [
        task({ title: "Send quotation", assigneeId: "a", dueDay: TODAY, priority: "HIGH" }),
        task({ title: "Deliver challan", dueDay: "2026-12-09", state: "WAITING" }),
        task({ title: "Old", state: "DONE", dueDay: "2026-12-01" }),
        task({ title: "Later", dueDay: "2026-12-20" }),
      ],
      meetings: [
        { day: TODAY, time: "15:00", title: "Review", clientId: null },
        { day: TODAY, time: "11:00", title: "Site visit", clientId: "c" },
        { day: "2026-12-12", time: "10:00", title: "Tomorrow", clientId: null },
      ],
      memberName: (id) => names[id],
      clientName: (id) => names[id],
    });
    expect(msg?.title).toBe("🏢 Office today: 2 meetings · 1 due · 1 overdue");
    expect(msg?.body.split("\n")).toEqual([
      "📅 11:00 Site visit · ABC Ltd",
      "📅 15:00 Review",
      "Due today (1): Send quotation (Rahim)",
      "Overdue (1): Deliver challan",
      "Waiting on client: 1",
    ]);
    expect(msg?.url).toBe("/office");
  });

  it("names three tasks and counts the rest; says nothing on an empty day", () => {
    const due = ["A", "B", "C", "D", "E"].map((title) => task({ title, dueDay: TODAY }));
    const msg = officeDigest({
      today: TODAY,
      tasks: due,
      meetings: [],
      memberName: () => undefined,
      clientName: () => undefined,
    });
    expect(msg?.body).toBe("Due today (5): A, B, C, +2 more");
    expect(
      officeDigest({
        today: TODAY,
        tasks: [task({ dueDay: "2026-12-20" })],
        meetings: [],
        memberName: () => undefined,
        clientName: () => undefined,
      }),
    ).toBeNull();
  });
});
