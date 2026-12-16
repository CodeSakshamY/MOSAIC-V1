import type { AgeGroup } from "@/lib/profile/age-groups";

const bands: Record<AgeGroup, [number, number]> = {
  "13_15": [13, 15],
  "16_17": [16, 17],
  "18_24": [18, 24],
  "25_34": [25, 34],
  "35_plus": [35, 120],
};

export function isAgeGroup(value: string | null | undefined): value is AgeGroup {
  return value === "13_15" || value === "16_17" || value === "18_24" || value === "25_34" || value === "35_plus";
}

export function eligibilityLine(band: AgeGroup | null, minAge: number | null, maxAge: number | null) {
  if (minAge == null && maxAge == null) return "No age range was provided.";
  if (!band) return "Sign in to compare your age band with this listing.";
  const [low, high] = bands[band];
  const floor = minAge ?? 0;
  const ceiling = maxAge ?? 120;
  const fits = low <= ceiling && high >= floor;
  return fits ? "Your age band fits the ages on this listing." : "Your age band is outside the ages on this listing.";
}
