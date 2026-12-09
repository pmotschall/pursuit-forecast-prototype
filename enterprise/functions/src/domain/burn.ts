/**
 * Backlog projection from billed time.
 *
 * WHY THIS EXISTS. A pursuit team is senior: a Senior Managing Director acting
 * as liaison, another SMD or an MD alongside. Those people do not bill the bulk
 * of the hours. Their direct reports do — managers, associates, analysts — and
 * those people are never going to open a forecasting app, nor should they be
 * licensed for one.
 *
 * So the useful signal is already arriving without anybody typing it. Every
 * worker-bee timesheet lands in Workday, and the rate at which a cost centre's
 * work stream is burning its estimate tells you more about the rest of the year
 * than a flat spread does. `recalculate` in ./forecast.ts divides the remaining
 * estimate evenly across the open months, which is defensible when you know
 * nothing and wrong as soon as two months of time exist.
 *
 * WHAT IT IS NOT. A burn rate is a straight line through a curve. Real matters
 * taper as they close and spike around a hearing or a filing deadline, and this
 * function cannot see either coming. So the projection it produces is a DEFAULT
 * FOR A HUMAN TO CORRECT, not an answer. `confidence` says how much weight it
 * deserves, and the UI is expected to show that word, not hide it.
 *
 * The one genuinely valuable output is `exhaustsAt`: at the observed rate, the
 * month the estimate runs out. When that falls before the engagement ends, the
 * work is going to overrun and the liaison usually does not know yet, because
 * the people who can see it are the ones filling in timesheets.
 *
 * ENTERPRISE TODO
 * ---------------
 * 1. Source entries from Workday project time, not from the ledger. Billed
 *    revenue nets off write-offs and arrives weeks later; posted time arrives
 *    nightly and is what you want for a run rate.
 * 2. Hold the grade on the time entry, not by joining to the person. A secondee
 *    bills at the grade of the work, and people get promoted mid-matter.
 * 3. `cr_timeentry` is a candidate for aggregation on ingest. Twelve months of
 *    line-level time for a large matter is tens of thousands of rows and no
 *    screen ever needs them individually — but keep the person, because "who is
 *    actually on this" is a question a liaison asks constantly and today has no
 *    way to answer.
 * 4. Decide the write-off policy with Finance BEFORE this goes near a board
 *    pack. A burn rate on gross time flatters; on net it lags. There is no
 *    neutral choice, only a documented one.
 */

import { MONTHS } from './months';
import { DERIVED, type ForecastLine } from './forecast';

/** Grades that matter here only because the senior ones do not bill the hours. */
export type Grade = 'SMD' | 'MD' | 'Director' | 'Manager' | 'Associate' | 'Analyst';

/**
 * The access tier, which is what a person costs. Mirrors
 * `cr_person.cr_accesstier`.
 *
 * - `full`   holds a Power Apps Premium entitlement and signs in.
 * - `record` holds nothing and cannot sign in. Their hours still arrive from
 *            Workday, still attribute to them, and still reach their leader's
 *            views. Most of the firm.
 * - `viewer` a read-only tier that DOES NOT EXIST YET. There is no read-only
 *            Power Apps licence, so this depends on a multiplexing ruling the
 *            firm does not have in writing. Modelled so the conversation can
 *            happen; not to be set on real rows.
 */
export type AccessTier = 'full' | 'record' | 'viewer';

/**
 * Grades that USED to stand in for the seat list, kept as a fallback and no
 * longer the answer.
 *
 * The firm states 1,000 full users out of 2,000 people. SMD through Director is
 * about a quarter of a services pyramid, so the stated count can only be
 * reached by including Managers -- which this set excludes. The two disagree by
 * roughly 470 seats; build/costmodel.py prices it, because a figure repeated in
 * a comment is a figure that drifts.
 *
 * Rather than quietly pick a side, the tier is now DATA on the person
 * (`cr_person.cr_accesstier`) and this set is only consulted when a person
 * record arrives without one. `seatCount` reports how often that happened, so
 * a licence figure built on guesses cannot be mistaken for one built on
 * records.
 */
export const APP_GRADES: ReadonlySet<Grade> = new Set<Grade>(['SMD', 'MD', 'Director']);

/** The tier a person is on, or null when nothing on the record says. */
export type TierLookup = (personId: string) => AccessTier | null;

export interface TimeEntry {
  personId: string;
  personName: string;
  grade: Grade;
  /** The cost centre the time is booked to, which is the stream it belongs to. */
  costCentre: string;
  /** Index into MONTHS. Kept as an index rather than a date: the fiscal calendar
   *  is the only calendar this system has an opinion about. */
  monthIndex: number;
  hours: number;
  /** Value in $K, already at the person's charge rate. */
  amount: number;
}

export type Confidence = 'none' | 'weak' | 'usable';

export interface BurnProfile {
  costCentre: string;
  /** Closed months that carry any time at all. */
  monthsObserved: number;
  billedToDate: number;
  /** Mean of the observed months, in $K. Zero when nothing is observed. */
  burnPerMonth: number;
  /** Mean of the most recent up-to-three observed months, which is what a
   *  projection should actually use: a matter that has ramped up should not be
   *  projected off its quiet first month. */
  recentBurn: number;
  trend: 'rising' | 'steady' | 'falling' | 'unknown';
  remaining: number;
  /** Index into MONTHS where the estimate runs out at `recentBurn`, or null if
   *  it does not run out inside the year. */
  exhaustsAt: number | null;
  /** True when the estimate runs out before the last open month: the work will
   *  overrun unless something changes. */
  willOverrun: boolean;
  confidence: Confidence;
  /**
   * Contributors, biggest first. The answer to "who is on this".
   *
   * personId is carried through because the grouping already keys on it and
   * dropping it made the list unjoinable: nothing downstream could reach the
   * person's tier, rate card or capacity, and a display name is not an
   * identifier -- two people share one often enough that the rest of this
   * codebase groups by id and never by name.
   */
  contributors: Array<{
    personId: string;
    personName: string;
    grade: Grade;
    hours: number;
    amount: number;
  }>;
  /** Plain-language reason for `confidence`, for the UI to show verbatim. */
  note: string;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * Build the profile for one line from the time booked against its cost centre.
 *
 * Entries for other cost centres are ignored rather than rejected: callers
 * routinely hold a project's whole time ledger and ask per line.
 */
export function burnProfile(line: ForecastLine, entries: readonly TimeEntry[]): BurnProfile {
  const mine = entries.filter((e) => e.costCentre === line.costCentre);

  const byMonth = new Array<number>(MONTHS.length).fill(0);
  for (const e of mine) {
    if (e.monthIndex < 0 || e.monthIndex >= MONTHS.length) {
      throw new Error(
        `Time entry for ${e.personName} has month index ${e.monthIndex}; ` +
          `0..${MONTHS.length - 1} required`,
      );
    }
    byMonth[e.monthIndex] += e.amount;
  }

  const observedIdx = byMonth.map((v, i) => (v > 0 ? i : -1)).filter((i) => i >= 0);
  const billedToDate = byMonth.reduce((a, b) => a + b, 0);
  const monthsObserved = observedIdx.length;

  const burnPerMonth = monthsObserved ? round1(billedToDate / monthsObserved) : 0;

  const recentIdx = observedIdx.slice(-3);
  const recentBurn = recentIdx.length
    ? round1(recentIdx.reduce((a, i) => a + byMonth[i], 0) / recentIdx.length)
    : 0;

  let trend: BurnProfile['trend'] = 'unknown';
  if (monthsObserved >= 3) {
    const half = Math.floor(monthsObserved / 2);
    const early = observedIdx.slice(0, half).reduce((a, i) => a + byMonth[i], 0) / half;
    const late =
      observedIdx.slice(-half).reduce((a, i) => a + byMonth[i], 0) / half;
    // 15% either way before it is called a trend. Below that it is noise, and
    // calling noise a trend is how a forecast acquires false precision.
    trend = late > early * 1.15 ? 'rising' : late < early * 0.85 ? 'falling' : 'steady';
  }

  const remaining = Math.max(line.estimate - billedToDate, 0);

  // Which months are still open to projection, in order.
  const openIdx: number[] = [];
  for (let i = 0; i < MONTHS.length; i++) {
    if (DERIVED.has(line.sources[i])) openIdx.push(i);
  }

  let exhaustsAt: number | null = null;
  if (recentBurn > 0 && remaining > 0) {
    let left = remaining;
    for (const i of openIdx) {
      left -= recentBurn;
      if (left <= 0) {
        exhaustsAt = i;
        break;
      }
    }
  } else if (remaining === 0 && openIdx.length) {
    exhaustsAt = openIdx[0];
  }

  const lastOpen = openIdx.length ? openIdx[openIdx.length - 1] : null;
  const willOverrun =
    exhaustsAt !== null && lastOpen !== null && exhaustsAt < lastOpen && remaining > 0;

  let confidence: Confidence;
  let note: string;
  if (monthsObserved === 0) {
    confidence = 'none';
    note = 'No time booked yet, so there is nothing to project from. The months below are an even spread of the estimate.';
  } else if (monthsObserved === 1) {
    confidence = 'weak';
    note = 'One month of time. That is a data point, not a rate: the first month of a matter is usually unrepresentative.';
  } else if (monthsObserved === 2) {
    confidence = 'weak';
    note = 'Two months of time. Enough to show direction, not enough to trust a date.';
  } else {
    confidence = 'usable';
    note =
      `${monthsObserved} months of booked time, running ${trend}. Still a straight line through a curve: ` +
      'matters taper as they close and spike around a hearing, and this cannot see either coming.';
  }

  const byPerson = new Map<
    string,
    { personId: string; personName: string; grade: Grade; hours: number; amount: number }
  >();
  for (const e of mine) {
    const k = e.personId;
    const row =
      byPerson.get(k) ??
      { personId: e.personId, personName: e.personName, grade: e.grade, hours: 0, amount: 0 };
    row.hours += e.hours;
    row.amount += e.amount;
    byPerson.set(k, row);
  }
  const contributors = [...byPerson.values()]
    .map((r) => ({ ...r, hours: round1(r.hours), amount: round1(r.amount) }))
    .sort((a, b) => b.amount - a.amount);

  return {
    costCentre: line.costCentre,
    monthsObserved,
    billedToDate: round1(billedToDate),
    burnPerMonth,
    recentBurn,
    trend,
    remaining: round1(remaining),
    exhaustsAt,
    willOverrun,
    confidence,
    contributors,
    note,
  };
}

/**
 * Spread the remaining estimate across the open months at the observed rate
 * instead of evenly, then hand the leftover to the last open month.
 *
 * Falls back to an even spread when the profile is not usable, which keeps the
 * behaviour of ./forecast.ts `recalculate` for a line with no time against it.
 * Mutates and returns the line, matching `recalculate`.
 *
 * INVARIANT, same as the flat spread: the cells sum EXACTLY to the estimate.
 * Nothing here is allowed to break that, because a line that does not add up is
 * the single thing the people using this will never forgive.
 */
export function recalculateFromBurn(line: ForecastLine, profile: BurnProfile): ForecastLine {
  if (line.values.length !== MONTHS.length || line.sources.length !== MONTHS.length) {
    throw new Error(`Line ${line.lineId} is malformed; ${MONTHS.length} values and sources required`);
  }

  const openIdx: number[] = [];
  let committed = 0;
  for (let i = 0; i < MONTHS.length; i++) {
    const src = line.sources[i];
    if (src === 'xx') continue;
    if (DERIVED.has(src)) openIdx.push(i);
    else committed += line.values[i];
  }
  if (openIdx.length === 0) return line;

  const remaining = Math.max(line.estimate - committed, 0);

  // Not enough evidence: behave exactly as the flat spread would.
  if (profile.confidence !== 'usable' || profile.recentBurn <= 0) {
    const each = Math.floor(remaining / openIdx.length);
    let extra = remaining - each * openIdx.length;
    for (const i of openIdx) {
      line.values[i] = each + (extra > 0 ? 1 : 0);
      if (extra > 0) extra--;
    }
    return line;
  }

  // Fill forward at the observed rate until the remainder is used up. Whole
  // units only, so the row a partner adds by hand balances.
  const rate = Math.round(profile.recentBurn);
  let left = remaining;
  for (const i of openIdx) {
    const take = Math.min(rate, left);
    line.values[i] = take;
    left -= take;
  }
  // Anything still unspread means the burn rate is slower than the months
  // available. Put it on the last open month rather than smearing it: a visible
  // lump at the end is a question somebody asks, which is the point.
  if (left > 0) line.values[openIdx[openIdx.length - 1]] += left;

  return line;
}

/** Does any of this stream's time come from someone who would need a licence? */
export function licensedContributors(profile: BurnProfile): number {
  return profile.contributors.filter((c) => APP_GRADES.has(c.grade)).length;
}

export interface SeatCount {
  /** People on this matter who cost a seat. */
  seats: number;
  /** ...of which this many were read off the person record. */
  stated: number;
  /** ...and this many were guessed from grade, because the record was silent. */
  inferred: number;
  /** Who was guessed, so the gap can be closed rather than tolerated. */
  inferredPeople: string[];
}

/**
 * How many people on this matter cost a licence.
 *
 * Takes the tier from the person record and falls back to grade only where the
 * record is silent, reporting the fallbacks separately. A single number here
 * would read as a fact; the split says how much of it is one.
 *
 * `tier` is a REQUIRED argument with no default. A default of "look it up from
 * grade" is the version that silently answers 530 when the firm says 1,000.
 */
export function seatCount(profile: BurnProfile, tier: TierLookup): SeatCount {
  let seats = 0;
  let stated = 0;
  const inferredPeople: string[] = [];
  for (const c of profile.contributors) {
    const t = tier(c.personId);
    if (t === null) {
      inferredPeople.push(c.personName);
      if (APP_GRADES.has(c.grade)) seats += 1;
    } else {
      stated += 1;
      // 'viewer' deliberately does NOT count a seat: it is not a licence the
      // firm holds. If it ever becomes one, this is the line to change, and it
      // should change with a price attached.
      if (t === 'full') seats += 1;
    }
  }
  return { seats, stated, inferred: inferredPeople.length, inferredPeople };
}
