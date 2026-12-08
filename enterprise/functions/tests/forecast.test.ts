/**
 * The invariant the whole forecast rests on: a line sums to its estimate, exactly,
 * before and after every edit. These are the same assertions the browser
 * prototype is checked against, so the two cannot quietly disagree.
 */
import { describe, expect, it } from 'vitest';
import {
  linesBalance,
  openMonths,
  recalculate,
  writeCell,
  type CellSource,
  type ForecastLine,
} from '../src/domain/forecast';

const line = (
  estimate: number,
  values: number[],
  sources: CellSource[],
): ForecastLine => ({ lineId: 'L1', projectId: 'P-1', costCentre: '410', estimate, values, sources });

/** Jan and Feb closed, Mar to Jun typed, Jul and Aug run rate, Sep to Dec outside. */
const harborline = () =>
  line(
    340,
    [55, 60, 50, 25, 40, 40, 0, 0, 0, 0, 0, 0],
    ['wd', 'wd', 'uf', 'uf', 'uf', 'uf', 'rr', 'rr', 'xx', 'xx', 'xx', 'xx'],
  );

describe('run-rate spread', () => {
  it('distributes the remainder so the line sums to the estimate exactly', () => {
    const l = recalculate(harborline());
    expect(l.values.reduce((a, b) => a + b, 0)).toBe(340);
    expect(linesBalance(l)).toBe(true);
  });

  it('hands out an indivisible remainder one unit at a time, not by rounding', () => {
    // 100 to spread over 3 months is 34, 33, 33 -- never 33.33 three times, and
    // never 34 three times. This is the bug that made a prior version show a
    // line summing to 141 against an estimate of 140.
    const l = recalculate(line(100,
      [0, 0, 0, ...new Array(9).fill(0)],
      ['rr', 'rr', 'rr', ...new Array(9).fill('xx')] as CellSource[]));
    expect(l.values.slice(0, 3)).toEqual([34, 33, 33]);
    expect(l.values.slice(0, 3).reduce((a, b) => a + b, 0)).toBe(100);
  });

  it('leaves the line unbalanced and visible when the typed months exceed the estimate', () => {
    // Deliberately NOT silently corrected. The condition is real -- more has been
    // forecast than was sold -- and hiding it would be worse than showing it.
    const l = recalculate(line(100,
      [80, 80, 0, ...new Array(9).fill(0)],
      ['uf', 'uf', 'rr', ...new Array(9).fill('xx')] as CellSource[]));
    expect(l.values[2]).toBe(0);
    expect(linesBalance(l)).toBe(false);
  });
});

describe('malformed input', () => {
  it('raises on a line that is not twelve months long, rather than making NaN cells', () => {
    expect(() => recalculate(line(100, [1, 2, 3], ['uf', 'uf', 'rr'] as CellSource[])))
      .toThrow(/12 of each are required/);
  });
});

describe('write refusals', () => {
  it('refuses a closed month and names where the number lives', () => {
    const l = harborline();
    const r = writeCell(l, 0, 99, 'trying it on');
    expect(r.ok).toBe(false);
    expect(r.refusal).toContain('closed');
    expect(r.refusal).toContain('Workday');
    expect(l.values[0]).toBe(55);
  });

  it('refuses a month outside the engagement dates and says how to open it', () => {
    const r = writeCell(harborline(), 9, 10, 'paste');
    expect(r.ok).toBe(false);
    expect(r.refusal).toContain('outside');
    expect(r.refusal).toContain('expected start');
  });

  it('refuses a negative or non-numeric forecast', () => {
    expect(writeCell(harborline(), 3, -5, '').ok).toBe(false);
    expect(writeCell(harborline(), 3, Number.NaN, '').ok).toBe(false);
  });

  it('treats writing the same value as a no-op, leaving the source alone', () => {
    // Clicking a cell to read it and clicking away is not an edit. An earlier
    // version converted a run-rate month to a typed forecast and wrote an audit
    // row for it, which quietly froze the spread.
    const l = recalculate(harborline());
    const before = l.sources[6];
    const r = writeCell(l, 6, l.values[6], '');
    expect(r.ok).toBe(true);
    expect(l.sources[6]).toBe(before);
  });
});

describe('editing', () => {
  it('converts an edited run-rate month to a user forecast and re-spreads the rest', () => {
    const l = recalculate(harborline());
    writeCell(l, 6, 50, 'client confirmed the July work');
    expect(l.sources[6]).toBe('uf');
    expect(linesBalance(l)).toBe(true);
  });

  it('offers only the months a user may type into', () => {
    expect(openMonths(harborline())).toEqual([2, 3, 4, 5, 6, 7]);
  });
});
