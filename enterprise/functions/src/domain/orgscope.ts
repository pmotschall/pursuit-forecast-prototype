/**
 * Whose work can I see, and why.
 *
 * THE MISTAKE THIS FILE CORRECTS. The first cut scoped a leader to the pursuits
 * HOME-ROOMED to their cost centre. That is the wrong set. A business group
 * leader's people are lent out constantly: they bill to matters owned by other
 * cost centres, run by liaisons who do not report to them. Scoping by home room
 * hides exactly the work the leader most needs to see, and shows them work their
 * people have nothing to do with.
 *
 * The right question is not "which pursuits belong to my cost centre" but
 * "which pursuits are MY PEOPLE on", and the answer follows the reporting line,
 * not the ledger.
 *
 * TWO POPULATIONS, DELIBERATELY SEPARATE. A pursuit has:
 *
 *   the PURSUIT TEAM -- an SMD as liaison, another SMD or an MD alongside. They
 *   answer for the work, they own the forecast, and they bill a few hours of
 *   oversight each month.
 *
 *   the DELIVERY CREW -- managers, associates and analysts who bill the bulk of
 *   the hours. They are not on the pursuit team, never open a forecasting app,
 *   and need no licence for one.
 *
 * Collapsing these into one "team" loses the distinction a leader is asking
 * about. "Who is accountable" and "who is doing it" are different questions with
 * different answers, and a leader needs both separately: the first to know who
 * to call, the second to know where their people's hours went.
 *
 * ETHICAL SCREENS ARE NOT OPTIONAL HERE. This is a disputes and forensics firm.
 * Some engagements are screened: a conflict, an internal investigation, a matter
 * adverse to another client. On a screened matter, people outside the screen
 * must not see it -- and that includes a group leader whose own report is inside
 * it. Any "show me everything my people touch" view that ignores this is a
 * compliance incident waiting to happen, so screening is enforced in this
 * module rather than left to the caller.
 *
 * ENTERPRISE TODO
 * ---------------
 * 1. The screen list comes from Intapp, not from Dataverse. Treat it as
 *    authoritative and fail CLOSED: if the screen service cannot be reached, a
 *    screened matter must disappear, never appear. Cache the screen list, not
 *    its absence.
 * 2. Reporting lines come from Workday and change monthly. A leader's view of
 *    last quarter should use last quarter's hierarchy, so keep the line
 *    effective-dated rather than overwriting it.
 * 3. SCALE. The firm is several hundred to a couple of thousand people, not the
 *    250 an earlier version of the cost model assumed. `indexPeople` already
 *    builds the children map, so `reportsOf` is linear -- the browser prototype
 *    was scanning the whole list per person, which measured 122ms at 1,600
 *    people and 12ms once indexed. Call `indexPeople` ONCE per request, not per
 *    leader, or the index itself becomes the cost.
 * 4. Dataverse hierarchy security is the real scale problem, and it is not
 *    solved by anything in this file. It evaluates ancestry per row and degrades
 *    badly on deep hierarchies, which a firm with six grades has. The pattern
 *    that works is a MATERIALISED visibility table -- one row per (viewer,
 *    project) -- rebuilt nightly from Workday's reporting lines and from Intapp's
 *    screens, with a targeted rebuild when either changes. Test it at full
 *    headcount before committing to row-level security; discovering this after
 *    go-live means rebuilding the security model with users on it.
 */

import type { Grade } from './burn';

export interface Person {
  id: string;
  name: string;
  grade: Grade;
  /** Where they sit, which is NOT necessarily where they bill. */
  costCentre: string;
  managerId: string | null;
  isActive: boolean;
}

/** How a person is attached to a pursuit. The two populations, kept apart. */
export type InvolvementKind = 'liaison' | 'pursuitTeam' | 'delivery';

export interface Involvement {
  projectId: string;
  personId: string;
  kind: InvolvementKind;
  /** The cost centre the involvement is against: the stream they answer for, or
   *  the stream they booked time to. */
  costCentre: string;
}

/**
 * A matter nobody outside the screen may see. `insiders` is exhaustive: being a
 * leader, or managing somebody inside, grants nothing.
 */
export interface Screen {
  projectId: string;
  insiderPersonIds: readonly string[];
  /** Shown to an outsider only under the 'count' policy. Must not name parties. */
  reason: string;
}

/**
 * hide  -- an outsider sees nothing at all. Use where acknowledging the matter
 *          exists would itself breach the screen, which is the usual case for a
 *          conflict or an internal investigation.
 * count -- an outsider is told a number of matters are withheld, with no detail.
 *          Honest about the gap, and appropriate where a leader's totals would
 *          otherwise silently fail to reconcile.
 */
export type ScreenPolicy = 'hide' | 'count';

export interface PeopleIndex {
  byId: Map<string, Person>;
  childrenOf: Map<string, Person[]>;
}

export function indexPeople(people: readonly Person[]): PeopleIndex {
  const byId = new Map<string, Person>();
  const childrenOf = new Map<string, Person[]>();
  for (const p of people) {
    if (byId.has(p.id)) throw new Error(`Duplicate person id ${p.id}`);
    byId.set(p.id, p);
  }
  for (const p of people) {
    if (p.managerId === null) continue;
    if (!byId.has(p.managerId)) {
      throw new Error(`${p.name} (${p.id}) reports to ${p.managerId}, who is not in the list`);
    }
    const sibs = childrenOf.get(p.managerId) ?? [];
    sibs.push(p);
    childrenOf.set(p.managerId, sibs);
  }
  return { byId, childrenOf };
}

export interface ReportsOptions {
  /** Direct reports only. Default false: a group leader means the whole line. */
  directOnly?: boolean;
  /** Include people who have left. Default true: they own history, and excluding
   *  them makes last year's numbers irreproducible. */
  includeInactive?: boolean;
}

/**
 * Everyone below a person in the reporting line, excluding the person.
 *
 * Cycle-safe. A reporting line with a cycle is a Workday data error rather than
 * a theoretical worry -- it happens during reorganisations, when two people are
 * briefly each other's manager -- and it must not hang a page.
 */
export function reportsOf(
  idx: PeopleIndex,
  leaderId: string,
  opts: ReportsOptions = {},
): Person[] {
  if (!idx.byId.has(leaderId)) throw new Error(`No such person: ${leaderId}`);
  const includeInactive = opts.includeInactive !== false;
  const out: Person[] = [];
  const seen = new Set<string>([leaderId]);
  const queue = [...(idx.childrenOf.get(leaderId) ?? [])];
  while (queue.length) {
    const p = queue.shift()!;
    if (seen.has(p.id)) continue;      // cycle, or a diamond in a matrix org
    seen.add(p.id);
    if (includeInactive || p.isActive) out.push(p);
    if (!opts.directOnly) queue.push(...(idx.childrenOf.get(p.id) ?? []));
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

export interface ScopeResult {
  /** Project ids the viewer may see, with how each of the named people is on it. */
  projects: Map<string, Involvement[]>;
  /** Matters withheld by a screen. Zero under the 'hide' policy. */
  withheldCount: number;
  withheldReasons: string[];
}

/**
 * Which pursuits a set of people are attached to, screens applied.
 *
 * `viewerId` is checked against every screen: a leader is an outsider unless
 * named inside it, however senior and whoever reports to them.
 */
export function projectsForPeople(
  involvements: readonly Involvement[],
  personIds: readonly string[],
  viewerId: string,
  /** REQUIRED, with no default, deliberately. An optional screen list defaults to
   *  no screening, which is fail-open in the one place this system must fail
   *  closed. Pass [] explicitly to say "there are no screens"; the compiler then
   *  makes that a decision somebody wrote down rather than one they forgot. */
  screens: readonly Screen[],
  policy: ScreenPolicy = 'hide',
): ScopeResult {
  const want = new Set(personIds);
  const screenOf = new Map<string, Screen>();
  for (const s of screens) screenOf.set(s.projectId, s);

  const projects = new Map<string, Involvement[]>();
  const withheld = new Map<string, string>();

  for (const inv of involvements) {
    if (!want.has(inv.personId)) continue;
    const sc = screenOf.get(inv.projectId);
    if (sc && !sc.insiderPersonIds.includes(viewerId)) {
      withheld.set(inv.projectId, sc.reason);
      continue;
    }
    const list = projects.get(inv.projectId) ?? [];
    list.push(inv);
    projects.set(inv.projectId, list);
  }

  return {
    projects,
    withheldCount: policy === 'count' ? withheld.size : 0,
    withheldReasons: policy === 'count' ? [...withheld.values()].sort() : [],
  };
}

/** Narrow a scope to one named person, keeping the screen decisions already made. */
export function narrowToPerson(scope: ScopeResult, personId: string): ScopeResult {
  const projects = new Map<string, Involvement[]>();
  for (const [pid, invs] of scope.projects) {
    const mine = invs.filter((i) => i.personId === personId);
    if (mine.length) projects.set(pid, mine);
  }
  return { ...scope, projects };
}

/** Narrow a scope to one kind of attachment: who is accountable, or who is doing it. */
export function narrowToKind(scope: ScopeResult, kind: InvolvementKind | 'any'): ScopeResult {
  if (kind === 'any') return scope;
  const projects = new Map<string, Involvement[]>();
  for (const [pid, invs] of scope.projects) {
    const mine = invs.filter((i) => i.kind === kind);
    if (mine.length) projects.set(pid, mine);
  }
  return { ...scope, projects };
}

/** The pursuit team and the delivery crew, separately, for one project. */
export function splitPopulations(
  involvements: readonly Involvement[],
  projectId: string,
  idx: PeopleIndex,
): { pursuitTeam: Array<{ person: Person; kind: InvolvementKind; costCentre: string }>;
     delivery: Array<{ person: Person; costCentre: string }> } {
  const on = involvements.filter((i) => i.projectId === projectId);
  const pursuitTeam = on
    .filter((i) => i.kind === 'liaison' || i.kind === 'pursuitTeam')
    .map((i) => ({ person: idx.byId.get(i.personId)!, kind: i.kind, costCentre: i.costCentre }))
    .filter((x) => x.person)
    // Liaison first: a leader reading this wants to know who to call.
    .sort((a, b) => (a.kind === 'liaison' ? -1 : b.kind === 'liaison' ? 1 : a.person.name.localeCompare(b.person.name)));
  const delivery = on
    .filter((i) => i.kind === 'delivery')
    .map((i) => ({ person: idx.byId.get(i.personId)!, costCentre: i.costCentre }))
    .filter((x) => x.person)
    .sort((a, b) => a.person.name.localeCompare(b.person.name));
  return { pursuitTeam, delivery };
}
