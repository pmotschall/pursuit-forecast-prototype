# -*- coding: utf-8 -*-
"""The cost model. Numbers live here, once, with where each one came from.

Read by make-costs.py. Separated from the page template so a figure can be
changed without touching markup, and so the provenance of each one is a comment
next to it rather than a memory.

PRICES VERIFIED 2026-12-08 against the Microsoft Power Platform Licensing Guide
(December 2026 edition). Where that guide states a price it is used; where it
defers to the pricing pages, the figure is from the pricing pages via search and
is marked LIST-SEARCHED, meaning a reseller must confirm it.
"""

# --- the firm, as stated -----------------------------------------------------
# GIVEN by the project sponsor 2026-12-09. These are not derived and not my
# assumption; they replace the headcount sweep an earlier version of this page
# used because it had no real figure to work from.
#
#   1,000 full users        sign in, forecast, edit a stream, run the pipeline
#   1,000 attributed people in the system so hours and billing land against
#                           them, but they do not use it. Junior staff on
#                           matters. The admin side shows their hours; they do
#                           not open the app to see them.
#
# The two populations price COMPLETELY differently, and the second one is where
# the expensive mistake lives. See VIEWER below.
FIRM = dict(full=1000, attributed=1000)
FIRM['total'] = FIRM['full'] + FIRM['attributed']

# A professional-services pyramid. Proportions, not counts.
# Asserted to sum to 1.00 in make-costs.py so it cannot drift.
#
# This is NO LONGER the source of the seat count -- the firm stated that. It is
# kept as a CROSS-CHECK, because the gap between what grade mix predicts and
# what the firm stated is worth money and is a question somebody should answer.
PYRAMID = [
    dict(g='SMD',       share=0.04, app=True,
         why='Senior managing directors. Liaison on their own pursuits and on '
             'the pursuit team of others. Every one needs a seat.'),
    dict(g='MD',        share=0.07, app=True,
         why='Managing directors. Same role on the pursuit team, same seat.'),
    dict(g='Director',  share=0.12, app=True,
         why='Directors. The borderline group: many run a work stream and need '
             'to edit its months, some never will. Counted IN, because '
             'excluding them understates the bill and that is the worse error.'),
    dict(g='Manager',   share=0.20, app=False,
         why='Managers. They bill hours, and their time reaches the forecast '
             'through Workday nightly. Grade mix says no seat -- but the stated '
             '1,000 can only be reached by including them, so this row is the '
             'one the firm and the pyramid disagree about.'),
    dict(g='Associate', share=0.30, app=False, why='Associates. Delivery crew. No seat.'),
    dict(g='Analyst',   share=0.27, app=False, why='Analysts. Delivery crew. No seat.'),
]

# Non-fee-earners who DO need a seat: pricing, BD, finance business partners,
# the administrators who keep it alive. Easy to forget, and a real line.
OPS_SHARE = 0.035

def app_share():
    """Share of headcount that grade mix says needs a write seat."""
    return sum(r['share'] for r in PYRAMID if r['app']) + OPS_SHARE

def app_seats(h):   return int(round(h * app_share()))
def crew_seats(h):  return h - app_seats(h)

ASSUME = {
    'users': FIRM['total'],
    'e5': True,
    'pbi_in_e5': True,
}

# Kept so a reader can see the shape of the bill either side of the real firm.
SIZES = [1000, FIRM['total'], 3000]

# --- the second thousand, which is the decisive question ---------------------
# "They only view data" is not a cheap sentence in Power Platform. There is NO
# read-only Power Apps licence: opening an app over custom Dataverse tables
# costs the same whether you type in it or stare at it. So each way of serving
# the attributed population has a different price, and two of them are free.
#
# yr = annual cost PER PERSON in that population.
VIEWER = [
  dict(k='Records only, never sign in', yr=0, ruling=None,
       why='They are rows, not users. Time arrives from Workday under a service '
           'principal and attributes to their person record. Their leaders see '
           'their hours on the admin side. They never open anything. This is '
           'the design, and it costs nothing.'),
  dict(k='Their own hours, in Workday', yr=0, ruling=None,
       why='Workday already holds every hour they booked, already licenses them '
           'for self-service, and is already where they enter it. Rebuilding '
           'that view inside this system is the most expensive way to show '
           'somebody a number they can already see.'),
  dict(k='Power BI report, Dataverse-sourced', yr=0, ruling='multiplexing',
       why='Power BI Pro is inside E5, so the licence is already paid for. '
           'Whether a report over Dataverse-sourced data needs a Power Apps '
           'entitlement as well is the multiplexing question, and it is worth '
           'more than everything else on this page put together.'),
  dict(k='Power BI Pro, standalone', yr=168, ruling=None,
       why='Only bites for anyone sitting on E3 rather than E5. Same '
           'multiplexing question applies on top.', src='LIST-SEARCHED'),
  dict(k='Power Pages authenticated user', yr=24, ruling='internal-use',
       why='Capacity-priced at roughly $200 per 100 authenticated users a '
           'month, which is a tenth of a Premium seat. Whether employees may '
           'be licensed this way rather than as app users is the deciding '
           'clause and needs a written answer.', src='LIST-SEARCHED'),
  dict(k='Power Apps pay-as-you-go', yr=120, ruling=None,
       why='Metered, and only in a month they actually open it. Honest but '
           'still real money at this population size.'),
  dict(k='Power Apps Premium', yr=240, ruling=None,
       why='What gets quoted if nobody separates the two populations. A seat '
           'for every junior on every matter, to look at a number Workday '
           'already shows them.'),
]

# --- Dataverse capacity, which only becomes a question at this size ----------
# At 1,000 Premium licences the tenant pool is generous; metered instead of
# licensed, it is not. Worth checking rather than assuming either way.
DV_PER_PREMIUM_GB = 0.25      # database capacity accrued per Premium licence
DV_PAYG_GB        = 1.0       # one-time, per pay-as-you-go environment
DV_ADDON_GB_MONTH = 40        # LIST-SEARCHED
RETAIN_YEARS      = 7         # the retention Legal will ask for

# ROW_KB is MY ESTIMATE, not a measurement: a Dataverse row with its indexes and
# audit, order of magnitude. Flagged because the capacity conclusion rests on it.
ROW_KB = 2
def rows_raw_time():
    """Every time line, as Workday posts them."""
    return FIRM['total'] * 220 * 2          # people x working days x lines a day
def rows_agg_time():
    """Person x matter x month, which is all the forecast and the revenue layer
    ever ask for."""
    return FIRM['total'] * 3 * 12           # people x matters each x months
def gb(rows):  return rows * ROW_KB / 1048576.0

# --- per-seat lines, annual, per user ----------------------------------------
# status: 'have'  already paid for under the existing M365 estate
#         'add'   a genuine new cost
#         'na'    not per-seat, or not needed
SEAT = [
  dict(n='Microsoft 365 E5', basis='the existing estate', yr=None, status='have',
       why='Already licensed. Supplies Entra ID, Exchange, Teams and SharePoint, '
           'and the Graph permissions the relationship signals read.'),
  dict(n='Power BI Pro', basis='$14/user/month standalone', yr=168, status='have',
       why='Included in Microsoft 365 E5 and Office 365 E5. Every reporting seat '
           'is therefore already paid for. Only matters as a cost if some users '
           'are on E3.', src='LIST-SEARCHED'),
  dict(n='Power Apps Basic (the rights inside M365)', basis='included with E3/E5',
       yr=0, status='have',
       why='Unlimited custom apps and standard connectors. It is NOT enough for '
           'this system: the licensing guide gives it no entitlement to full '
           'Dataverse access, custom tables, or premium connectors.'),
  dict(n='Power Apps Premium', basis='$20/user/month, annual', yr=240, status='add',
       why='THE one unavoidable per-seat addition, because the system is custom '
           'Dataverse tables. Stated at $20/user/month in the December 2026 '
           'licensing guide ($12 at 2,000+ new licences, which does not apply here).'),
  dict(n='Power Automate, inside the app', basis='bundled', yr=0, status='have',
       why='Use rights come with Power Apps Premium. Only standalone flows or RPA '
           'need Power Automate Premium, and this design has neither.'),
  dict(n='Dataverse database capacity', basis='250 MB accrued per Premium licence',
       yr=0, status='have',
       why='Per the licensing guide, each Premium licence accrues 250 MB database '
           'and 2 GB file capacity to the tenant pool. At 60 licences that is 15 GB '
           'of database, far beyond what forecast rows need.'),
  dict(n='Dataverse capacity add-on', basis='~$40/GB/month if the pool runs out',
       yr=None, status='na',
       why='Only if attachments go into Dataverse. They should not: put documents '
           'in SharePoint or Blob storage and the pool is never the binding '
           'constraint.', src='LIST-SEARCHED'),
  dict(n='Copilot Studio / Copilot credits', basis='usage-based', yr=None, status='na',
       why='Not needed. The forecast logic is deterministic arithmetic with tests '
           'behind it, which is the opposite of a job for a language model.'),
  dict(n='Power Automate Premium (RPA)', basis='~$15/user/month', yr=None, status='na',
       why='Not needed. Nothing here screen-scrapes.', src='LIST-SEARCHED'),
]

# --- the costs that are not per-seat -----------------------------------------
# Azure consumption, annual, low and high
AZURE = [
  dict(n='Azure Functions', lo=360, hi=6240,
       b='Consumption plan at the low end; Premium EP1 at the high end, and the '
         'only reason to pay for EP1 is a requirement for private networking'),
  dict(n='Key Vault, Storage, App Insights', lo=1080, hi=1680, b='low volume'),
  dict(n='Dataverse capacity above entitlement', lo=0, hi=0,
       b='zero if documents stay out of Dataverse'),
]

# --- who actually needs a licence --------------------------------------------
# The decisive variable. Each scenario is a count of people needing a premium
# entitlement, and how.
PREMIUM_YR = 240          # Power Apps Premium, per user per year
PAYG_MONTH = 10           # per ACTIVE user, per app, per month (licensing guide)
APPS = 1                  # this is one app, which is what makes pay-as-you-go win

_H    = FIRM['total']
_FULL = FIRM['full']
_ATTR = FIRM['attributed']
_PYR  = app_seats(_H)        # what grade mix predicts, for the cross-check
SCENARIOS = [
  dict(k='Everyone on Premium', n=_H, mode='premium',
       why='The naive reading: a Power Apps Premium seat for all %s people, '
           'including the %s who were never going to sign in. This is what a '
           'reseller quotes if nobody separates the two populations, and it is '
           'the largest number on the page by a wide margin.'
           % (format(_H, ','), format(_ATTR, ','))),
  dict(k='Both populations get in, juniors metered', n=_FULL, mode='premium',
       extra=_ATTR * 120,
       why='Premium for the %s full users, pay-as-you-go for the %s juniors so '
           'they can look at their own hours. Cheaper than licensing everybody '
           'and still paying six figures to duplicate a Workday screen.'
           % (format(_FULL, ','), format(_ATTR, ','))),
  dict(k='The stated 1,000 on Premium; the rest are records', n=_FULL, mode='premium',
       why='A seat for each of the %s full users. The other %s are person '
           'records: their hours arrive from Workday, attribute to them, and '
           'show on the admin side without them ever opening the app. This is '
           'the design as stated.' % (format(_FULL, ','), format(_ATTR, ','))),
  dict(k='Stated 1,000, split by who actually writes', n=_FULL // 2, mode='premium',
       extra=(_FULL // 2) * 120,
       why='Same %s people in, but Premium only for the half who edit a '
           'forecast and metering for the half who read one. Needs the app '
           'split so a read-only session cannot write, which is real build '
           'work rather than a purchasing decision.' % format(_FULL, ',')),
  dict(k='The stated 1,000, all metered', n=_FULL, mode='payg',
       why='One app, so $%d per active user a month against $%d for Premium. '
           'Half price, and a month nobody opens it is not billed. Finance '
           'usually objects to the variability rather than the total.'
           % (PAYG_MONTH, PREMIUM_YR / 12)),
  dict(k='Metered, and only the regular forecasters active', n=int(round(_FULL * 0.45)), mode='payg',
       why='The optimistic metered case: under half the %s open it in a given '
           'month, because many sit on the pursuit team of a matter somebody '
           'else is actively forecasting. Worth modelling, not worth budgeting.'
           % format(_FULL, ',')),
  dict(k='Grade mix only, as the pyramid predicts', n=_PYR, mode='premium',
       why='THE CROSS-CHECK, not a proposal. Grade mix says %d people forecast '
           '-- SMD, MD, Director and ops. The firm stated %s. The %d-seat gap '
           'is Managers, and it is worth asking whether they need to write a '
           'forecast or only read one, because the answer is money.'
           % (_PYR, format(_FULL, ','), _FULL - _PYR)),
]

# --- the admin, which is the real recurring cost -----------------------------
ADMIN_FTE, ADMIN_LOADED = 0.5, 130000   # same figures as the business case

# --- Claude-assisted build ---------------------------------------------------
# The split that matters: Claude compresses writing code. It does not compress
# agreeing a cost-centre mapping or getting a privacy review through Legal.
CODE_SHARE = 0.55         # share of person-days that are writing code
SAVE_LO, SAVE_HI = 0.30, 0.50   # reduction on the code-heavy share only

# Anthropic list prices, from the Claude API reference, cached 2026-11-03.
CLAUDE_API = dict(model='Claude Opus 5.5', inp=4.00, out=20.00)   # $ per million tokens
CLAUDE_SEAT_MONTH = 125   # Team Premium seat, per month        LIST-SEARCHED
CLAUDE_DEVS = 4
