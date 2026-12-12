/** Explore uses explicit searches because some instances ignore trending categories. */
export const TOPICS = [
  {
    id: "music",
    label: "Music",
    query: "new music videos",
    path: "M9 17V5l12-2v12M9 9l12-2M9 17a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0M21 15a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0",
  },
  {
    id: "gaming",
    label: "Gaming",
    query: "gaming gameplay",
    path: "M7 6h10c2 0 3 2 4 6l1 5c.3 2.5-2 3.5-4 1.5L15 15H9l-3 3.5c-2 2-4.3 1-4-1.5l1-5c1-4 2-6 4-6ZM6 10.5h4M8 8.5v4M15 11.5h.2M17 9.5h.2",
  },
  {
    id: "movies",
    label: "Movies",
    query: "new movie trailers",
    path: "M3 9h18v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM3 9 2 5l18-3 1 4-18 3ZM7 4.5l3 3M13 3.5l3 3",
  },
  {
    id: "sports",
    label: "Sports",
    query: "sports highlights",
    path: "M7 3h10v6a5 5 0 0 1-10 0zM7 5H3v2a5 5 0 0 0 5 5M17 5h4v2a5 5 0 0 1-5 5M12 14v4m-5 3h10m-9 0 1-3h6l1 3",
  },
  {
    id: "technology",
    label: "Technology",
    query: "tech reviews",
    path: "M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3",
  },
  {
    id: "podcasts",
    label: "Podcasts",
    query: "podcast full episodes",
    path: "M8 6a4 4 0 1 1 8 0v5a4 4 0 1 1-8 0zM4 10v1a8 8 0 0 0 16 0v-1M12 19v3M9 22h6",
  },
] as const;

export type HomeTopic = (typeof TOPICS)[number];

export function getTopic(id: string | null) {
  return TOPICS.find((topic) => topic.id === id);
}
