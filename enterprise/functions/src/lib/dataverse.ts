/**
 * Dataverse access: auth, idempotent upsert, and the two patterns that matter.
 *
 * ENTERPRISE TODO
 * ---------------
 * 1. AUTH. The Function App's SYSTEM-ASSIGNED MANAGED IDENTITY, registered as an
 *    application user in the Dataverse environment with a narrow custom security
 *    role. No client secret anywhere. This is the single highest-value security
 *    decision in the deployment and it costs nothing.
 * 2. UPSERT ON AN ALTERNATE KEY, always. Every synced table carries an alternate
 *    key on (sourceSystem, sourceRef) so a re-run of a sync is a no-op rather
 *    than a duplicate. Without this, one retried nightly job doubles the revenue
 *    on the scoreboard and nobody can tell which row is real.
 * 3. BATCH. Use $batch with changesets for anything over ~20 rows. A per-row
 *    loop against Dataverse at firm scale will exhaust the API limits and take
 *    hours. Changesets are transactional: a failed row rolls the set back, which
 *    is usually what you want for a period's actuals.
 * 4. SERVICE PROTECTION LIMITS are real: roughly 6000 requests per 5 minutes per
 *    user, and they are returned as 429 with Retry-After. Honour it. Do not add
 *    parallelism to "go faster" — it makes the throttling worse.
 * 5. ELASTIC TABLES for the activity rollups if the volume warrants it. Standard
 *    tables will hold tens of millions of rows but the write throughput on the
 *    nightly Graph sync is the constraint, not the storage.
 */

export interface DataverseConfig {
  /** https://<org>.crm<n>.dynamics.com */
  environmentUrl: string;
  apiVersion: string; // 'v9.2'
}

export interface UpsertSpec {
  /** Entity set name, e.g. 'cr_forecastcells'. */
  entitySet: string;
  /** Alternate-key column names, in order. */
  alternateKey: string[];
}

/** Acquire a token for Dataverse using the Function's managed identity. */
export async function getToken(_cfg: DataverseConfig): Promise<string> {
  // STUB:
  //   const cred = new DefaultAzureCredential();
  //   const t = await cred.getToken(`${cfg.environmentUrl}/.default`);
  //   return t.token;
  // DefaultAzureCredential picks up the managed identity in Azure and the
  // developer's own az-cli login locally, which is why local development needs
  // no secret either.
  throw new Error('getToken is a stub: use DefaultAzureCredential against the environment URL');
}

/**
 * Upsert rows keyed on their alternate key, in batches, honouring 429s.
 *
 * Returns per-row outcomes rather than throwing on the first failure: a nightly
 * sync that abandons 40,000 good rows because one cost centre is unmapped is
 * worse than one that lands 39,999 and raises a single alert.
 */
export async function upsertBatch<T extends Record<string, unknown>>(
  _cfg: DataverseConfig,
  _spec: UpsertSpec,
  _rows: T[],
): Promise<{ written: number; failed: Array<{ row: T; error: string }> }> {
  throw new Error('upsertBatch is a stub: implement with $batch changesets and Retry-After');
}

/**
 * Write an audit row.
 *
 * Separate from the entity's own change history on purpose. Dataverse auditing
 * records that a field changed; this records WHY, in the words of the person who
 * changed it, next to what the value was before and which system used to own it.
 * The second is what a partner actually asks for, and it is what makes the
 * "where did this number come from" promise keepable.
 */
export async function writeAudit(
  _cfg: DataverseConfig,
  _row: {
    subject: string;      // '420 Data Analytics on Meridian Steel, Mar 27'
    fromValue: string;
    toValue: string;
    previousSource: string;
    reason: string;
    userId: string;
    occurredOn: string;
  },
): Promise<void> {
  throw new Error('writeAudit is a stub');
}
