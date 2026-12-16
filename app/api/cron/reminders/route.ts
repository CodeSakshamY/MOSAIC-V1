import { cronAuthorized } from "@/lib/cron/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  if (!cronAuthorized(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return new Response("Unauthorized", { status: 401 });
  }
  const { error } = await createAdminClient().rpc("record_due_reminders");
  if (error) return Response.json({ ok: false }, { status: 500 });
  return Response.json({ ok: true });
}
