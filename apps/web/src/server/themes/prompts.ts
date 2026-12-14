import type { LlmMessage } from "@/server/llm/client";

/**
 * Prompts sent to the local LLM. They are written in French because the
 * themes are named in French; the JSON keys stay in English. They follow the
 * trial that validated the method: durable themes, titles before names, theme
 * examples repeated as anchors so the steps agree with each other.
 */

/** Reserved id of the "Other" group in the classification answers. */
export const OTHER_THEME_ID = "other";

export type ThemeForPrompt = {
  slug: string;
  name: string;
  description: string;
  examples: readonly string[];
};

export type ChannelForPrompt = {
  name: string;
  views: number;
  description: string;
  titles: readonly string[];
};

const TITLE_MAX_LENGTH = 70;

function shortTitles(titles: readonly string[], count: number): string {
  return titles
    .slice(0, count)
    .map((title) => title.slice(0, TITLE_MAX_LENGTH))
    .join(" | ");
}

function channelSummaryLine(channel: ChannelForPrompt): string {
  return `- ${channel.name} (${channel.views} vues) : ${shortTitles(channel.titles, 3)}`;
}

export function describeThemesForPrompt(
  themes: readonly ThemeForPrompt[],
): string {
  return [
    ...themes.map((theme) => {
      const examples =
        theme.examples.length > 0
          ? ` Exemples : ${theme.examples.slice(0, 8).join(", ")}.`
          : "";
      const description = theme.description ? ` — ${theme.description}` : "";
      return `- ${theme.slug} : ${theme.name}${description}${examples}`;
    }),
    `- ${OTHER_THEME_ID} : Autre — aucun thème ne convient vraiment`,
  ].join("\n");
}

/**
 * Without these two rules the LLM cuts one scene of creators by video format
 * ("Tests & expériences" beside "Divertissement"), and channels that mix
 * formats land on either side.
 */
const UNIVERSE_NOT_FORMAT =
  "un thème est un univers ou un domaine (ce dont parlent les vidéos, ou la scène de créateurs à laquelle la chaîne appartient), jamais un format de vidéo : tests, défis, expériences, réactions, vlogs, lives, podcasts ou interviews sont des formats que les mêmes créateurs mélangent";
const COLLABORATIONS_RULE =
  "des créateurs qui collaborent souvent (cités dans les titres avec « ft. », « avec », « with » ou @) appartiennent au même thème";

const THEME_LIST_FORMAT =
  'Réponds uniquement en JSON : {"themes":[{"id":"slug-court","name":"…","description":"une phrase","examples":["jusqu\'à 8 chaînes de la liste"]}]}';

export function buildTaxonomyMessages(
  channels: readonly ChannelForPrompt[],
  keptThemes: readonly ThemeForPrompt[],
): LlmMessage[] {
  const rules = [
    "Tu organises la page d'accueil d'un lecteur YouTube personnel : chaque thème deviendra une rangée de vidéos.",
    "On te donne les chaînes que l'utilisateur regarde, avec son nombre de vues et 3 titres récents. Propose entre 10 et 16 thèmes.",
    "Règles :",
    "- des thèmes durables, encore valables dans un an : un genre ou un domaine, jamais l'actualité d'un seul jeu, film ou événement ;",
    `- ${UNIVERSE_NOT_FORMAT} ;`,
    `- ${COLLABORATIONS_RULE} ;`,
    "- un thème « Jeux vidéo » large pour les créateurs gaming variés ; ne crée un sous-thème de jeu vidéo que s'il réunit beaucoup de vues à lui seul ;",
    "- couvre aussi les petits centres d'intérêt nets (au moins 3 chaînes qui vont ensemble), même peu regardés ;",
    "- noms courts en français (1 à 3 mots), thèmes distincts qui se chevauchent peu ;",
    "- pas de thème « Découverte » ni « Autre » ;",
    "- appuie-toi sur les titres des vidéos plus que sur le nom des chaînes.",
  ];
  if (keptThemes.length > 0) {
    rules.push(
      "L'utilisateur a déjà ces thèmes, qu'il garde tels quels : ne les repropose pas et n'en fais pas de doublon, complète-les.",
      describeThemesForPrompt(keptThemes).split("\n").slice(0, -1).join("\n"),
    );
  }
  rules.push(THEME_LIST_FORMAT);
  return [
    { role: "system", content: rules.join("\n") },
    {
      role: "user",
      content: `Chaînes regardées (${channels.length}) :\n${channels.map(channelSummaryLine).join("\n")}`,
    },
  ];
}

/** Key of the n-th channel (0-based) in a classification request. */
export function classificationKey(index: number): string {
  return `c${index + 1}`;
}

function channelCard(channel: ChannelForPrompt, index: number): string {
  const lines = [`${classificationKey(index)} — ${channel.name}`];
  if (channel.description) lines.push(`Description : ${channel.description}`);
  lines.push(
    channel.titles.length > 0
      ? `Titres récents : ${channel.titles.join(" | ")}`
      : "Titres récents : (inconnus)",
  );
  return lines.join("\n");
}

export function buildClassificationMessages(
  themes: readonly ThemeForPrompt[],
  channels: readonly ChannelForPrompt[],
): LlmMessage[] {
  return [
    {
      role: "system",
      content: [
        "Tu ranges des chaînes YouTube dans des thèmes. Thèmes possibles (id : nom — description. Exemples) :",
        describeThemesForPrompt(themes),
        "",
        "Pour chaque chaîne :",
        "- theme : l'id du thème principal, d'après ses titres récents et sa description plus que son nom ;",
        "- theme2 : l'id d'un second thème seulement si une part nette de ses vidéos y appartient, sinon null ;",
        "- confidence : entre 0 et 1, pour le thème principal. Si tu n'as que le nom et que tu ne connais pas la chaîne, mets une confiance basse.",
        "Une chaîne citée en exemple d'un thème va dans ce thème.",
        "Range une chaîne selon son univers, pas selon le format de ses vidéos : une chaîne qui mélange tests, défis et vlogs va dans le thème de sa scène de créateurs.",
        "Les créateurs cités dans ses titres (« ft. », « avec », « with », @) sont un fort indice : s'ils sont en exemple d'un thème, c'est probablement le bon.",
        'Réponds uniquement en JSON, une entrée par chaîne : {"c1":{"theme":"id","theme2":null,"confidence":0.9},"c2":…}',
      ].join("\n"),
    },
    { role: "user", content: channels.map(channelCard).join("\n\n") },
  ];
}

export type VideoForPrompt = {
  channel: string;
  /** Ids of the themes the channel itself is in, main one first. */
  channelThemes: readonly string[];
  title: string;
  durationSeconds: number | null;
  live: boolean;
};

/** Key of the n-th video (0-based) in a video classification request. */
export function videoClassificationKey(index: number): string {
  return `v${index + 1}`;
}

function videoLine(video: VideoForPrompt, index: number): string {
  const length = video.live
    ? "en direct"
    : video.durationSeconds !== null
      ? `${Math.max(1, Math.round(video.durationSeconds / 60))} min`
      : "durée inconnue";
  const channel =
    video.channelThemes.length > 0
      ? `${video.channel} [${video.channelThemes.join(", ")}]`
      : video.channel;
  return `${videoClassificationKey(index)} — ${channel} : ${video.title.slice(0, 120)} (${length})`;
}

/**
 * Sorts videos, not channels: one channel can post a produced video and a
 * game stream. Each video comes with its channel's themes as the default,
 * since a title often hides what a video is (a Counter-Strike creator's "I
 * let an AI coach me"); the LLM moves it only when the title or the format
 * clearly shows another genre. The themes come without their example
 * channels, which pulled every video of a channel into one theme.
 */
export function buildVideoClassificationMessages(
  themes: readonly ThemeForPrompt[],
  videos: readonly VideoForPrompt[],
): LlmMessage[] {
  return [
    {
      role: "system",
      content: [
        "Tu ranges des vidéos YouTube dans les rangées de la page d'accueil d'un lecteur YouTube personnel. Thèmes possibles (id : nom — description) :",
        describeThemesForPrompt(
          themes.map((theme) => ({ ...theme, examples: [] })),
        ),
        "",
        "Pour chaque vidéo, donne l'id du thème qui correspond à cette vidéo-là, d'après son titre, sa durée et sa chaîne.",
        "Entre crochets après le nom de la chaîne, les ids des thèmes où elle est rangée : c'est le choix par défaut, car un titre seul cache souvent ce qu'est la vidéo (chez un joueur de Counter-Strike, « j'ai laissé une IA me coacher » est une vidéo de Counter-Strike). Choisis un autre thème seulement quand le titre, la durée ou le format montrent clairement un autre genre de vidéo : un live ou une rediffusion, un clip musical, une recette, un voyage raconté.",
        "Respecte la description d'un thème, y compris ce qu'elle exclut.",
        "Range d'après le genre de la vidéo plutôt que d'après son sujet du moment : le défi, le concept, la sortie entre amis ou l'histoire racontée par un youtubeur va avec les vidéos du même genre, même s'il y est question de nourriture, d'un voyage ou d'un lieu ; un thème de sujet (cuisine, voyage, automobile…) reçoit les vidéos faites pour ce sujet : recettes, guides, essais, récits. Une partie de jeu vidéo va dans un thème de jeu vidéo.",
        "Un live ou une rediffusion de live (plus de deux heures, « live », « VOD », « rediff ») est un stream : il ne va jamais dans un thème dont la description exclut les streams ; range-le d'après ce qu'on y fait (une partie de jeu va dans un thème de jeu vidéo).",
        `Si aucun thème ne convient, réponds « ${OTHER_THEME_ID} ».`,
        'Réponds uniquement en JSON, une entrée par vidéo : {"v1":"id","v2":…}',
      ].join("\n"),
    },
    { role: "user", content: videos.map(videoLine).join("\n") },
  ];
}

export function buildMissingThemesMessages(
  themes: readonly ThemeForPrompt[],
  channels: readonly ChannelForPrompt[],
): LlmMessage[] {
  return [
    {
      role: "system",
      content: [
        "Tu organises la page d'accueil d'un lecteur YouTube personnel. Voici les thèmes actuels :",
        describeThemesForPrompt(themes),
        "",
        "Les chaînes qu'on te donne n'y trouvent pas bien leur place.",
        "Propose de 0 à 8 nouveaux thèmes durables, chacun couvrant au moins 3 de ces chaînes : un genre ou un domaine, ni un événement ni un format de vidéo (tests, défis, réactions, vlogs, lives, podcasts).",
        "Ne recrée pas un thème existant. Noms courts en français (1 à 3 mots).",
        THEME_LIST_FORMAT,
      ].join("\n"),
    },
    {
      role: "user",
      content: `Chaînes mal classées (${channels.length}) :\n${channels.map(channelSummaryLine).join("\n")}`,
    },
  ];
}
