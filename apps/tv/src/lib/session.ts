import Constants from "expo-constants";
import {
  type CloudflareCredentials,
  cloudflareAccessHeaders,
  parseCloudflareCredentials,
} from "@/lib/cloudflare-access";
import {
  readJson,
  readString,
  removeKey,
  writeJson,
  writeString,
} from "@/lib/storage";

/**
 * Device session: which owntube instance this TV talks to, and the device JWT
 * returned by `auth.deviceLogin` / device pairing. The server reads the token
 * from `Authorization: Bearer` when there is no Auth.js cookie.
 */
const INSTANCE_URL_KEY = "owntube.instance-url";
const TOKEN_KEY = "owntube.device-token";
const CLOUDFLARE_KEY = "owntube.cloudflare-access";

const configuredDefault =
  process.env.EXPO_PUBLIC_OWNTUBE_URL ??
  (Constants.expoConfig?.extra as { owntubeUrl?: string } | undefined)
    ?.owntubeUrl ??
  "https://owntube.spookiss.fr";

const DEFAULT_INSTANCE_URL = normalizeInstanceUrl(configuredDefault);

// Module state so the tRPC fetch wrapper reads both synchronously per request.
let instanceUrl = DEFAULT_INSTANCE_URL;
let token: string | null = null;
let cloudflareCredentials: CloudflareCredentials | null = null;
let onSignedOut: (() => void) | null = null;

/** Trims trailing slashes and assumes http:// when no scheme was typed. */
function normalizeInstanceUrl(input: string): string {
  const trimmed = input.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  return /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
}

export function getInstanceUrl(): string {
  return instanceUrl;
}

export function getToken(): string | null {
  return token;
}

export function getCloudflareCredentials(): CloudflareCredentials | null {
  return Object.keys(getCloudflareHeaders(instanceUrl)).length
    ? cloudflareCredentials
    : null;
}

export function getCloudflareHeaders(url: string): Record<string, string> {
  return cloudflareAccessHeaders(url, cloudflareCredentials);
}

export async function setCloudflareCredentials(
  clientId: string,
  clientSecret: string,
): Promise<void> {
  const credentials = parseCloudflareCredentials({
    origin: new URL(instanceUrl).origin,
    clientId: clientId.trim(),
    clientSecret: clientSecret.trim(),
  });
  if (!credentials) {
    throw new Error(
      "Use an HTTPS server and enter a valid Client ID and Client Secret.",
    );
  }
  await writeJson(CLOUDFLARE_KEY, credentials);
  cloudflareCredentials = credentials;
}

export async function clearCloudflareCredentials(): Promise<void> {
  await removeKey(CLOUDFLARE_KEY);
  cloudflareCredentials = null;
}

/** Reads persisted state; call once before the first request. */
export async function restoreSession(): Promise<{ signedIn: boolean }> {
  const [storedUrl, storedToken, storedCloudflare] = await Promise.all([
    readString(INSTANCE_URL_KEY),
    readString(TOKEN_KEY),
    readJson<unknown>(CLOUDFLARE_KEY, null),
  ]);
  instanceUrl = normalizeInstanceUrl(storedUrl ?? "") || DEFAULT_INSTANCE_URL;
  token = storedToken;
  cloudflareCredentials = parseCloudflareCredentials(storedCloudflare);
  return { signedIn: token !== null };
}

export async function setInstanceUrl(input: string): Promise<string> {
  instanceUrl = normalizeInstanceUrl(input) || DEFAULT_INSTANCE_URL;
  await writeString(INSTANCE_URL_KEY, instanceUrl);
  return instanceUrl;
}

export async function signIn(nextToken: string): Promise<void> {
  token = nextToken;
  await writeString(TOKEN_KEY, nextToken);
}

export async function signOut(): Promise<void> {
  token = null;
  await removeKey(TOKEN_KEY);
  onSignedOut?.();
}

export function setSignedOutListener(listener: (() => void) | null): void {
  onSignedOut = listener;
}
