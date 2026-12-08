/**
 * HubSpot: campaigns, events, and who actually turned up.
 *
 * HubSpot is where marketing lives and it should stay there. This connector reads
 * two things and writes one.
 *
 * READS: campaigns (the conference, the roundtable, the webinar, the alumni
 * dinner) and campaign membership with a PARTICIPATION LEVEL. The participation
 * level is the valuable part and the part most often flattened. There is a large
 * difference between:
 *
 *     Invited -> Registered -> Attended -> Spoke -> Hosted
 *
 * and between those and `Declined` or `Registered, no show`. The relationship
 * score treats speaking at our invitation as much stronger than attending, and
 * treats two no-shows as a negative signal. If the connector collapses all of
 * this into a boolean `attended`, that logic has nothing to work with. Insist on
 * the granular value even if HubSpot has to be configured to capture it.
 *
 * A registration with no attendance is the weakest record the firm keeps, and it
 * is kept anyway, because the absence is itself a signal.
 *
 * WRITES: campaign-sourced pipeline back to HubSpot, so marketing can see which
 * events produced pursuits and revenue. This is the one write-back in the system
 * worth having — it is how the marketing team stops being asked to justify event
 * spend with anecdotes.
 *
 * ENTERPRISE TODO — in order
 * --------------------------
 * 1. AUTH. A HubSpot PRIVATE APP token with the narrow scopes
 *    `crm.objects.contacts.read`, `crm.objects.companies.read` and
 *    `marketing.campaigns.read` (plus a write scope only if the write-back is
 *    agreed). Do not use the legacy API key: it is all-or-nothing and deprecated.
 * 2. IDENTITY RESOLUTION is the hard problem, not the API. HubSpot keys contacts
 *    on email; Dataverse will key on its own contact id; Intapp keys on its party
 *    id; Workday on a worker id. Build `cr_identitymap` with one row per
 *    (system, external id, our id) and a confidence, and treat an unresolved
 *    contact as a QUEUE FOR A HUMAN rather than a silent drop or an auto-merge.
 *    Auto-merging on email alone will eventually merge two different people who
 *    shared a role address, and un-merging is painful.
 * 3. MARKETING CONSENT must travel with the contact. If someone has opted out of
 *    marketing in HubSpot, that status has to be visible in this app, or a partner
 *    will add them to an invitation list from a screen that did not mention it.
 *    This is a GDPR/CAN-SPAM exposure created by the integration itself.
 * 4. RATE LIMITS. 100 requests / 10 seconds on most plans. Use the batch read
 *    endpoints and the `hs_lastmodifieddate` search filter for incremental pulls.
 * 5. DEDUPLICATION. The same person attends as `j.smith@x.com` and
 *    `john.smith@x.com`. Normalise, then let the identity map carry the alias
 *    rather than rewriting history.
 */

import type { CampaignMemberRow, CampaignRow, ConnectorResult } from './types';

export interface HubspotConfig {
  baseUrl: string; // https://api.hubapi.com
  privateAppTokenSecretName: string;
  /** Participation property on the membership object; firm-configured. */
  participationProperty: string;
}

export async function fetchCampaigns(
  _cfg: HubspotConfig,
  _since: string,
): Promise<ConnectorResult<CampaignRow>> {
  // STUB. Carry campaign COST through: the app shows pipeline sourced per campaign
  // against its cost, which is the number marketing is actually judged on.
  throw new Error('fetchCampaigns is a stub: wire to the HubSpot campaigns API');
}

export async function fetchCampaignMembers(
  _cfg: HubspotConfig,
  _since: string,
): Promise<ConnectorResult<CampaignMemberRow>> {
  // STUB. Preserve the granular participation value verbatim and map it in one
  // place (`cr_participationmap`). Never reduce it to a boolean in transit.
  throw new Error('fetchCampaignMembers is a stub: wire to the HubSpot membership API');
}

/**
 * Push campaign-sourced pipeline back so marketing can see what an event produced.
 *
 * Send the WEIGHTED and the unweighted figure, and send the as-at date. A single
 * unlabelled number will be quoted in a board paper six months later as though it
 * were still current.
 */
export async function pushCampaignAttribution(
  _cfg: HubspotConfig,
  _rows: Array<{
    campaignRef: string;
    pursuitsSourced: number;
    pipelineFaceValue: number;
    pipelineWeighted: number;
    asAt: string;
  }>,
): Promise<ConnectorResult<never>> {
  throw new Error('pushCampaignAttribution is a stub: agree the write-back with marketing first');
}
