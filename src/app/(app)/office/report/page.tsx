import type { Metadata } from "next";
import Link from "next/link";
import { RangeFilter } from "@/components/daily-habits/range-filter";
import { Stat } from "@/components/money/views";
import { Section } from "@/components/office/section";
import { requireUser } from "@/lib/auth";
import { resolveRange } from "@/lib/daily-habits";
import { formatMoney } from "@/lib/money";
import { officeReport } from "@/lib/office";
import { getOfficeData } from "@/lib/office-server";

export const metadata: Metadata = { title: "Office report" };

const pct = (n: number | null) => (n === null ? "–" : `${Math.round(n * 100)}%`);

export default async function OfficeReportPage({ searchParams }: PageProps<"/office/report">) {
  const user = await requireUser();
  const data = await getOfficeData(user);
  const range = resolveRange(await searchParams, data.today, user.weekStartsOn, "month");
  const report = officeReport({
    from: range.from,
    to: range.to,
    today: data.today,
    memberIds: data.members.map((m) => m.id),
    tasks: data.tasks,
    docs: data.docs,
    meetings: data.meetings,
  });
  const q = report.quotations;
  const inv = report.invoices;
  const name = new Map(data.members.map((m) => [m.id, m]));
  const rows = report.members.filter((r) => name.get(r.memberId)?.active || r.done || r.open);

  return (
    <div className="enter mx-auto flex w-full max-w-page flex-col gap-4">
      <RangeFilter basePath="/office/report" range={range} today={data.today} />
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat id="rep-done" label="Tasks done" value={String(report.tasksDone)} tone="good" />
        <Stat
          id="rep-overdue"
          label="Overdue now"
          value={String(report.tasksOverdue)}
          tone={report.tasksOverdue ? "bad" : undefined}
        />
        <Stat id="rep-meetings" label="Meetings held" value={String(report.meetings.held)} />
        <Stat
          id="rep-steps"
          label="Next steps open"
          value={String(report.meetings.nextStepsOpen)}
        />
        <Stat
          id="rep-quotes"
          label="Quotations submitted"
          value={String(q.submitted)}
          hint={formatMoney(q.submittedAmount)}
        />
        <Stat
          id="rep-won"
          label="Accepted"
          value={`${q.accepted} · ${pct(q.winRate)} won`}
          hint={`${formatMoney(q.acceptedAmount)} · ${q.rejected} rejected`}
          tone="good"
        />
        <Stat
          id="rep-invoiced"
          label="Invoiced"
          value={formatMoney(inv.invoiced)}
          hint={`${inv.issued} invoice${inv.issued === 1 ? "" : "s"} · ${formatMoney(inv.received)} received`}
        />
        <Stat
          id="rep-outstanding"
          label="To collect now"
          value={formatMoney(inv.outstanding)}
          tone={inv.outstanding ? "bad" : undefined}
        />
        <Stat
          id="rep-challans"
          label="Challans"
          value={`${report.challans.made} made`}
          hint={`${report.challans.delivered} delivered`}
        />
      </dl>
      <Section
        id="rep-team"
        title="Team"
        aside="Done in the range; open and overdue as of today"
        index={1}
        flush
      >
        {rows.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-fg-muted">
                <tr className="border-b border-border">
                  <th className="px-4 py-2 font-medium">Member</th>
                  <th className="px-4 py-2 text-right font-medium">Done</th>
                  <th className="px-4 py-2 text-right font-medium">On time</th>
                  <th className="px-4 py-2 text-right font-medium">Open</th>
                  <th className="px-4 py-2 text-right font-medium">Overdue</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.memberId} className="border-b border-border last:border-0">
                    <td className="px-4 py-2">
                      <Link href={`/office/team/${r.memberId}`} className="hover:underline">
                        {name.get(r.memberId)?.name}
                      </Link>
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums">{r.done}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{pct(r.onTimeRate)}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{r.open}</td>
                    <td
                      className={`px-4 py-2 text-right tabular-nums ${r.overdue ? "text-danger" : ""}`}
                    >
                      {r.overdue}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-4 py-6 text-sm text-fg-muted">No team members yet.</p>
        )}
      </Section>
    </div>
  );
}
