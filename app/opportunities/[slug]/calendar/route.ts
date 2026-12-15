import { createClient } from "@/lib/supabase/server";

function icsText(value: string) {
  return value.replaceAll("\\", "\\\\").replaceAll("\n", "\\n").replaceAll(",", "\\,").replaceAll(";", "\\;");
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const supabase = await createClient();
  const { data } = await supabase
    .from("opportunities")
    .select("id, title, official_url, start_date, deadline")
    .eq("slug", slug)
    .eq("is_published", true)
    .is("removed_at", null)
    .maybeSingle();
  const when = data?.start_date ?? data?.deadline;
  if (!data || !when) {
    return new Response("This listing has no date.", { status: 404 });
  }
  const day = when.slice(0, 10).replaceAll("-", "");
  const stamp = new Date().toISOString().replaceAll(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const body = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//MOSAIC//Events//EN",
    "BEGIN:VEVENT",
    `UID:${data.id}@mosaic`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${day}`,
    `SUMMARY:${icsText(data.title)}`,
    `URL:${data.official_url}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${slug}.ics"`,
    },
  });
}
