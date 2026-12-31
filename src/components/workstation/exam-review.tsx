import { AnswerList } from "@/components/workstation/answer-list";
import { Bar } from "@/components/workstation/ws-header";
import { formatScore, markExam } from "@/lib/workstation/exam";
import type { ExamSheet } from "@/lib/workstation/exam-server";

/** A submitted exam: the marks, then every question with the right answer shown. */
export function ExamReview({ sheet, title }: { sheet: ExamSheet; title: string }) {
  const answerOf = new Map(sheet.questions.map((q) => [q.id, q.answer ?? undefined]));
  const marking = markExam(sheet.records, (id) => answerOf.get(id));
  const pct =
    marking.total > 0 ? Math.round((Math.max(0, marking.score) / marking.total) * 100) : 0;

  return (
    <div className="flex flex-col gap-4">
      <section
        aria-labelledby="result-title"
        className="rounded-sm border border-border bg-surface p-4 sm:p-5"
      >
        <h2 id="result-title" className="font-display text-base font-medium tracking-tight">
          {title} · result
        </h2>
        <p className="mt-2 font-mono text-3xl tabular-nums" data-testid="exam-result-score">
          {formatScore(marking.score)}
          <span className="text-base text-fg-muted">/{marking.total}</span>
          <span className="ml-2 text-base text-fg-muted">{pct}%</span>
        </p>
        <div className="mt-2 max-w-sm">
          <Bar value={pct} max={100} />
        </div>
        <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
          <div className="flex gap-2">
            <dt className="text-fg-muted">Correct</dt>
            <dd className="font-mono tabular-nums" data-testid="exam-result-correct">
              {marking.correct}
            </dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-fg-muted">Wrong (−0.5 each)</dt>
            <dd className="font-mono tabular-nums">{marking.wrong}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-fg-muted">Unanswered</dt>
            <dd className="font-mono tabular-nums">{marking.unanswered}</dd>
          </div>
        </dl>
      </section>

      <AnswerList questions={sheet.questions} records={sheet.records} />
    </div>
  );
}
