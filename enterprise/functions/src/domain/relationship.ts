/**
 * The relationship score: a baseline out of 5 computed from activity, which the
 * person who holds the relationship may overrule, with a reason, on the record.
 *
 * Why a baseline rather than a field: the system being replaced had a strength
 * field, nobody maintained it, and within a year it described relationships that
 * had ended. Computing it from meetings, tracked emails, event attendance and
 * referred work means it is never stale. Letting the owner overrule it means the
 * one thing the data cannot see — that the contact is retiring in June — is still
 * capturable. The override is stamped with who and why, and the baseline keeps
 * moving underneath it so the gap between the two is itself a signal.
 *
 * SCORING. Points, clamped to 0..5:
 *   meetings      0 -> 0, 1-2 -> 1, 3-5 -> 2, 6+ -> 3
 *   emails        0-7 -> 0, 8-24 -> 1, 25+ -> 2
 *   (meetings + emails are capped at 4 together: volume of contact alone
 *    should not reach the top of the scale)
 *   events        +1 if 2 or more attended; +1 if they spoke or hosted at our
 *                 invitation; -1 if 2 or more declined or did not show
 *   referrals     1-3 matters -> +1, 4+ -> +2
 *   silence       <=60 days -> 0, 61-150 -> -1, 151+ or never -> -2
 *
 * These thresholds are A GUESS and are the most likely thing in this codebase to
 * be wrong. They are grouped here, as named constants, precisely so a practice
 * leader can argue them down to a number and one file changes.
 *
 * ENTERPRISE TODO
 * ---------------
 * 1. Meeting and email counts come from the Graph sync, NOT from anybody typing.
 *    See ../connectors/graph.ts for the 12-month rolling window and for the rule
 *    that an email only counts when it is two-way.
 * 2. Attendance comes from HubSpot campaign membership. See ../connectors/hubspot.ts.
 * 3. Referral counts come from the pursuit party table where role = 'Referred by',
 *    joined to won matters in Workday for the fee figure.
 * 4. Compute this as a Power BI measure for reporting AND here for the app. Do not
 *    store the baseline: store only its inputs. The override goes in
 *    `cr_contact.cr_scoreoverride` with `cr_scorereason` and the modifying user.
 * 5. PRIVACY. Counting a partner's emails is employee monitoring in several
 *    jurisdictions. Before this ships: Legal and HR sign-off, plus employee-representative
 *    consultation where required, a retention limit on the activity rows, and a
 *    documented purpose limitation. Aggregate counts are far easier to defend
 *    than message bodies — store the counts, not the content.
 */

export interface ContactSignals {
  meetings12m: number;
  emails12m: number;
  /** Count of events attended, including any they spoke at or hosted. */
  eventsAttended: number;
  /** Did they speak or host at our invitation? Much stronger than attendance. */
  spokeOrHosted: boolean;
  /** Invitations declined or registered-but-absent. */
  eventsMissed: number;
  mattersReferred: number;
  /** ISO date, or null when there has never been two-way contact. */
  lastTouchOn: string | null;
  /** The one person asked to confirm the score. */
  ownerName: string;
}

export interface ScoreBreakdown {
  meetingPoints: number;
  emailPoints: number;
  contactPoints: number;
  eventPoints: number;
  referralPoints: number;
  silencePoints: number;
  daysSinceTouch: number | null;
  baseline: number;
}

export const CONTACT_CAP = 4;
export const SILENCE_WARM_DAYS = 60;
export const SILENCE_COLD_DAYS = 150;

export function breakdown(s: ContactSignals, now: Date): ScoreBreakdown {
  const meetingPoints = s.meetings12m >= 6 ? 3 : s.meetings12m >= 3 ? 2 : s.meetings12m >= 1 ? 1 : 0;
  const emailPoints = s.emails12m >= 25 ? 2 : s.emails12m >= 8 ? 1 : 0;
  const contactPoints = Math.min(meetingPoints + emailPoints, CONTACT_CAP);

  const eventPoints =
    (s.eventsAttended >= 2 ? 1 : 0) + (s.spokeOrHosted ? 1 : 0) - (s.eventsMissed >= 2 ? 1 : 0);

  const referralPoints = s.mattersReferred >= 4 ? 2 : s.mattersReferred >= 1 ? 1 : 0;

  const days =
    s.lastTouchOn === null
      ? null
      : Math.round((now.getTime() - Date.parse(s.lastTouchOn + 'T00:00:00Z')) / 86_400_000);

  const silencePoints =
    days === null ? -2 : days <= SILENCE_WARM_DAYS ? 0 : days <= SILENCE_COLD_DAYS ? -1 : -2;

  const raw = contactPoints + eventPoints + referralPoints + silencePoints;

  return {
    meetingPoints,
    emailPoints,
    contactPoints,
    eventPoints,
    referralPoints,
    silencePoints,
    daysSinceTouch: days,
    baseline: Math.max(0, Math.min(5, raw)),
  };
}

export const baselineScore = (s: ContactSignals, now: Date): number => breakdown(s, now).baseline;

export const effectiveScore = (
  s: ContactSignals,
  override: number | null,
  now: Date,
): number => (override === null ? baselineScore(s, now) : override);

/**
 * A tie is one of OUR people's own relationship with the contact, scored from
 * that person's own meetings and emails only. It therefore always sits at or
 * below the contact-level score.
 *
 * Returning null rather than 0 when there is no per-person activity is the whole
 * point of this function. A tie we have never measured and a tie that is dead
 * look identical if you print both as zero, and the second is actionable while
 * the first is just missing data.
 */
export function tieScore(sig: { meetings: number; emails: number } | null): number | null {
  if (sig === null) return null;
  const m = sig.meetings >= 6 ? 3 : sig.meetings >= 3 ? 2 : sig.meetings >= 1 ? 1 : 0;
  const e = sig.emails >= 25 ? 2 : sig.emails >= 8 ? 1 : 0;
  return Math.max(0, Math.min(5, m + e));
}
