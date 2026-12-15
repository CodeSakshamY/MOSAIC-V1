import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CommunityDetailsForm } from "@/components/communities/CommunityDetailsForm";
import { SectionPage } from "@/components/shell/SectionPage";
import { getMember } from "@/lib/auth/session";
import { communityCategoryLabel } from "@/lib/communities/categories";
import { saveCommunityMembership } from "@/lib/communities/actions";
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
    .select("id, name, description, category, created_by, avatar_url, membership, tags")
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
      <p>{data.membership === "restricted" ? "Joining needs approval." : data.membership === "private" ? "Private" : "Public"}</p>
      {data.tags.length > 0 ? (
        <ul className="skill-row" role="list">
          {data.tags.map((tag) => (
            <li key={tag}>{tag}</li>
          ))}
        </ul>
      ) : null}
      {data.avatar_url ? <img src={data.avatar_url} alt="" className="record-photo" /> : null}
      {membership?.role === "owner" ? <p>You are the owner.</p> : null}
      {membership?.role === "owner" ? (
        <CommunityDetailsForm communityId={data.id} slug={slug} name={data.name} description={data.description} tags={data.tags.join(", ")} />
      ) : null}
      {membership?.role === "owner" ? (
        <form className="form-stack" action={saveCommunityMembership}>
          <label htmlFor="community-membership">Membership</label>
          <input type="hidden" name="communityId" value={data.id} />
          <input type="hidden" name="slug" value={slug} />
          <select id="community-membership" name="membership" className="field-select" defaultValue={data.membership}>
            <option value="public">Public</option>
            <option value="private">Private</option>
            <option value="restricted">Restricted</option>
          </select>
          <button className="text-button" type="submit">
            Save membership
          </button>
        </form>
      ) : null}
    </SectionPage>
  );
}
