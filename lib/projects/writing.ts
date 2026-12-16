export function firstSentence(description: string) {
  const text = description.trim();
  const match = text.match(/^(.+?[.!?])\s+\S/);
  return match?.[1] ?? null;
}

export function writingLines(input: { description: string; tagline: string | null; cover: string | null }) {
  return [
    input.description.trim().length >= 40 ? "Description is long enough to read." : "Description is under 40 characters.",
    input.tagline?.trim() ? "A tagline is set." : "No tagline yet.",
    input.cover ? "A cover is set." : "No cover yet.",
  ];
}
