import Link from "next/link";
import { Select } from "@/components/ui/select";
import { TASK_KINDS, TASK_KIND_LABEL } from "@/lib/office";
import type { Member, OfficeClient } from "@/lib/office-server";

export type TaskFilter = {
  member: string;
  client: string;
  kind: string;
  show: "open" | "waiting" | "done" | "all";
  due: "any" | "overdue" | "today" | "week";
  group: "none" | "member" | "client";
};

const pick = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  typeof v === "string" && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;

export function parseTaskFilter(params: Record<string, string | string[] | undefined>): TaskFilter {
  const one = (k: string) => (Array.isArray(params[k]) ? params[k]![0] : params[k]) ?? "";
  return {
    member: one("member"),
    client: one("client"),
    kind: (TASK_KINDS as readonly string[]).includes(one("kind")) ? one("kind") : "",
    show: pick(one("show"), ["open", "waiting", "done", "all"] as const, "open"),
    due: pick(one("due"), ["any", "overdue", "today", "week"] as const, "any"),
    group: pick(one("group"), ["none", "member", "client"] as const, "member"),
  };
}

/** Filters as a plain GET form, so they live in the URL and work without JavaScript. */
export function TaskFilters({
  filter,
  members,
  clients,
}: {
  filter: TaskFilter;
  members: readonly Member[];
  clients: readonly OfficeClient[];
}) {
  const field = "flex flex-col gap-1 text-xs text-fg-muted";
  return (
    <form method="get" className="flex flex-wrap items-end gap-3" aria-label="Filter office tasks">
      <label className={field}>
        Responsible
        <Select name="member" defaultValue={filter.member} className="w-40">
          <option value="">Everyone</option>
          <option value="none">Nobody yet</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </Select>
      </label>
      <label className={field}>
        Client
        <Select name="client" defaultValue={filter.client} className="w-40">
          <option value="">All clients</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </label>
      <label className={field}>
        Type
        <Select name="kind" defaultValue={filter.kind} className="w-40">
          <option value="">All types</option>
          {TASK_KINDS.map((k) => (
            <option key={k} value={k}>
              {TASK_KIND_LABEL[k]}
            </option>
          ))}
        </Select>
      </label>
      <label className={field}>
        Show
        <Select name="show" defaultValue={filter.show} className="w-36">
          <option value="open">Open</option>
          <option value="waiting">Waiting on client</option>
          <option value="done">Done</option>
          <option value="all">All</option>
        </Select>
      </label>
      <label className={field}>
        Due
        <Select name="due" defaultValue={filter.due} className="w-32">
          <option value="any">Any time</option>
          <option value="overdue">Overdue</option>
          <option value="today">Today</option>
          <option value="week">This week</option>
        </Select>
      </label>
      <label className={field}>
        Group by
        <Select name="group" defaultValue={filter.group} className="w-32">
          <option value="member">Person</option>
          <option value="client">Client</option>
          <option value="none">Nothing</option>
        </Select>
      </label>
      <button
        type="submit"
        className="inline-flex h-9 items-center rounded-sm border border-border px-3 text-sm hover:border-border-strong"
      >
        Apply
      </button>
      <Link
        href="/office/tasks"
        className="inline-flex h-9 items-center px-1 text-sm text-fg-muted hover:text-fg"
      >
        Clear
      </Link>
    </form>
  );
}
