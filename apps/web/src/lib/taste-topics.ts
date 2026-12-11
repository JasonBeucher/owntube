/** Same limits as the server keeps for `tasteKeywords`. */
export const MAX_TASTE_TOPICS = 24;
export const MAX_TASTE_TOPIC_LENGTH = 80;

export const SUGGESTED_TASTE_TOPICS: readonly string[] = [
  "linux",
  "cooking",
  "gaming",
  "music",
  "tech",
  "science",
  "history",
  "cars",
  "DIY",
  "movies",
  "photography",
  "fitness",
  "travel",
  "art",
];

/** Topics typed in one go: "jazz guitar, retro gaming; kubernetes". */
export function splitTopics(raw: string): string[] {
  return raw
    .split(/[,;\n]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function topicKey(topic: string): string {
  return topic.trim().toLowerCase();
}

export function hasTopic(topics: readonly string[], topic: string): boolean {
  const key = topicKey(topic);
  return topics.some((existing) => topicKey(existing) === key);
}

/**
 * Trimmed and shortened like the server stores them, first spelling kept on
 * case-insensitive duplicates, capped at the stored maximum.
 */
export function mergeTopics(
  ...lists: readonly (readonly string[])[]
): string[] {
  const seen = new Set<string>();
  const merged: string[] = [];
  for (const list of lists) {
    for (const raw of list) {
      const topic = raw.trim().slice(0, MAX_TASTE_TOPIC_LENGTH);
      const key = topicKey(topic);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      merged.push(topic);
      if (merged.length >= MAX_TASTE_TOPICS) return merged;
    }
  }
  return merged;
}

/** Removes a selected topic, or adds it while there is room. */
export function toggleTopic(
  selected: readonly string[],
  topic: string,
): string[] {
  if (hasTopic(selected, topic)) {
    const key = topicKey(topic);
    return selected.filter((existing) => topicKey(existing) !== key);
  }
  return mergeTopics(selected, [topic]);
}

/**
 * Chips offered on the topics step: the suggestions, then the user's own
 * topics, which stay listed after being unselected so they can be picked again.
 */
export function topicChoices(
  suggestions: readonly string[],
  own: readonly string[],
): string[] {
  const choices = [...suggestions];
  for (const topic of own) {
    if (!hasTopic(choices, topic)) choices.push(topic);
  }
  return choices;
}
