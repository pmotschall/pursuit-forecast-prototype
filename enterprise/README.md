# Pursuit, Relationship and Forecast — enterprise build

This is the code behind the browser prototype, written so it could actually run in
the firm's tenant. The prototype proves the *shape*; this proves the *mechanism*
and, more usefully, names every place where the prototype is lying to you about how
hard something is.

**Read `docs/OPEN-QUESTIONS.md` before estimating anything.** It is the full list.

## What is real here and what is not

| Part | State |
|---|---|
| `functions/src/domain/*` | **Real and tested.** 122 tests, `npm test`. This is the firm's actual logic: the forecast spread, the probability decay, the relationship score, the goal ladder, the reporting ceiling. |
| `functions/src/connectors/*` | **Real shape, stubbed bodies.** Every function signature, config shape and mapping rule is right. The HTTP calls throw. The comments are the deliverable: they say what to build, in what order, and what will bite. |
| `functions/src/lib/*` | Stubbed with the pattern documented. `upsertBatch` on an alternate key and `retry` honouring `Retry-After` are the two that matter. |
| `dataverse/tables.json` | **Design, not an export.** Review it as a human, then build the tables and let the exported solution be the shipping artefact. |
| `dataverse/security-roles.json` | **The real answer** to the reporting ceiling. The prototype's disabled buttons are a demonstration; this is enforcement. |
| `powerbi/measures.dax` | Real DAX, deliberately duplicating the TypeScript. See the warning at the top of the file. |
| `infra/main.bicep` | Skeleton. Correct services, correct identity model, placeholder sizing. |

## Running the tests

```bash
cd functions && npm install && npm test
```

122 tests. They encode the invariants the prototype is checked against, so the
engine and the demo cannot quietly disagree:

- every forecast line sums **exactly** to its estimate, before and after any edit
- a closed month refuses a write and says where the number lives instead
- a quarter is the sum of its three months; a year, of its four quarters
- weighting rounds **per cell**, so a column adds up when checked by hand
- home-room attribution moves the distribution and never the firm total
- a practice leader's request for firm scope returns nothing, not something
- `goGetNet` and `goGetGross` differ, and both are reported

## Deployment order

Order matters and is the thing most often got wrong first time.

1. **Dataverse solution** — tables, alternate keys, choices. Alternate keys first:
   retrofitting one onto a table that already has duplicates is a data-cleanup
   project, not a schema change.
2. **Business units and security roles** — *before* any data lands. Placing users
   and data into the right units afterwards is painful and error-prone.
3. **Key Vault + Function App with a system-assigned managed identity**, the
   identity registered as a Dataverse application user on the Integration Service
   role.
4. **Workday worker + cost centre sync.** Everything references a person or a
   cost centre; nothing else can land first.
5. **Workday actuals.** This is what closes months, and closing a month changes
   which cells the forecast engine may touch.
6. **Intapp matter status and parties.**
7. **HubSpot campaigns and membership.**
8. **Graph activity.** Last, slowest, and the one needing privacy sign-off before
   a single call is made. Budget days, not hours, for the first backfill.
9. **Power BI model with RLS**, deployed *with* the security roles, never after.
10. **The app.**

## The one-paragraph architecture

Dataverse is the system of record for what the firm *decides*: forecasts, goals,
status, probability, next steps, relationship overrides. Workday and Intapp remain
the system of record for what the firm *recognises* and what it is *allowed to do*,
and are read-only here. Graph and HubSpot supply the activity that makes the
relationship and pipeline figures maintain themselves. Azure Functions do the
syncing and the derivation on a nightly Durable orchestration; a Power Apps canvas
or custom front end reads Dataverse directly for interaction, and Power BI reads a
semantic model over the same tables for reporting. Every figure carries its
provenance from the moment it arrives, which is the only reason the "where did this
number come from" promise is keepable.

## The idea worth keeping

The prototype's real argument is not any one screen. It is that **every number on
screen can say where it came from, and refuses to be edited by someone who should
not edit it.** The source tag on every figure, the closed-month refusal, the
audit row with a reason in it, the suggestion that cannot apply itself, the tie
that reads "not measured" instead of zero — these are one idea, and it is the
reason to build this rather than configure something.

If a decision has to be made between that and a deadline, this is the thing to
protect.

## Licence

Source-available, evaluation only. Copyright (c) 2026 pmotschall, all rights
reserved — see [../LICENSE](../LICENSE). Read it, run it, judge it; reuse needs
written permission.
