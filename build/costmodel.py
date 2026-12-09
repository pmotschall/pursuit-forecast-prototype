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

# --- the standing assumption the whole page rests on -------------------------
ASSUME = {
    'users': 250,            # people who could conceivably be given access
    'e5': True,              # most are Microsoft 365 E5
    'pbi_in_e5': True,       # Power BI Pro is included in E5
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

SCENARIOS = [
  dict(k='Everyone, on Premium', n=250, mode='premium',
       why='The naive reading: every one of the 250 gets Power Apps Premium. This '
           'is what a reseller will quote if nobody asks the question below.'),
  dict(k='Editors on Premium, everyone else reads in Power BI', n=60, mode='premium',
       why='Only the people who type a forecast hold a Power Apps licence. The '
           'other 190 read the same numbers in Power BI, which E5 already pays '
           'for. Depends entirely on the multiplexing ruling.'),
  dict(k='Editors on pay-as-you-go', n=60, mode='payg',
       why='Same tiering, but metered. One app, so $10 per active user per month '
           'is half the price of Premium -- and a month in which someone does not '
           'open the app is not billed.'),
  dict(k='Pay-as-you-go, and only the forecasters are active', n=25, mode='payg',
       why='What this probably looks like in practice between close periods: '
           'finance plus the four practice leaders, with partners dipping in.'),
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
