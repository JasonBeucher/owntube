/**
 * Layout shared by the channel page, its loading state and its error state,
 * so the page doesn't jump when it arrives.
 */

/** Hero height on wide screens; the tabs tuck under its faded bottom edge. */
export const HERO_FRAME = "md:h-[clamp(440px,40vw,560px)]";

/**
 * The hero's text column: under the header on phones, at the bottom of the
 * artwork on wide screens, kept above the fade into the page.
 */
export const HERO_COPY =
  "gutter flex flex-col gap-3.5 pt-[72px] pb-7 md:h-full md:max-w-[min(640px,60%)] md:justify-end md:gap-4 md:pt-[104px] md:pb-28";

/** Fades the artwork into the page where the tabs start. */
export const HERO_FADE =
  "absolute inset-x-0 bottom-0 -z-10 hidden h-[24%] bg-gradient-to-t from-bg to-transparent md:block";

/** Tabs and the section under the hero. */
export const CONTENT_FRAME =
  "gutter relative mt-2 flex flex-col gap-6 md:-mt-12 md:gap-8";

export const VIDEO_GRID =
  "grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-x-4 gap-y-7";

export const SHORTS_GRID =
  "grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-[repeat(auto-fill,minmax(168px,1fr))] sm:gap-x-4";
