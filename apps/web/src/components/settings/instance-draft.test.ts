import { describe, expect, it } from "vitest";
import {
  draftFromSaved,
  instancePatch,
  instanceUrlError,
  resolveDraft,
} from "@/components/settings/instance-draft";

describe("instanceUrlError", () => {
  it("accepts http and https addresses, including LAN hosts", () => {
    expect(instanceUrlError("https://piped.example.org")).toBeNull();
    expect(instanceUrlError("http://piped-backend:8080")).toBeNull();
    expect(instanceUrlError("   ")).toBeNull();
  });

  it("rejects bare hosts and other schemes", () => {
    expect(instanceUrlError("piped.example.org")).toMatch(/full address/);
    expect(instanceUrlError("ftp://piped.example.org")).toMatch(/https:\/\//);
  });
});

describe("draftFromSaved", () => {
  it("starts with one empty row when the account has no list", () => {
    expect(draftFromSaved([], undefined)).toEqual({
      rows: [{ id: 0, url: "" }],
      preferredId: null,
    });
  });

  it("marks the saved preferred instance, or the first one", () => {
    expect(draftFromSaved(["https://a", "https://b"], "https://b")).toEqual({
      rows: [
        { id: 0, url: "https://a" },
        { id: 1, url: "https://b" },
      ],
      preferredId: 1,
    });
    expect(draftFromSaved(["https://a"], undefined).preferredId).toBe(0);
  });
});

describe("resolveDraft", () => {
  it("drops blank rows and trailing slashes", () => {
    expect(
      resolveDraft({
        rows: [
          { id: 0, url: " https://a.example/ " },
          { id: 1, url: "" },
          { id: 2, url: "https://b.example" },
        ],
        preferredId: 2,
      }),
    ).toEqual({
      ok: true,
      urls: ["https://a.example", "https://b.example"],
      preferredUrl: "https://b.example",
    });
  });

  it("falls back to the first instance when the preferred row was emptied", () => {
    expect(
      resolveDraft({
        rows: [
          { id: 0, url: "https://a.example" },
          { id: 1, url: "" },
        ],
        preferredId: 1,
      }),
    ).toEqual({
      ok: true,
      urls: ["https://a.example"],
      preferredUrl: "https://a.example",
    });
  });

  it("returns an empty list, meaning the server default, when every row is blank", () => {
    expect(
      resolveDraft({ rows: [{ id: 0, url: " " }], preferredId: 0 }),
    ).toEqual({ ok: true, urls: [], preferredUrl: undefined });
  });

  it("flags invalid and repeated addresses on their own rows", () => {
    const result = resolveDraft({
      rows: [
        { id: 0, url: "https://a.example" },
        { id: 3, url: "https://a.example/" },
        { id: 4, url: "not a url" },
      ],
      preferredId: 0,
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(Object.keys(result.errors)).toEqual(["3", "4"]);
    expect(result.errors[3]).toMatch(/already/);
  });
});

describe("instancePatch", () => {
  it("writes the keys of the edited source only", () => {
    expect(instancePatch("piped", ["https://a"], "https://a")).toEqual({
      pipedBaseUrls: ["https://a"],
      preferredPipedBaseUrl: "https://a",
    });
    expect(instancePatch("invidious", [], undefined)).toEqual({
      invidiousBaseUrls: [],
      preferredInvidiousBaseUrl: undefined,
    });
  });
});
