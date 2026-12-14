import { describe, expect, it } from "vitest";
import {
  buildClassificationMessages,
  buildMissingThemesMessages,
  buildTaxonomyMessages,
  buildVideoClassificationMessages,
  type ChannelForPrompt,
  type ThemeForPrompt,
} from "@/server/themes/prompts";

const gaming: ThemeForPrompt = {
  slug: "jeux-video",
  name: "Jeux vidéo",
  description: "Créateurs gaming variés",
  examples: ["GOTAGA", "Wankil"],
};

const gotaga: ChannelForPrompt = {
  name: "GOTAGA",
  views: 107,
  description: "Former pro player on Call of Duty.",
  titles: ["the WORST GTA 6 player...", "BACK ON LAN", "I am SCREWED..."],
};

describe("buildTaxonomyMessages", () => {
  it("lists channels with views and three titles", () => {
    const [system, user] = buildTaxonomyMessages([gotaga], []);
    expect(system?.content).toContain("entre 10 et 16 thèmes");
    expect(system?.content).toContain("jamais un format de vidéo");
    expect(system?.content).toContain("collaborent souvent");
    expect(system?.content).not.toContain("déjà ces thèmes");
    expect(user?.content).toBe(
      "Chaînes regardées (1) :\n- GOTAGA (107 vues) : the WORST GTA 6 player... | BACK ON LAN | I am SCREWED...",
    );
  });

  it("gives the themes the user keeps, without the Other line", () => {
    const [system] = buildTaxonomyMessages([gotaga], [gaming]);
    expect(system?.content).toContain(
      "- jeux-video : Jeux vidéo — Créateurs gaming variés Exemples : GOTAGA, Wankil.",
    );
    expect(system?.content).not.toContain("Autre — aucun thème");
  });
});

describe("buildClassificationMessages", () => {
  it("numbers channels and lists themes with the Other group", () => {
    const [system, user] = buildClassificationMessages(
      [gaming],
      [gotaga, { name: "Inconnue", views: 0, description: "", titles: [] }],
    );
    expect(system?.content).toContain("- other : Autre");
    expect(system?.content).toContain("pas selon le format de ses vidéos");
    expect(user?.content).toBe(
      [
        "c1 — GOTAGA",
        "Description : Former pro player on Call of Duty.",
        "Titres récents : the WORST GTA 6 player... | BACK ON LAN | I am SCREWED...",
        "",
        "c2 — Inconnue",
        "Titres récents : (inconnus)",
      ].join("\n"),
    );
  });
});

describe("buildMissingThemesMessages", () => {
  it("asks for new themes beside the current ones", () => {
    const [system, user] = buildMissingThemesMessages([gaming], [gotaga]);
    expect(system?.content).toContain("de 0 à 8 nouveaux thèmes");
    expect(system?.content).toContain("ni un format de vidéo");
    expect(system?.content).toContain("- jeux-video : Jeux vidéo");
    expect(user?.content).toContain("Chaînes mal classées (1)");
  });
});

describe("buildVideoClassificationMessages", () => {
  it("gives each video its channel's themes as the default", () => {
    const [system, user] = buildVideoClassificationMessages(
      [gaming],
      [
        {
          channel: "Roknar",
          channelThemes: ["tir-competitif", "jeux-video"],
          title: "J'ai laissé une IA me coacher (j'obéis à tout)",
          durationSeconds: 1260,
          live: false,
        },
        {
          channel: "Inconnu",
          channelThemes: [],
          title: "Un live",
          durationSeconds: null,
          live: true,
        },
      ],
    );
    expect(user?.content).toBe(
      [
        "v1 — Roknar [tir-competitif, jeux-video] : J'ai laissé une IA me coacher (j'obéis à tout) (21 min)",
        "v2 — Inconnu : Un live (en direct)",
      ].join("\n"),
    );
    expect(system?.content).toContain("c'est le choix par défaut");
    // Example channels would pull every video of a channel into one theme.
    expect(system?.content).not.toContain("GOTAGA");
  });
});
