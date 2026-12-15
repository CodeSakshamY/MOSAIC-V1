"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMember, memberGate } from "@/lib/auth/session";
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
