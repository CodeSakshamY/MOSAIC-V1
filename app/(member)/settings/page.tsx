import type { Metadata } from "next";
import { cookies } from "next/headers";
import { BlockedAccounts } from "@/components/safety/BlockedAccounts";
import { MutedAccounts } from "@/components/safety/MutedAccounts";
import { HiddenPosts } from "@/components/safety/HiddenPosts";
import { DeleteAccount } from "@/components/settings/DeleteAccount";
import { EmailChange } from "@/components/settings/EmailChange";
import { ThemePicker } from "@/components/settings/ThemePicker";
import { SectionPage } from "@/components/shell/SectionPage";
import { getMember } from "@/lib/auth/session";
import { changePassword, signOutOtherSessions } from "@/lib/auth/actions";
import { beginAuthenticator, clearRecoveryCodes, confirmAuthenticator, removeAuthenticator, useRecoveryCode } from "@/lib/auth/mfa";
import { saveCommentsOpen, saveGithubAccount, saveHiddenProjectType, saveLanguage, saveNotifyFollows, saveProfileVisibility } from "@/lib/profile/actions";
import { createClient } from "@/lib/supabase/server";
import { projectCategories } from "@/lib/projects/slug";
import { themeFromId } from "@/lib/theme/themes";

function parseSecret(raw: string | undefined) {
  if (!raw) return null;
  try {
    const pending = JSON.parse(raw) as { secret?: string };
    return pending.secret ?? null;
  } catch {
    return null;
  }
}

export const instant = false;

export const metadata: Metadata = {
  title: "Settings",
};

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ sessions?: string; mfa?: string }>;
}) {
  const saved = (await cookies()).get("mosaic-theme")?.value;
  const pendingRaw = (await cookies()).get("mosaic-mfa-pending")?.value;
  const recoveryCodes = (await cookies()).get("mosaic-mfa-codes")?.value?.split(" ").filter(Boolean) ?? [];
  const pendingSecret = parseSecret(pendingRaw);
  const locale = (await cookies()).get("mosaic-locale")?.value === "hi" ? "hi" : "en";
  const today = new Date().toLocaleDateString(locale === "hi" ? "hi-IN" : "en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const theme = themeFromId(saved);
  const member = await getMember();
  const params = await searchParams;
  const supabase = await createClient();
  const { data: prefs } = member
    ? await supabase.from("profiles").select("notify_follows, notify_comments, notify_reactions, visibility, comments_open, hidden_project_type, github_username").eq("id", member.id).maybeSingle()
    : { data: null };

  return (
    <SectionPage title="Settings" lede="The colour scheme stays on this device. Blocked accounts and hidden posts are listed below.">
      <ThemePicker current={theme.id} />
      {member ? (
        <form className="settings-block" action={saveGithubAccount}>
          <h2 id="connected-heading">Connected accounts</h2>
          <p className="form-note">This is a username you type. MOSAIC does not sign in with GitHub.</p>
          <label htmlFor="settings-github">GitHub username</label>
          <input id="settings-github" name="github" defaultValue={prefs?.github_username ?? ""} maxLength={39} autoComplete="off" className="repo-search-input" />
          {prefs?.github_username ? (
            <p>
              <a href={`https://github.com/${prefs.github_username}`}>github.com/{prefs.github_username}</a>
            </p>
          ) : null}
          <button className="text-button" type="submit">
            Save GitHub username
          </button>
        </form>
      ) : null}
      {member ? (
        <form className="settings-block" action={saveLanguage}>
          <h2 id="language-heading">Language</h2>
          <label htmlFor="settings-language">Language for dates</label>
          <select id="settings-language" name="language" className="field-select" defaultValue={locale}>
            <option value="en">English</option>
            <option value="hi">Hindi</option>
          </select>
          <p className="form-note">The rest of the interface stays in English.</p>
          <p id="settings-today">{today}</p>
          <button className="text-button" type="submit">
            Save language
          </button>
        </form>
      ) : null}
      {member ? <BlockedAccounts userId={member.id} /> : null}
      {member ? <MutedAccounts userId={member.id} /> : null}
      {member ? (
        <form className="settings-block" action={saveProfileVisibility}>
          <h2 id="privacy-heading">Privacy</h2>
          <label htmlFor="settings-visibility">Who can see your profile</label>
          <select id="settings-visibility" name="visibility" className="field-select" defaultValue={prefs?.visibility ?? "public"}>
            <option value="public">Public</option>
            <option value="private">Private</option>
          </select>
          <button className="text-button" type="submit">
            Save privacy
          </button>
        </form>
      ) : null}
      {member ? (
        <form className="settings-block" action={saveNotifyFollows}>
          <h2 id="notifications-heading">Notifications</h2>
          <label>
            <input id="notify-follows" type="checkbox" name="notify" value="1" defaultChecked={prefs?.notify_follows !== false} /> Tell me when someone follows me
          </label>
          <label>
            <input id="notify-comments" type="checkbox" name="notify_comments" value="1" defaultChecked={prefs?.notify_comments !== false} /> Tell me about comments and mentions
          </label>
          <label>
            <input id="notify-reactions" type="checkbox" name="notify_reactions" value="1" defaultChecked={prefs?.notify_reactions !== false} /> Tell me about likes and upvotes
          </label>
          <button className="text-button" type="submit">
            Save notification preference
          </button>
        </form>
      ) : null}
      {member ? (
        <form className="settings-block" action={saveCommentsOpen}>
          <h2 id="comments-heading">Comments</h2>
          <label>
            <input id="comments-open" type="checkbox" name="comments" value="1" defaultChecked={prefs?.comments_open !== false} /> Let people comment on my posts
          </label>
          <button className="text-button" type="submit">
            Save comment preference
          </button>
        </form>
      ) : null}
      {member ? (
        <form className="settings-block" action={saveHiddenProjectType}>
          <h2 id="feed-heading">Feed</h2>
          <label htmlFor="hidden-project-type">Hide a project type</label>
          <select id="hidden-project-type" name="hidden" className="field-select" defaultValue={prefs?.hidden_project_type ?? ""}>
            <option value="">Show every type</option>
            {projectCategories.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
          <button className="text-button" type="submit">
            Save feed preference
          </button>
        </form>
      ) : null}
      {member ? <HiddenPosts userId={member.id} /> : null}
      {member?.username ? <DeleteAccount /> : null}
      {member ? <EmailChange email={member.email} /> : null}
      {member ? (
        <p className="settings-block">
          <a href="/account/export">Download account data</a>
        </p>
      ) : null}
      {member ? (
        <section className="settings-block" aria-labelledby="authenticator-heading">
          <h2 id="authenticator-heading">Authenticator</h2>
          <p className="form-note">Optional. A backup code turns it off if you lose the phone.</p>
          {params.mfa === "failed" ? <p className="form-error">The authenticator was not saved.</p> : null}
          {params.mfa === "removed" ? <p>The authenticator was removed.</p> : null}
          {params.mfa === "reset" ? <p>The backup code turned the authenticator off. Add one again if you want it.</p> : null}
          {recoveryCodes.length > 0 ? (
            <>
              <p>Save these backup codes. They are shown once.</p>
              <ul>
                {recoveryCodes.map((code) => (
                  <li key={code}><code>{code}</code></li>
                ))}
              </ul>
              <form action={clearRecoveryCodes}>
                <button className="text-button" type="submit">I saved these codes</button>
              </form>
            </>
          ) : null}
          {pendingSecret ? (
            <form className="form-stack" action={confirmAuthenticator}>
              <p>Secret: <code id="mfa-secret">{pendingSecret}</code></p>
              <label htmlFor="mfa-code">Code</label>
              <input id="mfa-code" name="code" inputMode="numeric" autoComplete="one-time-code" required maxLength={6} className="repo-search-input" />
              <button className="text-button" type="submit">Confirm authenticator</button>
            </form>
          ) : null}
          {member.mfaEnabled ? (
            <>
              <form action={removeAuthenticator}>
                <label htmlFor="mfa-remove-code">Current code</label>
                <input id="mfa-remove-code" name="code" inputMode="numeric" autoComplete="one-time-code" required maxLength={6} className="repo-search-input" />
                <button className="text-button" type="submit">Remove authenticator</button>
              </form>
              <form action={useRecoveryCode}>
                <input type="hidden" name="back" value="settings" />
                <label htmlFor="mfa-settings-recovery">Backup code</label>
                <input id="mfa-settings-recovery" name="recovery" autoComplete="off" required maxLength={10} className="repo-search-input" />
                <button className="text-button" type="submit">Turn off with a backup code</button>
              </form>
            </>
          ) : pendingSecret || recoveryCodes.length > 0 ? null : (
            <form action={beginAuthenticator}>
              <button className="text-button" type="submit">Set up authenticator</button>
            </form>
          )}
        </section>
      ) : null}
      {member ? (
        <form className="settings-block" action={changePassword}>
          <h2 id="password-heading">Password</h2>
          <label htmlFor="new-password">New password</label>
          <input id="new-password" name="password" type="password" required minLength={8} autoComplete="new-password" className="repo-search-input" />
          <button className="text-button" type="submit">
            Change password
          </button>
        </form>
      ) : null}
      {member ? (
        <form className="settings-block" action={signOutOtherSessions}>
          <h2 id="sessions-heading">Sessions</h2>
          <p className="form-note">This browser stays signed in. Every other session for this account is signed out.</p>
          {params.sessions === "closed" ? <p>Other sessions were signed out.</p> : null}
          <button className="text-button" type="submit">
            Sign out other sessions
          </button>
        </form>
      ) : null}
    </SectionPage>
  );
}
