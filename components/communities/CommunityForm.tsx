"use client";

import { useActionState } from "react";
import { createCommunity } from "@/lib/communities/actions";
import { communityCategories } from "@/lib/communities/categories";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function CommunityForm() {
  const [state, action] = useActionState(createCommunity, null);
  return (
    <form className="form-stack" action={action}>
      <div className="field">
        <Label htmlFor="community-name">Name</Label>
        <Input id="community-name" name="name" required minLength={3} maxLength={80} />
      </div>
      <div className="field">
        <Label htmlFor="community-description">Description</Label>
        <Textarea id="community-description" name="description" required maxLength={2000} rows={3} />
      </div>
      <div className="field">
        <Label htmlFor="community-category">Category</Label>
        <select id="community-category" name="category" className="field-select" defaultValue="technology">
          {communityCategories.map((category) => (
            <option key={category.value} value={category.value}>
              {category.label}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <Label htmlFor="community-tags">Tags</Label>
        <Input id="community-tags" name="tags" maxLength={200} placeholder="sensors, schools" />
        <p className="form-note">Up to 8 single words, separated by commas.</p>
      </div>
      {state?.error ? (
        <p className="form-error" role="alert">
          {state.error}
        </p>
      ) : null}
      <button className="text-button" type="submit">
        Create community
      </button>
    </form>
  );
}
