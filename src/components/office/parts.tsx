"use client";

import { useState, useTransition, type ReactNode } from "react";
import type { OfficeResult } from "@/actions/office";
import { Input } from "@/components/ui/input";
import { DOC_STATE_LABEL, TASK_STATE_LABEL, type DocState, type TaskState } from "@/lib/office";
import { cn } from "@/lib/utils";

export const iconButton =
  "inline-flex size-8 items-center justify-center rounded-sm text-fg-muted transition-colors duration-150 hover:bg-surface-2 hover:text-fg disabled:opacity-50";

export const str = (f: FormData, k: string) => String(f.get(k) ?? "");

/** Runs an office action, keeping its errors and whether it succeeded. */
export function useOfficeAction() {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<OfficeResult & { ok?: boolean }>({});
  function run(action: () => Promise<OfficeResult>, onOk?: (r: OfficeResult) => void) {
    start(async () => {
      const r = await action();
      const ok = !r.error && !r.fieldErrors;
      setResult({ ...r, ok });
      if (ok) onOk?.(r);
    });
  }
  return { pending, result, run, clear: () => setResult({}) };
}

export function FormError({
  result,
  okText,
}: {
  result: OfficeResult & { ok?: boolean };
  okText?: string;
}) {
  if (result.error)
    return (
      <p role="alert" className="text-sm text-danger">
        {result.error}
      </p>
    );
  if (result.ok && okText)
    return (
      <p role="status" className="text-sm text-fg-muted">
        {okText}
      </p>
    );
  return null;
}

/** Amount field with a ৳ prefix and a decimal keypad on phones. */
export function AmountInput({
  id,
  name,
  defaultValue,
  invalid,
}: {
  id: string;
  name: string;
  defaultValue?: string;
  invalid?: boolean;
}) {
  return (
    <div className="relative">
      <span
        className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-fg-muted"
        aria-hidden
      >
        ৳
      </span>
      <Input
        id={id}
        name={name}
        inputMode="decimal"
        autoComplete="off"
        placeholder="0.00"
        defaultValue={defaultValue}
        invalid={invalid}
        className="pl-7 font-mono tabular-nums"
      />
    </div>
  );
}

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex w-full rounded-sm border border-border bg-surface p-0.5 sm:w-auto"
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "inline-flex h-8 flex-1 items-center justify-center rounded-sm px-3 text-sm transition-colors duration-150 sm:flex-none",
            value === o.value ? "bg-surface-3 font-medium text-fg" : "text-fg-muted hover:text-fg",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const TONE = {
  bad: "border-danger/40 bg-danger/10 text-danger",
  good: "border-accent/40 bg-accent-soft text-fg",
  wait: "border-warning/40 bg-warning/10 text-fg",
  plain: "border-border bg-surface-2 text-fg-muted",
} as const;

export function Badge({
  tone = "plain",
  children,
}: {
  tone?: keyof typeof TONE;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-sm border px-1.5 py-0.5 text-xs whitespace-nowrap",
        TONE[tone],
      )}
    >
      {children}
    </span>
  );
}

export function TaskStateBadge({ state }: { state: TaskState }) {
  const tone = state === "DONE" ? "good" : state === "WAITING" ? "wait" : "plain";
  return <Badge tone={tone}>{TASK_STATE_LABEL[state]}</Badge>;
}

export function DocStateBadge({ state }: { state: DocState }) {
  const tone = ["OVERDUE", "EXPIRED", "REJECTED"].includes(state)
    ? "bad"
    : ["ACCEPTED", "DELIVERED", "PAID"].includes(state)
      ? "good"
      : ["SUBMITTED", "PENDING", "PARTLY_PAID", "UNPAID"].includes(state)
        ? "wait"
        : "plain";
  return <Badge tone={tone}>{DOC_STATE_LABEL[state]}</Badge>;
}
