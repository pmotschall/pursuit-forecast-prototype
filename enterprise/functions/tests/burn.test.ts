/**
 * The backlog projection, and the invariant it must not break.
 *
 * The point of these: a pursuit team is senior and does not bill the hours, so
 * the projection has to be derivable from the time their direct reports book
 * without anyone opening the app. That is only worth doing if the result still
 * adds up and still admits how little it knows.
 */
import { describe, expect, it } from 'vitest';
import { MONTHS } from '../src/domain/months';
import { recalculate, type CellSource, type ForecastLine } from '../src/domain/forecast';
import {
  APP_GRADES,
  burnProfile,
  licensedContributors,
  seatCount,
  recalculateFromBurn,
  type Grade,
  type TimeEntry,
} from '../src/domain/burn';

const line = (estimate: number, values: number[], sources: CellSource[]): ForecastLine => ({
  lineId: 'L1', projectId: 'P-1', costCentre: '410', estimate, values, sources,
});

/** Three closed months, then six run-rate months, then outside. */
const shaped = (estimate: number) =>
  line(
    estimate,
    [40, 50, 60, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    ['wd', 'wd', 'wd', 'rr', 'rr', 'rr', 'rr', 'rr', 'rr', 'xx', 'xx', 'xx'],
  );

const t = (
  personId: string, personName: string, grade: Grade,
  monthIndex: number, hours: number, amount: number, costCentre = '410',
): TimeEntry => ({ personId, personName, grade, costCentre, monthIndex, hours, amount });

/** A realistic crew: one SMD signing off, the rest doing the work. */
const crew = (): TimeEntry[] => [
  t('smd', 'P. Novak', 'SMD', 0, 6, 6), t('smd', 'P. Novak', 'SMD', 1, 4, 4), t('smd', 'P. Novak', 'SMD', 2, 5, 5),
  t('mgr', 'D. Alvarez', 'Manager', 0, 60, 20), t('mgr', 'D. Alvarez', 'Manager', 1, 70, 23), t('mgr', 'D. Alvarez', 'Manager', 2, 80, 27),
  t('ass', 'R. Iqbal', 'Associate', 0, 70, 14), t('ass', 'R. Iqbal', 'Associate', 1, 100, 23), t('ass', 'R. Iqbal', 'Associate', 2, 120, 28),
];

const sum = (l: ForecastLine) => l.values.reduce((a, b) => a + b, 0);

describe('burnProfile', () => {
  it('reports no confidence and nothing to project from when no time is booked', () => {
    const p = burnProfile(shaped(600), []);
    expect(p.monthsObserved).toBe(0);
    expect(p.confidence).toBe('none');
    expect(p.burnPerMonth).toBe(0);
    expect(p.exhaustsAt).toBeNull();
    expect(p.note).toMatch(/nothing to project from/i);
  });

  it('refuses to call one month a rate', () => {
    const p = burnProfile(shaped(600), [t('mgr', 'D. Alvarez', 'Manager', 0, 60, 20)]);
    expect(p.monthsObserved).toBe(1);
    expect(p.confidence).toBe('weak');
    expect(p.note).toMatch(/not a rate/i);
  });

  it('becomes usable at three months and names the trend', () => {
    const p = burnProfile(shaped(600), crew());
    expect(p.monthsObserved).toBe(3);
    expect(p.confidence).toBe('usable');
    expect(p.billedToDate).toBe(150);
    expect(p.burnPerMonth).toBe(50);
    expect(p.trend).toBe('rising');
    expect(p.note).toMatch(/straight line through a curve/i);
  });

  it('calls a flat run steady rather than inventing a trend', () => {
    const flat = [0, 1, 2, 3].flatMap((m) => [t('mgr', 'D. Alvarez', 'Manager', m, 60, 30)]);
    expect(burnProfile(shaped(600), flat).trend).toBe('steady');
  });

  it('weights the projection on recent months, not the quiet first one', () => {
    // Four observed months, the first one nearly idle. Taking the mean of all
    // four would under-project a matter that has since ramped up, which is the
    // commonest shape there is: scoping, then the actual work.
    const ramp = [
      t('a', 'A', 'Analyst', 0, 10, 2),
      t('a', 'A', 'Analyst', 1, 100, 40),
      t('a', 'A', 'Analyst', 2, 100, 42),
      t('a', 'A', 'Analyst', 3, 100, 44),
    ];
    const p = burnProfile(shaped(600), ramp);
    expect(p.burnPerMonth).toBe(32);   // mean of 2, 40, 42, 44
    expect(p.recentBurn).toBe(42);     // mean of the last three
    expect(p.burnPerMonth).toBeLessThan(p.recentBurn);
  });

  it('ignores time booked to another cost centre', () => {
    const mixed = crew().concat([t('x', 'Other', 'Manager', 0, 999, 999, '420')]);
    expect(burnProfile(shaped(600), mixed).billedToDate).toBe(150);
  });

  it('throws on a month index outside the fiscal year rather than silently dropping it', () => {
    expect(() => burnProfile(shaped(600), [t('a', 'A', 'Analyst', MONTHS.length, 1, 1)])).toThrow(/month index/i);
  });

  it('lists contributors biggest first, which answers "who is actually on this"', () => {
    const c = burnProfile(shaped(600), crew()).contributors;
    expect(c.map((x) => x.personName)).toEqual(['D. Alvarez', 'R. Iqbal', 'P. Novak']);
    // The id comes through, or the list cannot be joined to a person record,
    // a rate card or a licence tier. A name is not an identifier.
    expect(c.map((x) => x.personId)).toEqual(['mgr', 'ass', 'smd']);
    expect(c[0].hours).toBe(210);
  });

  it('counts only the grades that would need an app licence', () => {
    const p = burnProfile(shaped(600), crew());
    expect(p.contributors).toHaveLength(3);
    expect(licensedContributors(p)).toBe(1);
    expect(APP_GRADES.has('Analyst')).toBe(false);
    expect(APP_GRADES.has('SMD')).toBe(true);
  });

  it('reads the seat count off the person record when there is one', () => {
    const p = burnProfile(shaped(600), crew());
    const ids = p.contributors.map((c) => c.personId);
    // The firm's own line: Managers are full users, which grade mix denies.
    const stated = seatCount(p, (id) =>
      id === ids[0] ? 'full' : id === ids[1] ? 'full' : 'record',
    );
    expect(stated.seats).toBe(2);
    expect(stated.stated).toBe(3);
    expect(stated.inferred).toBe(0);
  });

  it('falls back to grade only where the record is silent, and says so', () => {
    const p = burnProfile(shaped(600), crew());
    const mixed = seatCount(p, () => null);
    // Nothing stated, so every one of them is a guess.
    expect(mixed.stated).toBe(0);
    expect(mixed.inferred).toBe(p.contributors.length);
    expect(mixed.inferredPeople).toHaveLength(p.contributors.length);
    // ...and the guess reproduces the old grade-based answer, no better.
    expect(mixed.seats).toBe(licensedContributors(p));
  });

  it('does not count a viewer as a seat, because that licence does not exist', () => {
    const p = burnProfile(shaped(600), crew());
    const v = seatCount(p, () => 'viewer');
    expect(v.seats).toBe(0);
    expect(v.stated).toBe(p.contributors.length);
  });
});

describe('overrun warning', () => {
  it('flags work that will exhaust its estimate before the engagement ends', () => {
    // 150 billed, 90 left, burning 50 a month: gone inside two of six open months.
    const p = burnProfile(shaped(240), crew());
    expect(p.remaining).toBe(90);
    expect(p.exhaustsAt).toBe(4);
    expect(p.willOverrun).toBe(true);
  });

  it('does not cry overrun when the estimate comfortably covers the months', () => {
    const p = burnProfile(shaped(600), crew());
    expect(p.willOverrun).toBe(false);
  });

  it('treats an already exhausted estimate as nothing left to spread', () => {
    const p = burnProfile(shaped(100), crew());
    expect(p.remaining).toBe(0);
  });
});

describe('recalculateFromBurn', () => {
  it('keeps the invariant: cells sum exactly to the estimate', () => {
    const l = shaped(600);
    recalculateFromBurn(l, burnProfile(shaped(600), crew()));
    expect(sum(l)).toBe(600);
  });

  it('keeps the invariant across awkward estimates that do not divide evenly', () => {
    for (const est of [151, 152, 153, 157, 199, 601, 1_000, 1_001]) {
      const l = shaped(est);
      recalculateFromBurn(l, burnProfile(shaped(est), crew()));
      expect(sum(l), `estimate ${est}`).toBe(est);
    }
  });

  it('front-loads at the observed rate rather than spreading flat', () => {
    const l = shaped(600);
    recalculateFromBurn(l, burnProfile(shaped(600), crew()));
    const open = l.values.slice(3, 9);
    // The crew bills 40, 50, 60 across the three closed months, so the recent
    // rate is 50 and 450 is left. Six open months at 50 reaches 300; the 150 the
    // rate could not reach lands on the last open month as a visible lump,
    // because a lump is a question somebody asks and a smear is not.
    expect(open).toEqual([50, 50, 50, 50, 50, 200]);
    expect(open.reduce((a, b) => a + b, 0)).toBe(450);
  });

  it('matches the flat spread exactly when there is no usable evidence', () => {
    const flat = shaped(600);
    recalculate(flat);
    const burned = shaped(600);
    recalculateFromBurn(burned, burnProfile(shaped(600), []));
    expect(burned.values).toEqual(flat.values);
  });

  it('also falls back to flat on a single weak month', () => {
    const flat = shaped(600);
    recalculate(flat);
    const burned = shaped(600);
    recalculateFromBurn(burned, burnProfile(shaped(600), [t('a', 'A', 'Analyst', 0, 10, 20)]));
    expect(burned.values).toEqual(flat.values);
  });

  it('never writes a closed or outside month', () => {
    const l = shaped(600);
    const before = [l.values[0], l.values[1], l.values[2], l.values[9], l.values[10], l.values[11]];
    recalculateFromBurn(l, burnProfile(shaped(600), crew()));
    expect([l.values[0], l.values[1], l.values[2], l.values[9], l.values[10], l.values[11]]).toEqual(before);
  });

  it('never writes a negative cell when the estimate is already overspent', () => {
    const l = shaped(100);
    recalculateFromBurn(l, burnProfile(shaped(100), crew()));
    expect(l.values.every((v) => v >= 0)).toBe(true);
    expect(sum(l)).toBe(150); // what is already closed; the line now disagrees with its estimate, visibly
  });

  it('leaves a line with no open months alone rather than forcing a balance', () => {
    const closed = line(600, [200, 200, 200, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      ['wd', 'wd', 'wd', 'xx', 'xx', 'xx', 'xx', 'xx', 'xx', 'xx', 'xx', 'xx']);
    recalculateFromBurn(closed, burnProfile(closed, crew()));
    expect(closed.values[0]).toBe(200);
  });

  it('throws on a malformed line rather than producing NaN cells', () => {
    const bad = line(100, [1, 2], ['wd', 'wd']);
    expect(() => recalculateFromBurn(bad, burnProfile(shaped(100), []))).toThrow(/malformed/i);
  });
});
