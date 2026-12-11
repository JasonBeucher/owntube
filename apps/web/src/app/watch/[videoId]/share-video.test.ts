import { describe, expect, it, vi } from "vitest";
import { shareLink } from "@/app/watch/[videoId]/share-video";

const target = { url: "https://tube.example/watch/abcdefghijk", title: "A" };

function abortError(): Error {
  const error = new Error("Share canceled");
  error.name = "AbortError";
  return error;
}

describe("shareLink", () => {
  it("uses the share sheet when there is one", async () => {
    const share = vi.fn(async () => {});
    const copy = vi.fn(async () => {});
    await expect(shareLink(target, { share, copy })).resolves.toBe("shared");
    expect(share).toHaveBeenCalledWith(target);
    expect(copy).not.toHaveBeenCalled();
  });

  it("does nothing more when the viewer closes the sheet", async () => {
    const copy = vi.fn(async () => {});
    const share = vi.fn(async () => {
      throw abortError();
    });
    await expect(shareLink(target, { share, copy })).resolves.toBe("dismissed");
    expect(copy).not.toHaveBeenCalled();
  });

  it("copies the link when the sheet can't open", async () => {
    const copy = vi.fn(async () => {});
    const share = vi.fn(async () => {
      throw new Error("NotAllowedError");
    });
    await expect(shareLink(target, { share, copy })).resolves.toBe("copied");
    expect(copy).toHaveBeenCalledWith(target.url);
  });

  it("copies the link without a share sheet", async () => {
    const copy = vi.fn(async () => {});
    await expect(shareLink(target, { copy })).resolves.toBe("copied");
  });

  it("fails when the copy is refused or impossible", async () => {
    const copy = vi.fn(async () => {
      throw new Error("denied");
    });
    await expect(shareLink(target, { copy })).resolves.toBe("failed");
    await expect(shareLink(target, {})).resolves.toBe("failed");
  });
});
