/**
 * Probability: the status default, the override, and decay. Fixtures match the
 * four pursuits in the browser prototype, at a clock of 8 March 2027.
 */
import { describe, expect, it } from 'vitest';
import {
  baseProbability,
  decay,
  explain,
  probability,
  quietDays,
  type Pursuit,
} from '../src/domain/probability';

const NOW = new Date('2027-03-08T00:00:00Z');
const p = (status: Pursuit['status'], lastActivityOn: string | null, override: number | null = null): Pursuit =>
  ({ pursuitId: 'X', status, probabilityOverride: override, lastActivityOn });

describe('the four prototype pursuits', () => {
  it('Northwind: Hot, touched 6 days ago, inside the grace period', () => {
    const x = p('Hot', '2027-03-02');
    expect(quietDays(x, NOW)).toBe(6);
    expect(decay(x, NOW)).toBe(0);
    expect(probability(x, NOW)).toBe(75);
  });

  it('Sable: Warm, quiet 49 days, loses 12 points', () => {
    const x = p('Warm', '2027-01-18');
    expect(quietDays(x, NOW)).toBe(49);
    expect(decay(x, NOW)).toBe(12);
    expect(probability(x, NOW)).toBe(38);
  });

  it('Cobalt: Qualifying, quiet 20 days, still inside the grace period', () => {
    const x = p('Qualifying', '2027-02-16');
    expect(quietDays(x, NOW)).toBe(20);
    expect(probability(x, NOW)).toBe(25);
  });

  it('Vantage: Prospecting, quiet 70 days, falls to the floor rather than below it', () => {
    const x = p('Prospecting', '2026-12-28');
    expect(quietDays(x, NOW)).toBe(70);
    expect(decay(x, NOW)).toBe(21);
    expect(probability(x, NOW)).toBe(5);
  });
});

describe('the override', () => {
  it('replaces the status default but still decays', () => {
    const x = p('Warm', '2027-01-18', 60);
    expect(baseProbability(x)).toBe(60);
    expect(probability(x, NOW)).toBe(48);
  });

  it('shows the base, not the decayed figure, so re-saving cannot decay twice', () => {
    // The bug this guards: the input showed 48, the user pressed save, and the
    // system stored 48 as the new base and then decayed it again to 36.
    const x = p('Warm', '2027-01-18', 60);
    expect(baseProbability(x)).toBe(60);
    expect(baseProbability(x)).not.toBe(probability(x, NOW));
  });

  it('a touch clears the decay but keeps the override', () => {
    const touched = { ...p('Warm', '2027-01-18', 60), lastActivityOn: '2027-03-08' };
    expect(probability(touched, NOW)).toBe(60);
  });
});

describe('the explanation', () => {
  it('states the arithmetic it just performed, so the two cannot drift', () => {
    const text = explain(p('Warm', '2027-01-18'), NOW);
    expect(text).toContain('50 percent is the default for Warm');
    expect(text).toContain('49 days');
    expect(text).toContain('12 points off');
    expect(text).toContain('leaving 38 percent');
  });

  it('names the floor when the floor is what is being shown', () => {
    expect(explain(p('Prospecting', '2026-12-28'), NOW)).toContain('the floor');
  });
});
