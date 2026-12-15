export const communityCategories = [
  { value: "technology", label: "Technology" },
  { value: "discipline", label: "Discipline" },
  { value: "city", label: "City" },
  { value: "institution", label: "Institution" },
  { value: "research", label: "Research" },
  { value: "project", label: "Project" },
] as const;

export type CommunityCategory = (typeof communityCategories)[number]["value"];

export function isCommunityCategory(value: string): value is CommunityCategory {
  return communityCategories.some((item) => item.value === value);
}

export function communityCategoryLabel(value: string) {
  return communityCategories.find((item) => item.value === value)?.label ?? value;
}
