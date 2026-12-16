import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { signOut } from "@/lib/auth/actions";
import { useRecoveryCode, verifySignInCode } from "@/lib/auth/mfa";
import { getMember } from "@/lib/auth/session";
import { SectionPage } from "@/components/shell/SectionPage";

export const instant = false;

export const metadata: Metadata = { title: "Check your authenticator" };

export default async function VerifyLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const member = await getMember();
  if (!member) redirect("/profile");
  if (!member.mfaEnabled || member.assurance === "aal2") redirect("/");
  const error = (await searchParams).error;
  return (
    <SectionPage title="Authenticator" lede="Enter the 6-digit code from your authenticator, or a backup code.">
      {error === "code" ? <p className="form-error">That code was not accepted.</p> : null}
      {error === "recovery" ? <p className="form-error">That backup code was not accepted.</p> : null}
      <form className="form-stack" action={verifySignInCode}>
        <label htmlFor="mfa-signin-code">Code</label>
        <input id="mfa-signin-code" name="code" inputMode="numeric" autoComplete="one-time-code" required maxLength={6} className="repo-search-input" />
        <button className="text-button" type="submit">Check code</button>
      </form>
      <form className="form-stack" action={useRecoveryCode}>
        <label htmlFor="mfa-recovery">Backup code</label>
        <input id="mfa-recovery" name="recovery" autoComplete="off" required maxLength={10} className="repo-search-input" />
        <button className="text-button" type="submit">Use backup code</button>
        <p className="form-note">A backup code turns the authenticator off. You can add one again from Settings.</p>
      </form>
      <form action={signOut}>
        <button className="text-button" type="submit">Sign out</button>
      </form>
    </SectionPage>
  );
}
