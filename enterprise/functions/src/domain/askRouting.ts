/**
 * WHO GETS ASKED WHAT.
 *
 * This is the most important file in the alternative front end, and the one most
 * likely to be got wrong by building the obvious thing.
 *
 * THE OBVIOUS THING, WHICH IS WRONG. Scope a queue the way you scope a report:
 * a practice leader sees their practice's asks, a group leader sees the group's,
 * firm leadership sees everything. Do that and a group leader opens the app to
 * four hundred items about forecasts they will never touch, decides it is not
 * for them, and never opens it again. The queue dies of volume, and it dies at
 * exactly the level whose attention was the point.
 *
 * THE SECOND OBVIOUS THING, ALSO WRONG. Having seen that, scope the queue so a
 * leader gets structural asks ONLY. That loses the fact that a practice leader
 * is also a fee earner with their own clients, their own forecasts, their own
 * relationships going cold and their own reports going quiet. Give them only
 * the structural view and you have built them a dashboard, not a work queue,
 * and the work they personally owe the firm goes untracked - which is exactly
 * how the system this replaces failed at the top of the house.
 *
 * THE RULE INSTEAD: TWO UNIVERSES, NOT ONE RANK.
 *
 *   MINE   Everybody has one and it is identical for everybody, from the newest
 *          manager to the head of the firm. It holds:
 *            own     work this person owns. Never travels upward.
 *            team    a report's work that has stalled or needs a decision that
 *                    is not theirs to take alone. The report is asked
 *                    separately; the manager is not handed a chase list.
 *            origin  clients this person brought in, however senior they are.
 *                    The relationship is theirs even when the matter is not.
 *
 *   ORG    Only for somebody who leads a cost centre, a business group or the
 *          firm, and it holds NOTHING belonging to the people below them:
 *            structural  coverage that will not meet the goal, a quarter that
 *                        can no longer be made, a concentration nobody has
 *                        noticed. Raised only by a firing WATCH (watches.ts),
 *                        ranked by what is at stake, and CAPPED.
 *
 * A leader therefore answers the same personal queue as everyone else, and gets
 * a short structural queue on top - which only has anything in it when the
 * numbers say so.
 *
 * THE CONSEQUENCE WORTH STATING. An empty ORG queue is the normal, healthy
 * state. The UI must say so with a count of what is deliberately held back - see
 * `heldBack` - and with every watch's current reading, or the first thing a
 * leader concludes is that the system is broken and the second is that nobody
 * is doing any work.
 *
 * THE RISK WORTH STATING. Twenty small operational failures that together are
 * one structural problem will never reach a leader unless somebody wrote the
 * rule that spots the pattern. Those watches are the actual product. A real
 * deployment needs a way to add one without a release, and a way to measure
 * whether anyone acts on it.
 *
 * ENTERPRISE TODO
 * ---------------
 * 1. ORIGINATION IS NOT IN THE DATA YET. `originatorUpn` has to come from
 *    somewhere, and today it is whoever typed the account in. Agree with
 *    Finance whether origination credit follows the Intapp matter opener, the
 *    HubSpot deal creator, or a field somebody maintains by hand - and expect
 *    the answer to be contested, because origination credit is compensation.
 * 2. MANAGER CHAIN AND LEADERSHIP FROM WORKDAY, not fields in Dataverse.
 *    `reports` is the supervisory organisation and `leads` is cost-centre
 *    ownership; both change without anybody telling this system, and a stale
 *    chain routes a decision to somebody who left. The demo front end has a
 *    "looking as" dropdown over these four seats, which must NOT ship: in
 *    production the viewer is the signed-in user and nothing else.
 * 3. NEVER LET THE ROUTE BE A PERMISSION. Deciding who is ASKED is not the same
 *    as deciding who may SEE. Scope enforcement stays in Dataverse business
 *    units and security roles - see scope.ts. If routing ever becomes the only
 *    thing standing between a user and a record, this file is a security hole.
 *    In particular `heldBack` returns a COUNT on purpose. It must never grow a
 *    sibling that returns the asks themselves.
 * 4. DEFERRAL IS INVISIBLE. "Not now" is deliberately easy, so an ask can be
 *    deferred forever while the queue reads empty. Count deferrals per ask and
 *    surface anything deferred more than three times; otherwise the easy escape
 *    becomes a way of never deciding.
 * 5. RANKING BY MONEY BURIES THE THING WITH NO NUMBER ON IT. `rankAndCap` sorts
 *    on `stakeK`, so a structural problem with no figure attached - "Q1 has no
 *    pipeline behind it" - sorts last at every level forever. Add a second axis
 *    before this ships: how long the watch has been firing with nobody acting.
 */

export type AskScope = 'own' | 'team' | 'origin' | 'structural';

/** The two halves of the product. Not levels: a person has both. */
export type Universe = 'mine' | 'org';

/** Only somebody who leads something has an org universe at all. */
export type OrgLevel = 'prac' | 'grp' | 'firm';
export const ORG_ORDER: OrgLevel[] = ['prac', 'grp', 'firm'];

/** The cap on a leader's structural queue. Three is a judgement, not a finding. */
export const ORG_CAP = 3;

export interface Ask {
  askId: string;
  scope: AskScope;
  /** who owns the work; set for own and team */
  ownerUpn?: string;
  /** the owner's manager; set for team, so a report's ask reaches one person */
  managerUpn?: string;
  /** who brought the client in; set for origin */
  originatorUpn?: string;
  /** lowest org level a structural ask surfaces at */
  reach?: OrgLevel;
  /** the cost centre a structural ask is about, if it is about one */
  costCentre?: string;
  /** the business group a structural ask is about, if it is about one */
  businessGroup?: string;
  /** the watch that raised it; structural asks have no other way in */
  watchId?: string;
  /** money at stake in thousands, for ranking. null means there is no figure. */
  stakeK?: number | null;
  /** answering THIS ask settles that one too, so it stops being asked */
  settledBy?: string;
}

export interface Leadership {
  level: OrgLevel;
  /** cost centres this person leads; a practice leader may lead more than one */
  ledCostCentres: string[];
  /** the business group this person leads, for a group leader */
  ledBusinessGroup?: string;
}

export interface Viewer {
  upn: string;
  /** direct reports, from Workday; see TODO 2 */
  reports: string[];
  /** absent for somebody who leads nothing, which is most people */
  leads?: Leadership;
}

/** Does this ask reach this viewer, in the universe they are looking at? */
export function routes(
  ask: Ask,
  v: Viewer,
  universe: Universe,
  answered: ReadonlySet<string> = new Set(),
): boolean {
  if (universe === 'mine') {
    // an ask another answer has settled is not asked again
    if (ask.settledBy && answered.has(ask.settledBy)) return false;
    switch (ask.scope) {
      case 'own':
        return ask.ownerUpn === v.upn;
      case 'team':
        return (
          ask.managerUpn === v.upn && !!ask.ownerUpn && v.reports.includes(ask.ownerUpn)
        );
      case 'origin':
        return ask.originatorUpn === v.upn;
      default:
        // structural never appears in a personal universe, at any seniority
        return false;
    }
  }

  const L = v.leads;
  if (!L) return false;
  if (ask.scope !== 'structural' || !ask.reach) return false;
  if (ORG_ORDER.indexOf(L.level) < ORG_ORDER.indexOf(ask.reach)) return false;
  if (L.level === 'firm') return true;
  if (L.level === 'grp') {
    return !ask.businessGroup || ask.businessGroup === L.ledBusinessGroup;
  }
  // a practice leader sees only the cost centres they actually lead
  return !!ask.costCentre && L.ledCostCentres.includes(ask.costCentre);
}

export function queueFor(
  asks: Ask[],
  v: Viewer,
  universe: Universe,
  answered: ReadonlySet<string> = new Set(),
): Ask[] {
  return asks.filter((a) => !answered.has(a.askId) && routes(a, v, universe, answered));
}

/**
 * Rank the structural queue and cut it to the cap. `below` is what the UI must
 * offer to reveal: a cap the reader cannot lift is a cap that hides things.
 * A null stake sorts last - see TODO 5, which is a real flaw, not a detail.
 */
export function rankAndCap(asks: Ask[], cap: number = ORG_CAP): { shown: Ask[]; below: Ask[] } {
  const stake = (a: Ask) => (a.stakeK == null ? -1 : a.stakeK);
  const sorted = asks.slice().sort((a, b) => stake(b) - stake(a));
  return { shown: sorted.slice(0, cap), below: sorted.slice(cap) };
}

/**
 * How many operational asks are open inside this leader's scope and are NOT
 * shown to them anywhere - not in the org universe, which holds none of them,
 * and not in their own, because they are somebody else's work.
 *
 * A COUNT, deliberately. See TODO 3.
 */
export function heldBack(
  asks: Ask[],
  v: Viewer,
  centreOfOwner: (upn: string) => { code: string; group: string } | undefined,
  answered: ReadonlySet<string> = new Set(),
): number {
  const L = v.leads;
  if (!L) return 0;
  return asks.filter((a) => {
    if (answered.has(a.askId)) return false;
    if (a.scope !== 'own' && a.scope !== 'team') return false;
    if (a.settledBy && answered.has(a.settledBy)) return false;
    if (routes(a, v, 'mine', answered)) return false; // they can already see it
    if (!a.ownerUpn) return false;
    const c = centreOfOwner(a.ownerUpn);
    if (!c) return false;
    if (L.level === 'firm') return true;
    if (L.level === 'grp') return c.group === L.ledBusinessGroup;
    return L.ledCostCentres.includes(c.code);
  }).length;
}

/** The sentence shown when somebody asks why this reached them. */
export function whyAsked(ask: Ask, watchName?: string, threshold?: string): string {
  switch (ask.scope) {
    case 'own':
      return 'You own it, it changes a number, and nobody else has been asked.';
    case 'team':
      return 'It is your report’s work, it has stalled, and the decision is not theirs to take alone.';
    case 'origin':
      return 'You brought this client in. Origination follows the person rather than the owner, which is why it sits in your own universe and not in your practice reporting.';
    case 'structural':
      return (
        'The watch called “' +
        (watchName ?? 'structural') +
        '” is firing' +
        (threshold ? ': ' + threshold : '') +
        '. No person’s work reaches this screen, however senior you are.'
      );
  }
}
