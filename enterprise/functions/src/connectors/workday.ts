/**
 * Workday: closed-period actual revenue, and the worker record.
 *
 * Workday is the SYSTEM OF RECORD for two things this application must never
 * contradict: what revenue was recognised in a closed period, and who works here.
 * Both are read-only. There is no write path in this file and there should never
 * be one.
 *
 * INTEGRATION PATTERN — read this before choosing an approach.
 * ----------------------------------------------------------
 * Workday offers three routes and firms routinely pick the wrong one:
 *
 *   a) RaaS (Report as a Service). A custom report exposed as a REST/JSON or
 *      CSV endpoint. This is almost always the right answer for finance extracts.
 *      It is governed by the Workday security group on the report, it is cheap,
 *      and the Workday team can change the report without us redeploying.
 *   b) SOAP Web Services (Financial_Management / Human_Resources). Powerful,
 *      verbose, and slow. Use only where RaaS cannot express the query.
 *   c) Prism / data-warehouse extract. Correct if the firm already lands Workday
 *      in a lakehouse, and strongly preferred if so: one integration instead of
 *      two, and Finance already reconciles it.
 *
 * THIS FILE ASSUMES (c) WHERE AVAILABLE, (a) OTHERWISE. The prototype's
 * "lakehouse: workday_customer / project_actuals" source labels reflect that.
 *
 * ENTERPRISE TODO — in order
 * --------------------------
 * 1. AUTH. Workday ISU (Integration System User) + ISSG, with an x509 or OAuth2
 *    client-credentials grant. The ISU must be excluded from password expiry and
 *    from session timeout, or the nightly job fails at an unpredictable interval
 *    and everyone blames the app. Credentials in Key Vault, referenced by the
 *    Function's managed identity. Never in app settings.
 * 2. THE CLOSE CALENDAR. `periodClosed` MUST come from Workday. Do not infer it
 *    from today's date. Finance closes on the 5th to 8th working day and
 *    occasionally reopens a period; if the app guesses, it will let someone type
 *    over actual revenue for a week every month.
 * 3. COST CENTRE MAPPING. Workday cost centre ids are not the four-digit codes
 *    the firm says out loud. Hold the mapping in `cr_costcentre.cr_workdayref`
 *    and fail loudly on an unmapped id rather than dropping the row — a silently
 *    dropped row is revenue that vanishes from the scoreboard.
 * 4. WATERMARK. Page on `sourceModifiedOn` and persist the watermark. A full
 *    reload of project actuals is a multi-million-row query at a firm this size.
 * 5. RECONCILIATION. A nightly assertion that the sum of actuals in Dataverse for
 *    each closed period equals the Workday report total, alerting on any variance.
 *    Without it, nobody notices a partial sync until a board pack is wrong.
 */

import type { ActualRevenueRow, ConnectorResult, WorkerRow } from './types';

export interface WorkdayConfig {
  /** e.g. https://wd2-impl-services1.workday.com/ccx/service/customreport2/<tenant> */
  baseUrl: string;
  tenant: string;
  /** Key Vault secret NAME, not the secret. Resolved at call time. */
  credentialSecretName: string;
  /** RaaS report names, or lakehouse view names under pattern (c). */
  actualsReport: string;
  workersReport: string;
}

export async function fetchActuals(
  _cfg: WorkdayConfig,
  _since: string,
): Promise<ConnectorResult<ActualRevenueRow>> {
  // STUB. The real body is roughly:
  //
  //   const token = await getSecret(cfg.credentialSecretName);
  //   const url = `${cfg.baseUrl}/${cfg.actualsReport}?format=json`
  //             + `&Updated_Through=${encodeURIComponent(since)}`;
  //   const res = await retry(() => fetch(url, { headers: bearer(token) }));
  //   return { ok: true, rows: res.Report_Entry.map(mapActual), watermark: maxModified };
  //
  // mapActual must:
  //   - reject a row whose cost centre is unmapped (do not default it)
  //   - carry Workday's own last-modified through to sourceModifiedOn
  //   - set periodClosed from the Workday period status, not from a date
  //   - hold amounts in the project currency AND in firm reporting currency,
  //     because a multi-currency matter reconciled at the wrong rate is the
  //     single most common cause of a forecast that will not tie out
  throw new Error('fetchActuals is a stub: wire to the Workday RaaS report or lakehouse view');
}

export async function fetchWorkers(
  _cfg: WorkdayConfig,
  _since: string,
): Promise<ConnectorResult<WorkerRow>> {
  // STUB. Beyond the obvious mapping, two things matter here:
  //
  //   1. LEAVERS. `active: false` must flow through, and a leaver must not simply
  //      disappear: their relationships, their activity history and their
  //      ownership of pursuits all have to be reassigned deliberately. Deleting
  //      the row loses the firm's memory of who knew whom, which is most of the
  //      value of this system. Deactivate, never delete.
  //   2. THE MANAGER CHAIN. managerRef drives the business-unit placement that
  //      enforces the reporting ceiling in ../domain/scope.ts. A gap in the chain
  //      silently widens somebody's visibility; assert that every active worker
  //      resolves to a business unit and alert on any that do not.
  throw new Error('fetchWorkers is a stub: wire to the Workday worker report');
}
