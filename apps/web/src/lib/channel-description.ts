/** Lines of a channel description that only carry links, socials or contacts. */
const NOISE_LINE =
  /(https?:|www\.|instagram|twitter|tiktok|twitch|discord|facebook|snapchat|patreon|contact|business|e-?mail|pro\s*:|@)/i;

/**
 * Short plain summary of a channel description for the LLM: social and
 * contact lines are dropped, bullets and whitespace collapsed, and the result
 * cut at `maxLength` characters.
 */
export function cleanChannelDescription(
  description: string | undefined | null,
  maxLength = 200,
): string {
  if (!description) return "";
  return description
    .split("\n")
    .filter((line) => !NOISE_LINE.test(line))
    .join(" ")
    .replace(/[➜►▶→•|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength)
    .trim();
}
