/**
 * Who can see what.
 *
 * A reporting level is a CEILING, not a preference. A practice leader sees the
 * cost centres in their own practice and cannot widen the view; a group leader
 * sees every practice in their group and may drill into any one of them; above
 * that, every business group. Getting this wrong is not a cosmetic bug — partner
 * compensation is downstream of these numbers, and a practice leader who can read
 * another practice's pipeline is a problem the firm will hear about from its
 * partners before it hears about it from IT.
 *
 * THE PROTOTYPE ENFORCES THIS IN THE BROWSER, WHICH IS NOT ENFORCEMENT.
 * It is a demonstration of the intended behaviour. In the tenant the boundary
 * must be in the platform, below the application:
 *
 *   1. Dataverse BUSINESS UNITS mirroring the cost-centre hierarchy
 *      (firm -> business group -> practice -> cost centre), with users placed in
 *      the unit they belong to.
 *   2. SECURITY ROLES granting Read at `Business Unit` depth for a practice
 *      leader and `Parent: Child Business Units` for a group leader. See
 *      ../../dataverse/security-roles.json.
 *   3. Power BI ROW-LEVEL SECURITY with the same hierarchy, because a leader who
 *      cannot see a practice in the app must not be able to see it in a report.
 *      This is the step most often skipped, and it undoes the other two.
 *   4. This module then narrows the view WITHIN what the platform already allows.
 *      It is a convenience, not a gate. Treat any reliance on it as a finding.
 *
 * ENTERPRISE TODO
 * ---------------
 * - Model the role as data, not as a code constant: `cr_leadership` rows pointing
 *   a user at a practice or a group, with start and end dates. Leaders change, and
 *   an acting leader covering a maternity leave must not need a deployment.
 * - Decide the dual-hat case before go-live. P. Novak leads the Economic Damages
 *   practice AND chairs the Disputes group. Does he get one seat with the wider
 *   remit, or a switch? The prototype gives him the wider remit; confirm.
 */

export type Level = 'me' | 'practice' | 'group' | 'firm';

export const LEVEL_ORDER: Level[] = ['me', 'practice', 'group', 'firm'];

export interface Viewer {
  userId: string;
  displayName: string;
  /** The widest level this person is entitled to. */
  ceiling: Level;
  /** Their own seat: cost-centre code, practice name or group name. */
  seat: string;
  ownCostCentre: string;
}

export interface CostCentreRef {
  code: string;
  practice: string;
  group: string;
}

/** The cost centres a viewer may see AT ALL, before any level is chosen. */
export function remit(viewer: Viewer, centres: CostCentreRef[]): CostCentreRef[] {
  switch (viewer.ceiling) {
    case 'firm':
      return centres.slice();
    case 'group':
      return centres.filter(c => c.group === viewer.seat);
    case 'practice':
      return centres.filter(c => c.practice === viewer.seat);
    default:
      return centres.filter(c => c.code === viewer.ownCostCentre);
  }
}

export const canUseLevel = (viewer: Viewer, level: Level): boolean =>
  LEVEL_ORDER.indexOf(level) <= LEVEL_ORDER.indexOf(viewer.ceiling);

/** Cost centres in view once a level and scope are chosen, intersected with the remit. */
export function inView(
  viewer: Viewer,
  centres: CostCentreRef[],
  level: Level,
  scope: string,
): CostCentreRef[] {
  if (!canUseLevel(viewer, level)) return [];
  return remit(viewer, centres).filter(c =>
    level === 'firm'
      ? true
      : level === 'group'
        ? c.group === scope
        : level === 'practice'
          ? c.practice === scope
          : c.code === viewer.ownCostCentre,
  );
}

/**
 * Which cost centre a line's revenue is credited to.
 *
 * Default: the cost centre doing the work. On the home-room basis: the cost centre
 * that originated the project. The firm total is the same either way.
 */
export const attribute = (
  line: { costCentre: string; homeRoom: string },
  homeRoomBasis: boolean,
): string => (homeRoomBasis ? line.homeRoom : line.costCentre);
