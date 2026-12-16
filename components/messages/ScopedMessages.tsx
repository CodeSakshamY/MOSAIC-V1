import Link from "next/link";
import { getMember } from "@/lib/auth/session";
import { acceptMessageRequest, postScopedMessage } from "@/lib/messages/actions";
import { reportMessage } from "@/lib/safety/actions";
import { createClient } from "@/lib/supabase/server";

const contexts = ["project", "community", "team"] as const;
type ShownContext = (typeof contexts)[number];

export async function ScopedMessages({
  context,
  targetId,
  slug,
  canWrite,
  canModerate = false,
  limited = false,
}: {
  context: ShownContext;
  targetId: string;
  slug: string;
  canWrite: boolean;
  canModerate?: boolean;
  limited?: boolean;
}) {
  const supabase = await createClient();
  const member = await getMember();
  const { data } = await supabase
    .from("scoped_messages")
    .select("id, body, author_id, link, attachment_url, accepted_at")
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
      <p><Link href="/messages">Search messages</Link></p>
      {limited ? <p>That message was not sent.</p> : null}
      {(data ?? []).length === 0 ? <p>No messages yet.</p> : null}
      <ul className="repo-list" role="list">
        {(data ?? []).map((note) => (
          <li key={note.id}>
            <p>{note.body}</p>
            {note.accepted_at ? null : <p>Message request</p>}
            {note.link ? <p><a href={note.link}>{note.link}</a></p> : null}
            {note.attachment_url ? <img src={note.attachment_url} alt="" /> : null}
            <p className="repo-meta">{names.get(note.author_id) ?? "A builder"}</p>
            {canModerate && !note.accepted_at ? (
              <form action={acceptMessageRequest}>
                <input type="hidden" name="slug" value={slug} />
                <input type="hidden" name="messageId" value={note.id} />
                <button className="text-button" type="submit">Accept message</button>
              </form>
            ) : null}
            {signedIn && member && member.id !== note.author_id ? (
              <form action={reportMessage}>
                <input type="hidden" name="slug" value={slug} />
                <input type="hidden" name="context" value={context} />
                <input type="hidden" name="messageId" value={note.id} />
                <label htmlFor={`report-message-${note.id}`}>Reason</label>
                <select id={`report-message-${note.id}`} name="reason" className="field-select" defaultValue="spam">
                  <option value="spam">Spam</option>
                  <option value="harassment">Harassment</option>
                  <option value="other">Other</option>
                </select>
                <button className="text-button" type="submit">Report message</button>
              </form>
            ) : null}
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
          <label htmlFor={heading.linkField}>Link</label>
          <input id={heading.linkField} name="link" type="url" placeholder="https://" className="repo-search-input" />
          <label htmlFor={heading.fileField}>Photo</label>
          <input id={heading.fileField} name="file" type="file" accept="image/jpeg,image/png,image/webp" />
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
        linkField: "project-message-link",
        fileField: "project-message-file",
        label: "Project message",
        button: "Send project message",
      };
    case "community":
      return {
        id: "community-messages-heading",
        title: "Community messages",
        note: "Messages in this community. This is not a private inbox.",
        field: "community-message",
        linkField: "community-message-link",
        fileField: "community-message-file",
        label: "Community message",
        button: "Send community message",
      };
    case "team":
      return {
        id: "team-messages-heading",
        title: "Team messages",
        note: "Only the owner and active members can read this.",
        field: "team-message",
        linkField: "team-message-link",
        fileField: "team-message-file",
        label: "Team message",
        button: "Send team message",
      };
    default: {
      const unexpected: never = context;
      return unexpected;
    }
  }
}
