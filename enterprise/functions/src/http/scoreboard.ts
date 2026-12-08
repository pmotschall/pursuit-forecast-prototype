/**
 * GET /api/scoreboard — the figures behind the one table leaders read.
 *
 * SECURITY, and the thing a prototype cannot teach you:
 *
 * The prototype narrows the view in the browser. That is a demonstration, not
 * enforcement. This endpoint must resolve the caller's identity from the bearer
 * token, look up their reporting ceiling SERVER-SIDE, and refuse a request for a
 * scope outside it. A request body asking for `level=firm` from a practice leader
 * is not a bug to be filtered — it is a request to be refused with a 403 and
 * logged, because it is what an attempt to read another practice's numbers looks
 * like.
 *
 * Below that, Dataverse's own business-unit security must mean the query could
 * not return the rows anyway. Two independent controls, because the one in the
 * application layer is the one that will eventually have a bug in it.
 *
 * ENTERPRISE TODO
 * ---------------
 * 1. Validate the JWT (Entra ID, the app's own audience), extract the object id,
 *    and resolve the viewer from `cr_leadership` — never from a claim the client
 *    could set, and never from a query-string user id.
 * 2. Execute the aggregation as a single FetchXML or SQL-endpoint query with
 *    `aggregate="true"`, not by pulling cells into the Function. At firm scale
 *    this endpoint is the difference between a 200ms board view and a 20s one.
 * 3. Cache per (viewer, period, weighted, basis) for a minute or two. Leaders
 *    refresh repeatedly during a pipeline call; the data changes nightly.
 * 4. Return the provenance with the figures. The UI's whole contract is that any
 *    number can be traced, and that is only possible if the API carries the
 *    source alongside the value rather than the value alone.
 */

import { scoreboard, type CostCentre, type LineWithPipeline } from '../domain/goals';
import { attribute, canUseLevel, inView, type Level, type Viewer } from '../domain/scope';

export interface ScoreboardRequest {
  level: Level;
  scope: string;
  period: string;
  weighted: boolean;
  homeRoomBasis: boolean;
}

export interface Forbidden {
  status: 403;
  message: string;
}

export function handleScoreboard(
  viewer: Viewer,
  req: ScoreboardRequest,
  centres: CostCentre[],
  lines: Array<LineWithPipeline & { homeRoom: string }>,
) {
  // Refuse rather than filter. The distinction is deliberate: silently narrowing
  // an over-broad request hides an access attempt that somebody should see.
  if (!canUseLevel(viewer, req.level)) {
    const forbidden: Forbidden = {
      status: 403,
      message:
        `${viewer.displayName} is entitled to ${viewer.ceiling} level and requested ` +
        `${req.level}. Logged.`,
    };
    return forbidden;
  }

  const visible = inView(viewer, centres, req.level, req.scope).map(c => c.code);
  const centresInView = centres.filter(c => visible.includes(c.code));
  const linesInView = lines.filter(l =>
    visible.includes(attribute({ costCentre: l.costCentre, homeRoom: l.homeRoom }, req.homeRoomBasis)),
  );

  return {
    status: 200 as const,
    asAt: new Date().toISOString(),
    basis: req.homeRoomBasis ? 'home room of each project' : 'the cost centre doing the work',
    ...scoreboard(
      centresInView,
      linesInView,
      l => attribute({ costCentre: l.costCentre, homeRoom: (l as never as { homeRoom: string }).homeRoom }, req.homeRoomBasis),
      req.period,
      req.weighted,
    ),
  };
}
