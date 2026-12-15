import type { Metadata } from "next";
import Link from "next/link";
import { SectionPage } from "@/components/shell/SectionPage";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Messages",
};

export const instant = false;

export default async function MessagesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const params = await searchParams;
  const term = (params.q ?? "").trim().replace(/[%_\\]/g, "").replace(/\s+/g, " ").slice(0, 80);
  const supabase = await createClient();
  const { data } = term
    ? await supabase
        .from("scoped_messages")
        .select("id, context, target_id, body, link")
        .ilike("body", `%${term}%`)
        .order("created_at", { ascending: false })
        .limit(20)
    : { data: [] };
  const rows = data ?? [];
  const projectIds = rows.filter((row) => row.context === "project" || row.context === "team").map((row) => row.target_id);
  const communityIds = rows.filter((row) => row.context === "community").map((row) => row.target_id);
  const requestIds = rows.filter((row) => row.context === "contribution").map((row) => row.target_id);
  const [{ data: projects }, { data: communities }, { data: requests }] = await Promise.all([
    projectIds.length ? supabase.from("projects").select("id, slug").in("id", projectIds) : Promise.resolve({ data: [] }),
    communityIds.length ? supabase.from("communities").select("id, slug").in("id", communityIds) : Promise.resolve({ data: [] }),
    requestIds.length ? supabase.from("contribution_requests").select("id, project_id").in("id", requestIds) : Promise.resolve({ data: [] }),
  ]);
  const requestProjectIds = (requests ?? []).map((request) => request.project_id);
  const { data: requestProjects } = requestProjectIds.length
    ? await supabase.from("projects").select("id, slug").in("id", requestProjectIds)
    : { data: [] };
  const projectSlug = new Map((projects ?? []).map((project) => [project.id, project.slug]));
  const communitySlug = new Map((communities ?? []).map((community) => [community.id, community.slug]));
  const requestSlug = new Map(
    (requests ?? []).map((request) => [request.id, (requestProjects ?? []).find((project) => project.id === request.project_id)?.slug ?? null]),
  );
  return (
    <SectionPage title="Messages" lede="Search messages you can already read. There is no private inbox.">
      <form className="form-stack" action="/messages">
        <label htmlFor="message-search">Search</label>
        <input id="message-search" name="q" defaultValue={term} maxLength={80} className="repo-search-input" />
        <button className="text-button" type="submit">Search messages</button>
      </form>
      {term && rows.length === 0 ? <p>No messages match that search.</p> : null}
      <ul className="repo-list" role="list">
        {rows.map((row) => {
          const href = placeFor(row.context, row.target_id, projectSlug, communitySlug, requestSlug);
          return (
            <li key={row.id}>
              <p>{row.body}</p>
              {row.link ? <p><a href={row.link}>{row.link}</a></p> : null}
              {href ? <p><Link href={href}>Open the conversation</Link></p> : null}
            </li>
          );
        })}
      </ul>
    </SectionPage>
  );
}

function placeFor(
  context: string,
  target: string,
  projects: Map<string, string>,
  communities: Map<string, string>,
  requests: Map<string, string | null>,
) {
  switch (context) {
    case "project":
    case "team": {
      const slug = projects.get(target);
      return slug ? `/forge/${slug}` : null;
    }
    case "community": {
      const slug = communities.get(target);
      return slug ? `/communities/${slug}` : null;
    }
    case "contribution": {
      const slug = requests.get(target);
      return slug ? `/forge/${slug}` : null;
    }
    default:
      return null;
  }
}
