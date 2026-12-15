"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMember, memberGate } from "@/lib/auth/session";
import { isCommunityCategory } from "@/lib/communities/categories";
import { isProjectSlug, projectSlug } from "@/lib/projects/slug";
import { createClient } from "@/lib/supabase/server";

export async function createCommunity(_state: { error?: string } | null, formData: FormData) {
  const member = await getMember();
  if (!member) redirect("/profile?next=/communities");
  const gate = memberGate(member);
  if (gate) redirect(gate);
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  const description = String(formData.get("description") ?? "").trim().slice(0, 2000);
  const category = String(formData.get("category") ?? "");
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
    created_by: member.id,
    visibility: "public",
    is_demo: false,
  });
  if (error) return { error: "That community was not created." };
  revalidatePath("/communities");
  redirect(`/communities/${slug}`);
}
