/**
 * Pursuit probability: a default from the status, a hand override, and decay.
 *
 * The behaviour the partners asked for, in order of precedence:
 *   1. If someone has typed a probability, that is the base.
 *   2. Otherwise the base is the default for the pursuit's status.
 *   3. Either way, the base DECAYS while the pursuit is quiet: 3 points a week
 *      after a 21-day grace period, with a floor of 5%.
 *   4. Recording any touch clears the decay. It does not clear the override.
 *
 * Decay is computed, never stored. That matters: a stored decayed figure would
 * need a nightly job to be correct, and would be wrong between runs. Computed,
 * it is right at the moment anybody looks. The only stored fields are the status,
 * the optional override, and the date of last activity — all three of which are
 * facts rather than derivations.
 *
 * ENTERPRISE TODO
 * ---------------
 * 1. `lastActivityOn` must be maintained by the Graph sync (see
 *    ../connectors/graph.ts), not by hand. The whole point is that going quiet is
 *    detected without anyone remembering to log it.
 * 2. Expose this as a Dataverse CALCULATED or (better) a Power BI measure as well,
 *    so the warehouse and the app never disagree. Duplicating the formula in DAX
 *    is unavoidable; keep the two in step by testing both against the same
 *    fixtures (see ../../powerbi/measures.dax, which repeats these constants).
 * 3. The rate and the grace period are firm policy and WILL be argued about.
 *    Move them to a `cr_pipelinepolicy` single-row config table before go-live so
 *    a practice can be tuned without a deployment. Resist per-status rates until
 *    somebody can say what they should be.
 */

export type PursuitStatus = 'Prospecting' | 'Qualifying' | 'Warm' | 'Hot';

export const STATUS_DEFAULT: Record<PursuitStatus, number> = {
  Prospecting: 10,
  Qualifying: 25,
  Warm: 50,
  Hot: 75,
};

export const GRACE_DAYS = 21;
export const POINTS_PER_WEEK = 3;
export const FLOOR = 5;

export interface Pursuit {
  pursuitId: string;
  status: PursuitStatus;
  /** Typed by a user, or null to follow the status default. */
  probabilityOverride: number | null;
  /** ISO date of the most recent activity record. */
  lastActivityOn: string | null;
}

export const quietDays = (p: Pursuit, now: Date): number | null =>
  p.lastActivityOn === null
    ? null
    : Math.round((now.getTime() - Date.parse(p.lastActivityOn + 'T00:00:00Z')) / 86_400_000);

export const baseProbability = (p: Pursuit): number =>
  p.probabilityOverride ?? STATUS_DEFAULT[p.status];

/** Points lost to silence. Never negative. */
export function decay(p: Pursuit, now: Date): number {
  const quiet = quietDays(p, now);
  if (quiet === null || quiet <= GRACE_DAYS) return 0;
  const weeks = Math.floor((quiet - GRACE_DAYS) / 7);
  return Math.max(weeks * POINTS_PER_WEEK, 0);
}

export const probability = (p: Pursuit, now: Date): number =>
  Math.max(baseProbability(p) - decay(p, now), FLOOR);

/**
 * The sentence shown under the figure.
 *
 * Writing the explanation next to the calculation is deliberate: if the two drift
 * apart the user is being lied to, and that is worse than no explanation at all.
 */
export function explain(p: Pursuit, now: Date): string {
  const base = baseProbability(p);
  const d = decay(p, now);
  const quiet = quietDays(p, now);
  const head =
    p.probabilityOverride === null
      ? `${base} percent is the default for ${p.status}.`
      : `${base} percent was entered by hand, over the ${STATUS_DEFAULT[p.status]} percent default for ${p.status}.`;
  if (d === 0) {
    return quiet === null
      ? `${head} No activity has ever been recorded, so nothing has decayed yet.`
      : `${head} Last activity ${quiet} days ago, inside the ${GRACE_DAYS} day grace period, so nothing has decayed.`;
  }
  const landed = Math.max(base - d, FLOOR);
  return (
    `${head} No activity for ${quiet} days, so it loses ${POINTS_PER_WEEK} points a week ` +
    `after a ${GRACE_DAYS} day grace period: ${d} points off, leaving ${landed} percent` +
    `${landed === FLOOR ? ', the floor' : ''}. Record a touch on the pursuit and it returns to ${base} percent.`
  );
}
