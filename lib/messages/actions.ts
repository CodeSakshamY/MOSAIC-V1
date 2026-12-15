"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMember, memberGate } from "@/lib/auth/session";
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
  const { error } = await supabase.rpc("post_scoped_message", { kind: contextValue, target, body });
  if (error) return;
  revalidatePath(back);
  redirect(back);
}
