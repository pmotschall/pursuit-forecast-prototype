# Rollout

The technical risk in this project is low. The adoption risk is the whole project.

## Why the system being replaced failed

It asked partners to type. Partners did not type. The data rotted, the reports
became unreliable, and once a report is unreliable nobody looks at it, which
removes the last reason to type. Every design decision in this build is downstream
of that single failure, which is why so much effort goes into fields that maintain
themselves.

**If this system ships with more mandatory data entry than the one it replaces, it
will fail the same way, however good the screens are.**

## Sequence

**Phase 1 — read-only, no data entry at all (4–6 weeks after integrations land).**
Ship the scoreboard and the account and contact pages, fed entirely by Workday,
Intapp, HubSpot and Graph. Nobody is asked to enter anything. The question to
answer is only: *do the numbers look right to the people who know?*

They will not, at first. Wrong cost centre mappings, duplicate contacts, a
relationship score that says a partner barely knows a client they have acted for
since 2015. **That is the phase working as intended.** Fix the mappings, not the
screens.

**Phase 2 — forecast editing, for one practice.**
Pick the practice whose leader asked for this. The grid, the closed-month refusal,
the audit trail. Watch whether anyone actually edits; if they do not, find out
whether it is friction or distrust of the underlying numbers, because the fixes are
opposite.

**Phase 3 — pipeline: status, probability, dates, next steps.**
This is where the decay mechanism gets its first real test, and where somebody will
object that their pursuit's probability fell while they were on holiday. Have the
answer ready: it fell because nothing happened, and a touch restores it. If that
answer is not acceptable to the partnership, change the policy in
`cr_pipelinepolicy` — do not quietly disable the decay.

**Phase 4 — relationship scores.**
Last, because it is the most personal. A partner seeing a 2 against a client they
feel close to is an argument, and the override exists to end that argument in four
seconds rather than to be a loophole. Launch it with the override, the reason box
and the breakdown visible from the first day. A score without its working shown
will be rejected.

**Phase 5 — suggestions**, if and only if the GC question in
`OPEN-QUESTIONS.md` came back yes.

## What to measure, from day one

Not logins. Logins measure curiosity.

| Measure | What it tells you |
|---|---|
| Forecast cells edited per practice per week | whether the grid is trusted |
| Suggestions accepted vs dismissed, **by type** | which types to switch off |
| Score overrides per week, and the baseline-to-override gap | whether the formula is calibrated |
| Unresolved identity-map rows | whether anyone owns the queue |
| Nightly sync row-count deltas | silent integration failure |
| Pursuits with no activity in 30 days | whether the decay is telling the truth |

Build the suggestion-acceptance dashboard **before** shipping suggestions.
Otherwise nothing is ever switched off, and attention is the budget that matters.

## The thing to protect under deadline pressure

Provenance. The source tag on every figure, the closed-month refusal, the audit row
with a reason, the suggestion that cannot apply itself, the tie that reads "not
measured" rather than zero.

It will look like polish when the date gets close. It is the product.
