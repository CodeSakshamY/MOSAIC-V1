import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CommunityDetailsForm } from "@/components/communities/CommunityDetailsForm";
import { SectionPage } from "@/components/shell/SectionPage";
import { getMember } from "@/lib/auth/session";
import { communityCategoryLabel } from "@/lib/communities/categories";
import { ScopedMessages } from "@/components/messages/ScopedMessages";
import { acceptCommunityRequest, addCommunityPost, addCommunityResource, commentOnCommunity, createCommunityEvent, inviteToCommunity, joinCommunity, linkCommunityEvent, linkCommunityProject, openCommunityPoll, pinCommunityPost, publishAnnouncement, requestToJoin, saveCommunityGuidelines, saveCommunityMembership, setCommunityModerator, toggleCommunityFollow, voteCommunityPoll } from "@/lib/communities/actions";
import { createClient } from "@/lib/supabase/server";

export const instant = false;

export const metadata: Metadata = {
  title: "Community",
};

export default async function CommunityPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ feed?: string }>;
}) {
  const { slug } = await params;
  const feedError = (await searchParams).feed;
  const member = await getMember();
  const supabase = await createClient();
  const { data } = await supabase
    .from("communities")
    .select("id, name, description, category, created_by, avatar_url, membership, tags, guidelines")
    .eq("slug", slug)
    .is("removed_at", null)
    .maybeSingle();
  if (!data) notFound();
  const { data: membership } = member
    ? await supabase
        .from("community_members")
        .select("role")
        .eq("community_id", data.id)
        .eq("profile_id", member.id)
        .maybeSingle()
    : { data: null };
  const { data: follow } = member
    ? await supabase
        .from("community_follows")
        .select("profile_id")
        .eq("community_id", data.id)
        .eq("profile_id", member.id)
        .maybeSingle()
    : { data: null };
  const owner = membership?.role === "owner";
  const { data: postLinks } = await supabase.from("community_posts").select("post_id, pinned").eq("community_id", data.id);
  const postIds = (postLinks ?? []).map((row) => row.post_id);
  const pinnedIds = new Set((postLinks ?? []).filter((row) => row.pinned).map((row) => row.post_id));
  const { data: feedPosts } = postIds.length
    ? await supabase.from("posts").select("id, title, content, type").in("id", postIds).is("removed_at", null)
    : { data: [] };
  const { data: discussion } = postIds.length
    ? await supabase.from("comments").select("id, post_id, content").in("post_id", postIds).is("removed_at", null)
    : { data: [] };
  const { data: projectLinks } = await supabase.from("community_projects").select("project_id").eq("community_id", data.id);
  const projectIds = (projectLinks ?? []).map((row) => row.project_id);
  const { data: linkedProjects } = projectIds.length
    ? await supabase.from("projects").select("id, name, slug").in("id", projectIds)
    : { data: [] };
  const { data: eventLinks } = await supabase.from("community_events").select("opportunity_id").eq("community_id", data.id);
  const eventIds = (eventLinks ?? []).map((row) => row.opportunity_id);
  const { data: linkedEvents } = eventIds.length
    ? await supabase.from("opportunities").select("id, title, slug").in("id", eventIds)
    : { data: [] };
  const { data: ownProjects } = owner && member
    ? await supabase.from("projects").select("id, name").eq("owner_id", member.id).eq("visibility", "public").is("removed_at", null)
    : { data: [] };
  const { data: ownEvents } = owner && member
    ? await supabase.from("opportunities").select("id, title").eq("created_by", member.id).in("category", ["workshop", "maker_event"]).eq("is_published", true).is("removed_at", null)
    : { data: [] };
  const posts = (feedPosts ?? []).slice().sort((left, right) => Number(pinnedIds.has(right.id)) - Number(pinnedIds.has(left.id)));
  const firstPost = posts[0];
  const { data: resources } = await supabase.from("community_resources").select("id, title, url").eq("community_id", data.id).order("created_at");
  const { data: memberRows } = await supabase.from("community_members").select("profile_id, role").eq("community_id", data.id);
  const memberIds = (memberRows ?? []).map((row) => row.profile_id);
  const { data: memberPeople } = memberIds.length
    ? await supabase.from("profile_directory").select("id, username, display_name").in("id", memberIds)
    : { data: [] };
  const memberNames = new Map((memberPeople ?? []).map((person) => [person.id, person.display_name || person.username || "A builder"]));
  const { data: requests } = owner
    ? await supabase.from("community_requests").select("profile_id").eq("community_id", data.id)
    : { data: [] };
  const requestIds = (requests ?? []).map((row) => row.profile_id);
  const { data: requestPeople } = requestIds.length
    ? await supabase.from("profile_directory").select("id, display_name, username").in("id", requestIds)
    : { data: [] };
  const { data: announcements } = await supabase.from("community_announcements").select("id, title, body").eq("community_id", data.id).order("created_at");
  const { data: polls } = await supabase.from("community_polls").select("id, question, option_a, option_b").eq("community_id", data.id).order("created_at");
  const pollIds = (polls ?? []).map((poll) => poll.id);
  const { data: votes } = pollIds.length
    ? await supabase.from("community_poll_votes").select("poll_id, choice").in("poll_id", pollIds)
    : { data: [] };

  return (
    <SectionPage editorial title={data.name} lede={communityCategoryLabel(data.category)}>
      {feedError ? <p className="form-error">The post was not published.</p> : null}
      <p>{data.description}</p>
      {data.guidelines ? (
        <section aria-labelledby="community-guidelines-heading">
          <h2 id="community-guidelines-heading">Guidelines</h2>
          <p>{data.guidelines}</p>
        </section>
      ) : null}
      <p>{data.membership === "restricted" ? "Joining needs approval." : data.membership === "private" ? "Private" : "Public"}</p>
      {data.tags.length > 0 ? (
        <ul className="skill-row" role="list">
          {data.tags.map((tag) => (
            <li key={tag}>{tag}</li>
          ))}
        </ul>
      ) : null}
      {data.avatar_url ? <img src={data.avatar_url} alt="" className="record-photo" /> : null}
      {membership?.role === "owner" ? <p>You are the owner.</p> : null}
      {membership?.role === "member" || membership?.role === "moderator" ? <p>You are a member.</p> : null}
      {member && !membership && data.membership === "public" ? (
        <form action={joinCommunity}>
          <input type="hidden" name="communityId" value={data.id} />
          <input type="hidden" name="slug" value={slug} />
          <button className="text-button" type="submit">Join</button>
        </form>
      ) : null}
      {member ? (
        <form action={toggleCommunityFollow}>
          <input type="hidden" name="communityId" value={data.id} />
          <input type="hidden" name="slug" value={slug} />
          <button className="text-button" type="submit" aria-pressed={Boolean(follow)}>{follow ? "Following" : "Follow"}</button>
        </form>
      ) : null}
      {member && !membership && data.membership === "restricted" ? (
        <form action={requestToJoin}>
          <input type="hidden" name="communityId" value={data.id} />
          <input type="hidden" name="slug" value={slug} />
          <button className="text-button" type="submit">Ask to join</button>
        </form>
      ) : null}
      {owner ? (
        <form className="form-stack" action={saveCommunityGuidelines}>
          <input type="hidden" name="communityId" value={data.id} />
          <input type="hidden" name="slug" value={slug} />
          <label htmlFor="community-guidelines">Guidelines</label>
          <textarea id="community-guidelines" name="guidelines" maxLength={2000} rows={3} defaultValue={data.guidelines ?? ""} className="repo-search-input" />
          <button className="text-button" type="submit">Save guidelines</button>
        </form>
      ) : null}
      {owner ? (
        <section aria-labelledby="community-requests-heading">
          <h2 id="community-requests-heading">Requests</h2>
          {(requests ?? []).length === 0 ? <p>No requests.</p> : null}
          <ul className="repo-list" role="list">
            {(requestPeople ?? []).map((person) => (
              <li key={person.id}>
                {person.display_name}
                <form action={acceptCommunityRequest}>
                  <input type="hidden" name="communityId" value={data.id} />
                  <input type="hidden" name="slug" value={slug} />
                  <input type="hidden" name="personId" value={person.id} />
                  <button className="text-button" type="submit">Accept</button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {membership?.role === "owner" ? (
        <CommunityDetailsForm communityId={data.id} slug={slug} name={data.name} description={data.description} tags={data.tags.join(", ")} />
      ) : null}
      {membership?.role === "owner" ? (
        <form className="form-stack" action={saveCommunityMembership}>
          <label htmlFor="community-membership">Membership</label>
          <input type="hidden" name="communityId" value={data.id} />
          <input type="hidden" name="slug" value={slug} />
          <select id="community-membership" name="membership" className="field-select" defaultValue={data.membership}>
            <option value="public">Public</option>
            <option value="private">Private</option>
            <option value="restricted">Restricted</option>
          </select>
          <button className="text-button" type="submit">
            Save membership
          </button>
        </form>
      ) : null}
      <section aria-labelledby="community-feed-heading">
        <h2 id="community-feed-heading">Feed</h2>
        {posts.filter((post) => post.type === "idea").length === 0 ? <p>No posts yet.</p> : null}
        <ul className="repo-list" role="list">
          {posts.filter((post) => post.type === "idea").map((post) => (
            <li key={post.id} className="repo-row">
              <strong>{post.title}</strong>
              {pinnedIds.has(post.id) ? <span>Pinned</span> : null}
              <p>{post.content}</p>
              {owner ? (
                <form action={pinCommunityPost}>
                  <input type="hidden" name="communityId" value={data.id} />
                  <input type="hidden" name="slug" value={slug} />
                  <input type="hidden" name="postId" value={post.id} />
                  <button className="text-button" type="submit">Pin</button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="community-questions-heading">
        <h2 id="community-questions-heading">Questions</h2>
        {posts.filter((post) => post.type === "help").length === 0 ? <p>No questions yet.</p> : null}
        <ul className="repo-list" role="list">
          {posts.filter((post) => post.type === "help").map((post) => (
            <li key={post.id} className="repo-row">
              <strong>{post.title}</strong>
              <p>{post.content}</p>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="community-discussion-heading">
        <h2 id="community-discussion-heading">Discussion</h2>
        {(discussion ?? []).length === 0 ? <p>No discussion yet.</p> : null}
        <ul className="repo-list" role="list">
          {(discussion ?? []).map((comment) => (
            <li key={comment.id}>{comment.content}</li>
          ))}
        </ul>
        {member && firstPost ? (
          <form className="form-stack" action={commentOnCommunity}>
            <input type="hidden" name="communityId" value={data.id} />
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="postId" value={firstPost.id} />
            <label htmlFor="community-comment">Comment</label>
            <textarea id="community-comment" name="content" required maxLength={2000} rows={2} className="repo-search-input" />
            <button className="text-button" type="submit">Add to discussion</button>
          </form>
        ) : null}
      </section>
      <ScopedMessages context="community" targetId={data.id} slug={slug} canWrite={Boolean(membership)} />
      <section aria-labelledby="community-announcements-heading">
        <h2 id="community-announcements-heading">Announcements</h2>
        {(announcements ?? []).length === 0 ? <p>No announcements yet.</p> : null}
        <ul className="repo-list" role="list">
          {(announcements ?? []).map((item) => (
            <li key={item.id}>
              <strong>{item.title}</strong>
              <p>{item.body}</p>
            </li>
          ))}
        </ul>
        {owner ? (
          <form className="form-stack" action={publishAnnouncement}>
            <input type="hidden" name="communityId" value={data.id} />
            <input type="hidden" name="slug" value={slug} />
            <label htmlFor="announcement-title">Announcement</label>
            <input id="announcement-title" name="title" required maxLength={120} className="repo-search-input" />
            <label htmlFor="announcement-body">Message</label>
            <textarea id="announcement-body" name="body" required maxLength={2000} rows={2} className="repo-search-input" />
            <button className="text-button" type="submit">Publish announcement</button>
          </form>
        ) : null}
      </section>
      <section aria-labelledby="community-polls-heading">
        <h2 id="community-polls-heading">Polls</h2>
        {(polls ?? []).length === 0 ? <p>No polls yet.</p> : null}
        <ul className="repo-list" role="list">
          {(polls ?? []).map((poll) => {
            const pollVotes = (votes ?? []).filter((vote) => vote.poll_id === poll.id);
            return (
              <li key={poll.id}>
                <strong>{poll.question}</strong>
                <p>{poll.option_a}: {pollVotes.filter((vote) => vote.choice === "a").length}</p>
                <p>{poll.option_b}: {pollVotes.filter((vote) => vote.choice === "b").length}</p>
                {membership ? (
                  <form action={voteCommunityPoll}>
                    <input type="hidden" name="communityId" value={data.id} />
                    <input type="hidden" name="slug" value={slug} />
                    <input type="hidden" name="pollId" value={poll.id} />
                    <button className="text-button" name="choice" value="a" type="submit">Vote {poll.option_a}</button>
                    <button className="text-button" name="choice" value="b" type="submit">Vote {poll.option_b}</button>
                  </form>
                ) : null}
              </li>
            );
          })}
        </ul>
        {owner ? (
          <form className="form-stack" action={openCommunityPoll}>
            <input type="hidden" name="communityId" value={data.id} />
            <input type="hidden" name="slug" value={slug} />
            <label htmlFor="poll-question">Poll</label>
            <input id="poll-question" name="question" required maxLength={160} className="repo-search-input" />
            <label htmlFor="poll-a">Option A</label>
            <input id="poll-a" name="optionA" required maxLength={80} className="repo-search-input" />
            <label htmlFor="poll-b">Option B</label>
            <input id="poll-b" name="optionB" required maxLength={80} className="repo-search-input" />
            <button className="text-button" type="submit">Open poll</button>
          </form>
        ) : null}
      </section>
      <section aria-labelledby="community-resources-heading">
        <h2 id="community-resources-heading">Resources</h2>
        {(resources ?? []).length === 0 ? <p>No resources yet.</p> : null}
        <ul className="repo-list" role="list">
          {(resources ?? []).map((resource) => (
            <li key={resource.id}>
              <a href={resource.url}>{resource.title}</a>
            </li>
          ))}
        </ul>
        {membership ? (
          <form className="form-stack" action={addCommunityResource}>
            <input type="hidden" name="communityId" value={data.id} />
            <input type="hidden" name="slug" value={slug} />
            <label htmlFor="resource-title">Resource</label>
            <input id="resource-title" name="title" required maxLength={80} className="repo-search-input" />
            <label htmlFor="resource-url">Link</label>
            <input id="resource-url" name="url" type="url" required placeholder="https://" className="repo-search-input" />
            <button className="text-button" type="submit">Add resource</button>
          </form>
        ) : null}
      </section>
      <section aria-labelledby="community-members-heading">
        <h2 id="community-members-heading">Members</h2>
        <ul className="repo-list" role="list">
          {(memberRows ?? []).map((row) => (
            <li key={row.profile_id}>
              {memberNames.get(row.profile_id) ?? "A builder"} · {row.role === "owner" ? "Owner" : row.role === "moderator" ? "Moderator" : "Member"}
            </li>
          ))}
        </ul>
        {owner ? (
          <>
            <form className="form-stack" action={setCommunityModerator}>
              <input type="hidden" name="communityId" value={data.id} />
              <input type="hidden" name="slug" value={slug} />
              <label htmlFor="moderator-username">Moderator username</label>
              <input id="moderator-username" name="username" required maxLength={30} className="repo-search-input" />
              <button className="text-button" type="submit">Make moderator</button>
            </form>
            <form className="form-stack" action={inviteToCommunity}>
              <input type="hidden" name="communityId" value={data.id} />
              <input type="hidden" name="slug" value={slug} />
              <label htmlFor="invite-username">Invite username</label>
              <input id="invite-username" name="username" required maxLength={30} className="repo-search-input" />
              <button className="text-button" type="submit">Invite</button>
            </form>
          </>
        ) : null}
      </section>
      <section aria-labelledby="community-projects-heading">
        <h2 id="community-projects-heading">Projects</h2>
        {(linkedProjects ?? []).length === 0 ? <p>No projects yet.</p> : null}
        <ul className="repo-list" role="list">
          {(linkedProjects ?? []).map((project) => (
            <li key={project.id}>
              <a href={`/forge/${project.slug}`}>{project.name}</a>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="community-events-heading">
        <h2 id="community-events-heading">Events</h2>
        {(linkedEvents ?? []).length === 0 ? <p>No events yet.</p> : null}
        <ul className="repo-list" role="list">
          {(linkedEvents ?? []).map((event) => (
            <li key={event.id}>
              <a href={`/opportunities/${event.slug}`}>{event.title}</a>
            </li>
          ))}
        </ul>
        {owner ? (
          <form className="form-stack" action={createCommunityEvent}>
            <input type="hidden" name="communityId" value={data.id} />
            <input type="hidden" name="slug" value={slug} />
            <label htmlFor="event-title">Event title</label>
            <input id="event-title" name="title" required minLength={3} maxLength={160} className="repo-search-input" />
            <label htmlFor="event-body">Event description</label>
            <textarea id="event-body" name="body" required maxLength={8000} rows={2} className="repo-search-input" />
            <label htmlFor="event-url">Registration link</label>
            <input id="event-url" name="url" type="url" required placeholder="https://" className="repo-search-input" />
            <label htmlFor="event-date">Date</label>
            <input id="event-date" name="start" type="date" required className="repo-search-input" />
            <label htmlFor="event-online"><input id="event-online" name="online" type="checkbox" value="1" /> Online</label>
            <button className="text-button" type="submit">Create event</button>
          </form>
        ) : null}
      </section>
      {membership ? (
        <form className="form-stack" action={addCommunityPost}>
          <input type="hidden" name="communityId" value={data.id} />
          <input type="hidden" name="slug" value={slug} />
          <label htmlFor="community-post-kind">Kind</label>
          <select id="community-post-kind" name="kind" className="field-select" defaultValue="idea">
            <option value="idea">Post</option>
            <option value="help">Question</option>
          </select>
          <label htmlFor="community-post-title">Title</label>
          <input id="community-post-title" name="title" required minLength={3} maxLength={160} className="repo-search-input" />
          <label htmlFor="community-post-body">Text</label>
          <textarea id="community-post-body" name="body" required maxLength={8000} rows={3} className="repo-search-input" />
          <button className="text-button" type="submit">Publish in the community</button>
        </form>
      ) : null}
      {owner ? (
        <>
          <form className="form-stack" action={linkCommunityProject}>
            <input type="hidden" name="communityId" value={data.id} />
            <input type="hidden" name="slug" value={slug} />
            <label htmlFor="community-project">Project</label>
            <select id="community-project" name="projectId" className="field-select">
              {(ownProjects ?? []).map((project) => (
                <option key={project.id} value={project.id}>{project.name}</option>
              ))}
            </select>
            <button className="text-button" type="submit">Link project</button>
          </form>
          <form className="form-stack" action={linkCommunityEvent}>
            <input type="hidden" name="communityId" value={data.id} />
            <input type="hidden" name="slug" value={slug} />
            <label htmlFor="community-event">Event</label>
            <select id="community-event" name="opportunityId" className="field-select">
              {(ownEvents ?? []).map((event) => (
                <option key={event.id} value={event.id}>{event.title}</option>
              ))}
            </select>
            <button className="text-button" type="submit">Link event</button>
          </form>
        </>
      ) : null}
    </SectionPage>
  );
}
