/**
 * Quick searches offered on the home page. They are plain searches on the
 * video sources, not curated categories, and the page says so.
 */
export const TOPICS = [
  { id: "music", label: "Music", query: "new music videos" },
  { id: "gaming", label: "Gaming", query: "gaming gameplay" },
  { id: "movies", label: "Movies", query: "new movie trailers" },
  { id: "sports", label: "Sports", query: "sports highlights" },
  { id: "technology", label: "Technology", query: "tech reviews" },
  { id: "podcasts", label: "Podcasts", query: "podcast full episodes" },
] as const;

export type HomeTopic = (typeof TOPICS)[number];

export function getTopic(id: string | null): HomeTopic | undefined {
  return TOPICS.find((topic) => topic.id === id);
}
