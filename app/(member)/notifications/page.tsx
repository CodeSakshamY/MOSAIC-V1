import type { Metadata } from "next";
import { NotificationInbox } from "@/components/notifications/NotificationInbox";
import { SectionPage } from "@/components/shell/SectionPage";
import { getMember } from "@/lib/auth/session";

export const instant = false;

export const metadata: Metadata = {
  title: "Notifications",
};

export default async function NotificationsPage() {
  const member = await getMember();
  return (
    <SectionPage
      title="Notifications"
      lede="Follows, comments, replies, project updates, and deadline reminders are listed here. A reminder appears for a saved listing whose deadline is today or within seven days."
    >
      {member ? <NotificationInbox userId={member.id} /> : null}
    </SectionPage>
  );
}
