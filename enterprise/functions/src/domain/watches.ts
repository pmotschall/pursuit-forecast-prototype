/**
 * THE WATCHES: the only way a structural ask exists.
 *
 * A leader's structural queue is short, and the reason it can be short without
 * being useless is that every item in it was raised by a NAMED RULE with a
 * THRESHOLD and a LIVE READING. Nothing lands on a leader's screen because
 * somebody felt it was important.
 *
 * WHY THIS IS A SEPARATE FILE FROM askRouting.ts. Routing answers "who is
 * asked". This answers "is there anything to ask about at all", and it is the
 * part that will be argued over for months, because every threshold here is a
 * firm's opinion about itself. They are wrong until a practice leader has
 * agreed them.
 *
 * WHAT IS DELIBERATELY NOT A WATCH. The plain gap to plan. That is on the
 * summary, six rows at a time, and a leader can read it. A watch is for a shape
 * you would NOT notice by reading the gap: a quarter that has become
 * arithmetic, a pipeline that is one client, a funnel too thin to absorb a
 * single loss, a quarter with nothing behind it, a referral source with no
 * substitute. Make the gap a watch and the queue is six rows of what the
 * summary already says.
 *
 * THE READINGS MATTER AS MUCH AS THE FIRING. `evaluate` returns a reading
 * whether or not the watch is firing, because the empty-queue screen shows all
 * of them. "Nothing is firing" is not an answer anybody trusts; "here are the
 * five things that were checked and what each one currently says" is.
 *
 * ENTERPRISE TODO
 * ---------------
 * 1. EVERY THRESHOLD IN `THRESHOLDS` IS A GUESS. 60% concentration, 1.5x
 *    coverage, 10% quarter miss: plausible, and invented here. Each needs a
 *    named owner who agreed it, and the number should live in configuration,
 *    not in this file, so changing it is not a release.
 * 2. WATCHES MUST BE ADDABLE WITHOUT A RELEASE. The risk named in askRouting.ts
 *    is that a pattern nobody wrote a rule for never reaches anyone. If adding
 *    the sixth watch needs a developer and a deployment window, there will
 *    never be a sixth watch. Candidates for a rules table with a DAX or FetchXML
 *    expression, reviewed like a report rather than like code.
 * 3. THE PROTOTYPE HAND-WRITES THE ASK FOR EACH FIRING, which is why one of
 *    them can say "and nobody answered the work that would have covered it".
 *    Generated ask text cannot say that, and generic ask text gets ignored. The
 *    answer is probably both: templates for the numeric watches, hand-written
 *    prose for the three or four patterns worth it.
 * 4. A WATCH THAT FIRES FOREVER IS NOISE. The referral watch cannot be cleared
 *    by answering it - only by a second relationship producing work, which
 *    takes years. Needs an explicit "acknowledged until the reading changes by
 *    X" state, or it trains people to ignore the board.
 * 5. QUARTER FIGURES MUST COME FROM THE CLOSED LEDGER, not from the forecast.
 *    `quarterBooks` here means closed actuals plus the current month's forecast;
 *    if it silently includes a future month the quarter watch fires late, which
 *    is the one failure mode that makes it worthless.
 * 6. MEASURE THE WATCHES THEMSELVES. For each one: how often it fires, how
 *    often the ask it raises is answered, and whether the reading improved
 *    afterwards. A watch that fires every week and changes nothing should be
 *    deleted, and nobody will delete it unless the number is on a screen.
 */

import type { OrgLevel } from './askRouting';

export type WatchId = 'quarter' | 'concentration' | 'coverage' | 'behind' | 'referral';

export const THRESHOLDS = {
  /** a cost centre more than this far short of its quarter goal */
  quarterMissPct: 0.1,
  /** this much of a cost centre's open pipeline in one client */
  concentrationShare: 0.6,
  /** open pipeline over goal-still-to-win, below which the funnel is too thin */
  coverageMin: 1.5,
  /** what good looks like at this range, for the reading to quote */
  coverageHealthy: 2.5,
  /** share of referred matters credited to one person */
  referralShare: 0.5,
} as const;

/** The lowest org level each watch is shown at. */
export const WATCH_MIN: Record<WatchId, OrgLevel> = {
  quarter: 'prac',
  concentration: 'prac',
  coverage: 'grp',
  behind: 'grp',
  referral: 'firm',
};

export const WATCH_NAME: Record<WatchId, string> = {
  quarter: 'A quarter that can no longer be made',
  concentration: 'Open pipeline concentrated in one client',
  coverage: 'Pipeline coverage of the goal still to win',
  behind: 'A quarter with no pipeline behind it',
  referral: 'A referral source we could not replace',
};

export interface Centre {
  code: string;
  name: string;
  group: string;
  /** the person who leads it */
  leadUpn: string;
  goalK: number;
  wonK: number;
  /** open pipeline by client, weighted. The breakdown is the point: a single
   *  total cannot answer the concentration watch. */
  pipeByClientK: Record<string, number>;
  /** the live quarter's goal */
  quarterGoalK: number;
  /** closed actuals plus the current month's forecast. See TODO 5. */
  quarterBooksK: number;
}

export interface OpenPursuit {
  pursuitId: string;
  client: string;
  /** 1-12 inside the plan year, >12 for a later year */
  expectedStartMonth: number;
}

export interface ReferralCredit {
  /** matters credited, by person */
  byPerson: Record<string, number>;
}

export interface Reading {
  watchId: WatchId;
  name: string;
  threshold: string;
  firing: boolean;
  /** what it currently says, firing or not. Shown on the empty screen. */
  reading: string;
}

export const pipeK = (c: Centre): number =>
  Object.values(c.pipeByClientK).reduce((a, v) => a + v, 0);

export const quarterShortfallK = (c: Centre): number => c.quarterGoalK - c.quarterBooksK;

export const missesQuarter = (c: Centre): boolean =>
  quarterShortfallK(c) > c.quarterGoalK * THRESHOLDS.quarterMissPct;

export interface Concentration {
  client: string;
  amountK: number;
  totalK: number;
  share: number;
}

export function concentration(c: Centre): Concentration {
  const entries = Object.entries(c.pipeByClientK).filter(([, v]) => v > 0);
  const totalK = entries.reduce((a, [, v]) => a + v, 0);
  if (!totalK) return { client: '', amountK: 0, totalK: 0, share: 0 };
  const top = entries.slice().sort((a, b) => b[1] - a[1])[0];
  return { client: top[0], amountK: top[1], totalK, share: top[1] / totalK };
}

export const isConcentrated = (c: Centre): boolean =>
  concentration(c).totalK > 0 && concentration(c).share > THRESHOLDS.concentrationShare;

export interface Coverage {
  goalK: number;
  wonK: number;
  /** open pipeline available */
  haveK: number;
  /** goal still to win */
  needK: number;
  cov: number;
}

export function coverage(cs: Centre[]): Coverage {
  const goalK = cs.reduce((a, c) => a + c.goalK, 0);
  const wonK = cs.reduce((a, c) => a + c.wonK, 0);
  const haveK = cs.reduce((a, c) => a + pipeK(c), 0);
  const needK = goalK - wonK;
  return { goalK, wonK, haveK, needK, cov: needK <= 0 ? Infinity : haveK / needK };
}

/** Which watches a viewer at this org level is shown. */
export const watchesFor = (level: OrgLevel): WatchId[] =>
  (Object.keys(WATCH_MIN) as WatchId[]).filter(
    (w) => ['prac', 'grp', 'firm'].indexOf(level) >= ['prac', 'grp', 'firm'].indexOf(WATCH_MIN[w]),
  );

const money = (k: number): string =>
  Math.abs(Math.round(k)) >= 1000
    ? '$' + (Math.round(k) / 1000).toFixed(2).replace(/\.?0+$/, '') + 'M'
    : '$' + Math.round(k).toLocaleString() + 'K';

export interface WatchInput {
  centres: Centre[];
  openPursuits: OpenPursuit[];
  /** the last month of the live quarter, 1-12 */
  quarterEndMonth: number;
  quarterLabel: string;
  referrals: ReferralCredit;
}

/**
 * Evaluate one watch over a scope. Always returns a reading; `firing` says
 * whether it should raise an ask.
 */
export function evaluate(id: WatchId, input: WatchInput): Reading {
  const base = { watchId: id, name: WATCH_NAME[id] };
  const cs = input.centres;

  switch (id) {
    case 'quarter': {
      const short = cs.filter(missesQuarter);
      const threshold = `more than ${Math.round(
        THRESHOLDS.quarterMissPct * 100,
      )}% short of the quarter goal`;
      if (!short.length) {
        const near = cs.slice().sort((a, b) => quarterShortfallK(b) - quarterShortfallK(a))[0];
        return {
          ...base,
          threshold,
          firing: false,
          reading: !near
            ? 'No cost centre in scope.'
            : cs.length === 1
              ? `${near.name} is inside tolerance on a ${money(near.quarterGoalK)} quarter.`
              : `All ${cs.length} inside tolerance. The nearest is ${near.name}.`,
        };
      }
      return {
        ...base,
        threshold,
        firing: true,
        reading:
          short.map((c) => `${c.name} ${money(quarterShortfallK(c))} short`).join(', ') +
          `. The other ${cs.length - short.length} inside tolerance.`,
      };
    }

    case 'concentration': {
      const threshold = `more than ${Math.round(
        THRESHOLDS.concentrationShare * 100,
      )}% of a cost centre’s open pipeline in a single client`;
      const ranked = cs
        .map((c) => ({ c, k: concentration(c) }))
        .filter((x) => x.k.totalK > 0)
        .sort((a, b) => b.k.share - a.k.share);
      if (!ranked.length) {
        return {
          ...base,
          threshold,
          firing: false,
          reading: 'No open pipeline anywhere in scope, which is a worse problem than concentration.',
        };
      }
      const w = ranked[0];
      return {
        ...base,
        threshold,
        firing: w.k.share > THRESHOLDS.concentrationShare,
        reading:
          `${w.c.name} is the most concentrated: ${money(w.k.amountK)} of ${money(w.k.totalK)} ` +
          `in ${w.k.client}, ${Math.round(w.k.share * 100)}%.`,
      };
    }

    case 'coverage': {
      const k = coverage(cs);
      return {
        ...base,
        threshold: `below ${THRESHOLDS.coverageMin}x; healthy is ${THRESHOLDS.coverageHealthy}x at this range`,
        firing: k.cov < THRESHOLDS.coverageMin,
        reading:
          `${money(k.haveK)} of open pipeline against ${money(k.needK)} still to win: ` +
          `${k.cov === Infinity ? 'the goal is already won' : k.cov.toFixed(2) + 'x'}. ` +
          'The summary counts pipeline at full value; this does not.',
      };
    }

    case 'behind': {
      const threshold = 'no open pursuit able to start inside the live quarter';
      if (!input.openPursuits.length) {
        return {
          ...base,
          threshold,
          firing: true,
          reading: 'No open pursuit in scope at all, so nothing can start in any quarter.',
        };
      }
      const e = input.openPursuits
        .slice()
        .sort((a, b) => a.expectedStartMonth - b.expectedStartMonth)[0];
      const firing = e.expectedStartMonth > input.quarterEndMonth;
      return {
        ...base,
        threshold,
        firing,
        reading: firing
          ? `The earliest open pursuit is ${e.client}, expected to start in month ` +
            `${e.expectedStartMonth}. ${input.quarterLabel} is entirely delivery on signed work.`
          : `${e.client} can start inside ${input.quarterLabel}, so the quarter has pipeline behind it.`,
      };
    }

    case 'referral': {
      const by = input.referrals.byPerson;
      const total = Object.values(by).reduce((a, v) => a + v, 0);
      const threshold = `more than ${Math.round(
        THRESHOLDS.referralShare * 100,
      )}% of referred matters credited to one person`;
      if (!total) {
        return { ...base, threshold, firing: false, reading: 'No referred matters on record.' };
      }
      const top = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
      const share = top[1] / total;
      return {
        ...base,
        threshold,
        firing: share > THRESHOLDS.referralShare,
        reading:
          `${top[1]} of ${total} matters referred are credited to ${top[0]}, ` +
          `${Math.round(share * 100)}%.`,
      };
    }
  }
}

/** The whole board for one viewer's org level, in display order. */
export const board = (level: OrgLevel, input: WatchInput): Reading[] =>
  watchesFor(level).map((id) => evaluate(id, input));
