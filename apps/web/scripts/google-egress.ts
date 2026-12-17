/**
 * Outbound relay to Google's video hosts over IPv6, for a server whose own
 * network is IPv4 only. Google picks the cache that serves a reader from the
 * reader's address, and an address can be mapped to caches on another
 * continent while the same line's IPv6 gets the ones next door. Run in a
 * container that also has a foot on the LAN, where the router hands out IPv6
 * (`google-egress` in docker-compose.unraid.yml). It only opens tunnels
 * (HTTP CONNECT) to port 443 of the hosts listed below, for the containers
 * of this machine.
 */
import dns from "node:dns/promises";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import type { Duplex } from "node:stream";

const PORT = Number.parseInt(process.env.GOOGLE_EGRESS_PORT ?? "8889", 10);
const CONNECT_TIMEOUT_MS = 2_500;
const ALLOWED_HOST = /^[a-z0-9-]+\.googlevideo\.com$/;

/** Docker's bridge networks live in 172.16.0.0/12. */
function isContainerAddress(address: string | undefined): boolean {
  const parts = (address ?? "").replace(/^::ffff:/, "").split(".");
  if (parts.length !== 4) return false;
  const [first, second] = parts.map(Number);
  return first === 172 && second >= 16 && second <= 31;
}

function connect(options: net.NetConnectOpts): Promise<net.Socket> {
  return new Promise((resolve, reject) => {
    const socket = net.connect(options);
    const timer = setTimeout(
      () => socket.destroy(new Error("connect timeout")),
      CONNECT_TIMEOUT_MS,
    );
    socket.once("connect", () => {
      clearTimeout(timer);
      socket.off("error", reject);
      resolve(socket);
    });
    socket.once("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

let lastFamily: 0 | 4 | 6 = 0;

/** IPv6 first; IPv4 when the host has no IPv6 address or it cannot be reached. */
async function connectOut(host: string): Promise<net.Socket> {
  try {
    const [address] = await dns.resolve6(host);
    if (address) {
      const socket = await connect({ host: address, port: 443, family: 6 });
      lastFamily = 6;
      return socket;
    }
  } catch {
    // IPv4 below.
  }
  const socket = await connect({ host, port: 443, family: 4 });
  lastFamily = 4;
  return socket;
}

function answer(request: http.IncomingMessage, response: http.ServerResponse) {
  if (request.url === "/healthz") {
    response.writeHead(200, { "content-type": "text/plain" });
    response.end(`ok lastFamily=${lastFamily}\n`);
    return;
  }
  response.writeHead(405, { "content-type": "text/plain" });
  response.end("CONNECT only\n");
}

function tunnel(request: http.IncomingMessage, client: Duplex, head: Buffer) {
  const refuse = (status: number, reason: string) => {
    client.end(`HTTP/1.1 ${status} ${reason}\r\n\r\n`);
  };
  client.on("error", () => {});
  const match = /^([a-z0-9.-]+):443$/i.exec(request.url ?? "");
  const host = match?.[1]?.toLowerCase();
  if (
    !host ||
    !ALLOWED_HOST.test(host) ||
    !isContainerAddress(request.socket.remoteAddress)
  ) {
    refuse(403, "Forbidden");
    return;
  }
  connectOut(host).then(
    (upstream) => {
      upstream.on("error", () => client.destroy());
      upstream.on("close", () => client.destroy());
      client.on("close", () => upstream.destroy());
      upstream.setNoDelay(true);
      client.write("HTTP/1.1 200 Connection Established\r\n\r\n");
      if (head.length > 0) upstream.write(head);
      upstream.pipe(client);
      client.pipe(upstream);
    },
    () => refuse(502, "Bad Gateway"),
  );
}

/**
 * The container's addresses on Docker's bridges, never the LAN side, and the
 * loopback for the health check.
 */
const listenAddresses = [
  "127.0.0.1",
  ...Object.values(os.networkInterfaces())
    .flatMap((entries) => entries ?? [])
    .filter((entry) => entry.family === "IPv4")
    .map((entry) => entry.address)
    .filter(isContainerAddress),
];

for (const address of listenAddresses) {
  const server = http.createServer(answer);
  server.on("connect", tunnel);
  server.listen(PORT, address, () => {
    console.log(`google-egress listening on ${address}:${PORT}`);
  });
}
