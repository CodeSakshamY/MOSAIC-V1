import type { Metadata } from "next";
import { Suspense } from "react";
import { DiscoverFeed, discoverView, readDiscoverFilters } from "@/components/discover/DiscoverFeed";
import { readPhrase } from "@/lib/discover/phrases";
import { SectionPage } from "@/components/shell/SectionPage";

export const metadata: Metadata = {
  title: "Discover",
};

export default function DiscoverPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; q?: string; age?: string; place?: string; skill?: string; discipline?: string; interest?: string; experience?: string; availability?: string; looking?: string; type?: string; status?: string; sort?: string }>;
}) {
  return (
    <Suspense fallback={null}>
      <DiscoverPageContent searchParams={searchParams} />
    </Suspense>
  );
}

async function DiscoverPageContent({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; q?: string; age?: string; place?: string; skill?: string; discipline?: string; interest?: string; experience?: string; availability?: string; looking?: string; type?: string; status?: string; sort?: string }>;
}) {
  const params = await searchParams;
  const read = readDiscoverFilters(params);
  const phrase = readPhrase(read.q);
  const filters = phrase ? { ...read, q: phrase.q, skill: phrase.skill || read.skill } : read;
  const view = phrase ? discoverView(phrase.view) : discoverView(params.view);
  return (
    <SectionPage
      className="discover-page"
      editorial
      title="Discover"
      lede="Look through people, projects, and ideas. Posts are the written feed. Reels are the photo posts. Reading does not need an account."
    >
      <DiscoverFeed view={view} filters={filters} phraseNote={phrase?.note ?? null} />
    </SectionPage>
  );
}
