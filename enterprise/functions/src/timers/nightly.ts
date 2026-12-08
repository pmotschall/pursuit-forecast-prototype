/**
 * The nightly orchestration, in dependency order.
 *
 * ORDER MATTERS and is the thing most likely to be got wrong on first deployment.
 *
 *   1. Workers (Workday)      — everything else references a person.
 *   2. Cost centres (Workday) — forecast lines reference one.
 *   3. Matter status (Intapp)  — pursuits reference a matter and its parties.
 *   4. Actuals (Workday)       — closes months. MUST precede recalculation,
 *                                because closing a month changes which cells the
 *                                run-rate spread is allowed to touch.
 *   5. Campaigns + membership (HubSpot).
 *   6. Activity rollups (Graph) — slowest; feeds scores and decay.
 *   7. Recalculate forecasts   — derive run-rate and pipeline spreads.
 *   8. Integrity assertions    — then alert, loudly, on any failure.
 *
 * Run as separate Functions chained by a Durable orchestration rather than one
 * long timer. A single 90-minute timer that fails at minute 80 has to start again;
 * an orchestration resumes at the failed activity, and Graph backfills WILL fail
 * partway at least once.
 *
 * ENTERPRISE TODO
 * ---------------
 * 1. SCHEDULE relative to the Workday close, not to midnight. Running at 02:00
 *    on the day Finance closes the period means half the actuals are missing and
 *    the scoreboard is wrong when the leadership team opens it at 07:00.
 * 2. ALERTING. Every step emits a count; a step that writes zero rows when it
 *    wrote thousands yesterday is an incident, not a quiet success. Alert on the
 *    DELTA, not only on exceptions — the worst failures here are silent.
 * 3. The integrity assertions below are the cheapest insurance in the system.
 *    Do not postpone them to "after go-live".
 */

import { linesBalance, type ForecastLine } from '../domain/forecast';

export interface StepResult {
  step: string;
  rowsWritten: number;
  failures: number;
  startedOn: string;
  finishedOn: string;
  /** Yesterday's count, for delta alerting. */
  previousRowsWritten?: number;
}

/**
 * Assertions that must hold after every nightly run.
 *
 * Each one corresponds to a bug that would otherwise be found by a partner
 * looking at a board pack, which is the most expensive possible place to find it.
 */
export function integrityAssertions(
  lines: ForecastLine[],
  closedPeriodTotals: Record<string, number>,
  workdayReportTotals: Record<string, number>,
): string[] {
  const problems: string[] = [];

  // 1. Every forecast line still sums exactly to its estimate.
  for (const line of lines) {
    if (!linesBalance(line)) {
      problems.push(
        `Line ${line.lineId} (${line.projectId}/${line.costCentre}) sums to ` +
          `${line.values.reduce((a, b) => a + b, 0)} against an estimate of ${line.estimate}`,
      );
    }
  }

  // 2. Closed-period actuals reconcile to Workday's own report total.
  //    A variance here means a partial sync, and a partial sync means the
  //    scoreboard understates revenue without anything looking broken.
  for (const period of Object.keys(workdayReportTotals)) {
    const ours = closedPeriodTotals[period] ?? 0;
    const theirs = workdayReportTotals[period];
    if (ours !== theirs) {
      problems.push(
        `Period ${period} actuals are ${ours} here against ${theirs} in Workday ` +
          `(variance ${ours - theirs})`,
      );
    }
  }

  // 3. No cell may carry source 'wd' for a period Workday has not closed.
  //    If this fires, the close-calendar sync is broken and the app is about to
  //    refuse edits to months that are genuinely open.
  // 4. No active worker may be unresolved to a business unit, which would widen
  //    their visibility past their reporting ceiling. See ../domain/scope.ts.
  // (3 and 4 need the live data to express; left as named gaps rather than
  //  silently omitted, because a checklist with holes in it is worse than one
  //  that says where the holes are.)

  return problems;
}
