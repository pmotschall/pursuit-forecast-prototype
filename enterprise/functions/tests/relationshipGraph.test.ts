import { describe, it, expect } from 'vitest';
import {
  bestTie,
  boxContents,
  DETAILED_LIMIT,
  groupWeight,
  labelWeight,
  MapGroup,
  rank,
  split,
  Tie,
  tieWeight,
} from '../src/domain/relationshipGraph';

const tie = (to: string, score: number | null, label = '', internal = false): Tie => ({
  to,
  label,
  score,
  internal,
});
const grp = (
  accountId: string,
  ties: Tie[] = [],
  matterIds: string[] = [],
  isEmployer = false,
  isOurFirm = false,
): MapGroup => ({ accountId, ties, matterIds, isEmployer, isOurFirm });

describe('tie strength', () => {
  it('uses the real score for a client contact', () => {
    expect(tieWeight(tie('a', 5, 'anything'))).toBe(5);
    expect(tieWeight(tie('a', 0, 'client, strong'))).toBe(0);
  });

  it('falls back to the label only when there is no score', () => {
    expect(tieWeight(tie('a', null, 'referral source, 9 years'))).toBe(4);
    expect(tieWeight(tie('a', 4, 'reports to', true))).toBe(labelWeight('reports to'));
  });

  it('reads a meeting count out of the label', () => {
    expect(labelWeight('client, 7 meetings')).toBe(4);
    expect(labelWeight('client, 4 meetings')).toBe(3);
    expect(labelWeight('spoke once')).toBe(1);
  });

  it('never lets the label lower a strong verbal cue', () => {
    expect(labelWeight('referral source, 1 year')).toBe(4);
  });
});

describe('group weight', () => {
  it('always puts the employer and our own firm first', () => {
    const web = [
      grp('strong', [tie('x', 5)], ['M-1', 'M-2']),
      grp('ourfirm', [], [], false, true),
      grp('employer', [], [], true),
    ];
    expect(rank(web).map((g) => g.accountId)).toEqual(['employer', 'ourfirm', 'strong']);
  });

  it('prefers one strong tie to several weak ones', () => {
    const one = grp('one', [tie('a', 5)]);
    const many = grp('many', [tie('b', 1), tie('c', 1), tie('d', 1), tie('e', 1)]);
    expect(groupWeight(one)).toBeGreaterThan(groupWeight(many));
  });

  it('breaks a true tie on account id, so the map does not shuffle', () => {
    const a = grp('bravo', [tie('x', 3)]);
    const b = grp('alpha', [tie('y', 3)]);
    expect(rank([a, b]).map((g) => g.accountId)).toEqual(['alpha', 'bravo']);
    expect(rank([b, a]).map((g) => g.accountId)).toEqual(['alpha', 'bravo']);
  });

  it('scores an organisation we know nobody at above nothing when work is shared', () => {
    expect(groupWeight(grp('party', [], ['M-1']))).toBeGreaterThan(groupWeight(grp('empty')));
  });

  it('bestTie is 0, not NaN, for an organisation with no contacts', () => {
    expect(bestTie(grp('empty'))).toBe(0);
  });
});

describe('splitting the web', () => {
  const web = Array.from({ length: 9 }, (_, i) => grp('acct-' + i, [tie('p' + i, (i % 5) as number)]));

  it('draws the limit in detail and keeps the rest', () => {
    const s = split(web);
    expect(s.detailed).toHaveLength(DETAILED_LIMIT);
    expect(s.remainder).toHaveLength(9 - DETAILED_LIMIT);
  });

  it('reports the size of the WHOLE web, not the drawn part', () => {
    expect(split(web).total).toBe(9);
    expect(split(web, 2).total).toBe(9);
  });

  it('loses nothing: detailed plus remainder is the whole web', () => {
    const s = split(web, 3);
    const ids = s.detailed.concat(s.remainder).map((g) => g.accountId).sort();
    expect(ids).toEqual(web.map((g) => g.accountId).sort());
  });

  it('draws everything when the web is smaller than the limit', () => {
    const small = web.slice(0, 3);
    const s = split(small);
    expect(s.detailed).toHaveLength(3);
    expect(s.remainder).toHaveLength(0);
  });
});

describe('one box', () => {
  const g = grp('a', [tie('v', 1), tie('w', 5), tie('x', 3), tie('y', 4), tie('z', 2)]);

  it('shows the strongest first', () => {
    expect(boxContents(g, 3).shown.map((t) => t.to)).toEqual(['w', 'y', 'x']);
  });

  it('counts the tail rather than discarding it', () => {
    expect(boxContents(g, 3).hiddenCount).toBe(2);
    expect(boxContents(g, 99).hiddenCount).toBe(0);
  });

  it('does not mutate the group it was given', () => {
    const before = g.ties.map((t) => t.to);
    boxContents(g, 2);
    expect(g.ties.map((t) => t.to)).toEqual(before);
  });
});
