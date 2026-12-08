import { describe, it, expect } from 'vitest';
import {
  THRESHOLDS,
  WATCH_MIN,
  WATCH_NAME,
  pipeK,
  quarterShortfallK,
  missesQuarter,
  concentration,
  isConcentrated,
  coverage,
  watchesFor,
  evaluate,
  board,
  type Centre,
  type WatchInput,
} from '../src/domain/watches';

/* The prototype's six cost centres, so the numbers in the tests are the numbers
   on the screen. If one of these drifts, the demo and the domain disagree. */
const C = (
  code: string,
  name: string,
  group: string,
  leadUpn: string,
  goalK: number,
  wonK: number,
  pipeByClientK: Record<string, number>,
  quarterGoalK: number,
  quarterBooksK: number,
): Centre => ({ code, name, group, leadUpn, goalK, wonK, pipeByClientK, quarterGoalK, quarterBooksK });

const c410 = C('410', 'Forensic Accounting', 'Disputes', 'iyer', 900, 540,
  { Sable: 115, Trellis: 52, Vantage: 13 }, 225, 236);
const c420 = C('420', 'Data Analytics', 'Disputes', 'chen', 780, 540,
  { Meridian: 150, Northwind: 130 }, 195, 188);
const c430 = C('430', 'Economic Damages', 'Disputes', 'novak', 960, 460,
  { Northwind: 240, Harborline: 180 }, 240, 222);
const c440 = C('440', 'Investigations', 'Disputes', 'haig', 600, 180,
  { Pinefield: 50, Ardent: 40 }, 145, 87);
const c510 = C('510', 'Construction', 'Advisory', 'reyes', 540, 395,
  { Caldera: 115, HarborPoint: 85 }, 135, 140);
const c520 = C('520', 'Valuation', 'Advisory', 'osei', 420, 150,
  { Lennox: 45, Meridian: 35 }, 105, 71);

const DI = [c410, c420, c430, c440];
const ALL = [c410, c420, c430, c440, c510, c520];

const input = (centres: Centre[], over: Partial<WatchInput> = {}): WatchInput => ({
  centres,
  openPursuits: [
    { pursuitId: 'P-20610', client: 'Northwind Logistics', expectedStartMonth: 5 },
    { pursuitId: 'P-20622', client: 'Sable Insurance Group', expectedStartMonth: 6 },
    { pursuitId: 'P-20641', client: 'Vantage Payments', expectedStartMonth: 13 },
  ],
  quarterEndMonth: 3,
  quarterLabel: 'Q1',
  referrals: { byPerson: { Beck: 9, Lund: 3, Other: 2 } },
  ...over,
});

describe('which watches a level is shown', () => {
  it('gives a practice leader the two that are about a cost centre', () => {
    expect(watchesFor('prac')).toEqual(['quarter', 'concentration']);
  });

  it('adds the two that only make sense across a book at group level', () => {
    expect(watchesFor('grp')).toEqual(['quarter', 'concentration', 'coverage', 'behind']);
  });

  it('gives the firm all five', () => {
    expect(watchesFor('firm')).toHaveLength(5);
    expect(watchesFor('firm')).toContain('referral');
  });

  it('never shows a watch below the level it is defined for', () => {
    for (const w of watchesFor('prac')) expect(WATCH_MIN[w]).toBe('prac');
  });
});

describe('the quarter watch', () => {
  it('fires on a centre more than the threshold short', () => {
    expect(quarterShortfallK(c440)).toBe(58);
    expect(58 / 145).toBeGreaterThan(THRESHOLDS.quarterMissPct);
    expect(missesQuarter(c440)).toBe(true);
    expect(missesQuarter(c520)).toBe(true);
  });

  it('stays quiet on a centre inside tolerance, including one that is ahead', () => {
    expect(missesQuarter(c410)).toBe(false); // ahead
    expect(missesQuarter(c420)).toBe(false); // 3.6% short
    expect(missesQuarter(c430)).toBe(false); // 7.5% short
    expect(missesQuarter(c510)).toBe(false);
  });

  it('is clear for a practice that is on plan, and says which was nearest', () => {
    const r = evaluate('quarter', input([c410]));
    expect(r.firing).toBe(false);
    expect(r.reading).toContain('Forensic Accounting');
    expect(r.reading).toContain('inside tolerance');
  });

  it('names every firing centre, not just the worst', () => {
    const r = evaluate('quarter', input(ALL));
    expect(r.firing).toBe(true);
    expect(r.reading).toContain('Investigations');
    expect(r.reading).toContain('Valuation');
  });

  it('quotes a threshold a human can argue with', () => {
    expect(evaluate('quarter', input(ALL)).threshold).toContain('10%');
  });
});

describe('the concentration watch', () => {
  it('needs the breakdown, not the total', () => {
    expect(pipeK(c410)).toBe(180);
    const k = concentration(c410);
    expect(k.client).toBe('Sable');
    expect(k.amountK).toBe(115);
    expect(Math.round(k.share * 100)).toBe(64);
    expect(isConcentrated(c410)).toBe(true);
  });

  it('leaves a spread pipeline alone', () => {
    expect(isConcentrated(c420)).toBe(false);
    expect(isConcentrated(c430)).toBe(false);
    expect(isConcentrated(c440)).toBe(false);
    expect(isConcentrated(c510)).toBe(false);
    expect(isConcentrated(c520)).toBe(false);
  });

  it('gets WORSE when the big client is closed, because the base shrinks', () => {
    const after: Centre = { ...c410, pipeByClientK: { Sable: 0, Trellis: 52, Vantage: 13 } };
    expect(Math.round(concentration(after).share * 100)).toBe(80);
    expect(isConcentrated(after)).toBe(true);
    expect(concentration(after).client).toBe('Trellis');
  });

  it('does not fire on an empty pipeline, and says so plainly', () => {
    const empty: Centre = { ...c410, pipeByClientK: {} };
    expect(isConcentrated(empty)).toBe(false);
    const r = evaluate('concentration', input([empty]));
    expect(r.firing).toBe(false);
    expect(r.reading).toContain('worse problem');
  });

  it('ranks across a scope and reports the worst', () => {
    const r = evaluate('concentration', input(ALL));
    expect(r.firing).toBe(true);
    expect(r.reading).toContain('Forensic Accounting');
  });
});

describe('the coverage watch', () => {
  it('measures pipeline against the goal still to win', () => {
    const k = coverage(DI);
    expect(k.goalK).toBe(3240);
    expect(k.wonK).toBe(1720);
    expect(k.haveK).toBe(970);
    expect(k.needK).toBe(1520);
    expect(k.cov).toBeCloseTo(0.638, 2);
  });

  it('fires below the threshold for the group and the firm alike', () => {
    expect(evaluate('coverage', input(DI)).firing).toBe(true);
    expect(evaluate('coverage', input(ALL)).firing).toBe(true);
  });

  it('is the correction to the summary, and says so', () => {
    expect(evaluate('coverage', input(DI)).reading).toContain('full value');
  });

  it('does not fire when the funnel is thick enough', () => {
    const fat: Centre = { ...c410, pipeByClientK: { A: 300, B: 300 } };
    expect(evaluate('coverage', input([fat])).firing).toBe(false);
  });

  it('does not divide by zero when the goal is already won', () => {
    const done: Centre = { ...c410, wonK: 900, pipeByClientK: {} };
    const r = evaluate('coverage', input([done]));
    expect(r.firing).toBe(false);
    expect(r.reading).toContain('already won');
  });
});

describe('the behind watch', () => {
  it('fires when nothing open can start inside the quarter', () => {
    const r = evaluate('behind', input(DI));
    expect(r.firing).toBe(true);
    expect(r.reading).toContain('Northwind');
  });

  it('clears when something can start in the quarter', () => {
    const r = evaluate('behind', input(DI, {
      openPursuits: [{ pursuitId: 'X', client: 'Soon', expectedStartMonth: 2 }],
    }));
    expect(r.firing).toBe(false);
  });

  it('fires, not clears, when there is no pipeline at all', () => {
    const r = evaluate('behind', input(DI, { openPursuits: [] }));
    expect(r.firing).toBe(true);
    expect(r.reading).toContain('nothing can start');
  });
});

describe('the referral watch', () => {
  it('fires on a single point of failure', () => {
    const r = evaluate('referral', input(ALL));
    expect(r.firing).toBe(true);
    expect(r.reading).toContain('9 of 14');
    expect(r.reading).toContain('64%');
  });

  it('clears when no single source dominates', () => {
    const r = evaluate('referral', input(ALL, { referrals: { byPerson: { A: 5, B: 5, C: 4 } } }));
    expect(r.firing).toBe(false);
  });

  it('does not fire on no data, which is not the same as healthy', () => {
    const r = evaluate('referral', input(ALL, { referrals: { byPerson: {} } }));
    expect(r.firing).toBe(false);
    expect(r.reading).toContain('No referred matters');
  });
});

describe('the board', () => {
  it('returns a reading for every watch, firing or not', () => {
    const b = board('firm', input(ALL));
    expect(b).toHaveLength(5);
    for (const r of b) {
      expect(r.reading.length).toBeGreaterThan(10);
      expect(r.threshold.length).toBeGreaterThan(5);
      expect(r.name).toBe(WATCH_NAME[r.watchId]);
    }
  });

  it('is what makes an empty queue readable: a clear watch still has a reading', () => {
    const b = board('prac', input([c410]));
    const quarter = b.find((r) => r.watchId === 'quarter')!;
    expect(quarter.firing).toBe(false);
    expect(quarter.reading).not.toBe('');
  });

  it('is shorter at practice level than at firm level, by design', () => {
    expect(board('prac', input([c410])).length).toBeLessThan(board('firm', input(ALL)).length);
  });

  it('counts four firing for the group in the prototype’s data', () => {
    expect(board('grp', input(DI)).filter((r) => r.firing)).toHaveLength(4);
  });

  it('counts one firing for 410 on its own', () => {
    expect(board('prac', input([c410])).filter((r) => r.firing)).toHaveLength(1);
  });
});
