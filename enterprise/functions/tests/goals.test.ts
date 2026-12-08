/**
 * Goals and the scoreboard. The fixtures are the six cost centres in the browser
 * prototype, so a divergence between this engine and the demo shows up as a
 * failing test rather than as a leader noticing two different numbers.
 */
import { describe, expect, it } from 'vitest';
import { MONTHS, periodIndices, quarterIndices } from '../src/domain/months';
import { goalLadder, scoreboard, weightedCell, type CostCentre, type LineWithPipeline } from '../src/domain/goals';
import { canUseLevel, inView, remit, type Viewer } from '../src/domain/scope';
import type { CellSource } from '../src/domain/forecast';

const cc = (code: string, practice: string, group: string, leadName: string, goals: number[]): CostCentre =>
  ({ code, name: code, practice, group, leadName, goals });

const CENTRES: CostCentre[] = [
  cc('410', 'Forensic Accounting', 'Disputes and Investigations', 'R. Iyer', [70,75,80,80,80,75,65,65,80,80,80,70]),
  cc('420', 'Data Analytics',      'Disputes and Investigations', 'S. Chen', [55,60,65,70,70,65,55,55,70,70,70,75]),
  cc('430', 'Economics',           'Disputes and Investigations', 'P. Novak',[75,80,85,85,85,80,70,70,85,85,85,75]),
  cc('440', 'Investigations',      'Disputes and Investigations', 'J. Haig', [45,48,52,52,52,50,42,42,50,55,55,57]),
  cc('510', 'Construction',        'Advisory',                    'T. Reyes',[40,45,45,50,50,45,35,35,45,50,50,50]),
  cc('520', 'Valuation',           'Advisory',                    'K. Osei', [32,34,36,38,38,36,30,30,35,38,38,35]),
];

describe('the goal ladder', () => {
  it('builds a quarter from its three months and the year from its four quarters', () => {
    for (const centre of CENTRES) {
      const l = goalLadder(centre);
      for (let q = 0; q < 4; q++) {
        const fromMonths = quarterIndices(q).reduce((a, i) => a + centre.goals[i], 0);
        expect(l.quarters[q]).toBe(fromMonths);
      }
      expect(l.year).toBe(l.quarters.reduce((a, b) => a + b, 0));
      expect(l.year).toBe(centre.goals.reduce((a, b) => a + b, 0));
    }
  });

  it('matches the annual figures the prototype shows', () => {
    const annual = Object.fromEntries(CENTRES.map(c => [c.code, goalLadder(c).year]));
    expect(annual).toEqual({ '410': 900, '420': 780, '430': 960, '440': 600, '510': 540, '520': 420 });
    expect(Object.values(annual).reduce((a, b) => a + b, 0)).toBe(4200);
  });

  it('has no annual goal field to drift: the year is always derived', () => {
    const c = CENTRES[0];
    const before = goalLadder(c).year;
    c.goals[5] += 10;
    expect(goalLadder(c).year).toBe(before + 10);
    c.goals[5] -= 10;
  });
});

describe('weighting', () => {
  it('rounds each cell so a column of figures adds up by hand', () => {
    // Summing then rounding would give 38; rounding each cell gives 36, and 36 is
    // what the twelve visible cells actually add to.
    const cells = [15, 15, 15, 15, 15];
    const perCell = cells.map(v => weightedCell(v, 49)).reduce((a, b) => a + b, 0);
    const summedThenRounded = Math.round(cells.reduce((a, b) => a + b, 0) * 0.49);
    expect(perCell).toBe(35);
    expect(summedThenRounded).toBe(37);
    expect(perCell).not.toBe(summedThenRounded);
  });

  it('never weights won work', () => {
    expect(weightedCell(100, null)).toBe(100);
  });
});

const line = (
  costCentre: string, homeRoom: string, values: number[], sources: CellSource[],
  probability: number | null,
): LineWithPipeline & { homeRoom: string } => ({
  lineId: costCentre + homeRoom, projectId: 'P', costCentre, homeRoom,
  estimate: values.reduce((a, b) => a + b, 0), values, sources, probability,
});

const twelve = (v: number) => new Array(12).fill(v);
const srcs = (s: CellSource) => new Array(12).fill(s) as CellSource[];

describe('the scoreboard', () => {
  const lines = [
    // 410: two closed months of 50, then ten forecast months of 40
    line('410', '410', [50,50,...new Array(10).fill(40)], ['wd','wd',...new Array(10).fill('uf')] as CellSource[], null),
    // 410 pipeline at 50 percent
    line('410', '430', twelve(10), srcs('sd'), 50),
  ];

  it('splits actual from forecast and keeps pipeline apart from both', () => {
    const { rows } = scoreboard([CENTRES[0]], lines, l => l.costCentre, 'year', false);
    expect(rows[0].actual).toBe(100);
    expect(rows[0].forecast).toBe(400);
    expect(rows[0].pipeline).toBe(120);
    expect(rows[0].onTheBooks).toBe(620);
  });

  it('on the books is exactly the two columns beside it added together', () => {
    const { rows, total } = scoreboard([CENTRES[0]], lines, l => l.costCentre, 'year', true);
    for (const r of rows) expect(r.onTheBooks).toBe(r.actual + r.forecast + r.pipeline);
    expect(total.onTheBooks).toBe(total.actual + total.forecast + total.pipeline);
  });

  it('weighting moves the pipeline column and nothing else', () => {
    const plain = scoreboard([CENTRES[0]], lines, l => l.costCentre, 'year', false).rows[0];
    const wtd = scoreboard([CENTRES[0]], lines, l => l.costCentre, 'year', true).rows[0];
    expect(wtd.actual).toBe(plain.actual);
    expect(wtd.forecast).toBe(plain.forecast);
    expect(wtd.pipeline).toBe(60);
  });

  it('reports the netted and the gross go-get, because they differ and it matters', () => {
    const centres = [
      cc('A', 'A', 'G', 'x', twelve(10)),   // goal 120
      cc('B', 'B', 'G', 'y', twelve(10)),   // goal 120
    ];
    const ls = [
      line('A', 'A', twelve(5), srcs('uf'), null),    // 60 against 120: short 60
      line('B', 'B', twelve(20), srcs('uf'), null),   // 240 against 120: over 120
    ];
    const { total } = scoreboard(centres, ls, l => l.costCentre, 'year', false);
    expect(total.goGetNet).toBe(0);     // 240 goal, 300 on the books
    expect(total.goGetGross).toBe(60);  // A is still 60 short
    expect(total.goGetNet).not.toBe(total.goGetGross);
  });

  it('home-room attribution moves the distribution and never the firm total', () => {
    const both = [CENTRES[0], CENTRES[2]];
    const byWorker = scoreboard(both, lines, l => l.costCentre, 'year', false);
    const byHomeRoom = scoreboard(both, lines, l => l.homeRoom, 'year', false);
    expect(byWorker.total.onTheBooks).toBe(byHomeRoom.total.onTheBooks);
    expect(byWorker.rows[0].onTheBooks).not.toBe(byHomeRoom.rows[0].onTheBooks);
  });

  it('a quarter is the sum of its months and the year the sum of its quarters', () => {
    const year = scoreboard(CENTRES, lines, l => l.costCentre, 'year', false).total;
    const quarters = ['q0','q1','q2','q3'].map(q =>
      scoreboard(CENTRES, lines, l => l.costCentre, q, false).total);
    expect(quarters.reduce((a, t) => a + t.goal, 0)).toBe(year.goal);
    expect(quarters.reduce((a, t) => a + t.onTheBooks, 0)).toBe(year.onTheBooks);
    for (let q = 0; q < 4; q++) {
      const months = quarterIndices(q).map(i =>
        scoreboard(CENTRES, lines, l => l.costCentre, 'm' + i, false).total);
      expect(months.reduce((a, t) => a + t.goal, 0)).toBe(quarters[q].goal);
      expect(months.reduce((a, t) => a + t.onTheBooks, 0)).toBe(quarters[q].onTheBooks);
    }
  });

  it('counts a month outside the engagement dates as nothing at all', () => {
    const outside = [line('410', '410', twelve(10), srcs('xx'), null)];
    const { rows } = scoreboard([CENTRES[0]], outside, l => l.costCentre, 'year', false);
    expect(rows[0].onTheBooks).toBe(0);
  });
});

describe('the reporting ceiling', () => {
  const v = (ceiling: Viewer['ceiling'], seat: string): Viewer =>
    ({ userId: 'u', displayName: 'Test', ceiling, seat, ownCostCentre: '410' });

  it('a practice leader reaches their own practice and nothing else', () => {
    const r = remit(v('practice', 'Forensic Accounting'), CENTRES);
    expect(r.map(c => c.code)).toEqual(['410']);
    expect(canUseLevel(v('practice', 'Forensic Accounting'), 'group')).toBe(false);
    expect(canUseLevel(v('practice', 'Forensic Accounting'), 'firm')).toBe(false);
  });

  it('a group leader reaches every practice in the group and may drill into one', () => {
    const gl = v('group', 'Disputes and Investigations');
    expect(remit(gl, CENTRES).map(c => c.code)).toEqual(['410','420','430','440']);
    expect(inView(gl, CENTRES, 'practice', 'Data Analytics').map(c => c.code)).toEqual(['420']);
    // and cannot reach outside the group even by naming a practice in it
    expect(inView(gl, CENTRES, 'practice', 'Valuation')).toEqual([]);
  });

  it('firm leadership reaches every business group', () => {
    const fl = v('firm', 'all');
    expect(remit(fl, CENTRES).length).toBe(6);
    expect(new Set(remit(fl, CENTRES).map(c => c.group)).size).toBe(2);
  });

  it('returns nothing rather than something when the level is above the ceiling', () => {
    expect(inView(v('practice', 'Forensic Accounting'), CENTRES, 'firm', 'all')).toEqual([]);
  });
});

describe('the fiscal calendar', () => {
  it('runs on calendar quarters: Q1 is January to March', () => {
    expect(quarterIndices(0).map(i => MONTHS[i].label)).toEqual(['Jan 27','Feb 27','Mar 27']);
    expect(quarterIndices(3).map(i => MONTHS[i].label)).toEqual(['Oct 27','Nov 27','Dec 27']);
  });

  it('treats every month and the whole year as the same twelve indices', () => {
    expect(periodIndices('all')).toEqual(periodIndices('year'));
    expect(periodIndices('year').length).toBe(12);
  });
});
