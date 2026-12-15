"use client";

import { useActionState } from "react";
import { updateCommunity } from "@/lib/communities/actions";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function CommunityDetailsForm({
  communityId,
  slug,
  name,
  description,
  tags,
}: {
  communityId: string;
  slug: string;
  name: string;
  description: string;
  tags: string;
}) {
  const [state, action] = useActionState(updateCommunity, null);
  return (
    <form className="form-stack" action={action}>
      <input type="hidden" name="communityId" value={communityId} />
      <input type="hidden" name="slug" value={slug} />
      <div className="field">
        <Label htmlFor="community-edit-name">Name</Label>
        <Input id="community-edit-name" name="name" required minLength={3} maxLength={80} defaultValue={name} />
      </div>
      <div className="field">
        <Label htmlFor="community-edit-description">Description</Label>
        <Textarea id="community-edit-description" name="description" required maxLength={2000} rows={3} defaultValue={description} />
      </div>
      <div className="field">
        <Label htmlFor="community-cover">Cover</Label>
        <Input id="community-cover" name="cover" type="file" accept="image/jpeg,image/png,image/webp" />
        <p className="form-note">Optional JPEG, PNG, or WebP. Leave it empty to keep the current cover.</p>
      </div>
      <div className="field">
        <Label htmlFor="community-edit-tags">Tags</Label>
        <Input id="community-edit-tags" name="tags" maxLength={200} defaultValue={tags} placeholder="sensors, schools" />
      </div>
      {state?.error ? (
        <p className="form-error" role="alert">
          {state.error}
        </p>
      ) : null}
      <button className="text-button" type="submit">
        Save community
      </button>
    </form>
  );
}
