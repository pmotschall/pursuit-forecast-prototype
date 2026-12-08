/**
 * WRITING A REMINDER INTO SOMEBODY'S OUTLOOK.
 *
 * An answer that changes nothing is theatre. Confirming that a relationship is
 * still strong does not make anyone call anybody; it is how a contact reaches
 * 109 days of silence while the record says 5 of 5. So an answer that implies a
 * next touch is followed by one more question — WHEN — and the result is written
 * into the person's own calendar or task list.
 *
 * The reminder goes where the person already lives. A reminder list inside a CRM
 * is a list nobody opens, which is the same failure as the CRM itself.
 *
 * ================= READ THIS BEFORE ENABLING IT =================
 *
 * This is a WRITE scope on a mailbox, and it is a different conversation from
 * everything else in this codebase. Reading message headers to score a
 * relationship is intrusive; creating items in someone's calendar is acting as
 * them. Specifically:
 *
 *   - `Calendars.ReadWrite` and `Tasks.ReadWrite` are NOT covered by whatever
 *     consultation covered `Mail.ReadBasic.All`. Go back to the works council.
 *   - It must be OPT-IN PER PERSON and revocable by that person without asking
 *     anybody, and revoking it must leave the rest of the product working.
 *   - It must NEVER send. Draft an invitation and leave it in Drafts for the
 *     user to send. A system that emails a client in a partner's name on the
 *     strength of a model's suggestion is an incident waiting to be written up.
 *   - It must never write to a CLIENT's calendar. Only to our own user's.
 *   - Every item carries a back-link to the ask that produced it, so somebody
 *     looking at an odd calendar entry can find out where it came from.
 *
 * ENTERPRISE TODO
 * ---------------
 * 1. PERMISSIONS. Delegated, not application: act as the signed-in user with
 *    their consent, so the audit trail in Exchange shows their own token. An
 *    application permission here would let the service write to any mailbox in
 *    the tenant, which is both unnecessary and unexplainable.
 * 2. IDEMPOTENCY. Answering the same ask twice must not create two calendar
 *    items. Key on askId + answerId in `transactionId` on the event, which Graph
 *    honours for exactly this, and store the returned item id.
 * 3. REVOCATION. When a user turns this off, the items already created stay —
 *    they are theirs. Say so in the UI, because people assume revoking deletes.
 * 4. FAILURE IS VISIBLE. If the write fails, the ask must NOT silently count as
 *    answered-with-reminder. Show the user that the reminder did not happen;
 *    a reminder someone believes exists and does not is worse than none.
 * 5. TIME ZONES. The user's mailbox time zone, not the server's, and not the
 *    browser's. Get it from /me/mailboxSettings and cache it per user.
 * 6. MEASURE IT. The reason to build this is that confirmations without a next
 *    touch are worthless. So measure the next touch: did a meeting or a mail to
 *    that contact actually appear in the window the reminder covered? If it did
 *    not, this feature is decoration and should be cut.
 */

import { Provenance } from './types';

export type ReminderKind = 'task' | 'event' | 'agenda';

export interface ReminderRequest {
  /** the ask whose answer produced this; written into the item for traceability */
  askId: string;
  /** the answer chosen, so the write is idempotent per answer. See TODO 2. */
  answerId: string;
  /** the user whose mailbox is written to. Never anybody else's. */
  userUpn: string;
  kind: ReminderKind;
  subject: string;
  /** ISO date; interpreted in the USER's mailbox time zone. See TODO 5. */
  dueOrStart: string;
  /** minutes, for an event */
  durationMinutes?: number;
  /** people to invite. Drafted only, never sent. See the warning above. */
  inviteeUpns?: string[];
  body?: string;
}

export interface ReminderResult {
  ok: boolean;
  /** the Graph item id, stored so a second answer does not create a second item */
  itemId?: string;
  /** set when ok is false; surfaced to the user rather than swallowed. TODO 4. */
  error?: string;
  provenance: Provenance;
}

/**
 * Create a task in the user's own Outlook task list.
 * STUB: the body is not implemented. See the TODOs above before it is.
 */
export async function createTask(_req: ReminderRequest): Promise<ReminderResult> {
  throw new Error(
    'outlookWrite.createTask is not implemented. It needs delegated ' +
      'Tasks.ReadWrite, per-user opt-in, and works-council sign-off. See the ' +
      'file header before implementing it.',
  );
}

/**
 * Draft a calendar invitation in the user's own calendar. DRAFTS ONLY — this
 * function must never send. See the warning above.
 */
export async function draftInvitation(_req: ReminderRequest): Promise<ReminderResult> {
  throw new Error(
    'outlookWrite.draftInvitation is not implemented. It must create a draft ' +
      'and never send. See the file header before implementing it.',
  );
}

/** Add a line to an agenda on an event that already exists in the user's calendar. */
export async function appendToAgenda(_req: ReminderRequest): Promise<ReminderResult> {
  throw new Error('outlookWrite.appendToAgenda is not implemented.');
}

/**
 * Whether this user has opted in. Checked before every write, not cached across
 * requests: revocation has to take effect immediately. See TODO 3.
 */
export async function hasOptedIn(_userUpn: string): Promise<boolean> {
  return false;
}
