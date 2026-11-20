/**
 * In-memory login throttle: after `maxFailures` failed attempts from one client within
 * `windowMs`, further attempts are refused until the window has passed since the last
 * failure. A successful login clears the client's record.
 */
export class LoginThrottle {
  private readonly failures = new Map<
    string,
    { count: number; last: number }
  >();

  constructor(
    private readonly maxFailures = 5,
    private readonly windowMs = 15 * 60 * 1000,
  ) {}

  /** Milliseconds until `key` may try again; 0 when allowed */
  retryAfter(key: string, now = Date.now()): number {
    const entry = this.failures.get(key);

    if (!entry) return 0;

    const elapsed = now - entry.last;

    if (elapsed >= this.windowMs) {
      this.failures.delete(key);

      return 0;
    }

    return entry.count >= this.maxFailures ? this.windowMs - elapsed : 0;
  }

  fail(key: string, now = Date.now()): void {
    const entry = this.failures.get(key);
    const count =
      !entry || now - entry.last >= this.windowMs ? 1 : entry.count + 1;

    this.failures.set(key, { count, last: now });
  }

  succeed(key: string): void {
    this.failures.delete(key);
  }
}
