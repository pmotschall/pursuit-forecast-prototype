/**
 * Shapes crossing the boundary between a source system and Dataverse.
 *
 * Every connector returns one of these. Nothing downstream knows whether a figure
 * came from a REST call, a nightly file drop or a data-warehouse view, which is
 * what lets the firm change its Workday integration pattern later without
 * touching the forecast engine.
 *
 * THE RULE THIS FILE EXISTS TO ENFORCE: every record carries its provenance.
 * `sourceSystem` and `sourceRef` are not optional and not decoration. The entire
 * credibility of the application rests on being able to answer "where did this
 * number come from" for any figure on any screen, and that only works if the
 * answer is stored at the moment the number arrives.
 */

export type SourceSystem = 'workday' | 'intapp' | 'hubspot' | 'graph' | 'manual' | 'model';

export interface Provenance {
  sourceSystem: SourceSystem;
  /** The natural key in the source system. Used for idempotent upserts. */
  sourceRef: string;
  /** When the source last changed it, NOT when we fetched it. */
  sourceModifiedOn: string;
  /** When we fetched it. The gap between the two is the staleness a user sees. */
  fetchedOn: string;
}

export interface ActualRevenueRow extends Provenance {
  projectRef: string;
  costCentreCode: string;
  fiscalPeriod: string;
  amount: number;
  /** Workday sets this when the period is closed. Never infer it from the date. */
  periodClosed: boolean;
}

export interface WorkerRow extends Provenance {
  workerRef: string;
  displayName: string;
  email: string;
  jobTitle: string;
  costCentreCode: string;
  managerRef: string | null;
  active: boolean;
}

export interface MatterStatusRow extends Provenance {
  matterRef: string;
  /** Intapp's own vocabulary; mapped to our stage in intapp.ts. */
  status: string;
  conflictsCleared: boolean;
  engagementLetterSigned: boolean;
  clientRef: string;
  billToRef: string | null;
}

export interface CampaignRow extends Provenance {
  campaignRef: string;
  name: string;
  kind: string;
  heldOn: string;
  cost: number;
}

export interface CampaignMemberRow extends Provenance {
  campaignRef: string;
  contactEmail: string;
  /** Invited | Registered | Attended | Spoke | Hosted | Declined | No show */
  participation: string;
}

export interface ActivityRollupRow extends Provenance {
  /** Our person's Entra object id. */
  internalUserRef: string;
  /** The external party's email address, lower-cased. */
  externalEmail: string;
  meetings12m: number;
  emails12m: number;
  lastTwoWayOn: string | null;
}

/** A connector either returns rows or explains, in one sentence, why it could not. */
export type ConnectorResult<T> =
  | { ok: true; rows: T[]; watermark: string }
  | { ok: false; error: string; retryable: boolean };
