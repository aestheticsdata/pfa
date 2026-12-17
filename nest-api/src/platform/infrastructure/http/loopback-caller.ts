import type { Request } from "express";

/**
 * Any of these means the request came through a proxy: nginx sets the first two on every `/api/`
 * request it forwards, and Next's dev rewrite sets `x-forwarded-for`. A client can add more of
 * them, never remove the ones nginx appends.
 */
const FORWARDING_HEADERS = ["x-forwarded-for", "x-real-ip", "forwarded"] as const;

/** IPv4 loopback is the whole of 127/8; Node reports it bare or IPv4-mapped on a dual-stack socket. */
export function isLoopbackAddress(address: string | undefined): boolean {
  if (!address) {
    return false;
  }
  const v4 = address.startsWith("::ffff:") ? address.slice("::ffff:".length) : address;
  return address === "::1" || /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(v4);
}

/**
 * A process on this machine talking to the API directly, not through nginx (PFA-316). **The
 * socket, never `req.ip`**: every public request reaches the API from nginx over loopback too, and
 * with `trust proxy` `req.ip` is read out of `X-Forwarded-For`. So both halves: a loopback socket,
 * and no sign of a proxy in front of it.
 */
export function isDirectLoopbackCaller(req: Pick<Request, "headers" | "socket">): boolean {
  if (FORWARDING_HEADERS.some((header) => req.headers[header] !== undefined)) {
    return false;
  }
  return isLoopbackAddress(req.socket?.remoteAddress);
}
