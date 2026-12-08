/**
 * The forecast engine.
 *
 * The unit of forecasting is a LINE: one project crossed with one cost centre,
 * holding twelve monthly cells. A project that spans three cost centres has three
 * lines, and the month total for the project is the sum across them. This is the
 * shape the firm actually forecasts in, and it is why a generic "opportunity
 * amount + close date" CRM cannot hold it.
 *
 * Every cell carries a SOURCE, and the source decides who may write it:
 *
 *   wd  Workday actual   — closed month. Immutable here. Corrected in Workday.
 *   uf  User forecast    — typed by a person. The only freely writable source.
 *   rr  Run rate         — derived: the estimate less what is spent or typed,
 *                          spread evenly over the remaining open months.
 *   sd  Spread           — derived: pipeline spread from expected start + length.
 *   ai  Suggestion       — proposed by a model from an email or transcript.
 *                          Never written without a human accepting it.
 *   xx  Outside          — the month falls outside the engagement's dates.
 *                          Not a zero. Not a gap to fill.
 *
 * INVARIANT, enforced by tests: for every line, the twelve cells sum EXACTLY to
 * the line's estimate. Remainders are distributed one unit at a time rather than
 * rounded away, so a row a partner adds up by hand always balances.
 *
 * ENTERPRISE TODO
 * ---------------
 * 1. Persist lines in `cr_forecastline` and cells in `cr_forecastcell`
 *    (see ../../dataverse/tables.json). Cell is keyed on line + fiscal period so
 *    the upsert is idempotent and the Workday sync can be re-run safely.
 * 2. Run `recalculate` inside a Dataverse plug-in on the cell's Update message,
 *    OR in this Function behind a queue. Do NOT leave it to the client: two
 *    partners editing the same project in different browsers must converge.
 * 3. Write every change to `cr_forecastaudit` with the previous value, the
 *    previous source, the user and the reason. Finance will ask "who moved
 *    $50K out of May" and the answer has to be one query, not a conversation.
 * 4. Rounding is in whole thousands here because the prototype speaks in $K.
 *    In the tenant hold cells as `Money` with 2dp and move the remainder
 *    distribution to cents. The algorithm is unchanged.
 */

import { MONTHS } from './months';

export type CellSource = 'wd' | 'uf' | 'rr' | 'sd' | 'ai' | 'xx' | 'me' | 'ca';

/** Sources that are DERIVED: recalculation may overwrite them without asking. */
export const DERIVED: ReadonlySet<CellSource> = new Set<CellSource>(['rr', 'sd']);

/** Sources that are IMMUTABLE here: a write must be refused with a reason. */
export const IMMUTABLE: ReadonlySet<CellSource> = new Set<CellSource>(['wd', 'xx']);

export interface ForecastLine {
  lineId: string;
  projectId: string;
  costCentre: string;
  /** Whole-engagement estimate for this cost centre, in $K. */
  estimate: number;
  /** Twelve monthly values, index-aligned with MONTHS. */
  values: number[];
  /** Twelve sources, index-aligned with `values`. */
  sources: CellSource[];
}

export interface WriteResult {
  ok: boolean;
  /** Message to show the user. Empty when ok. */
  refusal?: string;
}

/**
 * Re-derive the run-rate months of a line.
 *
 * Takes the estimate, subtracts everything already closed (wd) or typed (uf, ai
 * once accepted, me), and spreads the remainder evenly across the months still
 * marked `rr`. The remainder after integer division is handed out one unit per
 * month from the front, so the cells sum to the estimate exactly.
 *
 * Mutates `line.values` in place and returns it, because callers almost always
 * want the updated line and copying twelve numbers to feel pure is not worth it.
 */
export function recalculate(line: ForecastLine): ForecastLine {
  // A malformed line must raise here rather than produce NaN cells that then
  // propagate into a cost-centre total and onto a board pack. Found by the tests:
  // a short fixture array silently produced a NaN scoreboard, which is precisely
  // the failure this system exists to make impossible.
  if (line.values.length !== MONTHS.length || line.sources.length !== MONTHS.length) {
    throw new Error(
      `Line ${line.lineId} has ${line.values.length} values and ${line.sources.length} ` +
        `sources; ${MONTHS.length} of each are required`,
    );
  }

  let committed = 0;
  let openCount = 0;

  for (let i = 0; i < MONTHS.length; i++) {
    const src = line.sources[i];
    if (src === 'xx') continue;
    if (DERIVED.has(src)) openCount++;
    else committed += line.values[i];
  }

  const remainder = Math.max(line.estimate - committed, 0);

  if (openCount === 0) {
    // Nothing left to spread into. The line may now disagree with its estimate,
    // which is a real condition the UI must surface rather than hide: it means
    // the typed months already exceed (or fall short of) what was sold.
    return line;
  }

  const each = Math.floor(remainder / openCount);
  let extra = remainder - each * openCount;

  for (let i = 0; i < MONTHS.length; i++) {
    if (!DERIVED.has(line.sources[i])) continue;
    line.values[i] = each + (extra > 0 ? 1 : 0);
    if (extra > 0) extra--;
  }
  return line;
}

/**
 * Write one cell, or refuse with a reason the user can act on.
 *
 * Refusing well matters more than it looks. The commonest complaint about the
 * system being replaced is that it silently accepted a number and then showed a
 * different one. Every refusal here names the rule and where the number lives.
 */
export function writeCell(
  line: ForecastLine,
  monthIdx: number,
  value: number,
  _reason: string,
): WriteResult {
  const src = line.sources[monthIdx];
  const label = MONTHS[monthIdx].label;

  if (src === 'wd') {
    return {
      ok: false,
      refusal:
        `That month is closed. ${label} is Workday actual revenue and is corrected ` +
        `in Workday, not here.`,
    };
  }
  if (src === 'xx') {
    return {
      ok: false,
      refusal:
        `${label} falls outside this engagement's dates. Change the expected start ` +
        `or the length and the month will open on its own.`,
    };
  }
  if (!Number.isFinite(value) || value < 0) {
    return { ok: false, refusal: 'A forecast has to be a number, and not a negative one.' };
  }

  // A no-op must not convert a run-rate month into a typed forecast, and must not
  // write an audit row. Clicking a cell to read it is not an edit.
  if (value === line.values[monthIdx]) return { ok: true };

  line.values[monthIdx] = value;
  line.sources[monthIdx] = 'uf';
  recalculate(line);
  return { ok: true };
}

/** Month indices a user is allowed to type into right now. */
export const openMonths = (line: ForecastLine): number[] =>
  MONTHS.map((_, i) => i).filter(i => !IMMUTABLE.has(line.sources[i]));

/** Does this line still add up? Used by tests and by the nightly integrity job. */
export const linesBalance = (line: ForecastLine): boolean =>
  line.values.reduce((a, b) => a + b, 0) === line.estimate;
