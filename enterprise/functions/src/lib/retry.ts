/**
 * Retry with backoff that respects the server rather than guessing.
 *
 * Every connector in this codebase talks to a system with its own throttling
 * personality: Graph returns Retry-After and means it; Dataverse returns 429 with
 * Retry-After; HubSpot returns 429 with a ten-second window; Workday tends to
 * just get slow. The shared rule is: honour an explicit Retry-After, otherwise
 * exponential backoff with jitter, and never retry a 4xx that is not 408/429.
 *
 * Retrying a 400 forever is how a sync job turns into an incident.
 */

export interface RetryOptions {
  attempts: number;
  baseMs: number;
  maxMs: number;
  /** Status codes worth retrying. 408 timeout, 429 throttled, 5xx. */
  retryOn: (status: number) => boolean;
}

export const DEFAULT_RETRY: RetryOptions = {
  attempts: 5,
  baseMs: 500,
  maxMs: 30_000,
  retryOn: s => s === 408 || s === 429 || s >= 500,
};

export async function retry<T>(
  fn: () => Promise<{ status: number; retryAfterSeconds?: number; value?: T }>,
  opts: RetryOptions = DEFAULT_RETRY,
): Promise<T> {
  let lastStatus = 0;
  for (let i = 0; i < opts.attempts; i++) {
    const res = await fn();
    if (res.status < 400) return res.value as T;
    lastStatus = res.status;
    if (!opts.retryOn(res.status)) break;
    const explicit = res.retryAfterSeconds;
    const backoff = Math.min(opts.baseMs * 2 ** i, opts.maxMs);
    const jitter = Math.random() * opts.baseMs;
    await new Promise(r => setTimeout(r, explicit ? explicit * 1000 : backoff + jitter));
  }
  throw new Error(`Gave up after ${opts.attempts} attempts; last status ${lastStatus}`);
}
