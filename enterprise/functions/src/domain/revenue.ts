/**
 * Where the billed revenue on a project came from.
 *
 * Four questions a group leader asks about a matter, in this order: how much
 * came in, which cost centres it came through, who billed the hours, and what
 * rate they came out at. Each is one function here, over the same time entries
 * the backlog projection uses (./burn.ts), so a figure on a revenue page and a
 * figure on a forecast page cannot disagree about what was billed.
 *
 * THE ONE RULE WORTH STATING LOUDLY. `utilisation` returns null when it does not
 * know the denominator. It never assumes a standard month.
 *
 * Utilisation is the most misused number in professional services precisely
 * because the denominator is soft: part-time arrangements, leave, statutory
 * holidays, secondments, people who joined mid-month. Assume 160 hours and every
 * part-timer looks idle and every leaver looks heroic. A null that forces
 * somebody to go and find the real capacity is more useful than a plausible
 * number nobody can reproduce, and far cheaper than the meeting the plausible
 * number eventually causes.
 *
 * THE SECOND RULE. Realised rate and standard rate are kept apart, and the gap
 * between them is reported as a gap rather than folded in. A matter can be
 * fully billed at a heavy discount or partly written off at full rate, and those
 * are different conversations with different people. Netting them into one
 * "effective rate" destroys the only signal that distinguishes them.
 *
 * ENTERPRISE TODO
 * ---------------
 * 1. "Billed" here means posted time at charge value. It is not invoiced, not
 *    collected, and not revenue recognised. Four different numbers that get
 *    called revenue; every screen must say which one it shows, and this one
 *    shows the first.
 * 2. Rate cards are effective-dated and change at least annually, and people get
 *    promoted mid-matter. Join a rate to the entry's period, never to today.
 * 3. Capacity belongs in Workday alongside the contract, including part-time
 *    fractions and approved leave. Do not let it be hand-maintained in a
 *    spreadsheet here; that is how the denominator gets soft again.
 * 4. Write-offs arrive weeks after the time. A revenue page refreshed nightly
 *    will show a number that drops later, so stamp it with the data date.
 */

import { MONTHS } from './months';
import type { Grade, TimeEntry } from './burn';

export interface RateCardEntry {
  personId: string;
  /** Standard charge rate per hour, in the same currency as TimeEntry.amount. */
  standardRate: number;
}

export interface CapacityEntry {
  personId: string;
  monthIndex: number;
  /** Hours this person was actually available: contracted, less approved leave. */
  availableHours: number;
}

export type Dimension = 'costCentre' | 'person' | 'grade';

export interface Slice {
  key: string;
  label: string;
  hours: number;
  amount: number;
  /** amount / hours. Null when no hours, rather than zero or NaN. */
  realisedRate: number | null;
  /** Share of the project's billed amount, 0..1. */
  share: number;
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Total billed hours and amount, with the realised rate. */
export function totals(entries: readonly TimeEntry[]): {
  hours: number; amount: number; realisedRate: number | null;
} {
  const hours = entries.reduce((a, e) => a + e.hours, 0);
  const amount = entries.reduce((a, e) => a + e.amount, 0);
  return { hours: r1(hours), amount: r1(amount), realisedRate: hours > 0 ? r2(amount / hours) : null };
}

/**
 * Billed revenue broken down one way, biggest first.
 *
 * Grouping by person uses personId, not name: two people share a name more often
 * than anybody expects, and merging them is a mistake nobody spots.
 */
export function revenueBy(entries: readonly TimeEntry[], dim: Dimension): Slice[] {
  const total = entries.reduce((a, e) => a + e.amount, 0);
  const acc = new Map<string, { label: string; hours: number; amount: number }>();
  for (const e of entries) {
    const key = dim === 'costCentre' ? e.costCentre : dim === 'person' ? e.personId : e.grade;
    const label = dim === 'costCentre' ? e.costCentre : dim === 'person' ? e.personName : e.grade;
    const row = acc.get(key) ?? { label, hours: 0, amount: 0 };
    row.hours += e.hours;
    row.amount += e.amount;
    acc.set(key, row);
  }
  return [...acc.entries()]
    .map(([key, v]) => ({
      key, label: v.label, hours: r1(v.hours), amount: r1(v.amount),
      realisedRate: v.hours > 0 ? r2(v.amount / v.hours) : null,
      share: total > 0 ? r2(v.amount / total) : 0,
    }))
    .sort((a, b) => b.amount - a.amount || a.label.localeCompare(b.label));
}

/** Billed amount per month, index-aligned with MONTHS. For a sparkline. */
export function revenueByMonth(entries: readonly TimeEntry[]): number[] {
  const out = new Array<number>(MONTHS.length).fill(0);
  for (const e of entries) {
    if (e.monthIndex < 0 || e.monthIndex >= MONTHS.length) {
      throw new Error(`Time entry for ${e.personName} has month index ${e.monthIndex}`);
    }
    out[e.monthIndex] += e.amount;
  }
  return out.map(r1);
}

export interface RateGap {
  personId: string;
  personName: string;
  grade: Grade;
  hours: number;
  standardRate: number | null;
  realisedRate: number | null;
  /** standard less realised, per hour. Positive means billed under card. */
  gapPerHour: number | null;
  /** The gap as a share of standard, 0..1. The number people actually quote. */
  gapPct: number | null;
  /** Value not billed at card rate. The number finance actually cares about. */
  valueForgone: number | null;
}

/**
 * Per person: what they came out at against their card rate.
 *
 * A person with no rate card entry yields nulls rather than being dropped. They
 * are usually the interesting ones -- a contractor, a secondee, somebody whose
 * promotion has not reached the rate card -- and silently omitting them makes
 * the totals on a page stop adding up.
 */
export function rateGaps(entries: readonly TimeEntry[], card: readonly RateCardEntry[]): RateGap[] {
  const rate = new Map(card.map((c) => [c.personId, c.standardRate]));
  const acc = new Map<string, { personName: string; grade: Grade; hours: number; amount: number }>();
  for (const e of entries) {
    const row = acc.get(e.personId) ?? { personName: e.personName, grade: e.grade, hours: 0, amount: 0 };
    row.hours += e.hours;
    row.amount += e.amount;
    acc.set(e.personId, row);
  }
  return [...acc.entries()].map(([personId, v]) => {
    const std = rate.has(personId) ? rate.get(personId)! : null;
    const real = v.hours > 0 ? r2(v.amount / v.hours) : null;
    const gap = std !== null && real !== null ? r2(std - real) : null;
    return {
      personId, personName: v.personName, grade: v.grade, hours: r1(v.hours),
      standardRate: std, realisedRate: real, gapPerHour: gap,
      gapPct: gap !== null && std ? r2(gap / std) : null,
      valueForgone: gap !== null ? r1(gap * v.hours) : null,
    };
  }).sort((a, b) => (b.valueForgone ?? -1) - (a.valueForgone ?? -1));
}

export interface Utilisation {
  personId: string;
  personName: string;
  billedHours: number;
  /** Null when capacity is unknown for any month the person billed in. */
  availableHours: number | null;
  /** billedHours / availableHours. Null when the denominator is unknown. */
  pct: number | null;
  /** Months the person billed in but has no capacity record for. */
  monthsMissingCapacity: number[];
  /** Says plainly why pct is null, for a UI to print rather than paraphrase. */
  note: string;
}

/**
 * Utilisation per person, refusing to invent a denominator.
 *
 * If capacity is missing for even one month in which the person billed, pct is
 * null and the missing months are named. Partial capacity would produce a
 * utilisation above reality, which is the direction that gets somebody praised
 * for being overworked.
 */
export function utilisation(
  entries: readonly TimeEntry[],
  capacity: readonly CapacityEntry[],
): Utilisation[] {
  const cap = new Map<string, number>();
  for (const c of capacity) cap.set(`${c.personId}|${c.monthIndex}`, c.availableHours);

  const acc = new Map<string, { personName: string; hours: number; months: Set<number> }>();
  for (const e of entries) {
    const row = acc.get(e.personId) ?? { personName: e.personName, hours: 0, months: new Set<number>() };
    row.hours += e.hours;
    row.months.add(e.monthIndex);
    acc.set(e.personId, row);
  }

  return [...acc.entries()].map(([personId, v]) => {
    const missing: number[] = [];
    let avail = 0;
    for (const m of [...v.months].sort((a, b) => a - b)) {
      const k = `${personId}|${m}`;
      if (!cap.has(k)) missing.push(m);
      else avail += cap.get(k)!;
    }
    const known = missing.length === 0;
    return {
      personId, personName: v.personName, billedHours: r1(v.hours),
      availableHours: known ? r1(avail) : null,
      pct: known && avail > 0 ? r2(v.hours / avail) : null,
      monthsMissingCapacity: missing,
      note: known
        ? (avail > 0
            ? 'Capacity known for every month billed.'
            : 'Capacity recorded as zero, so utilisation cannot be stated.')
        : `No capacity on record for ${missing.map((i) => MONTHS[i] ?? i).join(', ')}. ` +
          'Utilisation is left blank rather than computed on an assumed month, which would overstate it.',
    };
  }).sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1) || a.personName.localeCompare(b.personName));
}
