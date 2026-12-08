import { describe, it, expect } from 'vitest';
import {
  routes,
  queueFor,
  heldBack,
  rankAndCap,
  whyAsked,
  ORG_CAP,
  type Ask,
  type Viewer,
} from '../src/domain/askRouting';

/* Four seats, as in the prototype: an individual contributor with reports, a
   practice leader, a group leader, and firm leadership with no book. */
const ortega: Viewer = { upn: 'ortega', reports: ['okafor', 'alvarez', 'park'] };
const iyer: Viewer = {
  upn: 'iyer',
  reports: ['ortega', 'vance'],
  leads: { level: 'prac', ledCostCentres: ['410'] },
};
const novak: Viewer = {
  upn: 'novak',
  reports: ['iyer', 'chen', 'haig'],
  leads: { level: 'grp', ledCostCentres: ['430'], ledBusinessGroup: 'Disputes' },
};
const firm: Viewer = { upn: 'firm', reports: [], leads: { level: 'firm', ledCostCentres: [] } };

const own = (id: string, owner: string): Ask => ({ askId: id, scope: 'own', ownerUpn: owner });
const team = (id: string, owner: string, mgr: string): Ask => ({
  askId: id,
  scope: 'team',
  ownerUpn: owner,
  managerUpn: mgr,
});
const origin = (id: string, by: string): Ask => ({ askId: id, scope: 'origin', originatorUpn: by });
const struct = (id: string, extra: Partial<Ask>): Ask => ({
  askId: id,
  scope: 'structural',
  watchId: 'quarter',
  ...extra,
});

describe('the personal universe is the same product for everybody', () => {
  it('gives each person their own work', () => {
    expect(routes(own('a1', 'ortega'), ortega, 'mine')).toBe(true);
    expect(routes(own('a1', 'ortega'), iyer, 'mine')).toBe(false);
  });

  it('gives a practice leader their own pursuits, exactly like anyone else', () => {
    expect(routes(own('i1', 'iyer'), iyer, 'mine')).toBe(true);
  });

  it('gives firm leadership their own work too, if they have any', () => {
    expect(routes(own('f1', 'firm'), firm, 'mine')).toBe(true);
  });

  it('routes a stalled ask to the one manager named on it', () => {
    const t = team('b1', 'okafor', 'ortega');
    expect(routes(t, ortega, 'mine')).toBe(true);
    expect(routes(t, iyer, 'mine')).toBe(false); // her report is ortega, not okafor
    expect(routes(t, novak, 'mine')).toBe(false);
  });

  it('will not route a team ask to a manager it is not addressed to', () => {
    expect(routes(team('b1', 'okafor', 'iyer'), ortega, 'mine')).toBe(false);
  });

  it('follows origination to the person, however senior', () => {
    expect(routes(origin('c1', 'iyer'), iyer, 'mine')).toBe(true);
    expect(routes(origin('c2', 'novak'), novak, 'mine')).toBe(true);
    expect(routes(origin('c2', 'novak'), iyer, 'mine')).toBe(false);
  });

  it('never puts a structural ask in a personal universe', () => {
    const s = struct('s1', { reach: 'prac', costCentre: '410' });
    expect(routes(s, iyer, 'mine')).toBe(false);
    expect(routes(s, novak, 'mine')).toBe(false);
    expect(routes(s, firm, 'mine')).toBe(false);
  });

  it('stops asking once another answer has settled it', () => {
    const t: Ask = { ...team('i3', 'ortega', 'iyer'), settledBy: 'a2' };
    expect(routes(t, iyer, 'mine')).toBe(true);
    expect(routes(t, iyer, 'mine', new Set(['a2']))).toBe(false);
  });
});

describe('the org universe holds nobody’s work', () => {
  it('is empty for somebody who leads nothing', () => {
    expect(routes(struct('s1', { reach: 'prac', costCentre: '410' }), ortega, 'org')).toBe(false);
    expect(queueFor([own('a1', 'ortega')], ortega, 'org')).toEqual([]);
  });

  it('never lets an operational ask upward, at any level', () => {
    for (const v of [iyer, novak, firm]) {
      expect(routes(own('a1', 'ortega'), v, 'org')).toBe(false);
      expect(routes(team('b1', 'okafor', 'ortega'), v, 'org')).toBe(false);
      expect(routes(origin('c1', 'iyer'), v, 'org')).toBe(false);
    }
  });

  it('shows a practice leader only the centres they lead', () => {
    expect(routes(struct('s0', { reach: 'prac', costCentre: '410' }), iyer, 'org')).toBe(true);
    expect(routes(struct('s1', { reach: 'prac', costCentre: '440' }), iyer, 'org')).toBe(false);
  });

  it('shows a group leader their group and not another', () => {
    expect(
      routes(struct('s1', { reach: 'prac', costCentre: '440', businessGroup: 'Disputes' }), novak, 'org'),
    ).toBe(true);
    expect(
      routes(struct('s5', { reach: 'prac', costCentre: '520', businessGroup: 'Advisory' }), novak, 'org'),
    ).toBe(false);
  });

  it('shows the firm everything structural', () => {
    expect(
      routes(struct('s5', { reach: 'prac', costCentre: '520', businessGroup: 'Advisory' }), firm, 'org'),
    ).toBe(true);
    expect(routes(struct('s4', { reach: 'firm' }), firm, 'org')).toBe(true);
  });

  it('does not push a firm-level ask down to a group', () => {
    expect(routes(struct('s4', { reach: 'firm' }), novak, 'org')).toBe(false);
    expect(routes(struct('s2', { reach: 'grp', businessGroup: 'Disputes' }), iyer, 'org')).toBe(false);
  });

  it('refuses a structural ask with no reach, rather than showing it to everyone', () => {
    expect(routes(struct('bad', {}), firm, 'org')).toBe(false);
  });
});

describe('the cap', () => {
  const asks: Ask[] = [
    struct('s4', { reach: 'firm', stakeK: 1200 }),
    struct('s2', { reach: 'grp', stakeK: 550 }),
    struct('s0', { reach: 'prac', stakeK: 180 }),
    struct('s1', { reach: 'prac', stakeK: 58 }),
    struct('s3', { reach: 'grp', stakeK: null }),
  ];

  it('shows the biggest and keeps the rest reachable', () => {
    const { shown, below } = rankAndCap(asks);
    expect(shown.map((a) => a.askId)).toEqual(['s4', 's2', 's0']);
    expect(below.map((a) => a.askId)).toEqual(['s1', 's3']);
    expect(shown.length).toBe(ORG_CAP);
  });

  it('sorts a stake-less ask last, which is the flaw TODO 5 names', () => {
    const { below } = rankAndCap(asks);
    expect(below[below.length - 1].askId).toBe('s3');
  });

  it('loses nothing: shown plus below is everything', () => {
    const { shown, below } = rankAndCap(asks);
    expect([...shown, ...below].length).toBe(asks.length);
  });
});

describe('held back', () => {
  const centre = (upn: string) =>
    ({
      ortega: { code: '410', group: 'Disputes' },
      okafor: { code: '410', group: 'Disputes' },
      haig: { code: '440', group: 'Disputes' },
      osei: { code: '520', group: 'Advisory' },
    })[upn];

  const asks: Ask[] = [
    own('a1', 'ortega'),
    team('b1', 'okafor', 'ortega'),
    own('h1', 'haig'),
    own('o1', 'osei'),
    struct('s0', { reach: 'prac', costCentre: '410' }),
  ];

  it('counts the operational asks a practice leader is not shown', () => {
    // 410 holds a1 and b1; neither is hers to answer
    expect(heldBack(asks, iyer, centre)).toBe(2);
  });

  it('counts across a group but not outside it', () => {
    // Disputes holds a1, b1, h1. None reach novak's own universe.
    expect(heldBack(asks, novak, centre)).toBe(3);
  });

  it('counts everything operational at firm level', () => {
    expect(heldBack(asks, firm, centre)).toBe(4);
  });

  it('is zero for somebody who leads nothing', () => {
    expect(heldBack(asks, ortega, centre)).toBe(0);
  });

  it('does not count an ask the leader can already see in their own universe', () => {
    const withHers: Ask[] = [...asks, own('i1', 'iyer')];
    const c = (u: string) => (u === 'iyer' ? { code: '410', group: 'Disputes' } : centre(u));
    expect(heldBack(withHers, iyer, c)).toBe(2);
  });

  it('drops as answers come in', () => {
    expect(heldBack(asks, iyer, centre, new Set(['a1']))).toBe(1);
    expect(heldBack(asks, iyer, centre, new Set(['a1', 'b1']))).toBe(0);
  });

  it('never returns the asks themselves — only a count', () => {
    expect(typeof heldBack(asks, firm, centre)).toBe('number');
  });
});

describe('whyAsked', () => {
  it('names the watch for a structural ask rather than hand-waving', () => {
    const s = whyAsked(struct('s1', { reach: 'prac' }), 'A quarter that can no longer be made', 'more than 10% short');
    expect(s).toContain('A quarter that can no longer be made');
    expect(s).toContain('more than 10% short');
  });

  it('says plainly that nothing operational reaches a structural screen', () => {
    expect(whyAsked(struct('s1', { reach: 'prac' }))).toContain('No person’s work reaches this screen');
  });

  it('explains origination as following the person, not the matter', () => {
    expect(whyAsked(origin('c1', 'iyer'))).toContain('Origination follows the person');
  });
});
