# Salesforce structure export: what we need

Everything below is **metadata, not client data**: object and field
definitions, picklists, rules, layouts and the security model. No client
records are requested here, so this does not need the privacy review that
moving data would.

Most of it is one CLI session. The items marked **tier 1** block everything
else; please send those first rather than waiting for a complete set.

## The fastest route to most of it

```bash
sf project retrieve start \
  --metadata CustomObject,CustomField,GlobalValueSet,RecordType,Layout \
  --metadata ValidationRule,Flow,Workflow,ApexTrigger,ApexClass \
  --metadata Profile,PermissionSet,Role,SharingRules,Report,Dashboard

sf sobject list --sobject all > objects.txt
```

That covers asks 2, 4, 5, 6, 7, 8, 9, 10 and 11. The rest need a report or
a query, and ask 3 needs Field Trip from AppExchange, which is free.


## Tier 1 -- blocks everything else

### 1. Object inventory with record counts

**What:** Every standard and custom object in use, API name and label, plus how many records each holds and when it was last modified.

**How:** sf sobject list --sobject all, then a COUNT() per object. Or Setup > Object Manager and read the list.

**Why we need it:** Decides scope. An object with 11 records is a spreadsheet somebody built in the UI, not a thing to model.

### 2. Field definitions for every object in scope

**What:** Per field: API name, label, data type, length or precision, required, unique, external ID, default value, help text, description, and for a lookup the target object and delete behaviour.

**How:** sf project retrieve start --metadata CustomObject (returns one XML per object, fields included). Workbench > Info > Standard and Custom Objects for a browsable view.

**Why we need it:** This is the raw material for the mapping table. Help text matters more than it looks: it is often the only written record of what a field was for.

### 3. FIELD USAGE: how many records actually have a value

**What:** For each field, the count and percentage of records where it is not null. Ideally split by record type and by created year.

**How:** Field Trip on AppExchange, free, does exactly this. Otherwise a SOQL COUNT per field, which is tedious but scriptable.

**Why we need it:** The most important ask on this list. It is the only thing that turns "we have 380 fields on Opportunity" into a decision. Anything under roughly 5% populated is a candidate to drop, and anything under 1% almost certainly dies.

### 4. Picklist value sets, including inactive values

**What:** Global value sets and per-field picklists: every value, its label and API name, whether it is active, any controlling field dependency, and how many records use each value.

**How:** In the CustomObject XML from ask 2. Usage needs a GROUP BY per picklist field.

**Why we need it:** Dead picklist values are the commonest source of migration bloat. A stage picklist with 14 values where 4 carry 96% of records is a process that has been renamed three times and never cleaned up.

### 5. Relationship map and load order

**What:** Every lookup and master-detail, with parent and child, required or optional, and cascade behaviour. A Schema Builder screenshot is a fine supplement.

**How:** Derived from ask 2, or Setup > Schema Builder.

**Why we need it:** Load order falls out of this, and getting it wrong means a load that half-succeeds and leaves orphans.

### 16. The Workday worker extract -- NOT a Salesforce ask

**What:** Every current and recently-left worker: Workday worker id, name, work email, grade or job profile, manager worker id, home cost centre, active flag and leave date. Everyone, not just the people who had a Salesforce licence.

**How:** Workday report, or the existing HR feed if one already lands anywhere. Whoever owns the Workday integration can usually produce it in a day; agreeing who may receive it takes longer.

**Why we need it:** About half the firm has never been in Salesforce. They bill most of the hours, and the system cannot attribute time, rates, capacity or team membership to a person it does not hold. There is no Salesforce export that will produce them, so a plan built only from Salesforce asks is short a thousand people and will not be found out until the first time load.


## Tier 2 -- needed before mapping

### 6. Record types and page layouts

**What:** Record types per object with their picklist value subsets, and the layout assigned to each, including field order and which fields are read-only or required on the layout.

**How:** sf project retrieve start --metadata RecordType,Layout

**Why we need it:** Record types are the real process variants, usually more honest than any documentation. Field ORDER on a layout encodes what people were told to care about, which is a free requirements document.

### 7. Validation rules, with their error messages

**What:** Every validation rule: formula, error message, which field it sits on, and whether it is active.

**How:** sf project retrieve start --metadata ValidationRule, or it arrives inside the CustomObject XML.

**Why we need it:** This is the undocumented business logic. The error messages are written in the language the business actually uses, which is worth more than the formulas.

### 8. Formula fields and roll-up summaries

**What:** The formula text for every formula field and the definition of every roll-up summary.

**How:** Also in the CustomObject XML. Flag them separately because they must not be migrated as data.

**Why we need it:** These are DERIVED. Loading their stored values into Dataverse as plain columns is a real and common mistake: the numbers then freeze and quietly diverge from the data under them.

### 9. Automation: flows, process builders, workflow rules, Apex triggers

**What:** Names, trigger conditions, actions, active status, and the Apex source where it exists.

**How:** sf project retrieve start --metadata Flow,Workflow,ApexTrigger,ApexClass

**Why we need it:** Not to port it. To learn what the data already guarantees, and to find the automation that exists only to work around a Salesforce limitation, which should not survive.

### 10. Reports and dashboards, with last-run dates

**What:** Report names, the objects and fields each touches, filters, groupings, owner, and when each was last run.

**How:** sf project retrieve start --metadata Report,Dashboard. Last-run needs the Report object queried, or Setup > Reports sorted by last run.

**Why we need it:** The best requirements document in the org, and the best argument for dropping fields. A field that feeds no report run in the last twelve months is doing nothing.

### 11. Security model: profiles, permission sets, roles, sharing

**What:** Role hierarchy, profiles and permission sets with object and field permissions, org-wide defaults, sharing rules, and territory model if used.

**How:** sf project retrieve start --metadata Profile,PermissionSet,Role,SharingRules

**Why we need it:** This maps onto the reporting ceiling and the liaison / team-member rules. It is also where you discover that half the firm has broader access than anyone intends.

### 12. User list with role, manager and cost centre

**What:** Active users: name, email, profile, role, manager, and whatever field holds practice or cost centre. Inactive users too, because they own historical records.

**How:** A report on User, or sf data query on User.

**Why we need it:** Every record has an owner, and a load fails or silently reassigns when the owner does not resolve. Inactive owners are the usual cause.


## Tier 3 -- useful, not blocking

### 13. External IDs and integration points

**What:** Any external ID fields, connected apps, API-only users, named credentials, outbound messages, and what systems read or write.

**How:** Setup > Connected Apps, Setup > API usage, plus the external ID flag from ask 2.

**Why we need it:** Finds the downstream things that break on cutover -- usually an Excel file or a Power BI report pointed at a Salesforce report, owned by somebody who was never consulted.

### 14. Field history tracking configuration

**What:** Which fields have history tracking on, and roughly how much history exists.

**How:** Setup, per object, Set History Tracking.

**Why we need it:** Decides whether any history migrates. Usually the answer is no, and an aggregate is kept instead -- but it should be a decision, not an oversight discovered later.

### 15. Opportunity teams and splits, if in use

**What:** Team member roles, split types and percentages.

**How:** Setup > Opportunity Team Roles and Opportunity Splits, plus the data if teams are populated.

**Why we need it:** This is the closest existing thing to the liaison and work-stream model, so whatever is already recorded here is a head start and a sanity check on it.


## One thing that will not be on any export list

There is almost certainly a spreadsheet somewhere holding the forecast
that Salesforce could not. It is the single most useful artefact in this
exercise and no metadata retrieve will find it. Please ask the practices
directly.


## Traps we would rather hit now than in week eight

- **Half the firm is not in Salesforce.** The people load has two sources. Salesforce holds the licence holders; Workday holds everybody. Match them on work email and have a human look at every non-match, because the mismatches are exactly the cases that matter: the secondee, the person who married and changed their name, the contractor whose Salesforce user was created by hand. Match on email alone and silently, and the result is duplicate people, time attributed to nobody, and a reporting line with holes where the juniors should be.
- **access_tier set generously because nobody owned the column.** The tier decides who holds a paid licence. Left blank it will be defaulted, and whoever defaults it will default it generously, because the cautious-looking choice is to give everybody access. At this headcount that default is six figures a year. Name an owner for the column before the extract is built, and reconcile it against the actual licence assignments nightly afterwards.
- **15 vs 18 character Ids.** Salesforce exports 15-char Ids in some paths and 18 in others, and they are case-sensitive. Mixing them silently fails joins. Normalise to 18 everywhere at extract time.
- **Owners who no longer work here.** Every record has an owner and a load either fails or quietly reassigns when it does not resolve. Decide the rule before loading: usually the practice lead inherits.
- **Target validation rejecting historical data.** Data valid when entered often breaks a rule added later. Load with validation relaxed, then audit what would fail, rather than loading nothing.
- **Currency and amount definition.** Whether Amount is gross, net of disbursements, or includes a success fee differs by practice and is rarely written down. Ask before mapping, not after a number is questioned.
- **Timezones on created_date.** Salesforce exports in the running user timezone unless told otherwise. A date that shifts by a day moves records between fiscal months.
- **Person Accounts.** If enabled, Account and Contact are partly the same object. Find out in phase 0, because discovering it in phase 4 invalidates the mapping.
- **The spreadsheet nobody mentioned.** There is always one: a forecast kept outside Salesforce because Salesforce could not hold it. It is the best evidence of what this project must do, and it never appears on an export list. Ask the practices directly.
