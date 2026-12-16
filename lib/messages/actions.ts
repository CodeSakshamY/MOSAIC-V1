"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMember, memberGate } from "@/lib/auth/session";
import { parseWebsite } from "@/lib/auth/validation";
import { photoLimits, storeUserFile } from "@/lib/media/store";
import { isProjectSlug } from "@/lib/projects/slug";
import { createClient } from "@/lib/supabase/server";

const messageContexts = ["contribution", "project", "community", "team"] as const;
type MessageContext = (typeof messageContexts)[number];

function isMessageContext(value: string): value is MessageContext {
  return (messageContexts as readonly string[]).includes(value);
}

export async function postScopedMessage(formData: FormData) {
  const contextValue = String(formData.get("context") ?? "");
  const target = String(formData.get("targetId") ?? "");
  const slug = String(formData.get("slug") ?? "");
  const body = String(formData.get("body") ?? "").trim();
  if (!isMessageContext(contextValue) || !/^[0-9a-f-]{36}$/i.test(target) || !isProjectSlug(slug) || body.length < 1) return;
  const back = contextValue === "community" ? `/communities/${slug}` : `/forge/${slug}`;
  const member = await getMember();
  if (!member) redirect(`/profile?next=${encodeURIComponent(back)}`);
  const gate = memberGate(member);
  if (gate) redirect(gate);
  const supabase = await createClient();
  const parsed = parseWebsite(String(formData.get("link") ?? ""));
  if (!parsed.ok) return;
  const stored = await storeUserFile(supabase, member.id, formData.get("file"), {
    bucket: "post-media",
    maxBytes: photoLimits.post.maxBytes,
    maxEdge: photoLimits.post.maxEdge,
  });
  if (!stored.ok) return;
  const { error } = await supabase.rpc("post_scoped_message", {
    kind: contextValue,
    target,
    body,
    link: parsed.website ?? "",
    attachment: stored.url ?? "",
  });
  if (error) {
    if (error.message.includes("Slow down") || error.message.includes("Already sent") || error.message.includes("Not allowed")) {
      redirect(`${back}?message=limited`);
    }
    return;
  }
  revalidatePath(back);
  redirect(back);
}

export async function acceptMessageRequest(formData: FormData) {
  const slug = String(formData.get("slug") ?? "");
  const message = String(formData.get("messageId") ?? "");
  if (!isProjectSlug(slug) || !/^[0-9a-f-]{36}$/i.test(message)) return;
  const back = `/forge/${slug}`;
  const member = await getMember();
  if (!member) redirect(`/profile?next=${encodeURIComponent(back)}`);
  const gate = memberGate(member);
  if (gate) redirect(gate);
  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_message_request", { message });
  if (error) return;
  revalidatePath(back);
  redirect(back);
}

export async function saveMessagePrivacy(formData: FormData) {
  const slug = String(formData.get("slug") ?? "");
  const project = String(formData.get("projectId") ?? "");
  const choice = String(formData.get("privacy") ?? "");
  if (!isProjectSlug(slug) || !/^[0-9a-f-]{36}$/i.test(project)) return;
  if (choice !== "everyone" && choice !== "members" && choice !== "owner") return;
  const back = `/forge/${slug}`;
  const member = await getMember();
  if (!member) redirect(`/profile?next=${encodeURIComponent(back)}`);
  const gate = memberGate(member);
  if (gate) redirect(gate);
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_message_privacy", { project, choice });
  if (error) return;
  revalidatePath(back);
  redirect(back);
}
