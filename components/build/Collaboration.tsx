import Link from "next/link";
import { postScopedMessage } from "@/lib/messages/actions";
import { requestContribution, reviewContribution, withdrawContribution } from "@/lib/projects/actions";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function Collaboration({
  projectId,
  slug,
  isOwner,
  canRequest,
  requests,
  messages,
}: {
  projectId: string;
  slug: string;
  isOwner: boolean;
  canRequest: boolean;
  requests: {
    id: string;
    name: string;
    username: string | null;
    message: string;
    proposed: string;
    status: string;
    mine: boolean;
    project: { name: string; slug: string } | null;
  }[];
  messages: { id: string; targetId: string; author: string; body: string }[];
}) {
  const pendingMine = requests.find((request) => request.mine && request.status === "pending");
  const pending = requests.filter((request) => request.status === "pending" && !request.mine);
  const decided = requests.filter((request) => request.status === "accepted" || request.status === "rejected");
  const own = requests.filter((request) => request.mine);
  if (!isOwner && !canRequest && own.length === 0) return null;
  return (
    <section className="project-requests" aria-labelledby="project-requests-heading">
      <h2 id="project-requests-heading">Collaboration</h2>
      {isOwner && pending.length === 0 ? <p className="form-note">No requests yet.</p> : null}
      {pending.map((request) => (
        <article key={request.id}>
          <p>
            <strong>Application</strong> from{" "}
            {request.username ? <Link href={`/people/${request.username}`}>{request.name}</Link> : request.name}
          </p>
          {request.project ? (
            <p>
              Project: <Link href={`/forge/${request.project.slug}`}>{request.project.name}</Link>
            </p>
          ) : null}
          <p>{request.message}</p>
          <p className="repo-meta">{request.proposed}</p>
          <ul className="repo-list" role="list">
            {messages.filter((note) => note.targetId === request.id).map((note) => (
              <li key={note.id}>
                <p>{note.body}</p>
                <p className="repo-meta">{note.author}</p>
              </li>
            ))}
          </ul>
          <form className="form-stack" action={postScopedMessage}>
            <input type="hidden" name="context" value="contribution" />
            <input type="hidden" name="targetId" value={request.id} />
            <input type="hidden" name="slug" value={slug} />
            <label htmlFor={`request-reply-${request.id}`}>Reply</label>
            <textarea id={`request-reply-${request.id}`} name="body" required maxLength={2000} rows={2} className="repo-search-input" />
            <button className="text-button" type="submit">Send reply</button>
          </form>
          <form action={reviewContribution}>
            <input type="hidden" name="projectId" value={projectId} />
            <input type="hidden" name="requestId" value={request.id} />
            <input type="hidden" name="decision" value="accepted" />
            <button className="text-button" type="submit">
              Accept {request.name}
            </button>
          </form>
          <form action={reviewContribution}>
            <input type="hidden" name="projectId" value={projectId} />
            <input type="hidden" name="requestId" value={request.id} />
            <input type="hidden" name="decision" value="rejected" />
            <button className="text-button" type="submit">
              Decline {request.name}
            </button>
          </form>
        </article>
      ))}
      {decided.map((request) => (
        <p key={request.id}>
          {request.name}: {request.status === "accepted" ? "Accepted" : "Declined"}
        </p>
      ))}
      {pendingMine ? (
        <>
          <form action={withdrawContribution}>
            <input type="hidden" name="projectId" value={projectId} />
            <input type="hidden" name="requestId" value={pendingMine.id} />
            <p>Request sent. Status: pending. {pendingMine.message}</p>
            <button className="text-button" type="submit">
              Withdraw request
            </button>
          </form>
          <ul className="repo-list" role="list">
            {messages.filter((note) => note.targetId === pendingMine.id).map((note) => (
              <li key={note.id}>
                <p>{note.body}</p>
                <p className="repo-meta">{note.author}</p>
              </li>
            ))}
          </ul>
          <form className="form-stack" action={postScopedMessage}>
            <input type="hidden" name="context" value="contribution" />
            <input type="hidden" name="targetId" value={pendingMine.id} />
            <input type="hidden" name="slug" value={slug} />
            <label htmlFor={`request-reply-${pendingMine.id}`}>Reply</label>
            <textarea id={`request-reply-${pendingMine.id}`} name="body" required maxLength={2000} rows={2} className="repo-search-input" />
            <button className="text-button" type="submit">Send reply</button>
          </form>
        </>
      ) : null}
      {canRequest && !pendingMine ? (
        <form className="form-stack" action={requestContribution}>
          <input type="hidden" name="projectId" value={projectId} />
          <div className="field">
            <Label htmlFor="contribution-message">Message</Label>
            <Textarea id="contribution-message" name="message" required maxLength={1000} rows={3} />
          </div>
          <div className="field">
            <Label htmlFor="contribution-proposal">What you would do</Label>
            <Textarea id="contribution-proposal" name="proposal" required maxLength={1000} rows={3} />
          </div>
          <button className="text-button" type="submit">
            Send request
          </button>
        </form>
      ) : null}
    </section>
  );
}
