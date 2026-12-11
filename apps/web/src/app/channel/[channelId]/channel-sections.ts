/** Sections of a channel page, in tab order. Videos is the default. */
export const CHANNEL_SECTIONS = [
  { value: "videos", label: "Videos" },
  { value: "shorts", label: "Shorts" },
  { value: "about", label: "About" },
] as const;

export type ChannelSection = (typeof CHANNEL_SECTIONS)[number]["value"];

/** The section a `tab` parameter names; anything else opens the videos. */
export function parseChannelSection(
  value: string | null | undefined,
): ChannelSection {
  const match = CHANNEL_SECTIONS.find((section) => section.value === value);
  return match?.value ?? "videos";
}

/**
 * The page's address showing a section. The default section carries no
 * `tab` parameter, so the plain channel link stays the canonical one; other
 * parameters are kept.
 */
export function channelSectionHref(
  pathname: string,
  search: string,
  section: ChannelSection,
): string {
  const params = new URLSearchParams(search);
  if (section === "videos") params.delete("tab");
  else params.set("tab", section);
  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}
