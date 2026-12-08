/**
 * Intapp: conflicts, the engagement lifecycle, and the party structure.
 *
 * Intapp owns the answer to "are we allowed to take this work, and from whom".
 * The application reads that answer and must never contradict it. The practical
 * consequence: a pursuit cannot be advanced past a certain stage in this app if
 * Intapp has not cleared conflicts, and the UI must say so in Intapp's words
 * rather than inventing a status of its own.
 *
 * THE PARTY STRUCTURE IS WHY THIS CONNECTOR MATTERS MOST
 * -----------------------------------------------------
 * A disputes matter is not "one account, one opportunity". It is an end client,
 * a retaining law firm, sometimes an insurer, sometimes co-counsel, sometimes an
 * introducer who gets referral credit — and the invoice frequently goes to the
 * intermediary rather than the client. The system being replaced modelled one
 * account per opportunity, which is why nobody could answer "how much work has
 * Calder and Voss sent us" without a spreadsheet.
 *
 * Intapp already holds this structure for conflicts purposes. Read it from there
 * rather than asking partners to re-enter it: they will not, and if they do it
 * will disagree with the conflicts record, which is the one that matters legally.
 *
 * ENTERPRISE TODO — in order
 * --------------------------
 * 1. AUTH. Intapp Integration Service / Intapp Open REST with OAuth2
 *    client-credentials. Confirm which product the firm actually licences —
 *    "Intapp" covers Walls, Conflicts, Time, Intake and OnePlace, and their APIs
 *    are not interchangeable. The intake product is usually the one holding the
 *    party structure.
 * 2. STATUS VOCABULARY. Map Intapp's statuses to the firm's pursuit stages in
 *    `cr_stagemap` as DATA. Hard-coding the mapping guarantees a code change the
 *    first time Risk renames a status, which they will.
 * 3. DIRECTION OF TRUTH. Decide, once, per field:
 *      - conflicts cleared, engagement letter signed, party structure -> Intapp
 *      - status, probability, expected start, estimate, next step      -> this app
 *    Write it down in ../../docs/DATA-OWNERSHIP.md and enforce it. Two systems
 *    both believing they own a field is the failure that ends integrations.
 * 4. DO NOT WRITE BACK without Risk's explicit sign-off. A pursuit record
 *    updated from a CRM can look like an attempt to influence a conflicts
 *    decision. If write-back is wanted later, restrict it to a narrow, logged,
 *    non-conflicts field set.
 * 5. REFERRAL CREDIT. Intapp records who introduced the work; the relationship
 *    score in ../domain/relationship.ts depends on it. Confirm the firm records
 *    referral credit in Intapp at all — some record it nowhere, in which case the
 *    field becomes this app's to own, and the score's referral component is only
 *    as good as the discipline behind it.
 */

import type { ConnectorResult, MatterStatusRow } from './types';

export interface IntappConfig {
  baseUrl: string;
  clientId: string;
  credentialSecretName: string;
  /** Which Intapp product: 'intake' | 'conflicts' | 'oneplace'. Changes the paths. */
  product: 'intake' | 'conflicts' | 'oneplace';
}

export async function fetchMatterStatus(
  _cfg: IntappConfig,
  _since: string,
): Promise<ConnectorResult<MatterStatusRow>> {
  // STUB. Map carefully, and prefer refusing a row to guessing at it:
  //   - an unmapped Intapp status must raise, not default to 'Open pursuit'
  //   - billToRef null means "invoice the client"; do not conflate with unknown
  //   - carry the conflicts-cleared timestamp, not just the boolean: the UI says
  //     "conflicts re-cleared after Haldane Price added a practice" and that
  //     sentence needs a date
  throw new Error('fetchMatterStatus is a stub: wire to the Intapp intake API');
}
