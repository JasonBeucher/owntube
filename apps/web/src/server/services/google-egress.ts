import http from "node:http";
import https from "node:https";
import type { Duplex } from "node:stream";
import tls from "node:tls";

/**
 * Connections to Google's video hosts through the `google-egress` relay
 * (`scripts/google-egress.ts`), which reaches them over IPv6 when the server
 * itself only has IPv4.
 */

const TUNNEL_TIMEOUT_MS = 3_000;

/**
 * The relay named by `GOOGLE_EGRESS_PROXY` (`http://host:port`). Null when
 * unset or when it is not a plain http address.
 */
export function googleEgressProxyFromEnv(
  value: string | undefined,
): { host: string; port: number } | null {
  const raw = value?.trim();
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" || !url.hostname) return null;
  const port = url.port ? Number(url.port) : 80;
  return { host: url.hostname, port };
}

type ConnectionCallback = (error: Error | null, stream: Duplex) => void;

/** An HTTPS agent whose connections are tunnels opened by the relay. */
class TunnelAgent extends https.Agent {
  constructor(
    private readonly relay: { host: string; port: number },
    options: https.AgentOptions,
  ) {
    super(options);
  }

  override createConnection(
    options: http.ClientRequestArgs & { servername?: string },
    callback?: ConnectionCallback,
  ): undefined {
    const host = options.host ?? "";
    const target = `${host}:${options.port ?? 443}`;
    const fail = (error: Error) =>
      // Node's agent only reads the error when there is one.
      callback?.(error, undefined as unknown as Duplex);
    const request = http.request({
      host: this.relay.host,
      port: this.relay.port,
      method: "CONNECT",
      path: target,
      headers: { host: target },
      agent: false,
      timeout: TUNNEL_TIMEOUT_MS,
    });
    request.once("timeout", () =>
      request.destroy(new Error("google-egress did not answer")),
    );
    request.once("error", fail);
    request.once("connect", (response, socket) => {
      request.off("error", fail);
      socket.setTimeout(0);
      if (response.statusCode !== 200) {
        socket.destroy();
        fail(new Error(`google-egress refused the tunnel to ${host}`));
        return;
      }
      callback?.(
        null,
        tls.connect({ socket, servername: options.servername || host }),
      );
    });
    request.end();
    return undefined;
  }
}

export function createGoogleEgressAgent(
  relay: { host: string; port: number },
  options: https.AgentOptions,
): https.Agent {
  return new TunnelAgent(relay, options);
}
