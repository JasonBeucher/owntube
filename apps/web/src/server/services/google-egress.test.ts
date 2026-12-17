import { describe, expect, it } from "vitest";
import { googleEgressProxyFromEnv } from "@/server/services/google-egress";

describe("googleEgressProxyFromEnv", () => {
  it("reads the relay's host and port", () => {
    expect(googleEgressProxyFromEnv("http://google-egress:8889")).toEqual({
      host: "google-egress",
      port: 8889,
    });
    expect(googleEgressProxyFromEnv(" http://172.18.0.4:3128/ ")).toEqual({
      host: "172.18.0.4",
      port: 3128,
    });
  });

  it("defaults to port 80", () => {
    expect(googleEgressProxyFromEnv("http://relay")).toEqual({
      host: "relay",
      port: 80,
    });
  });

  it("is off when unset, empty or not a plain http address", () => {
    for (const value of [
      undefined,
      "",
      "   ",
      "google-egress:8889",
      "https://google-egress:8889",
      "socks5://google-egress:1080",
    ]) {
      expect(googleEgressProxyFromEnv(value)).toBeNull();
    }
  });
});
