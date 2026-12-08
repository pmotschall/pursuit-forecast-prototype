/**
 * Model-generated suggestions: the only place in this system where an LLM writes.
 *
 * What it does: reads an email or a meeting transcript already in the firm's
 * tenant, notices that it implies a change to a forecast or a next step, and
 * PROPOSES that change with a citation. "The transcript of the 3 March scope
 * review says two weeks of analytics work moves out of May."
 *
 * What it must never do: write the change. Every suggestion is accepted or
 * dismissed by a named person, and the audit row records both the suggestion and
 * the human decision. The prototype makes this visible as a separate `ai` source
 * colour that becomes `uf` (user forecast) only on acceptance, and that is not a
 * UI nicety — it is the control that makes the feature acceptable to Risk.
 *
 * ENTERPRISE TODO — in order
 * --------------------------
 * 1. APPROVED AI SERVICE ONLY. Azure OpenAI in the firm's own tenant and region,
 *    with the abuse-monitoring human-review opt-out filed, OR an approved
 *    equivalent. Client-confidential material in a disputes practice cannot go to
 *    a public endpoint, and a transcript of a scope review with a client is
 *    client-confidential. Until the firm has this, the feature is a mock.
 * 2. DATA RESIDENCY AND PRIVILEGE. Some of this material is privileged. Confirm
 *    with the General Counsel that processing it through a model, even in-tenant,
 *    does not affect privilege in the firm's jurisdictions. Get it in writing.
 *    This question has killed similar features at similar firms; ask it early.
 * 3. CITATION IS MANDATORY. A suggestion with no traceable source is not shown.
 *    The user must be able to click through to the email or transcript. A
 *    suggestion the partner cannot verify is a suggestion they will stop reading.
 * 4. NO TRAINING on firm data. Contractual, not just configured.
 * 5. SCOPE THE INPUT. Only documents already accessible to the pursuit's own team
 *    may be read for that pursuit. The model must not become a way to see across
 *    an ethical wall. Enforce with the same business-unit boundary as
 *    ../domain/scope.ts, applied BEFORE retrieval, not after generation.
 * 6. MEASURE ACCEPTANCE. Log accept/dismiss per suggestion type. If a type is
 *    dismissed more than about 70% of the time it is costing attention rather
 *    than saving it, and should be switched off. Build the dashboard before the
 *    feature, or nobody will ever turn anything off.
 */

export type SuggestionKind =
  | 'forecast-cell'      // move money between months
  | 'next-step'          // draft the next action from an email
  | 'probability'        // status or probability looks wrong given the activity
  | 'relationship-owner' // somebody else is clearly holding this relationship
  | 'dates';             // expected start has slipped

export interface Suggestion {
  suggestionId: string;
  kind: SuggestionKind;
  pursuitId: string;
  /** Human-readable proposal. Shown verbatim; never paraphrased in the UI. */
  proposal: string;
  /** Why the model thinks so, in one sentence. */
  rationale: string;
  /** Where it came from, clickable. A suggestion without this is not displayed. */
  citation: { kind: 'email' | 'transcript' | 'document'; ref: string; label: string };
  /** The structured change, applied only on acceptance. */
  change: Record<string, unknown>;
  /** 0..1. Shown as a word, not a number: users over-read decimals. */
  confidence: number;
  state: 'open' | 'accepted' | 'dismissed';
  decidedBy?: string;
  decidedOn?: string;
  dismissReason?: string;
}

/**
 * Apply an accepted suggestion.
 *
 * Deliberately takes the deciding user and fails without one. There is no code
 * path that applies a suggestion anonymously, and that is the point.
 */
export function accept(
  s: Suggestion,
  decidedBy: string,
): { suggestion: Suggestion; audit: Record<string, unknown> } {
  if (!decidedBy) throw new Error('A suggestion cannot be accepted without a named user');
  if (s.state !== 'open') throw new Error(`Suggestion ${s.suggestionId} is already ${s.state}`);
  const decidedOn = new Date().toISOString();
  return {
    suggestion: { ...s, state: 'accepted', decidedBy, decidedOn },
    audit: {
      what: s.proposal,
      was: 'Suggested from ' + s.citation.kind,
      why: s.rationale,
      citation: s.citation.ref,
      who: decidedBy,
      when: decidedOn,
    },
  };
}

export function dismiss(s: Suggestion, decidedBy: string, reason: string): Suggestion {
  if (!decidedBy) throw new Error('A suggestion cannot be dismissed without a named user');
  // The reason is required because the dismissal rate per type is the signal that
  // tells the firm which suggestion types to switch off. An unexplained dismissal
  // teaches nothing.
  if (!reason) throw new Error('A dismissal needs a reason: it is the feedback signal');
  return { ...s, state: 'dismissed', decidedBy, decidedOn: new Date().toISOString(), dismissReason: reason };
}
