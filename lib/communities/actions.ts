"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMember, memberGate } from "@/lib/auth/session";
import { parseWebsite } from "@/lib/auth/validation";
import { isCommunityCategory } from "@/lib/communities/categories";
import { photoLimits, storeUserFile } from "@/lib/media/store";
import { isProjectSlug, projectSlug } from "@/lib/projects/slug";
import { createClient } from "@/lib/supabase/server";

function parseTags(value: string) {
  const tags = [...new Set(value.split(",").map((tag) => tag.trim().toLowerCase()).filter((tag) => tag.length > 0))];
  if (tags.length > 8) return { ok: false as const, error: "Use at most 8 tags." };
  if (tags.some((tag) => !/^[a-z0-9]+$/.test(tag) || tag.length > 24)) {
    return { ok: false as const, error: "Use short single-word tags, separated by commas." };
  }
  return { ok: true as const, tags };
}

export async function createCommunity(_state: { error?: string } | null, formData: FormData) {
  const member = await getMember();
  if (!member) redirect("/profile?next=/communities");
  const gate = memberGate(member);
  if (gate) redirect(gate);
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  const description = String(formData.get("description") ?? "").trim().slice(0, 2000);
  const category = String(formData.get("category") ?? "");
  const parsedTags = parseTags(String(formData.get("tags") ?? ""));
  if (!parsedTags.ok) return { error: parsedTags.error };
  if (name.length < 3) return { error: "Add a name of at least 3 characters." };
  if (!description) return { error: "Describe the community." };
  if (!isCommunityCategory(category)) return { error: "Choose a category." };
  const slug = projectSlug(name);
  if (!isProjectSlug(slug)) return { error: "Use a name that can become a link." };
  const supabase = await createClient();
  const { error } = await supabase.from("communities").insert({
    name,
    slug,
    description,
    category,
    tags: parsedTags.tags,
    created_by: member.id,
    visibility: "public",
    is_demo: false,
  });
  if (error) return { error: "That community was not created." };
  revalidatePath("/communities");
  redirect(`/communities/${slug}`);
}

export async function updateCommunity(_state: { error?: string } | null, formData: FormData) {
  const member = await getMember();
  if (!member) redirect("/profile?next=/communities");
  const gate = memberGate(member);
  if (gate) redirect(gate);
  const communityId = String(formData.get("communityId") ?? "");
  const slug = String(formData.get("slug") ?? "");
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  const description = String(formData.get("description") ?? "").trim().slice(0, 2000);
  const parsedTags = parseTags(String(formData.get("tags") ?? ""));
  if (!parsedTags.ok) return { error: parsedTags.error };
  if (!/^[0-9a-f-]{36}$/i.test(communityId) || !isProjectSlug(slug)) return { error: "That community was not found." };
  if (name.length < 3) return { error: "Add a name of at least 3 characters." };
  if (!description) return { error: "Describe the community." };
  const supabase = await createClient();
  const { data: membership } = await supabase
    .from("community_members")
    .select("role")
    .eq("community_id", communityId)
    .eq("profile_id", member.id)
    .eq("role", "owner")
    .maybeSingle();
  if (!membership) return { error: "Only the owner can change this community." };
  const cover = await storeUserFile(supabase, member.id, formData.get("cover"), {
    bucket: "community-images",
    maxBytes: photoLimits.cover.maxBytes,
    maxEdge: photoLimits.cover.maxEdge,
  });
  if (!cover.ok) return { error: cover.error };
  const { error } = await supabase
    .from("communities")
    .update({
      name,
      description,
      tags: parsedTags.tags,
      ...(cover.url ? { avatar_url: cover.url } : {}),
    })
    .eq("id", communityId);
  if (error) return { error: "The community was not saved." };
  revalidatePath(`/communities/${slug}`);
  redirect(`/communities/${slug}`);
}

export async function saveCommunityMembership(formData: FormData) {
  const member = await getMember();
  if (!member) redirect("/profile?next=/communities");
  const gate = memberGate(member);
  if (gate) redirect(gate);
  const communityId = String(formData.get("communityId") ?? "");
  const slug = String(formData.get("slug") ?? "");
  const mode = String(formData.get("membership") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(communityId) || !isProjectSlug(slug)) return;
  if (mode !== "public" && mode !== "private" && mode !== "restricted") return;
  const supabase = await createClient();
  const { data: membership } = await supabase
    .from("community_members")
    .select("role")
    .eq("community_id", communityId)
    .eq("profile_id", member.id)
    .eq("role", "owner")
    .maybeSingle();
  if (!membership) return;
  const { error } = await supabase
    .from("communities")
    .update({ membership: mode, visibility: mode === "private" ? "private" : "public" })
    .eq("id", communityId);
  if (error) return;
  revalidatePath(`/communities/${slug}`);
  redirect(`/communities/${slug}`);
}

export async function addCommunityPost(formData: FormData) {
  const back = await communityBack(formData);
  if (!back) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_community_post", {
    community: back.id,
    kind: String(formData.get("kind") ?? ""),
    title: String(formData.get("title") ?? ""),
    body: String(formData.get("body") ?? ""),
  });
  if (error) redirect(`${back.path}?feed=failed`);
  revalidatePath(back.path);
  redirect(back.path);
}

export async function linkCommunityProject(formData: FormData) {
  const back = await communityBack(formData);
  if (!back) return;
  const project = String(formData.get("projectId") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(project)) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("link_community_project", { community: back.id, project });
  if (error) return;
  revalidatePath(back.path);
  redirect(back.path);
}

export async function linkCommunityEvent(formData: FormData) {
  const back = await communityBack(formData);
  if (!back) return;
  const opportunity = String(formData.get("opportunityId") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(opportunity)) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("link_community_event", { community: back.id, opportunity });
  if (error) return;
  revalidatePath(back.path);
  redirect(back.path);
}

export async function commentOnCommunity(formData: FormData) {
  const back = await communityBack(formData);
  if (!back) return;
  const postId = String(formData.get("postId") ?? "");
  const content = String(formData.get("content") ?? "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(postId) || content.length < 1) return;
  const member = await getMember();
  if (!member) return;
  const supabase = await createClient();
  const { error } = await supabase.from("comments").insert({
    post_id: postId,
    author_id: member.id,
    content: content.slice(0, 2000),
  });
  if (error) return;
  revalidatePath(back.path);
  redirect(back.path);
}

export async function pinCommunityPost(formData: FormData) {
  const back = await communityBack(formData);
  if (!back) return;
  const post = String(formData.get("postId") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(post)) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("pin_community_post", { community: back.id, post });
  if (error) return;
  revalidatePath(back.path);
  redirect(back.path);
}

export async function addCommunityResource(formData: FormData) {
  const back = await communityBack(formData);
  if (!back) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_community_resource", {
    community: back.id,
    label: String(formData.get("title") ?? ""),
    link: String(formData.get("url") ?? ""),
  });
  if (error) return;
  revalidatePath(back.path);
  redirect(back.path);
}

export async function setCommunityModerator(formData: FormData) {
  const back = await communityBack(formData);
  if (!back) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_community_moderator", {
    community: back.id,
    username: String(formData.get("username") ?? ""),
  });
  if (error) return;
  revalidatePath(back.path);
  redirect(back.path);
}

export async function saveCommunityGuidelines(formData: FormData) {
  const back = await communityBack(formData);
  if (!back) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_community_guidelines", {
    community: back.id,
    body: String(formData.get("guidelines") ?? ""),
  });
  if (error) return;
  revalidatePath(back.path);
  redirect(back.path);
}

export async function requestToJoin(formData: FormData) {
  const back = await communityBack(formData);
  if (!back) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("request_to_join", { community: back.id });
  if (error) return;
  revalidatePath(back.path);
  redirect(back.path);
}

export async function acceptCommunityRequest(formData: FormData) {
  const back = await communityBack(formData);
  if (!back) return;
  const person = String(formData.get("personId") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(person)) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_community_request", { community: back.id, person });
  if (error) return;
  revalidatePath(back.path);
  redirect(back.path);
}

export async function publishAnnouncement(formData: FormData) {
  const back = await communityBack(formData);
  if (!back) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_community_announcement", {
    community: back.id,
    label: String(formData.get("title") ?? ""),
    body: String(formData.get("body") ?? ""),
  });
  if (error) return;
  revalidatePath(back.path);
  redirect(back.path);
}

export async function openCommunityPoll(formData: FormData) {
  const back = await communityBack(formData);
  if (!back) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_community_poll", {
    community: back.id,
    question: String(formData.get("question") ?? ""),
    option_a: String(formData.get("optionA") ?? ""),
    option_b: String(formData.get("optionB") ?? ""),
  });
  if (error) return;
  revalidatePath(back.path);
  redirect(back.path);
}

export async function voteCommunityPoll(formData: FormData) {
  const back = await communityBack(formData);
  if (!back) return;
  const choice = String(formData.get("choice") ?? "");
  const poll = String(formData.get("pollId") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(poll)) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("vote_community_poll", { poll, choice });
  if (error) return;
  revalidatePath(back.path);
  redirect(back.path);
}

export async function createCommunityEvent(formData: FormData) {
  const back = await communityBack(formData);
  if (!back) return;
  const title = String(formData.get("title") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  const link = parseWebsite(String(formData.get("url") ?? ""));
  const start = String(formData.get("start") ?? "").trim();
  const eventSlug = projectSlug(`event ${title}`);
  if (title.length < 3 || !body || !link.ok || !link.website || !/^\d{4}-\d{2}-\d{2}$/.test(start) || !isProjectSlug(eventSlug)) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_community_event", {
    community: back.id,
    label: title,
    body,
    link: link.website,
    event_slug: eventSlug,
    start_on: start,
    online: formData.get("online") === "1",
  });
  if (error) return;
  revalidatePath(back.path);
  redirect(back.path);
}

export async function inviteToCommunity(formData: FormData) {
  const back = await communityBack(formData);
  if (!back) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("invite_to_community", {
    community: back.id,
    username: String(formData.get("username") ?? ""),
  });
  if (error) return;
  revalidatePath(back.path);
  redirect(back.path);
}

export async function joinCommunity(formData: FormData) {
  const back = await communityBack(formData);
  if (!back) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("join_community", { community: back.id });
  if (error) return;
  revalidatePath(back.path);
  redirect(back.path);
}

export async function toggleCommunityFollow(formData: FormData) {
  const back = await communityBack(formData);
  if (!back) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("toggle_community_follow", { community: back.id });
  if (error) return;
  revalidatePath(back.path);
  redirect(back.path);
}

async function communityBack(formData: FormData) {
  const id = String(formData.get("communityId") ?? "");
  const slug = String(formData.get("slug") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id) || !isProjectSlug(slug)) return null;
  const member = await getMember();
  if (!member) redirect("/profile?next=/communities");
  const gate = memberGate(member);
  if (gate) redirect(gate);
  return { id, path: `/communities/${slug}` };
}
