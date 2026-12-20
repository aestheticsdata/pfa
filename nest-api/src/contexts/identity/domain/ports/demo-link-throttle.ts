/** Failed demo-link visits counted per address (PFA-337), so a token cannot be guessed by brute force. */
export abstract class DemoLinkThrottle {
  /** Seconds until the address may try again, or null when it is not locked. */
  abstract retryAfter(ip: string | undefined): Promise<number | null>;
  abstract recordFailure(ip: string | undefined): Promise<void>;
}
