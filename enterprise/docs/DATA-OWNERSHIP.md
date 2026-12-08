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
| Forecast cell amount | **This app** | write | Except where source is Workday actual. |
| Line estimate | **This app** | write | |
| Pursuit status | **This app** | write | |
| Probability override | **This app** | write | The decayed figure is computed, never stored. |
| Expected start and length | **This app** | write | |
| Service description, next step | **This app** | write | |
| Relationship score override + reason | **This app** | write | The baseline is computed, never stored. |
| Cost centre monthly goals | **This app** | write | Versioned and approved. |
| Campaign-sourced pipeline | **This app** | write → HubSpot | The only write-back worth having. |

## Write-backs

Exactly one is proposed: campaign-sourced pipeline to HubSpot, so marketing can
stop justifying event spend with anecdotes. Send the weighted figure, the
unweighted figure **and the as-at date** — an unlabelled number will be quoted in a
board paper six months later as though it were current.

**No write-back to Intapp without Risk's explicit sign-off.** A pursuit record
updated from a CRM can look like an attempt to influence a conflicts decision.

**No write-back to Workday, ever.**
