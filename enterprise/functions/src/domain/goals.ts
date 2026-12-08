/**
 * Goals, and the scoreboard the practice and group leaders actually read.
 *
 * One row a cost centre, with four figures that answer the only question a leader
 * asks on a Monday: actual-or-forecast, pipeline, the goal, and what is left to go
 * and get. "On the books" is carried as a fifth column because it is the sum of
 * the first two, and a leader who cannot verify the go-get by adding two numbers
 * stops trusting the go-get.
 *
 * TWO THINGS THAT ARE POLICY, NOT CODE, and are surfaced rather than decided here:
 *
 * 1. NETTING. A scope total nets a surplus in one cost centre against a shortfall
 *    in another. `goGetNet` is that figure. `goGetGross` sums only the cost
 *    centres that are short. They differ, often by a lot, and which one a firm
 *    manages to is a management decision. Both are returned; the UI shows both.
 *
 * 2. ATTRIBUTION. Revenue is credited either to the cost centre doing the work
 *    (the default, and what the firm asked for) or to the project's home room —
 *    the cost centre that originated it. The firm total is identical either way;
 *    only its distribution moves. See ./scope.ts.
 *
 * ENTERPRISE TODO
 * ---------------
 * 1. Goals live in `cr_costcentregoal`: one row per cost centre per fiscal month.
 *    There is no annual goal field. An annual figure that is not the sum of twelve
 *    months is how a plan quietly stops reconciling.
 * 2. Goal rows need their own approval state. Practice leaders propose, the group
 *    leader approves, and the approved version is what the scoreboard reads;
 *    otherwise the number moves under people mid-quarter. Add
 *    `cr_goalversion` with `draft | submitted | approved` and read only approved.
 * 3. This whole function belongs in Power BI as well, as DAX, for the pixel-perfect
 *    board pack. Keep ../../powerbi/measures.dax in step and test both against the
 *    fixtures in ../../tests/goals.test.ts.
 */

import { MONTHS, periodIndices } from './months';
import type { ForecastLine } from './forecast';

export interface CostCentre {
  code: string;
  name: string;
  practice: string;
  group: string;
  leadName: string;
  /** Twelve monthly goals in $K, index-aligned with MONTHS. */
  goals: number[];
}

export interface ScoreboardRow {
  costCentre: CostCentre;
  /** Closed Workday revenue in the period. */
  actual: number;
  /** Forecast on work already won. */
  forecast: number;
  /** Open pursuits, weighted or at face value depending on the request. */
  pipeline: number;
  /** actual + forecast + pipeline */
  onTheBooks: number;
  goal: number;
  /** Shortfall for this row only, floored at zero. */
  gap: number;
  /** Surplus for this row only, floored at zero. */
  over: number;
}

export interface ScoreboardTotal {
  actual: number;
  forecast: number;
  pipeline: number;
  onTheBooks: number;
  goal: number;
  /** goal - onTheBooks, floored at zero. Nets surpluses against shortfalls. */
  goGetNet: number;
  /** Sum of the per-row shortfalls. Ignores surpluses elsewhere. */
  goGetGross: number;
}

export interface LineWithPipeline extends ForecastLine {
  /** Probability 0..100, or null for won work. */
  probability: number | null;
}

/**
 * Weight a single cell, then round it.
 *
 * Rounding per cell and summing the rounded values — rather than summing and
 * rounding once — is a deliberate choice. It can differ from the "mathematically
 * correct" total by a unit or two, and it means every row on screen adds up when
 * somebody checks it with a finger. The second property is worth more.
 */
export const weightedCell = (value: number, probability: number | null): number =>
  probability === null ? value : Math.round((value * probability) / 100);

/* Generic over the line type on purpose: attribution needs fields this module
   has no business knowing about. Home-room reporting attributes a line to the
   worker's home cost centre rather than the one delivering it, and `homeRoom`
   lives on the Dataverse row, not in the forecast shape. Hard-coding
   LineWithPipeline here forces every caller to cast. */
export function scoreboard<L extends LineWithPipeline>(
  centres: CostCentre[],
  lines: L[],
  attributedCentre: (line: L) => string,
  period: string,
  weighted: boolean,
): { rows: ScoreboardRow[]; total: ScoreboardTotal } {
  const idx = periodIndices(period);

  const rows: ScoreboardRow[] = centres.map(centre => {
    let actual = 0;
    let forecast = 0;
    let pipeline = 0;

    for (const line of lines) {
      if (attributedCentre(line) !== centre.code) continue;
      for (const i of idx) {
        const src = line.sources[i];
        if (src === 'xx') continue;
        if (line.probability !== null) {
          pipeline += weighted ? weightedCell(line.values[i], line.probability) : line.values[i];
        } else if (src === 'wd') {
          actual += line.values[i];
        } else {
          forecast += line.values[i];
        }
      }
    }

    const goal = idx.reduce((a, i) => a + centre.goals[i], 0);
    const onTheBooks = actual + forecast + pipeline;

    return {
      costCentre: centre,
      actual,
      forecast,
      pipeline,
      onTheBooks,
      goal,
      gap: Math.max(goal - onTheBooks, 0),
      over: Math.max(onTheBooks - goal, 0),
    };
  });

  const sum = (pick: (r: ScoreboardRow) => number) => rows.reduce((a, r) => a + pick(r), 0);
  const goal = sum(r => r.goal);
  const onTheBooks = sum(r => r.onTheBooks);

  return {
    rows,
    total: {
      actual: sum(r => r.actual),
      forecast: sum(r => r.forecast),
      pipeline: sum(r => r.pipeline),
      onTheBooks,
      goal,
      goGetNet: Math.max(goal - onTheBooks, 0),
      goGetGross: sum(r => r.gap),
    },
  };
}

/** Monthly goals, then the quarter sums, then the year. Derived, never stored. */
export function goalLadder(centre: CostCentre) {
  const quarters = [0, 1, 2, 3].map(q =>
    MONTHS.map((_, i) => i)
      .filter(i => MONTHS[i].quarter === q)
      .reduce((a, i) => a + centre.goals[i], 0),
  );
  return {
    months: centre.goals.slice(),
    quarters,
    year: quarters.reduce((a, b) => a + b, 0),
  };
}
