"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMember, memberGate } from "@/lib/auth/session";
import { parseWebsite } from "@/lib/auth/validation";
import { isOpportunityCategory } from "@/lib/opportunities/categories";
import { projectSlug, isProjectSlug } from "@/lib/projects/slug";
import { createClient } from "@/lib/supabase/server";

export async function announceOpportunity(_state: { error?: string } | null, formData: FormData) {
  const member = await getMember();
  if (!member) redirect("/profile?next=/opportunities");
  const gate = memberGate(member);
  if (gate) redirect(gate);
  const title = String(formData.get("title") ?? "").trim().slice(0, 160);
  const organizer = String(formData.get("organizer") ?? "").trim().slice(0, 120);
  const description = String(formData.get("description") ?? "").trim().slice(0, 8000);
  const category = String(formData.get("category") ?? "");
  const link = parseWebsite(String(formData.get("url") ?? ""));
  const deadlineText = String(formData.get("deadline") ?? "").trim();
  const minText = String(formData.get("minAge") ?? "").trim();
  const maxText = String(formData.get("maxAge") ?? "").trim();
  const eligibility = String(formData.get("eligibility") ?? "").trim().slice(0, 1000);
  const region = String(formData.get("region") ?? "").trim().slice(0, 80);
  const countryText = String(formData.get("country") ?? "").trim();
  if (title.length < 3) return { error: "Add a title." };
  if (!organizer) return { error: "Add the organiser." };
  if (!description) return { error: "Describe the opportunity." };
  if (!isOpportunityCategory(category)) return { error: "Choose a category." };
  if (!link.ok || !link.website) return { error: link.ok ? "Add the official https link." : link.error };
  if (countryText && !/^[A-Za-z]{2}$/.test(countryText)) return { error: "Use a two-letter country code, or leave it empty." };
  let deadline: string | null = null;
  if (deadlineText) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(deadlineText)) return { error: "Use a real date, or leave the deadline empty." };
    deadline = `${deadlineText}T00:00:00.000Z`;
  }
  const minAge = minText ? Number(minText) : null;
  const maxAge = maxText ? Number(maxText) : null;
  if ((minText && !Number.isInteger(minAge)) || (maxText && !Number.isInteger(maxAge))) return { error: "Use a whole number for the age, or leave it empty." };
  if ((minAge != null && (minAge < 0 || minAge > 120)) || (maxAge != null && (maxAge < 0 || maxAge > 120))) {
    return { error: "Use an age from 0 to 120, or leave it empty." };
  }
  if (minAge != null && maxAge != null && minAge > maxAge) return { error: "The minimum age is higher than the maximum age." };
  const slug = projectSlug(title);
  if (slug.length < 3) return { error: "Use a title that can become a link." };
  const supabase = await createClient();
  const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { count } = await supabase
    .from("opportunities")
    .select("id", { count: "exact", head: true })
    .eq("created_by", member.id)
    .gte("created_at", since);
  if ((count ?? 0) >= 5) return { error: "Too many announcements in a short time. Wait and try again." };
  const { error } = await supabase.from("opportunities").insert({
    title,
    slug,
    organizer,
    description,
    category,
    official_url: link.website,
    deadline,
    eligibility: eligibility || null,
    min_age: minAge,
    max_age: maxAge,
    country: countryText ? countryText.toUpperCase() : null,
    state: region || null,
    is_published: true,
    is_verified: false,
    is_demo: false,
    created_by: member.id,
  });
  if (error) return { error: "That announcement was not saved." };
  revalidatePath("/opportunities");
  revalidatePath("/discover");
  redirect("/opportunities");
}

export async function announceEvent(_state: { error?: string } | null, formData: FormData) {
  const member = await getMember();
  if (!member) redirect("/profile?next=/opportunities");
  const gate = memberGate(member);
  if (gate) redirect(gate);
  const title = String(formData.get("title") ?? "").trim().slice(0, 160);
  const description = String(formData.get("description") ?? "").trim().slice(0, 8000);
  const link = parseWebsite(String(formData.get("url") ?? ""));
  const start = String(formData.get("start") ?? "").trim();
  if (title.length < 3) return { error: "Add a title." };
  if (!description) return { error: "Describe the event." };
  if (!link.ok || !link.website) return { error: link.ok ? "Add the registration https link." : link.error };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return { error: "Enter the date the organiser published." };
  const slug = projectSlug(`event ${title}`);
  if (slug.length < 3) return { error: "Use a title that can become a link." };
  const supabase = await createClient();
  const { error } = await supabase.from("opportunities").insert({
    title,
    slug,
    organizer: member.displayName,
    description,
    category: "workshop",
    official_url: link.website,
    start_date: `${start}T00:00:00.000Z`,
    is_online: formData.get("online") === "1",
    is_published: true,
    is_verified: false,
    is_demo: false,
    created_by: member.id,
  });
  if (error) return { error: "That event was not saved." };
  revalidatePath("/opportunities");
  revalidatePath("/discover");
  redirect("/opportunities");
}

const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function toggleOpportunitySave(formData: FormData) {
  const opportunityId = String(formData.get("opportunityId") ?? "");
  const slug = String(formData.get("slug") ?? "");
  if (!idPattern.test(opportunityId) || !isProjectSlug(slug)) return;
  const back = `/opportunities/${slug}`;
  const member = await getMember();
  if (!member) redirect(`/profile?next=${encodeURIComponent(back)}`);
  const gate = memberGate(member);
  if (gate) redirect(gate);
  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("opportunity_saves")
    .select("opportunity_id")
    .eq("opportunity_id", opportunityId)
    .eq("profile_id", member.id)
    .maybeSingle();
  if (existing) {
    await supabase.from("opportunity_saves").delete().eq("opportunity_id", opportunityId).eq("profile_id", member.id);
  } else {
    const { error } = await supabase.from("opportunity_saves").insert({
      opportunity_id: opportunityId,
      profile_id: member.id,
    });
    if (error) return;
  }
  revalidatePath(back);
  redirect(back);
}

const progressValues = ["saved", "applied", "shortlisted", "completed"] as const;

export async function setOpportunityProgress(formData: FormData) {
  const opportunityId = String(formData.get("opportunityId") ?? "");
  const slug = String(formData.get("slug") ?? "");
  const progress = String(formData.get("progress") ?? "");
  if (!idPattern.test(opportunityId) || !isProjectSlug(slug)) return;
  if (!progressValues.includes(progress as (typeof progressValues)[number])) return;
  const back = `/opportunities/${slug}`;
  const member = await getMember();
  if (!member) redirect(`/profile?next=${encodeURIComponent(back)}`);
  const gate = memberGate(member);
  if (gate) redirect(gate);
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_opportunity_progress", {
    target: opportunityId,
    choice: progress,
  });
  if (error) return;
  revalidatePath(back);
  redirect(back);
}

export async function addEventComment(formData: FormData) {
  const opportunityId = String(formData.get("opportunityId") ?? "");
  const slug = String(formData.get("slug") ?? "");
  const content = String(formData.get("content") ?? "").trim();
  if (!idPattern.test(opportunityId) || !isProjectSlug(slug) || content.length < 1 || content.length > 2000) return;
  const back = `/opportunities/${slug}`;
  const member = await getMember();
  if (!member) redirect(`/profile?next=${encodeURIComponent(back)}`);
  const gate = memberGate(member);
  if (gate) redirect(gate);
  const supabase = await createClient();
  const { data: opportunity } = await supabase
    .from("opportunities")
    .select("id, category")
    .eq("id", opportunityId)
    .eq("slug", slug)
    .in("category", ["workshop", "maker_event"])
    .eq("is_published", true)
    .is("removed_at", null)
    .maybeSingle();
  if (!opportunity) return;
  const { data: post } = await supabase
    .from("posts")
    .select("id")
    .eq("opportunity_id", opportunityId)
    .is("removed_at", null)
    .maybeSingle();
  if (!post) return;
  const { error } = await supabase.from("comments").insert({
    post_id: post.id,
    author_id: member.id,
    content,
  });
  if (error) return;
  revalidatePath(back);
  redirect(back);
}

export async function setEventFollowup(formData: FormData) {
  const opportunityId = String(formData.get("opportunityId") ?? "");
  const slug = String(formData.get("slug") ?? "");
  const note = String(formData.get("summary") ?? "").trim().slice(0, 2000);
  const project = String(formData.get("project") ?? "");
  if (!idPattern.test(opportunityId) || !isProjectSlug(slug)) return;
  if (project && !idPattern.test(project)) return;
  const back = `/opportunities/${slug}`;
  const member = await getMember();
  if (!member) redirect(`/profile?next=${encodeURIComponent(back)}`);
  const gate = memberGate(member);
  if (gate) redirect(gate);
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_event_followup", {
    target: opportunityId,
    note,
    project: project || null,
  });
  if (error) return;
  revalidatePath(back);
  redirect(back);
}

export async function withdrawOpportunity(formData: FormData) {
  const member = await getMember();
  if (!member) redirect("/profile?next=/opportunities");
  const gate = memberGate(member);
  if (gate) redirect(gate);
  const opportunityId = String(formData.get("opportunityId") ?? "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(opportunityId)) return;
  const supabase = await createClient();
  const { error } = await supabase
    .from("opportunities")
    .update({ is_published: false })
    .eq("id", opportunityId)
    .eq("created_by", member.id)
    .eq("is_published", true);
  if (error) return;
  revalidatePath("/opportunities");
  revalidatePath("/discover");
  redirect("/opportunities");
}
