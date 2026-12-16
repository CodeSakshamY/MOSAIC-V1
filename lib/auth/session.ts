import "server-only";
import { cookies } from "next/headers";
import { connection } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

export type Member = {
  id: string;
  email: string | null;
  username: string | null;
  displayName: string;
  onboardingComplete: boolean;
  onboardingStep: number;
  deletedAt: string | null;
  suspended: boolean;
  mfaEnabled: boolean;
  assurance: "aal1" | "aal2";
};

type Client = SupabaseClient<Database>;

export async function getMember(existing?: Client): Promise<Member | null> {
  await connection();
  const supabase = existing ?? (await createClient());
  const { data, error } = await supabase.auth.getClaims();
  const id = data?.claims.sub;
  if (error || !id) return null;
  const iat = typeof data.claims.iat === "number" ? data.claims.iat : null;
  const { data: floor } = await supabase.from("profile_session_floor").select("valid_after").eq("profile_id", id).maybeSingle();
  if (floor && iat && Date.parse(floor.valid_after) > iat * 1000) {
    const kept = (await cookies()).get("mosaic-kept")?.value;
    if (kept !== String(iat)) {
      await supabase.auth.signOut();
      return null;
    }
  }

  const email = typeof data.claims.email === "string" ? data.claims.email : null;
  const claimRecord = data.claims as Record<string, unknown>;
  const assurance = claimRecord.aal === "aal2" ? "aal2" : "aal1";
  const [profileResult, privateResult, statusResult, mfaResult] = await Promise.all([
    supabase
      .from("profile_directory")
      .select("username, display_name, onboarding_complete, deleted_at")
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("profile_private")
      .select("onboarding_step")
      .eq("profile_id", id)
      .maybeSingle(),
    supabase.rpc("current_member_status"),
    supabase.rpc("current_mfa_enabled"),
  ]);

  return {
    id,
    email,
    username: profileResult.data?.username ?? null,
    displayName: profileResult.data?.display_name ?? "Builder",
    onboardingComplete: profileResult.data?.onboarding_complete ?? false,
    onboardingStep: privateResult.data?.onboarding_step ?? 1,
    deletedAt: profileResult.data?.deleted_at ?? null,
    suspended: statusResult.data === "suspended",
    mfaEnabled: mfaResult.data === true,
    assurance,
  };
}

export function memberGate(member: Member) {
  if (member.deletedAt) return "/account/closed";
  if (member.suspended) return "/account/suspended";
  if (member.mfaEnabled && member.assurance !== "aal2") return "/login/verify";
  if (!member.onboardingComplete) return "/onboarding";
  return null;
}
