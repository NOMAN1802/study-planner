import type { Metadata } from "next";
import { TaskForm } from "@/components/office/forms";
import { Section } from "@/components/office/section";
import { TaskFilters, parseTaskFilter } from "@/components/office/task-filters";
import { TaskList } from "@/components/office/views";
import { requireUser } from "@/lib/auth";
import { dueBucket, sortTasks, type OfficeTask } from "@/lib/office";
import { getOfficeData, lookupsOf } from "@/lib/office-server";

export const metadata: Metadata = { title: "Office tasks" };

export default async function OfficeTasksPage({ searchParams }: PageProps<"/office/tasks">) {
  const filter = parseTaskFilter(await searchParams);
  const user = await requireUser();
  const data = await getOfficeData(user);
  const lookups = lookupsOf(data);
  const tasks = sortTasks(
    data.tasks.filter((t) => {
      if (filter.member === "none" ? t.assigneeId : filter.member && t.assigneeId !== filter.member)
        return false;
      if (filter.client && t.clientId !== filter.client) return false;
      if (filter.kind && t.kind !== filter.kind) return false;
      if (filter.show === "open" && t.state === "DONE") return false;
      if (filter.show === "waiting" && t.state !== "WAITING") return false;
      if (filter.show === "done" && t.state !== "DONE") return false;
      if (filter.due !== "any") {
        const b = dueBucket(
          { dueDay: t.dueDay, done: t.state === "DONE" },
          data.today,
          data.weekEnd,
        );
        if (filter.due === "week" ? !["overdue", "today", "week"].includes(b) : b !== filter.due)
          return false;
      }
      return true;
    }),
  );

  const groups: { key: string; title: string; tasks: OfficeTask[] }[] = [];
  if (filter.group === "none") groups.push({ key: "all", title: "Tasks", tasks });
  else {
    const people = filter.group === "member" ? data.members : data.clients;
    const keyOf = (t: OfficeTask) => (filter.group === "member" ? t.assigneeId : t.clientId) ?? "";
    for (const p of people) {
      const mine = tasks.filter((t) => keyOf(t) === p.id);
      if (mine.length) groups.push({ key: p.id, title: p.name, tasks: mine });
    }
    const rest = tasks.filter((t) => !keyOf(t));
    if (rest.length)
      groups.push({
        key: "none",
        title: filter.group === "member" ? "Nobody yet" : "No client",
        tasks: rest,
      });
  }

  return (
    <div className="enter mx-auto flex w-full max-w-page flex-col gap-4">
      <Section id="add-office-task" title="Add a task">
        <TaskForm
          members={data.members}
          clients={data.clients}
          defaults={{
            assigneeId: filter.member && filter.member !== "none" ? filter.member : undefined,
            clientId: filter.client || undefined,
          }}
        />
      </Section>
      <TaskFilters filter={filter} members={data.members} clients={data.clients} />
      {groups.length === 0 ? (
        <p className="rounded-sm border border-dashed border-border-strong bg-surface p-4 text-sm text-fg-muted">
          {data.tasks.length ? "No tasks match these filters." : "No office tasks yet."}
        </p>
      ) : (
        groups.map((g, i) => (
          <Section
            key={g.key}
            id={`group-${g.key}`}
            title={g.title}
            aside={`${g.tasks.length} task${g.tasks.length === 1 ? "" : "s"}`}
            index={i}
            flush
          >
            <TaskList
              tasks={g.tasks}
              lookups={lookups}
              hideMember={filter.group === "member" && g.key !== "none"}
              hideClient={filter.group === "client" && g.key !== "none"}
            />
          </Section>
        ))
      )}
    </div>
  );
}
