import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SectionPage } from "@/components/shell/SectionPage";
import { getMember } from "@/lib/auth/session";
import { communityCategoryLabel } from "@/lib/communities/categories";
import { createClient } from "@/lib/supabase/server";

export const instant = false;

export const metadata: Metadata = {
  title: "Community",
};

export default async function CommunityPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const member = await getMember();
  const supabase = await createClient();
  const { data } = await supabase
    .from("communities")
    .select("id, name, description, category, created_by")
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

  return (
    <SectionPage editorial title={data.name} lede={communityCategoryLabel(data.category)}>
      <p>{data.description}</p>
      {membership?.role === "owner" ? <p>You are the owner.</p> : null}
    </SectionPage>
  );
}
