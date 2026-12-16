import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SectionPage } from "@/components/shell/SectionPage";
import { getMember } from "@/lib/auth/session";
import { opportunityCategoryLabel } from "@/lib/opportunities/categories";
import { eligibilityLine, isAgeGroup } from "@/lib/opportunities/eligibility";
import { addEventComment, setEventFollowup, setOpportunityProgress, toggleOpportunitySave, withdrawOpportunity } from "@/lib/opportunities/actions";
import { reportOpportunity } from "@/lib/safety/actions";
import { createClient } from "@/lib/supabase/server";

export const instant = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return { title: slug };
}

export default async function OpportunityDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ reported?: string }>;
}) {
  const { slug } = await params;
  const reported = (await searchParams).reported;
  const member = await getMember();
  const supabase = await createClient();
  const { data } = await supabase
    .from("opportunities")
    .select("id, title, organizer, official_url, deadline, start_date, description, category, eligibility, country, state, created_by, is_verified, summary, showcase_project_id, min_age, max_age")
    .eq("slug", slug)
    .eq("is_published", true)
    .is("removed_at", null)
    .maybeSingle();
  if (!data) notFound();
  const { data: viewer } = member
    ? await supabase.from("profile_directory").select("age_group").eq("id", member.id).maybeSingle()
    : { data: null };
  const band = viewer?.age_group;
  const ageLine = eligibilityLine(isAgeGroup(band) ? band : null, data.min_age, data.max_age);
  const signedIn = Boolean(member?.onboardingComplete && !member.suspended && !member.deletedAt);
  const event = data.category === "workshop" || data.category === "maker_event";
  const { data: saved } = member && signedIn
    ? await supabase.from("opportunity_saves").select("opportunity_id, progress").eq("opportunity_id", data.id).eq("profile_id", member.id).maybeSingle()
    : { data: null };
  const comments = event ? await eventComments(supabase, data.id) : [];
  const owner = Boolean(member && member.id === data.created_by);
  const { data: showcase } = data.showcase_project_id
    ? await supabase.from("projects").select("name, slug").eq("id", data.showcase_project_id).eq("visibility", "public").is("removed_at", null).maybeSingle()
    : { data: null };
  const { data: ownProjects } = member && member.id === data.created_by
    ? await supabase.from("projects").select("id, name").eq("owner_id", member.id).eq("visibility", "public").is("removed_at", null).order("name")
    : { data: [] };

  return (
    <SectionPage editorial title={data.title} lede={`${opportunityCategoryLabel(data.category)} · ${data.organizer}`}>
      <p>{data.description}</p>
      {data.eligibility ? <p>{data.eligibility}</p> : null}
      {data.country || data.state ? <p className="form-note">{[data.country, data.state].filter(Boolean).join(" · ")}</p> : null}
      <p>
        <a href={data.official_url}>Official application link</a>
      </p>
      <p className="form-note">{data.deadline ? `Deadline ${data.deadline.slice(0, 10)}` : "No deadline was provided."}</p>
      <p>{ageLine}</p>
      {data.start_date ? <p className="form-note">Date {data.start_date.slice(0, 10)}</p> : null}
      {data.start_date || data.deadline ? (
        <p>
          <a href={`/opportunities/${slug}/calendar`}>Add to calendar</a>
        </p>
      ) : null}
      {data.is_verified ? <p>Checked</p> : null}
      {member && member.id === data.created_by ? (
        <form action={withdrawOpportunity}>
          <input type="hidden" name="opportunityId" value={data.id} />
          <button className="text-button" type="submit">
            Withdraw listing
          </button>
        </form>
      ) : null}
      {signedIn ? (
        <form className="form-stack" action={setOpportunityProgress}>
          <h2 id="progress-heading">Your progress</h2>
          <label htmlFor="opportunity-progress">Where you are with this listing</label>
          <input type="hidden" name="opportunityId" value={data.id} />
          <input type="hidden" name="slug" value={slug} />
          <select id="opportunity-progress" name="progress" className="field-select" defaultValue={saved?.progress ?? "saved"}>
            <option value="saved">Saved</option>
            <option value="applied">Applied</option>
            <option value="shortlisted">Shortlisted</option>
            <option value="completed">Completed</option>
          </select>
          <button className="text-button" type="submit">
            Save progress
          </button>
        </form>
      ) : null}
      {signedIn ? (
        <form action={toggleOpportunitySave}>
          <input type="hidden" name="opportunityId" value={data.id} />
          <input type="hidden" name="slug" value={slug} />
          <button className="text-button" type="submit" aria-pressed={Boolean(saved)}>
            {saved ? "Saved" : "Save opportunity"}
          </button>
        </form>
      ) : null}
      {event ? (
        <section aria-labelledby="event-discussion-heading">
          <h2 id="event-discussion-heading">Discussion</h2>
          {comments.length === 0 ? <p>No comments yet.</p> : null}
          <ul className="repo-list" role="list">
            {comments.map((comment) => (
              <li key={comment.id} className="repo-row">
                <strong>{comment.author}</strong>
                <p>{comment.content}</p>
              </li>
            ))}
          </ul>
          {signedIn ? (
            <form className="form-stack" action={addEventComment}>
              <input type="hidden" name="opportunityId" value={data.id} />
              <input type="hidden" name="slug" value={slug} />
              <label htmlFor="event-comment">Comment</label>
              <textarea id="event-comment" name="content" required maxLength={2000} rows={3} className="repo-search-input" />
              <button className="text-button" type="submit">
                Post comment
              </button>
            </form>
          ) : null}
        </section>
      ) : null}
      {event && (data.summary || showcase) ? (
        <section aria-labelledby="event-followup-heading">
          <h2 id="event-followup-heading">After the event</h2>
          {data.summary ? <p>{data.summary}</p> : null}
          {showcase ? (
            <p>
              <a href={`/forge/${showcase.slug}`}>{showcase.name}</a>
            </p>
          ) : null}
        </section>
      ) : null}
      {event && owner && member ? (
        <form className="form-stack" action={setEventFollowup}>
          <h2 id="event-followup-form-heading">Write what happened</h2>
          <input type="hidden" name="opportunityId" value={data.id} />
          <input type="hidden" name="slug" value={slug} />
          <label htmlFor="event-summary">Summary</label>
          <textarea id="event-summary" name="summary" maxLength={2000} rows={3} defaultValue={data.summary ?? ""} className="repo-search-input" />
          <label htmlFor="event-showcase">Project</label>
          <select id="event-showcase" name="project" className="field-select" defaultValue={data.showcase_project_id ?? ""}>
            <option value="">No project</option>
            {(ownProjects ?? []).map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
          <button className="text-button" type="submit">
            Save follow-up
          </button>
        </form>
      ) : null}
      {member && member.id !== data.created_by && !member.deletedAt ? (
        <form className="form-stack" action={reportOpportunity}>
          <input type="hidden" name="opportunityId" value={data.id} />
          <input type="hidden" name="slug" value={slug} />
          <label htmlFor="opportunity-report">Report this listing</label>
          <select id="opportunity-report" name="reason" className="field-select" defaultValue="outdated">
            <option value="outdated">Outdated</option>
            <option value="misleading">Misleading</option>
          </select>
          <button className="text-button" type="submit">
            Send report
          </button>
          {reported === "1" ? <p>Report sent. It stays open until someone reviews it.</p> : null}
          {reported === "missing" ? <p className="form-error">The report was not sent.</p> : null}
        </form>
      ) : null}
    </SectionPage>
  );
}

async function eventComments(
  supabase: Awaited<ReturnType<typeof createClient>>,
  opportunityId: string,
) {
  const { data: post } = await supabase
    .from("posts")
    .select("id")
    .eq("opportunity_id", opportunityId)
    .is("removed_at", null)
    .maybeSingle();
  if (!post) return [];
  const { data: rows } = await supabase
    .from("comments")
    .select("id, content, author_id")
    .eq("post_id", post.id)
    .is("removed_at", null)
    .order("created_at", { ascending: true });
  const ids = [...new Set((rows ?? []).map((row) => row.author_id))];
  const { data: people } = ids.length
    ? await supabase.from("profiles").select("id, display_name, username").in("id", ids)
    : { data: [] };
  const names = new Map((people ?? []).map((person) => [person.id, person.display_name || person.username]));
  return (rows ?? []).map((row) => ({
    id: row.id,
    content: row.content,
    author: names.get(row.author_id) ?? "A builder",
  }));
}
