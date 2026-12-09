/**
 * Microsoft Graph: the activity that makes everything else work without typing.
 *
 * This is the most important connector in the system and the one most likely to
 * get the project stopped. Everything the firm liked about the prototype — the
 * relationship score that is never stale, the probability that decays when a
 * pursuit goes quiet, the "nobody has contacted this buyer in 118 days" row —
 * depends on knowing who met and emailed whom, WITHOUT asking a partner to log it.
 *
 * It is also employee monitoring. Treat the privacy work as a dependency of the
 * feature, not as paperwork that follows it.
 *
 * WHAT TO COLLECT, AND WHAT NOT TO
 * --------------------------------
 * Collect AGGREGATES, not content. The application needs, per (internal person,
 * external email) pair over a rolling 12 months: a meeting count, a two-way email
 * count, and the date of the last two-way exchange. It does not need subjects,
 * bodies, attachments or attendee lists beyond the counting, and storing them
 * multiplies both the privacy exposure and the storage bill for no product gain.
 *
 * RULES THAT CHANGE THE NUMBERS
 * -----------------------------
 *   - An email counts only when it is TWO-WAY. One-directional sending is not a
 *     relationship, and counting it rewards the partner who sends newsletters
 *     over the one who actually gets replies. Pair the directions before counting.
 *   - A meeting counts when the external party ACCEPTED or attended. A declined
 *     or unanswered invitation is a different signal and feeds the "missed" count
 *     in ../domain/relationship.ts.
 *   - Exclude internal domains, no-reply addresses, distribution lists and
 *     calendar-bot accounts, or every partner scores 5 with the room-booking
 *     system. Keep the exclusion list as data, in `cr_activityexclusion`.
 *   - A 12-month ROLLING window, recomputed nightly. A to-date window makes
 *     January look like a collapse in every relationship at the firm.
 *
 * ENTERPRISE TODO — in order
 * --------------------------
 * 1. PERMISSIONS. Application permissions `Mail.ReadBasic.All` and
 *    `Calendars.Read`, admin-consented. Mail.ReadBasic is deliberate: it gives
 *    headers without bodies, which is both sufficient and far easier to get
 *    approved than Mail.Read. Ask for the smaller scope first.
 * 2. SCOPE THE MAILBOXES. Do not read the whole tenant. Use a Graph
 *    APPLICATION ACCESS POLICY bound to a mail-enabled security group containing
 *    only the fee-earners in scope. This is the single most effective control to
 *    offer the privacy reviewer, and it is three PowerShell commands.
 * 3. CHANGE NOTIFICATIONS over polling. Subscribe to /messages and /events for
 *    the group, renew subscriptions before the 3-day expiry (a renewal timer that
 *    fails silently is the classic failure mode here — alert on it), and fall back
 *    to a delta query sweep nightly to catch anything the webhook missed.
 * 4. CONSULTATION. Legal and HR sign-off, plus employee-representative consultation where
 *    required; a documented purpose limitation; a retention limit on the activity
 *    rows (24 months is defensible, indefinite is not); and a note in the privacy
 *    notice. Get this in writing BEFORE building, because the answer may constrain
 *    the design — e.g. some jurisdictions will permit aggregate counts but not
 *    per-person detail, which changes what the UI can show.
 * 5. THROTTLING. Graph throttles hard at tenant scale. Respect Retry-After,
 *    batch with $batch (20 per request), and expect the first full backfill to
 *    take days rather than hours. Plan the backfill as a one-off job with its own
 *    watermark, not as the nightly job running long.
 */

import type { ActivityRollupRow, CampaignMemberRow, ConnectorResult } from './types';

export interface GraphConfig {
  tenantId: string;
  clientId: string;
  /** Key Vault secret name for the client secret, or prefer a certificate. */
  credentialSecretName: string;
  /** Mail-enabled security group the application access policy is bound to. */
  inScopeGroupId: string;
  /** Domains that are us, excluded from "external". */
  internalDomains: string[];
  /** Addresses never counted: no-reply, room resources, distribution lists. */
  excludedAddresses: string[];
}

export async function fetchActivityRollups(
  _cfg: GraphConfig,
  _windowStart: string,
): Promise<ConnectorResult<ActivityRollupRow>> {
  // STUB. The real implementation is a pipeline, not a single call:
  //
  //   1. Resolve the in-scope mailbox list from the security group.
  //   2. For each mailbox, delta-query /messages (headers only) and /events
  //      since the stored watermark, in $batch groups of 20.
  //   3. Normalise every address to lower case; drop internal and excluded ones.
  //   4. Pair email directions per (user, external address) and count only pairs.
  //   5. Count meetings where the external attendee's response was accepted,
  //      or where the meeting is in the past and they were not a declined invitee.
  //   6. Emit one rollup row per pair with the 12-month counts and last two-way date.
  //
  // Emit the AGGREGATE only. Do not persist step 2's output beyond the run.
  throw new Error('fetchActivityRollups is a stub: wire to Graph with an application access policy');
}

/**
 * Attendance at events we hosted or were invited to.
 *
 * HubSpot is the primary source (see ./hubspot.ts) but Graph fills a real gap:
 * the small hosted dinner that never had a campaign record, which is often the
 * single most important touch on a relationship. Deriving attendance from the
 * calendar for events tagged with a category gives the firm a way to capture
 * those without creating a marketing campaign for six people.
 */
export async function fetchHostedEventAttendance(
  _cfg: GraphConfig,
  _calendarCategory: string,
): Promise<ConnectorResult<CampaignMemberRow>> {
  throw new Error('fetchHostedEventAttendance is a stub: derive from categorised calendar events');
}
