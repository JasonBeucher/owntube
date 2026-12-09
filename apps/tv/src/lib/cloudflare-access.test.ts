import assert from "node:assert/strict";
import { test } from "node:test";
import {
  cloudflareAccessHeaders,
  isCloudflareAccessResponse,
  parseCloudflareCredentials,
} from "./cloudflare-access.ts";

const credentials = {
  origin: "https://owntube.example.com",
  clientId: "tv-test.access",
  clientSecret: "test-secret",
};

test("Access headers stay on their configured HTTPS origin", () => {
  assert.deepEqual(
    cloudflareAccessHeaders(
      `${credentials.origin}/api/trpc/auth.deviceLogin`,
      credentials,
    ),
    {
      "CF-Access-Client-Id": credentials.clientId,
      "CF-Access-Client-Secret": credentials.clientSecret,
    },
  );
  for (const url of [
    "https://upstream.example.com/video.mp4",
    "https://owntube.example.com.attacker.test/api/trpc",
    "http://owntube.example.com/api/trpc",
    "https://owntube.example.com:8443/api/trpc",
    "https://user:password@owntube.example.com/api/trpc",
    "/api/trpc",
    "invalid",
  ]) {
    assert.deepEqual(cloudflareAccessHeaders(url, credentials), {}, url);
  }
  assert.deepEqual(cloudflareAccessHeaders(credentials.origin, null), {});
});

test("invalid or insecure persisted Access credentials are ignored", () => {
  assert.deepEqual(parseCloudflareCredentials(credentials), credentials);
  for (const input of [
    null,
    {},
    "invalid",
    { ...credentials, origin: "http://owntube.example.com" },
    { ...credentials, origin: `${credentials.origin}/path` },
    { ...credentials, clientSecret: "" },
    { ...credentials, clientId: 123 },
    { ...credentials, clientSecret: "secret\r\nheader" },
  ]) {
    assert.equal(parseCloudflareCredentials(input), null);
  }
});

test("only Access answers are reported as an Access problem", () => {
  const response = (url: string, headers: Record<string, string> = {}) => ({
    url,
    headers: new Headers(headers),
  });
  assert.equal(
    isCloudflareAccessResponse(
      response(
        "https://team.cloudflareaccess.com/cdn-cgi/access/login/owntube.example.com",
      ),
    ),
    true,
  );
  assert.equal(
    isCloudflareAccessResponse(
      response("https://owntube.example.com/cdn-cgi/access/login"),
    ),
    true,
  );
  assert.equal(
    isCloudflareAccessResponse(
      response("https://owntube.example.com/api/trpc/feed.home", {
        "CF-Access-Domain": "owntube.example.com",
      }),
    ),
    true,
  );
  assert.equal(
    isCloudflareAccessResponse(
      response("https://owntube.example.com/api/trpc/feed.home", {
        "content-type": "text/html",
        "cf-ray": "8f1c2b3a4d5e6f70-CDG",
      }),
    ),
    false,
  );
  assert.equal(isCloudflareAccessResponse(response("")), false);
});
