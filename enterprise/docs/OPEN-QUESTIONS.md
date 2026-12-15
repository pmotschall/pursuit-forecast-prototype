# Open questions

Nothing here is a to-do. These are decisions the firm has to make, where picking
wrong is expensive and where I have guessed in the prototype. **The guesses are
flagged in the code as well, but this is the list to take into a meeting.**

Ordered by how much it costs to get wrong.

## 1. Graph mailbox access — blocking, and not a technical question

Reading who met and emailed whom is what makes the relationship score and the
probability decay work without data entry. It is also employee monitoring.

**Needed before a line of integration code:** sign-off from Legal and HR, plus
employee-representative consultation anywhere the firm has staff in scope; a documented purpose limitation; a
retention limit on activity rows; a line in the privacy notice; and the
`Mail.ReadBasic.All` scope rather than `Mail.Read`, bound by an **application
access policy** to a group containing only fee-earners in scope.

**Why it is first:** the answer may constrain the design. Some jurisdictions will
permit aggregate counts but not per-person detail, which changes what the UI can
show, which changes the relationship screen. Finding that out after building it is
the expensive order.

**If the answer is no:** the system still works, but the scores and decay become
manually maintained, and they will rot exactly as the field they replaced did. Be
honest about that trade rather than shipping a half-fed score.

## 2. Model access for suggestions — blocking for that feature only

The suggestion feature reads client emails and meeting transcripts. In a disputes
practice some of that is privileged.

**Needed:** Azure OpenAI in the firm's own tenant and region with the
abuse-monitoring human-review opt-out filed; a contractual no-training term; and a
**written** view from the General Counsel that processing privileged material
through an in-tenant model does not affect privilege in the firm's jurisdictions.

**Ask early.** This question has stopped similar features at similar firms. The
rest of the system does not depend on it — build it last and let it be cuttable.

## 3. Netting: which "go get" does the firm manage to?

A scope total nets a surplus in one cost centre against a shortfall in another. At
firm level the prototype shows **$685K** net and **$725K** gross. Both are correct.

- **Net** says the firm will make its number.
- **Gross** says four cost centres will miss theirs.

A practice leader whose shortfall is being covered by another practice's surplus
will have a view. This is a compensation question wearing a reporting costume.
Both figures are shipped; decide which one leads.

## 4. The dual-hat leader

P. Novak leads the Economic Damages practice *and* chairs the Disputes and
Investigations group. The prototype gives him the group remit outright.

The alternative is an explicit role switch, so that actions he takes as a practice
leader are recorded as such. This will be asked about in an audit. Decide, and
write the decision down.

## 5. Goal approval

Goals are set per cost centre per month. Who proposes and who approves?

The schema assumes practice leaders propose and the group leader approves, with
only approved versions reaching the scoreboard. Without versioning, a goal moves
under people mid-quarter and nobody can reconstruct what the target was in March.
**A leader who can approve their own target is not being held to one.**

## 6. Does the firm record referral credit anywhere today?

The relationship score's referral component — the thing that makes Alan Beck a 5 —
assumes referral credit exists in Intapp. Some firms record it nowhere, some in a
spreadsheet, some informally in partner memory.

If it is nowhere, this becomes a field this app owns, and the score's referral
component is only as good as the discipline behind it. Worth knowing before
promising the score.

## 7. Individual goals

At individual level the prototype leaves the goal and go-get columns **empty**,
because a goal is set on a cost centre and showing a practice's $900K against one
person's work is misleading.

If the firm does set personal targets, that is a field on the person, a row in the
scoreboard, and a conversation about who can see whose. If it does not, the
individual view stays a work list rather than a scorecard — which is arguably more
useful anyway.

## 8. Identity resolution, and who cleans it up

HubSpot keys on email, Intapp on a party id, Workday on a worker id, Dataverse on
its own. `cr_identitymap` holds the crosswalk with a confidence, and an unresolved
contact goes to a **human review queue**.

**Somebody has to own that queue.** If nobody does, it fills up and the
relationship data silently degrades — the same failure mode as the field this
system replaces. Name the owner before go-live, not after.

Do not auto-merge on email alone. It will eventually merge two people who shared a
role address, and un-merging is worse than never merging.

## 9. The close calendar

`periodClosed` must come from Workday, never inferred from a date. Finance closes
on the 5th–8th working day and occasionally reopens a period.

**Confirm Workday exposes period status on the report being used.** If it does not,
that report needs changing before this works, and the app will otherwise let
someone type over actual revenue for a week every month.

## 10. Thresholds nobody has agreed yet

All invented by me, all grouped as named constants so each is a one-line change:

| Thing | Prototype value | Where |
|---|---|---|
| Probability defaults | 10 / 25 / 50 / 75 | `domain/probability.ts` |
| Decay | 3 points a week after 21 days, floor 5% | `domain/probability.ts` |
| Relationship meeting bands | 1–2 → 1, 3–5 → 2, 6+ → 3 | `domain/relationship.ts` |
| Relationship email bands | 8–24 → 1, 25+ → 2 | `domain/relationship.ts` |
| Contact-points cap | 4 | `domain/relationship.ts` |
| Silence penalty | −1 after 60 days, −2 after 150 | `domain/relationship.ts` |
| Monthly goal seasonality | summer dip, December softening | prototype data only |

Move them to `cr_pipelinepolicy` before go-live so a practice can be tuned without
a deployment. **Resist per-status decay rates** until somebody can say what they
should be — the request will come, and the answer is usually that nobody knows.

## 11. Does the delivery crew need licences now that they can write?

**Blocking for the licence count, not for the build.**

The rule is settled: anybody who signs in may change the forecast line their own
work on a matter is charged to (`canWriteForecastLine` in `orgscope.ts`). What is
not settled is who signs in.

The firm's stated figures are **1,000 full users and 1,000 attributed people**,
and that split was drawn on the assumption that the delivery crew never open a
forecasting app. The new rule makes the crew the people best placed to keep a
line honest — and then the tier denies most of them the account to do it with.
In the prototype's own data, **8 of 9 record-only people are on at least one
matter**; at the firm's scale the same proportion is several hundred people who
are on the work and cannot correct the number.

Three answers, and the firm has to pick one:

| | What it means | Cost |
|---|---|---|
| **Leave it** | The liaison keeps typing everyone's figures. The rule changes nothing for the crew. | Nothing, and the forecast stays as stale as it is now. |
| **Licence the managers** | Managers get full accounts; associates and analysts stay attributed. Managers run the day-to-day on a matter and are the realistic authors of an estimate. | The Manager share of headcount, at the premium tier. Model it in `build/costmodel.py`, where Managers currently carry a seat and Associates and Analysts do not. |
| **Licence everyone on a matter** | Anybody staffed on anything gets an account. | Close to the full 2,000, which is the number the business case was written to avoid. |

Do not let this be decided by default. The second row is the one worth costing,
and the question to put to the sponsor is narrow: **who do you actually expect to
type next month's figure — the SMD who sold it, or the manager running it?**

## 12. What is NOT in the prototype and will be asked for

- **Logging an activity from the UI.** You can read activity from four directions
  and not add a touch from any of them. If a partner is meant to log a call here
  rather than only in Outlook, that is a form, a write path, and a recalculation of
  the score and the decay clock on save.
- **Mobile.** Partners forecast on planes. The dense grid does not survive a phone.
  See the alternative front end for one answer to this.
- **Offline.**
- **Multi-currency.** Amounts are single-currency throughout. A multi-currency
  matter reconciled at the wrong rate is the commonest cause of a forecast that
  will not tie out, and the schema allows for it but nothing implements it.
- **What-if planning.** "Show me the year if Northwind lands in August instead."
  Asked for in every one of these projects, usually about a week after go-live.
