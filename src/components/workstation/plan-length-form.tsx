"use client";

import { X } from "lucide-react";
import { useActionState, useState } from "react";
import { formatDay } from "@/components/workstation/format";
import { updatePlanLength } from "@/actions/workstation";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

export function PlanLengthForm({
  startDay,
  learningDays,
  revisionDays,
  holidays,
  restDays,
}: {
  startDay: string;
  learningDays: number;
  revisionDays: number;
  holidays: string[];
  restDays: string[];
}) {
  const [state, action, pending] = useActionState(updatePlanLength, {});
  const errors = state.fieldErrors ?? {};
  return (
    <form
      action={action}
      noValidate
      aria-label="Plan settings"
      className="flex flex-wrap items-end gap-3"
    >
      <Field id="plan-startDay" label="First study day" error={errors.startDay}>
        <Input
          id="plan-startDay"
          name="startDay"
          type="date"
          defaultValue={startDay}
          invalid={Boolean(errors.startDay)}
          className="w-44"
        />
      </Field>
      <Field id="plan-learningDays" label="Learning days" error={errors.learningDays}>
        <Input
          id="plan-learningDays"
          name="learningDays"
          type="number"
          inputMode="numeric"
          min={7}
          defaultValue={learningDays}
          invalid={Boolean(errors.learningDays)}
          className="w-28"
        />
      </Field>
      <Field id="plan-revisionDays" label="Revision days" error={errors.revisionDays}>
        <Input
          id="plan-revisionDays"
          name="revisionDays"
          type="number"
          inputMode="numeric"
          min={0}
          defaultValue={revisionDays}
          invalid={Boolean(errors.revisionDays)}
          className="w-28"
        />
      </Field>
      <DayList
        id="plan-holiday"
        name="holidays"
        label="Holidays"
        noun="holiday"
        hint="Govt holidays are studied like a Friday: 2 lectures, then revision"
        initial={holidays}
        error={errors.holidays}
      />
      <DayList
        id="plan-rest-day"
        name="restDays"
        label="Rest days"
        noun="rest day"
        hint="No study at all: the plan moves on a day and uses a spare day"
        initial={restDays}
        error={errors.restDays}
      />
      <Button type="submit" variant="secondary" size="sm" loading={pending}>
        Save plan
      </Button>
      <p role="status" className="text-sm text-fg-muted">
        {state.error ?? (state.ok && !pending ? "Plan saved" : "")}
      </p>
    </form>
  );
}

/** A list of dates, sent as a comma-separated hidden field. */
function DayList({
  id,
  name,
  label,
  noun,
  hint,
  initial,
  error,
}: {
  id: string;
  name: string;
  label: string;
  noun: string;
  hint: string;
  initial: string[];
  error?: string;
}) {
  const [days, setDays] = useState(initial);
  const [draft, setDraft] = useState("");
  function add() {
    if (!draft) return;
    setDays((d) => [...new Set([...d, draft])].sort());
    setDraft("");
  }
  return (
    <div className="flex w-full flex-col gap-2">
      <Field id={id} label={label} error={error} hint={hint}>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            id={id}
            type="date"
            value={draft}
            onChange={(e) => setDraft(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add();
              }
            }}
            invalid={Boolean(error)}
            className="w-44"
          />
          <Button type="button" variant="secondary" size="sm" onClick={add}>
            Add {noun}
          </Button>
        </div>
      </Field>
      <input type="hidden" name={name} value={days.join(",")} />
      {days.length > 0 ? (
        <ul
          className="flex flex-wrap gap-2"
          aria-label={`${noun[0].toUpperCase()}${noun.slice(1)} list`}
        >
          {days.map((d) => (
            <li
              key={d}
              className="inline-flex items-center gap-1 rounded-sm border border-border bg-surface-2 py-0.5 pr-0.5 pl-2 text-xs"
            >
              <span className="font-mono tabular-nums">{formatDay(d)}</span>
              <button
                type="button"
                onClick={() => setDays((x) => x.filter((y) => y !== d))}
                className="inline-flex size-6 items-center justify-center rounded-sm text-fg-muted hover:bg-surface hover:text-fg"
                aria-label={`Remove ${noun} ${formatDay(d)}`}
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
