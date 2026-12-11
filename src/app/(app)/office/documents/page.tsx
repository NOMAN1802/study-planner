import type { Metadata } from "next";
import Link from "next/link";
import { DocumentForm } from "@/components/office/forms";
import { Section } from "@/components/office/section";
import { DocumentList } from "@/components/office/views";
import { requireUser } from "@/lib/auth";
import { DOC_KINDS, DOC_KIND_LABEL, docOpen, type DocKind } from "@/lib/office";
import { getOfficeData, lookupsOf, suggestNumbers } from "@/lib/office-server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Documents" };

export default async function OfficeDocumentsPage({
  searchParams,
}: PageProps<"/office/documents">) {
  const sp = await searchParams;
  const kind = DOC_KINDS.find((k) => k === sp.kind) as DocKind | undefined;
  const show = sp.show === "all" ? "all" : "open";
  const user = await requireUser();
  const data = await getOfficeData(user);
  const lookups = lookupsOf(data);
  const docs = data.docs.filter(
    (d) => (!kind || d.kind === kind) && (show === "all" || docOpen(d, data.today)),
  );
  const href = (k?: DocKind, s = show) =>
    `/office/documents?${new URLSearchParams({ ...(k ? { kind: k } : {}), show: s })}`;
  const tab = (active: boolean) =>
    cn(
      "inline-flex h-8 items-center rounded-sm px-3 text-sm",
      active ? "bg-surface-3 font-medium text-fg" : "text-fg-muted hover:text-fg",
    );

  return (
    <div className="enter mx-auto flex w-full max-w-page flex-col gap-4">
      <Section id="add-document" title="Add a quotation, challan or invoice">
        <DocumentForm
          kind={kind}
          members={data.members}
          clients={data.clients}
          docs={data.docs}
          suggest={suggestNumbers(data)}
          today={data.today}
        />
      </Section>
      <nav aria-label="Document type" className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-sm border border-border bg-surface p-0.5">
          <Link
            href={href(undefined)}
            className={tab(!kind)}
            aria-current={!kind ? "page" : undefined}
          >
            All
          </Link>
          {DOC_KINDS.map((k) => (
            <Link
              key={k}
              href={href(k)}
              className={tab(kind === k)}
              aria-current={kind === k ? "page" : undefined}
            >
              {DOC_KIND_LABEL[k]}s
            </Link>
          ))}
        </div>
        <div className="inline-flex rounded-sm border border-border bg-surface p-0.5">
          <Link href={href(kind, "open")} className={tab(show === "open")}>
            Open
          </Link>
          <Link href={href(kind, "all")} className={tab(show === "all")}>
            All
          </Link>
        </div>
      </nav>
      <Section
        id="documents"
        title={`${show === "open" ? "Open " : ""}${kind ? `${DOC_KIND_LABEL[kind].toLowerCase()}s` : "documents"}`}
        aside={`${docs.length}`}
        index={1}
        flush
      >
        <DocumentList
          docs={docs}
          lookups={lookups}
          suggest={suggestNumbers(data)}
          empty={
            show === "open"
              ? "Nothing waiting on an answer, a delivery or a payment."
              : "Nothing here yet."
          }
        />
      </Section>
    </div>
  );
}
