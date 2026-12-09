export type CloudflareCredentials = {
  origin: string;
  clientId: string;
  clientSecret: string;
};

export function parseCloudflareCredentials(
  input: unknown,
): CloudflareCredentials | null {
  if (!input || typeof input !== "object") return null;
  const credentials = input as Partial<CloudflareCredentials>;
  if (
    typeof credentials.origin !== "string" ||
    typeof credentials.clientId !== "string" ||
    typeof credentials.clientSecret !== "string" ||
    !credentials.clientId ||
    !credentials.clientSecret ||
    credentials.clientId.length > 512 ||
    credentials.clientSecret.length > 512 ||
    /\s/.test(credentials.clientId + credentials.clientSecret)
  ) {
    return null;
  }
  try {
    const origin = new URL(credentials.origin);
    if (origin.protocol !== "https:" || origin.origin !== credentials.origin) {
      return null;
    }
    return credentials as CloudflareCredentials;
  } catch {
    return null;
  }
}

/** Access credentials belong to one HTTPS origin, never an upstream host. */
export function cloudflareAccessHeaders(
  url: string,
  credentials: CloudflareCredentials | null,
): Record<string, string> {
  if (!credentials) return {};
  try {
    const target = new URL(url);
    if (
      target.protocol !== "https:" ||
      target.origin !== credentials.origin ||
      target.username ||
      target.password
    ) {
      return {};
    }
    return {
      "CF-Access-Client-Id": credentials.clientId,
      "CF-Access-Client-Secret": credentials.clientSecret,
    };
  } catch {
    return {};
  }
}

type ResponseLike = {
  url: string;
  headers: {
    forEach: (callback: (value: string, name: string) => void) => void;
  };
};

/**
 * True when a response comes from Cloudflare Access rather than owntube: its
 * login page (fetch follows the redirect) or an Access header. Any other
 * non-JSON answer is a plain server error.
 */
export function isCloudflareAccessResponse(response: ResponseLike): boolean {
  try {
    const url = new URL(response.url);
    if (
      url.hostname === "cloudflareaccess.com" ||
      url.hostname.endsWith(".cloudflareaccess.com") ||
      url.pathname.startsWith("/cdn-cgi/access/")
    ) {
      return true;
    }
  } catch {
    // An empty response URL says nothing either way; the headers still can.
  }
  let fromAccess = false;
  response.headers.forEach((_value, name) => {
    if (name.toLowerCase().startsWith("cf-access")) fromAccess = true;
  });
  return fromAccess;
}
