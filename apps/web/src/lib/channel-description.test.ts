import { describe, expect, it } from "vitest";
import { cleanChannelDescription } from "@/lib/channel-description";

describe("cleanChannelDescription", () => {
  it("drops social and contact lines", () => {
    expect(
      cleanChannelDescription(
        "Former pro player on Call of Duty.\n➜ Twitch : twitch.tv/x\n➜ Instagram : www.instagram.com/x\nContact: pro@x.fr\nOwner of Gentle Mates.",
      ),
    ).toBe("Former pro player on Call of Duty. Owner of Gentle Mates.");
  });

  it("collapses bullets and whitespace", () => {
    expect(cleanChannelDescription("Tech  •  tests\n\n|  PC")).toBe(
      "Tech tests PC",
    );
  });

  it("cuts at the given length", () => {
    expect(cleanChannelDescription("a".repeat(300), 10)).toBe("a".repeat(10));
  });

  it("returns an empty string without a description", () => {
    expect(cleanChannelDescription(undefined)).toBe("");
    expect(cleanChannelDescription("https://only-a-link.example")).toBe("");
  });
});
