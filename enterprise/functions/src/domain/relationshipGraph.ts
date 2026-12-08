/**
 * Ranking the relationship map.
 *
 * The map used to draw the first six organisations it found in the record. That
 * is not a selection, it is an accident of insertion order, and it meant the six
 * boxes on screen were frequently not the six worth looking at. This module
 * decides which parts of somebody's web are drawn in detail, which are drawn
 * small, and which are only reachable by zooming in.
 *
 * THE RULE, in order:
 *   1. The person's own employer is always drawn. It is structural, not a
 *      relationship, and a map without it does not make sense.
 *   2. Our own firm is always drawn, for the same reason.
 *   3. Everything else is ranked on the STRONGEST single tie inside it, then on
 *      how many people we know there, then on how much work is shared.
 *
 * Strongest-tie-first is deliberate, and it is the arguable part. An account
 * where we know one person extremely well outranks one where we know four people
 * slightly. That reflects how this firm actually wins work — a single partner
 * relationship carries a matter — but a practice that sells into committees
 * would want it the other way round. The weights are named constants below so
 * that argument can be settled by editing one line.
 *
 * NOTHING IS DROPPED. A lower rank moves an organisation from the detailed view
 * to the small one, and from the small one into a zoom. The counts shown to the
 * user always describe the whole web, never the drawn subset, because a map that
 * silently understates how many accounts somebody touches is worse than no map.
 *
 * ENTERPRISE TODO
 * ---------------
 * 1. TIE STRENGTH FOR OUR OWN PEOPLE. A client contact carries a real 0-5 score
 *    from relationship.ts. Our own people do not, so `labelWeight` below reads
 *    the tie label as prose. That is a stopgap for a prototype with hand-written
 *    labels; in the tenant, internal ties come from the same Graph signals as
 *    client ties and should use `tieScore` from relationship.ts. Delete
 *    `labelWeight` at that point — do not leave both, or two different numbers
 *    will claim to be the same thing.
 * 2. THE RANK MUST NOT BE SHOWN AS A SCORE. It is an ordering heuristic for a
 *    picture. If it ever appears in a report, somebody will manage to it.
 * 3. SCALE. These functions assume a web of tens, not thousands. A firm-wide
 *    graph needs the ranking pushed into the query (Dataverse FetchXML with a
 *    top-N per account, or a materialised rollup), not computed in the client.
 * 4. PRIVACY. Zooming into an account shows every contact the FIRM knows there,
 *    not only the ones the person being viewed is tied to — that is the whole
 *    point of the zoom. Confirm with the works council that this is in scope of
 *    the same consultation as the activity sync; it widens who sees whose
 *    contacts, even though it adds no new data.
 */

/** A single person-to-person tie on somebody's map. */
export interface Tie {
  /** contact id at the other end */
  to: string;
  /** the hand-written or derived descriptor, e.g. "client, 7 meetings" */
  label: string;
  /** 0-5 from relationship.ts where the other end is a client contact */
  score: number | null;
  /** true when the other end is one of our own people */
  internal: boolean;
}

/** An organisation as it appears on one person's map. */
export interface MapGroup {
  accountId: string;
  /** ties this person has to people inside it */
  ties: Tie[];
  /** matters both this person and this organisation are party to */
  matterIds: string[];
  /** true when this is the person's own employer */
  isEmployer: boolean;
  /** true when this is our own firm */
  isOurFirm: boolean;
}

export const EMPLOYER_WEIGHT = 1_000_000;
export const OUR_FIRM_WEIGHT = 900_000;
/** a single strong tie outranks several weak ones; see the note above */
export const BEST_TIE_WEIGHT = 100;
export const PER_CONTACT_WEIGHT = 20;
export const PER_MATTER_WEIGHT = 6;
/** how many organisations the detailed view draws before the rest move to the small view */
export const DETAILED_LIMIT = 5;
/** how many contacts one detailed box lists before summarising the remainder */
export const PER_BOX_LIMIT = 4;

/**
 * Weight for a tie whose other end has no computed score. STOPGAP — see TODO 1.
 * Deliberately coarse: it orders a picture, it does not measure anything.
 */
export function labelWeight(label: string): number {
  const l = (label || '').toLowerCase();
  let v = /strong|referral source|retain/.test(l)
    ? 4
    : /client|counsel|co-?leads|day to day|weekly/.test(l)
      ? 3
      : /manages|reports to|lent|borrow|introduc/.test(l)
        ? 2
        : 1;
  const m = l.match(/(\d+)\s*(?:meeting|year)/);
  if (m) {
    const k = Number(m[1]);
    v = Math.max(v, k >= 7 ? 4 : k >= 3 ? 3 : 2);
  }
  return v;
}

/** The strength used for ranking: the real score where there is one. */
export function tieWeight(t: Tie): number {
  if (!t.internal && t.score != null) return t.score;
  return labelWeight(t.label);
}

/** The strongest tie inside an organisation, or 0 where we know nobody. */
export function bestTie(g: MapGroup): number {
  return g.ties.length ? Math.max(...g.ties.map(tieWeight)) : 0;
}

/** How much this organisation has earned its place on a crowded map. */
export function groupWeight(g: MapGroup): number {
  if (g.isEmployer) return EMPLOYER_WEIGHT;
  if (g.isOurFirm) return OUR_FIRM_WEIGHT;
  return (
    bestTie(g) * BEST_TIE_WEIGHT +
    g.ties.length * PER_CONTACT_WEIGHT +
    g.matterIds.length * PER_MATTER_WEIGHT
  );
}

/**
 * Rank a whole web, strongest first, ties broken by account id so the order is
 * stable between renders. An unstable map is read as the data having changed.
 */
export function rank(groups: MapGroup[]): MapGroup[] {
  return groups
    .slice()
    .sort((a, b) => groupWeight(b) - groupWeight(a) || a.accountId.localeCompare(b.accountId));
}

export interface Split {
  /** drawn in full, with their contacts listed */
  detailed: MapGroup[];
  /** drawn small in the whole-web view, reachable by zoom */
  remainder: MapGroup[];
  /** the size of the WHOLE web, which is what the user is told */
  total: number;
}

/** Split a ranked web into what the detailed view draws and what it does not. */
export function split(groups: MapGroup[], limit: number = DETAILED_LIMIT): Split {
  const ranked = rank(groups);
  return {
    detailed: ranked.slice(0, limit),
    remainder: ranked.slice(limit),
    total: ranked.length,
  };
}

/** Ties inside one box, strongest first, with the tail summarised not dropped. */
export function boxContents(
  g: MapGroup,
  limit: number = PER_BOX_LIMIT,
): { shown: Tie[]; hiddenCount: number } {
  const sorted = g.ties.slice().sort((a, b) => tieWeight(b) - tieWeight(a));
  return { shown: sorted.slice(0, limit), hiddenCount: Math.max(0, sorted.length - limit) };
}
