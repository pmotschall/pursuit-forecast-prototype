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

# --- firm size, which is the number everything else hangs off ----------------
# CORRECTED 2026-12-08. This model assumed 250 people. The firm has hundreds,
# and at that size the correction is not a tweak: the SENIOR population alone --
# the people who would actually hold an app licence -- is larger than the whole
# headcount this page used to assume.
#
# So headcount is no longer hard-coded. The page shows a row per plausible firm
# size and the reader finds their own. A single invented number would be wrong
# for everybody while looking authoritative.

# A professional-services pyramid. Proportions, not counts.
# Asserted to sum to 1.00 in make-costs.py so it cannot drift.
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
             'through Workday nightly. They do not forecast. No seat.'),
    dict(g='Associate', share=0.30, app=False, why='Associates. Delivery crew. No seat.'),
    dict(g='Analyst',   share=0.27, app=False, why='Analysts. Delivery crew. No seat.'),
]

# Non-fee-earners who DO need a seat: pricing, BD, finance business partners,
# the administrators who keep it alive. Easy to forget, and a real line.
OPS_SHARE = 0.035

# "Hundreds" spans an order of magnitude in cost, so show the span.
SIZES = [400, 800, 1600]

def app_share():
    """Share of headcount needing a Power Apps Premium seat."""
    return sum(r['share'] for r in PYRAMID if r['app']) + OPS_SHARE

def app_seats(h):   return int(round(h * app_share()))
def crew_seats(h):  return h - app_seats(h)

ASSUME = {
    'users': SIZES[1],       # the middle size, where one number is needed
    'e5': True,
    'pbi_in_e5': True,
}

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

_H = ASSUME['users']
_APP = app_seats(_H)
_OPS = int(round(_H * OPS_SHARE))
SCENARIOS = [
  dict(k='Everyone on Premium', n=_H, mode='premium',
       why='The naive reading: a Power Apps Premium seat for all %d. This is '
           'what a reseller quotes if nobody asks the questions below, and at '
           'this headcount it is the largest number on the page by far.' % _H),
  dict(k='Senior population only; the crew reach it through Workday', n=_APP, mode='premium',
       why='A seat for the %d people who actually forecast -- SMD, MD, Director, '
           'and about %d in pricing, BD and finance -- and nothing for the %d '
           'who bill the hours. Their time still reaches the forecast nightly '
           'through Workday. This is the design, not an economy.'
           % (_APP, _OPS, crew_seats(_H))),
  dict(k='Senior population, everyone else reads in Power BI', n=_APP, mode='premium',
       why='The same seats, plus the open question: can the %d without a seat '
           'read the same figures in Power BI, which E5 already pays for? That '
           'turns on the multiplexing ruling, and at this headcount nothing '
           'else on this page is worth as much.' % crew_seats(_H)),
  dict(k='Senior population on pay-as-you-go', n=_APP, mode='payg',
       why='Same tiering, metered. One app, so $10 per active user per month is '
           'half the Premium price, and a month in which somebody does not open '
           'the app is not billed. The saving is large; the variability is why '
           'finance may still refuse it.'),
  dict(k='Pay-as-you-go, only the regular forecasters active', n=int(round(_APP*0.45)), mode='payg',
       why='The optimistic metered case: under half the senior population opens '
           'the app in a given month, because many sit on the pursuit team of a '
           'matter somebody else is actively forecasting.'),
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
