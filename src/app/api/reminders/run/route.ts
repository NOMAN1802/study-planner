import { timingSafeEqual } from "node:crypto";
import { runReminders } from "@/lib/workstation/reminder-server";

export const dynamic = "force-dynamic";

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization") ?? "";
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const got = Buffer.from(header);
  return got.length === expected.length && timingSafeEqual(got, expected);
}

/** Called by the scheduler (Supabase pg_cron) every few minutes. */
async function handle(request: Request) {
  if (!authorized(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const result = await runReminders();
  return Response.json({ ok: true, users: result.users, sent: result.sent.length });
}

export const GET = handle;
export const POST = handle;
