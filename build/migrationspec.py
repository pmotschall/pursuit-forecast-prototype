# -*- coding: utf-8 -*-
"""What we need out of Salesforce, and what we would do with it.

STRUCTURE, NOT DATA. Everything in ASKS is metadata: object and field
definitions, picklists, rules, layouts, the security model. None of it is client
data, so none of it needs the privacy review that moving records would, and most
of it a Salesforce admin can retrieve in an afternoon with the CLI.

The single most valuable item in here is not the field list. It is FIELD USAGE
(ask 3). Every Salesforce org of any age carries hundreds of fields that were
added for a reason nobody remembers and are populated on 2% of records. Migrating
them is how a replacement project acquires six months of work that produces
nothing, and the only way to argue against it is a population count per field.
"""

# ---------------------------------------------------------------------------
# What to ask the Salesforce admin for.
#   how  : the fastest reliable route
#   why  : what decision it unblocks -- if nothing, do not ask for it
#   tier : 1 cannot start without it, 2 needed before mapping, 3 useful
# ---------------------------------------------------------------------------
ASKS = [
 dict(n=1, tier=1, k='Object inventory with record counts',
   what='Every standard and custom object in use, API name and label, plus how many records each holds and when it was last modified.',
   how='sf sobject list --sobject all, then a COUNT() per object. Or Setup > Object Manager and read the list.',
   why='Decides scope. An object with 11 records is a spreadsheet somebody built in the UI, not a thing to model.',
   gives='The list of entities we have to account for, and the ones we can decline with evidence.'),
 dict(n=2, tier=1, k='Field definitions for every object in scope',
   what='Per field: API name, label, data type, length or precision, required, unique, external ID, default value, help text, description, and for a lookup the target object and delete behaviour.',
   how='sf project retrieve start --metadata CustomObject (returns one XML per object, fields included). Workbench > Info > Standard and Custom Objects for a browsable view.',
   why='This is the raw material for the mapping table. Help text matters more than it looks: it is often the only written record of what a field was for.',
   gives='Field-by-field mapping, and the list of fields whose purpose nobody can state.'),
 dict(n=3, tier=1, k='FIELD USAGE: how many records actually have a value',
   what='For each field, the count and percentage of records where it is not null. Ideally split by record type and by created year.',
   how='Field Trip on AppExchange, free, does exactly this. Otherwise a SOQL COUNT per field, which is tedious but scriptable.',
   why='The most important ask on this list. It is the only thing that turns "we have 380 fields on Opportunity" into a decision. Anything under roughly 5% populated is a candidate to drop, and anything under 1% almost certainly dies.',
   gives='The keep / drop / derive triage, with a number behind each call rather than an opinion.'),
 dict(n=4, tier=1, k='Picklist value sets, including inactive values',
   what='Global value sets and per-field picklists: every value, its label and API name, whether it is active, any controlling field dependency, and how many records use each value.',
   how='In the CustomObject XML from ask 2. Usage needs a GROUP BY per picklist field.',
   why='Dead picklist values are the commonest source of migration bloat. A stage picklist with 14 values where 4 carry 96% of records is a process that has been renamed three times and never cleaned up.',
   gives='The choice columns in Dataverse, and an argument for collapsing them.'),
 dict(n=5, tier=1, k='Relationship map and load order',
   what='Every lookup and master-detail, with parent and child, required or optional, and cascade behaviour. A Schema Builder screenshot is a fine supplement.',
   how='Derived from ask 2, or Setup > Schema Builder.',
   why='Load order falls out of this, and getting it wrong means a load that half-succeeds and leaves orphans.',
   gives='The dependency order in the load plan below.'),
 dict(n=6, tier=2, k='Record types and page layouts',
   what='Record types per object with their picklist value subsets, and the layout assigned to each, including field order and which fields are read-only or required on the layout.',
   how='sf project retrieve start --metadata RecordType,Layout',
   why='Record types are the real process variants, usually more honest than any documentation. Field ORDER on a layout encodes what people were told to care about, which is a free requirements document.',
   gives='Whether one pursuit table with a stage covers it, or the practices genuinely work differently.'),
 dict(n=7, tier=2, k='Validation rules, with their error messages',
   what='Every validation rule: formula, error message, which field it sits on, and whether it is active.',
   how='sf project retrieve start --metadata ValidationRule, or it arrives inside the CustomObject XML.',
   why='This is the undocumented business logic. The error messages are written in the language the business actually uses, which is worth more than the formulas.',
   gives='The invariants the historical data satisfies, and the ones worth keeping.'),
 dict(n=8, tier=2, k='Formula fields and roll-up summaries',
   what='The formula text for every formula field and the definition of every roll-up summary.',
   how='Also in the CustomObject XML. Flag them separately because they must not be migrated as data.',
   why='These are DERIVED. Loading their stored values into Dataverse as plain columns is a real and common mistake: the numbers then freeze and quietly diverge from the data under them.',
   gives='The list of things to re-derive in the target, with their original arithmetic as the spec.'),
 dict(n=9, tier=2, k='Automation: flows, process builders, workflow rules, Apex triggers',
   what='Names, trigger conditions, actions, active status, and the Apex source where it exists.',
   how='sf project retrieve start --metadata Flow,Workflow,ApexTrigger,ApexClass',
   why='Not to port it. To learn what the data already guarantees, and to find the automation that exists only to work around a Salesforce limitation, which should not survive.',
   gives='Which rules to rebuild, which to retire, and where the data may be inconsistent because a rule was added late.'),
 dict(n=10, tier=2, k='Reports and dashboards, with last-run dates',
   what='Report names, the objects and fields each touches, filters, groupings, owner, and when each was last run.',
   how='sf project retrieve start --metadata Report,Dashboard. Last-run needs the Report object queried, or Setup > Reports sorted by last run.',
   why='The best requirements document in the org, and the best argument for dropping fields. A field that feeds no report run in the last twelve months is doing nothing.',
   gives='The Power BI model, and the cross-check on ask 3: a field can be rarely populated but load-bearing in a board report.'),
 dict(n=11, tier=2, k='Security model: profiles, permission sets, roles, sharing',
   what='Role hierarchy, profiles and permission sets with object and field permissions, org-wide defaults, sharing rules, and territory model if used.',
   how='sf project retrieve start --metadata Profile,PermissionSet,Role,SharingRules',
   why='This maps onto the reporting ceiling and the liaison / team-member rules. It is also where you discover that half the firm has broader access than anyone intends.',
   gives='The Dataverse security roles, and a list of access the firm may not realise it granted.'),
 dict(n=12, tier=2, k='User list with role, manager and cost centre',
   what='Active users: name, email, profile, role, manager, and whatever field holds practice or cost centre. Inactive users too, because they own historical records.',
   how='A report on User, or sf data query on User.',
   why='Every record has an owner, and a load fails or silently reassigns when the owner does not resolve. Inactive owners are the usual cause.',
   gives='The owner mapping table, and the seat count that decides the licence bill.'),
 dict(n=16, tier=1, k='The Workday worker extract -- NOT a Salesforce ask',
   what='Every current and recently-left worker: Workday worker id, name, work email, grade or job '
        'profile, manager worker id, home cost centre, active flag and leave date. Everyone, not just '
        'the people who had a Salesforce licence.',
   how='Workday report, or the existing HR feed if one already lands anywhere. Whoever owns the Workday '
       'integration can usually produce it in a day; agreeing who may receive it takes longer.',
   why='About half the firm has never been in Salesforce. They bill most of the hours, and the system '
       'cannot attribute time, rates, capacity or team membership to a person it does not hold. There is '
       'no Salesforce export that will produce them, so a plan built only from Salesforce asks is short a '
       'thousand people and will not be found out until the first time load.',
   gives='cr_person for the whole firm, the reporting line that scope-by-people walks, and the access '
         'tier that decides the licence bill.'),
 dict(n=13, tier=3, k='External IDs and integration points',
   what='Any external ID fields, connected apps, API-only users, named credentials, outbound messages, and what systems read or write.',
   how='Setup > Connected Apps, Setup > API usage, plus the external ID flag from ask 2.',
   why='Finds the downstream things that break on cutover -- usually an Excel file or a Power BI report pointed at a Salesforce report, owned by somebody who was never consulted.',
   gives='The stable keys for re-linking, and the list of people to warn.'),
 dict(n=14, tier=3, k='Field history tracking configuration',
   what='Which fields have history tracking on, and roughly how much history exists.',
   how='Setup, per object, Set History Tracking.',
   why='Decides whether any history migrates. Usually the answer is no, and an aggregate is kept instead -- but it should be a decision, not an oversight discovered later.',
   gives='The audit scope, and whether anything must be kept for a retention obligation.'),
 dict(n=15, tier=3, k='Opportunity teams and splits, if in use',
   what='Team member roles, split types and percentages.',
   how='Setup > Opportunity Team Roles and Opportunity Splits, plus the data if teams are populated.',
   why='This is the closest existing thing to the liaison and work-stream model, so whatever is already recorded here is a head start and a sanity check on it.',
   gives='Seed data for cr_projectteam, and evidence about whether credit splits are agreed in practice.'),
]

# ---------------------------------------------------------------------------
# The load files. One CSV per entity, loaded in this order.
#   cols: (column, required, note)
# ---------------------------------------------------------------------------
ENTITIES = [
 dict(order=1, name='people', sf='User', dv='cr_person (+ systemuser link for the ones who sign in)',
  note='Loaded first and separately. Nothing else resolves without it. TWO SOURCES, and this is the one '
       'thing on this page most likely to be missed: Salesforce holds only the people who had a Salesforce '
       'licence -- about half the firm. The other half, the juniors who bill the hours and must exist so '
       'time attributes to them, have never been in Salesforce at all. They come from Workday. Export the '
       'Salesforce half from here, take the rest from the Workday worker extract, and match on email with '
       'a human reviewing every non-match.',
  cols=[('sf_id','no','18-char Salesforce Id. The join key for everything that follows -- and BLANK for '
                      'everybody who comes from Workday rather than Salesforce. Required on a Salesforce '
                      'row, absent on a Workday row.'),
        ('workday_ref','yes','The Workday worker id. THE key on cr_person, and the only one every person '
                             'has. Email changes; this does not.'),
        ('full_name','yes','As displayed.'),
        ('email','yes','The match key against Entra, and the only thing joining the two sources. A '
                       'mismatch here is the commonest load failure.'),
        ('is_active','yes','true/false. Inactive people still own history and are NOT dropped.'),
        ('manager_workday_ref','yes','Builds the reporting line, which is what scope-by-people walks. '
                                     'Keyed on Workday rather than Salesforce because it has to cover '
                                     'everybody, and the Salesforce hierarchy covers only licence holders.'),
        ('access_tier','yes','full / record. WHAT THIS PERSON COSTS. The firm states about half the '
                             'headcount at full. Getting this column wrong in the generous direction is '
                             'the single most expensive error available in this load.'),
        ('profile','no','Salesforce profile. Maps toward a Dataverse security role. Blank for Workday rows.'),
        ('role','no','Salesforce role hierarchy position. Blank for Workday rows.'),
        ('cost_centre_code','no','Whatever field holds it. Often blank, often wrong, always worth seeing.'),
        ('grade','yes','SMD / MD / Director / Manager / Associate / Analyst. The cross-check on '
                       'access_tier: if the two disagree for a whole grade, one of them is wrong and it '
                       'is worth finding out which before purchase.')]),
 dict(order=2, name='cost-centres', sf='custom object or picklist', dv='cr_costcentre',
  note='May not exist as an object. If it is a picklist on Opportunity, export the value set and say so.',
  cols=[('code','yes','The code finance uses. This is the real key, not a Salesforce Id.'),
        ('name','yes','Display name.'),
        ('practice','no','Grouping above cost centre, if there is one.'),
        ('is_active','yes','Closed cost centres still own history.'),
        ('sf_id','no','Present only if it is a real object.')]),
 dict(order=3, name='accounts', sf='Account', dv='cr_account',
  note='Watch for Person Accounts. If they are enabled, say so early: it changes the model materially.',
  cols=[('sf_id','yes','18-char Id.'),
        ('name','yes',''),
        ('type','no','Client / Counsel / Counterparty / Expert. Export the picklist with it.'),
        ('parent_sf_id','no','Self-referencing. Load parents before children, or load twice.'),
        ('website','no','The domain is how capture matches an inbound signature to an account.'),
        ('industry','no',''),
        ('billing_country','no','Enough address for reporting; the full address rarely survives review.'),
        ('owner_sf_id','yes','Must resolve against users.csv.'),
        ('created_date','yes','ISO 8601 with timezone. Relationship age depends on it.'),
        ('last_activity_date','no','Drives relationship decay. Cheaper than migrating activities.'),
        ('is_deleted','no','Exclude by default, but say how many there were.')]),
 dict(order=4, name='contacts', sf='Contact', dv='cr_contact',
  note='The one place to be careful about personal data: this is the file most likely to need a privacy sign-off before it leaves Salesforce.',
  cols=[('sf_id','yes','18-char Id.'),
        ('first_name','no',''),('last_name','yes',''),
        ('title','no','Free text and inconsistent. Worth keeping anyway: it is what capture reconciles against.'),
        ('email','no','Also the dedupe key.'),
        ('phone','no',''),
        ('account_sf_id','yes','Must resolve against accounts.csv.'),
        ('owner_sf_id','yes',''),
        ('do_not_contact','no','Any opt-out flags. Carrying these across is not optional.'),
        ('created_date','yes',''),
        ('last_activity_date','no','')]),
 dict(order=5, name='pursuits', sf='Opportunity', dv='cr_project',
  note='The centre of the migration. Expect the custom fields here to outnumber the standard ones.',
  cols=[('sf_id','yes','18-char Id.'),
        ('name','yes',''),
        ('account_sf_id','yes',''),
        ('record_type','no','The process variant. Keep it even if we collapse it later.'),
        ('stage','yes','Export the full picklist, inactive values included, with usage counts.'),
        ('amount','no','State the currency and whether it is gross or net of disbursements. Do not assume.'),
        ('close_date','yes','Expected decision date.'),
        ('probability','no','Note whether it is the stage default or typed by a person. They are different fields in effect.'),
        ('owner_sf_id','yes','Becomes cr_liaisonid.'),
        ('home_cost_centre','no','The originating cost centre, however it is held.'),
        ('service_description','no','Free text. Often the only statement of what the work is.'),
        ('lead_source','no',''),
        ('loss_reason','no','Only meaningful on closed-lost, and usually under-filled. Ask for the usage count.'),
        ('created_date','yes',''),
        ('last_activity_date','no',''),
        ('is_closed','yes',''),('is_won','yes',''),
        ('intapp_ref','no','Any conflicts or engagement-letter reference, under whatever name.')]),
 dict(order=6, name='pursuit-team', sf='OpportunityTeamMember / OpportunitySplit', dv='cr_projectteam',
  note='Often empty. If it is, say so: it means the team model starts from nothing and has to be built by hand in the first weeks.',
  cols=[('pursuit_sf_id','yes',''),
        ('user_sf_id','yes',''),
        ('team_role','no','Free text in Salesforce too.'),
        ('cost_centre_code','no','The stream they answer for. If Salesforce does not hold this, it is the single biggest gap to fill by hand.'),
        ('split_pct','no','Credit share, where one was agreed.')]),
 dict(order=7, name='forecast-lines', sf='custom object, or none', dv='cr_forecastline + cr_forecastcell',
  note='Most orgs do not have this: an opportunity carries one amount and one date, which is the gap this project exists to close. If there is a custom object, this is the most valuable file in the set. If there is a spreadsheet instead, ask for the spreadsheet.',
  cols=[('pursuit_sf_id','yes',''),
        ('cost_centre_code','yes',''),
        ('estimate','yes','Whole-engagement estimate for this cost centre.'),
        ('period','no','Fiscal month key, if monthly detail exists at all.'),
        ('value','no','The monthly figure.'),
        ('source','no','Where it came from, if recorded. Almost never is, which is itself the finding.')]),
 dict(order=8, name='campaigns', sf='Campaign / CampaignMember', dv='cr_campaign',
  note='Low priority. Migrate the campaign, and membership only for campaigns still referenced by an open pursuit.',
  cols=[('sf_id','yes',''),('name','yes',''),('type','no',''),
        ('start_date','no',''),('end_date','no',''),
        ('cost_centre_code','no',''),('owner_sf_id','no',''),
        ('member_count','no','The count is usually enough. Full membership rarely earns its keep.')]),
]

# What we deliberately leave behind, and why. Being explicit here is what keeps
# the project finishable.
LEAVE = [
 ('Activity and task history in full',
  'Tens or hundreds of thousands of rows that answer one question: when did we last touch this. Carry last_activity_date and leave the rest in a read-only Salesforce archive.'),
 ('Fields populated on under 5% of records',
  'Subject to the report cross-check in ask 10. A rarely populated field that feeds a board report stays; the rest go, and the usage number is the argument.'),
 ('Inactive picklist values with no records',
  'They exist because somebody renamed a process and did not clean up. Carrying them forward imports the mess and nothing else.'),
 ('Stored values of formula and roll-up fields',
  'These get re-derived. Loading them as plain columns freezes numbers that then drift away from the data beneath them, which is worse than not having them.'),
 ('Closed-lost pursuits older than three years',
  'Keep an aggregate for win-rate history. The records themselves answer nothing anybody asks, and they dominate the row count.'),
 ('Notes and attachments',
  'A separate decision with its own retention and privacy questions. Treat it as a project, not a column, and do not let it hold up the rest.'),
 ('Automation that works around Salesforce limits',
  'Identifiable from ask 9: rules whose only purpose is to populate a field another rule reads. They should not survive the platform that required them.'),
]

# The plan. Each phase has a gate, because a migration without gates becomes a
# single irreversible weekend.
PHASES = [
 dict(n=0, k='Freeze the structure', wks='week 0',
  do=['Agree that no new custom fields, picklist values or record types are added in Salesforce from this date.',
      'Name one person in each practice who can make keep-or-drop calls and be held to them.',
      'Confirm whether Person Accounts, Territory Management or multi-currency are in use.'],
  gate='A written freeze, and three named people. Without the freeze the mapping table is out of date before it is finished.'),
 dict(n=1, k='Extract the structure', wks='weeks 1-2',
  do=['Run the retrieve commands for asks 1 to 11 and commit the XML to a repository.',
      'Install Field Trip and run it on every object in scope.',
      'Pull report last-run dates.'],
  gate='Every tier-1 ask is in hand. This is cheap and needs no decisions, so it should not slip.'),
 dict(n=2, k='Triage', wks='weeks 2-4',
  do=['Produce one row per field: name, type, population %, reports that use it, and a proposed keep / drop / derive.',
      'Walk the drops with each practice lead and record who agreed to what.',
      'Collapse picklists where usage supports it.'],
  gate='A signed field list. This is the phase that decides whether the project is six weeks or six months, and the only one where saying no is cheap.'),
 dict(n=3, k='Map', wks='weeks 4-6',
  do=['Field-by-field mapping to the Dataverse tables, with a transformation note for anything that is not a straight copy.',
      'Identify every field with no target and decide: new column, or dropped.',
      'Write the owner mapping, including what happens to records owned by inactive users.'],
  gate='A mapping document that a developer can implement without asking questions, and an owner map with no unresolved rows.'),
 dict(n=4, k='Dry run into a sandbox', wks='weeks 6-8',
  do=['Build the load files from this spec and load into a Dataverse sandbox with validation relaxed.',
      'Record every rejected row and why.',
      'Re-derive the formula and roll-up equivalents and compare against Salesforce stored values.'],
  gate='Row counts reconcile per object, and every rejection is explained. A rejection rate you cannot explain means the mapping is wrong, not the data.'),
 dict(n=5, k='Reconcile by hand', wks='weeks 8-9',
  do=['Twenty records per object, picked by the practice leads rather than by us, checked field by field against Salesforce.',
      'Re-run the top ten reports in both systems and compare the numbers.'],
  gate='Practice leads sign that the sample is right. An automated count that matches proves the loader ran, not that the data is correct.'),
 dict(n=6, k='Parallel run', wks='weeks 9-13',
  do=['Both systems live, Salesforce authoritative. Forecasting happens in the new system.',
      'Nightly delta load from Salesforce for anything still changing there.',
      'Fix what the parallel run exposes, which will be more than the dry run did.'],
  gate='Four weeks with no discrepancy anybody escalates, and one month-end closed in both.'),
 dict(n=7, k='Cutover', wks='week 13',
  do=['Salesforce to read-only, retained for the audit and retention period.',
      'Final delta load.',
      'Redirect the integrations found in ask 13, having warned their owners in phase 1.'],
  gate='Read-only confirmed, and nobody has lost a report they depend on. Keep the Salesforce licences running one quarter past cutover: it is cheap insurance against the thing nobody thought of.'),
]

TRAPS = [
 ('Half the firm is not in Salesforce',
  'The people load has two sources. Salesforce holds the licence holders; Workday holds everybody. Match '
  'them on work email and have a human look at every non-match, because the mismatches are exactly the '
  'cases that matter: the secondee, the person who married and changed their name, the contractor whose '
  'Salesforce user was created by hand. Match on email alone and silently, and the result is duplicate '
  'people, time attributed to nobody, and a reporting line with holes where the juniors should be.'),
 ('access_tier set generously because nobody owned the column',
  'The tier decides who holds a paid licence. Left blank it will be defaulted, and whoever defaults it '
  'will default it generously, because the cautious-looking choice is to give everybody access. At this '
  'headcount that default is six figures a year. Name an owner for the column before the extract is '
  'built, and reconcile it against the actual licence assignments nightly afterwards.'),
 ('15 vs 18 character Ids',
  'Salesforce exports 15-char Ids in some paths and 18 in others, and they are case-sensitive. Mixing them silently fails joins. Normalise to 18 everywhere at extract time.'),
 ('Owners who no longer work here',
  'Every record has an owner and a load either fails or quietly reassigns when it does not resolve. Decide the rule before loading: usually the practice lead inherits.'),
 ('Target validation rejecting historical data',
  'Data valid when entered often breaks a rule added later. Load with validation relaxed, then audit what would fail, rather than loading nothing.'),
 ('Currency and amount definition',
  'Whether Amount is gross, net of disbursements, or includes a success fee differs by practice and is rarely written down. Ask before mapping, not after a number is questioned.'),
 ('Timezones on created_date',
  'Salesforce exports in the running user timezone unless told otherwise. A date that shifts by a day moves records between fiscal months.'),
 ('Person Accounts',
  'If enabled, Account and Contact are partly the same object. Find out in phase 0, because discovering it in phase 4 invalidates the mapping.'),
 ('The spreadsheet nobody mentioned',
  'There is always one: a forecast kept outside Salesforce because Salesforce could not hold it. It is the best evidence of what this project must do, and it never appears on an export list. Ask the practices directly.'),
]
