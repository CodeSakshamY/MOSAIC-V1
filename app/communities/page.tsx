import type { Metadata } from "next";
import Link from "next/link";
import { CommunityForm } from "@/components/communities/CommunityForm";
import { SectionPage } from "@/components/shell/SectionPage";
import { getMember } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Communities",
};

export const instant = false;

export default async function CommunitiesPage() {
  const member = await getMember();
  const signedIn = Boolean(member?.onboardingComplete && !member.suspended && !member.deletedAt);
  const supabase = await createClient();
  const { data } = await supabase
    .from("communities")
    .select("id, name, slug, description")
    .eq("visibility", "public")
    .is("removed_at", null)
    .order("created_at", { ascending: false })
    .limit(30);
  const communities = data ?? [];

  return (
    <SectionPage title="Communities" lede="An onboarded builder can create a community. There is no chat in this version.">
      {signedIn ? <CommunityForm /> : <p>Sign in to create a community.</p>}
      <h2 id="communities-heading">Open communities</h2>
      {communities.length === 0 ? <p>No communities yet.</p> : null}
      <ul className="repo-list" role="list">
        {communities.map((community) => (
          <li key={community.id} className="repo-row">
            <strong>
              <Link href={`/communities/${community.slug}`}>{community.name}</Link>
            </strong>
            <p>{community.description}</p>
          </li>
        ))}
      </ul>
    </SectionPage>
  );
}
