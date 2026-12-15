import { getMember } from "@/lib/auth/session";
import { postScopedMessage } from "@/lib/messages/actions";
import { createClient } from "@/lib/supabase/server";

const contexts = ["project", "community", "team"] as const;
type ShownContext = (typeof contexts)[number];

export async function ScopedMessages({
  context,
  targetId,
  slug,
  canWrite,
}: {
  context: ShownContext;
  targetId: string;
  slug: string;
  canWrite: boolean;
}) {
  const supabase = await createClient();
  const member = await getMember();
  const { data } = await supabase
    .from("scoped_messages")
    .select("id, body, author_id")
    .eq("context", context)
    .eq("target_id", targetId)
    .order("created_at");
  const ids = [...new Set((data ?? []).map((note) => note.author_id))];
  const { data: people } = ids.length
    ? await supabase.from("profile_directory").select("id, display_name, username").in("id", ids)
    : { data: [] };
  const names = new Map((people ?? []).map((person) => [person.id, person.display_name || person.username || "A builder"]));
  const signedIn = Boolean(member?.onboardingComplete && !member.suspended && !member.deletedAt);
  const heading = headingFor(context);
  return (
    <section className="profile-section" aria-labelledby={heading.id}>
      <h2 id={heading.id}>{heading.title}</h2>
      <p className="form-note">{heading.note}</p>
      {(data ?? []).length === 0 ? <p>No messages yet.</p> : null}
      <ul className="repo-list" role="list">
        {(data ?? []).map((note) => (
          <li key={note.id}>
            <p>{note.body}</p>
            <p className="repo-meta">{names.get(note.author_id) ?? "A builder"}</p>
          </li>
        ))}
      </ul>
      {signedIn && canWrite ? (
        <form className="form-stack" action={postScopedMessage}>
          <input type="hidden" name="context" value={context} />
          <input type="hidden" name="targetId" value={targetId} />
          <input type="hidden" name="slug" value={slug} />
          <label htmlFor={heading.field}>{heading.label}</label>
          <textarea id={heading.field} name="body" required maxLength={2000} rows={2} className="repo-search-input" />
          <button className="text-button" type="submit">{heading.button}</button>
        </form>
      ) : null}
    </section>
  );
}

function headingFor(context: ShownContext) {
  switch (context) {
    case "project":
      return {
        id: "project-messages-heading",
        title: "Project messages",
        note: "Messages on this project. This is not a private inbox.",
        field: "project-message",
        label: "Project message",
        button: "Send project message",
      };
    case "community":
      return {
        id: "community-messages-heading",
        title: "Community messages",
        note: "Messages in this community. This is not a private inbox.",
        field: "community-message",
        label: "Community message",
        button: "Send community message",
      };
    case "team":
      return {
        id: "team-messages-heading",
        title: "Team messages",
        note: "Only the owner and active members can read this.",
        field: "team-message",
        label: "Team message",
        button: "Send team message",
      };
    default: {
      const unexpected: never = context;
      return unexpected;
    }
  }
}
