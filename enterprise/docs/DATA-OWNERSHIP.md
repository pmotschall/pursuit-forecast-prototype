# Who owns which field

Two systems both believing they own a field is the failure that ends integrations.
This table is the contract. **One owner per row. No exceptions, no "both".**

| Field | Owner | This app may | Notes |
|---|---|---|---|
| Closed-period revenue | **Workday** | read | Immutable here. Corrected in Workday and re-synced. |
| Period open/closed | **Workday** | read | Never inferred from a date. |
| Worker, title, cost centre, manager | **Workday** | read | Drives the security boundary. |
| Cost centre list and hierarchy | **Workday** | read | Mapping held in `cr_costcentre.cr_workdayref`. |
| Conflicts cleared | **Intapp** | read | Read-only to all interactive users. |
| Engagement letter signed | **Intapp** | read | |
| Party structure and roles | **Intapp** | read | The thing the old system could not model. |
| Referral credit | **Intapp**, if recorded there | read | See open question 6. If nowhere, this app owns it. |
| Campaigns and cost | **HubSpot** | read | |
| Event participation level | **HubSpot** | read | Granular. Never flattened to a boolean. |
| Marketing consent | **HubSpot** | read | Must be visible wherever an invitation list is built. |
| Email and meeting counts | **Graph**, aggregated | read | Aggregates only. No subjects, no bodies. |
| — | — | — | — |
| Forecast cell amount | **This app** | write | Except where source is Workday actual. Who may write one: see *Who writes a forecast line* below. |
| Line estimate | **This app** | write | |
| Pursuit status | **This app** | write | |
| Probability override | **This app** | write | The decayed figure is computed, never stored. |
| Expected start and length | **This app** | write | |
| Service description, next step | **This app** | write | |
| Relationship score override + reason | **This app** | write | The baseline is computed, never stored. |
| Cost centre monthly goals | **This app** | write | Versioned and approved. |
| Campaign-sourced pipeline | **This app** | write → HubSpot | The only write-back worth having. |

## Who writes a forecast line

Owning the field is not the same as deciding who may change it. Three rules,
checked in this order, implemented in `orgscope.ts` as `canWriteForecastLine`:

1. **The liaison** writes every line of their own matter. The forecast as a
   whole is what they answer for.
2. **Anybody else on the matter** — pursuit team or delivery crew, it makes no
   difference — writes the line their own involvement is charged to, and no
   other. The person doing the work knows before anyone else that next month's
   figure is wrong; routing that through the SMD who sold it is how a forecast
   goes stale between month-ends. Another practice's share of the same matter
   is another practice's number.
3. **A leader** writes any line inside their own scope and none outside it. A
   410 leader cannot open 440's page, so they cannot type over 440's figure on
   a shared matter either.

Two people charged to the same line both write it. That is deliberate: the
`cr_forecastaudit` row records who, and a line with one keyholder is a line
nobody updates while that person is on leave.

The matter itself — its status, its team, who is named against it — is narrower
and stays with the liaison, the pursuit team and the leaders above them
(`canWriteProject`). An analyst correcting their own forecast line should not be
able to mark the engagement Won.

**This rule does not decide who holds a licence.** It says what a licensed
person may do. A record-only person writes nothing, because they have no
account. If the firm wants the delivery crew correcting their own lines, that is
a licensing decision first and a permissions decision second — see
`OPEN-QUESTIONS.md`.

## Write-backs

Exactly one is proposed: campaign-sourced pipeline to HubSpot, so marketing can
stop justifying event spend with anecdotes. Send the weighted figure, the
unweighted figure **and the as-at date** — an unlabelled number will be quoted in a
board paper six months later as though it were current.

**No write-back to Intapp without Risk's explicit sign-off.** A pursuit record
updated from a CRM can look like an attempt to influence a conflicts decision.

**No write-back to Workday, ever.**
