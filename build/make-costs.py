#!/usr/bin/env python3
"""Generate the cost page.

Two sources, on purpose. The trial and build figures are read out of
film/business-case.html so the two documents cannot disagree -- an earlier draft
of that deck quoted a run cost contradicting the per-user figure in its own
footnote, which is the class of error this whole project exists to refuse. The
per-seat licensing model lives in build/costmodel.py with the provenance of each
number beside it.

Re-run after changing either. It asserts the overlapping figures still match.
"""
import io, json, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import costmodel as M

SRC = os.path.join(REPO, 'film', 'business-case.html')
OUT = os.path.join(REPO, 'costs', 'index.html')


def literal(name, src):
    """Parse a JS object/array literal out of the deck. Keys are unquoted, so
    this is not JSON; node reads it exactly as the browser does, which is the
    point -- no second parser to disagree with the first."""
    m = re.search(r'\b' + name + r'\s*=\s*(\{.*?\}|\[.*?\])\s*;', src, re.S)
    if not m:
        sys.exit('ERROR: %s not found in %s' % (name, SRC))
    r = subprocess.run(['node', '-e', 'process.stdout.write(JSON.stringify(%s))' % m.group(1)],
                       capture_output=True, text=True)
    if r.returncode:
        sys.exit('ERROR: could not parse %s: %s' % (name, r.stderr[:200]))
    return json.loads(r.stdout)


src = io.open(SRC, encoding='utf-8').read()
TEAM, BUILD = literal('TEAM', src), literal('BUILD', src)
RUN = literal('RUN', src)

money = lambda n: '$' + format(int(round(n)), ',')
def mn(k):
    return ('$' + re.sub(r'\.?0+$', '', '%.2f' % (k / 1000.0)) + 'M') if k >= 1000 \
           else '$' + str(int(round(k))) + 'K'
esc = lambda t: str(t).replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')

# ---- per-seat ---------------------------------------------------------------
STATUS = {'have': ('Already paid for', 'ok'), 'add': ('New cost', 'add'),
          'na': ('Not needed', 'na')}
seat_rows = []
for s in M.SEAT:
    lab, cls = STATUS[s['status']]
    amt = '&mdash;' if s['yr'] is None else (money(s['yr']) + '/yr' if s['yr'] else 'included')
    seat_rows.append(
      '<tr class="%s"><td><b>%s</b><span>%s</span></td>'
      '<td><span class="pill %s">%s</span></td>'
      '<td class="n">%s</td></tr>'
      '<tr class="why %s"><td colspan="3">%s%s</td></tr>'
      % (cls, esc(s['n']), esc(s['basis']), cls, lab, amt, cls, esc(s['why']),
         ' <i>Reseller must confirm this price.</i>' if s.get('src') == 'LIST-SEARCHED' else ''))
seat_rows = '\n'.join(seat_rows)

addon_total = sum(s['yr'] for s in M.SEAT if s['status'] == 'add' and s['yr'])
assert addon_total == M.PREMIUM_YR, 'the only add-on should be the Premium licence'

# ---- scenarios -------------------------------------------------------------
az_lo = sum(a['lo'] for a in M.AZURE)
az_hi = sum(a['hi'] for a in M.AZURE)
admin = M.ADMIN_FTE * M.ADMIN_LOADED

def lic(sc):
    base = sc['n'] * M.PREMIUM_YR if sc['mode'] == 'premium' \
           else sc['n'] * M.PAYG_MONTH * M.APPS * 12
    # 'extra' is a SECOND population on a second licence type in the same
    # scenario. Omitting it would have understated two rows by six figures.
    return base + sc.get('extra', 0)

# The stated populations are the spine of the page. If they stop adding up the
# page is quoting a firm that does not exist.
if M.FIRM['full'] + M.FIRM['attributed'] != M.FIRM['total']:
    sys.exit('ERROR: FIRM full + attributed != total. Every figure on the page '
             'is derived from these three numbers.')

# The pyramid must describe a whole firm, or every seat count below is wrong.
_ps = sum(r['share'] for r in M.PYRAMID)
if abs(_ps - 1.0) > 0.005:
    sys.exit('ERROR: PYRAMID shares sum to %.3f, not 1.000. Every seat count '
             'on the page is derived from it, so a pyramid that does not '
             'describe a whole firm silently misprices the system.' % _ps)

# Who needs a seat, by grade. The table that replaced a guess.
pyr_rows = '\n'.join(
  '<tr><td><b>%s</b><span>%s</span></td>'
  '<td class="n">%d%%</td>'
  '<td class="n">%d<span>at %d staff</span></td>'
  '<td class="%s">%s</td></tr>'
  % (esc(r['g']), esc(r['why']), int(round(r['share']*100)),
     int(round(r['share']*M.ASSUME['users'])), M.ASSUME['users'],
     'add' if r['app'] else 'have', 'needs a seat' if r['app'] else 'no seat')
  for r in M.PYRAMID)

# Cost against firm size. "Hundreds" spans an order of magnitude, so the page
# shows the span and the reader finds their own row.
size_rows = '\n'.join(
  '<tr><td><b>%s staff</b></td>'
  '<td class="n">%d<span>need a seat</span></td>'
  '<td class="n">%d<span>need none</span></td>'
  '<td class="n">%s<span>Premium a year</span></td>'
  '<td class="n">%s<span>metered a year</span></td></tr>'
  % (format(h, ','), M.app_seats(h), M.crew_seats(h),
     money(M.app_seats(h) * M.PREMIUM_YR),
     money(M.app_seats(h) * M.PAYG_MONTH * M.APPS * 12))
  for h in M.SIZES)

sc_rows, top = [], max(lic(s) for s in M.SCENARIOS)
for sc in M.SCENARIOS:
    l = lic(sc)
    sc_rows.append(
      '<tr><td><b>%s</b><span>%d %s</span></td>'
      '<td class="bar"><i style="width:%d%%"></i></td>'
      '<td class="n">%s<span>%s</span></td>'
      '<td class="n">%s<span>+ Azure &amp; admin</span></td></tr>'
      '<tr class="why"><td colspan="4">%s</td></tr>'
      % (esc(sc['k']), sc['n'],
         'on Premium' if sc['mode'] == 'premium' else 'active users, metered',
         int(round(l / float(top) * 100)), money(l),
         'licences, two tiers' if sc.get('extra') else 'licences',
         money(l + az_lo + admin) + '&ndash;' + money(l + az_hi + admin),
         esc(sc['why'])))
sc_rows = '\n'.join(sc_rows)

# The second thousand. The table this whole page now turns on.
RULING = {
  'multiplexing': 'Needs a written multiplexing ruling.',
  'internal-use': 'Needs a written ruling on internal use.',
}
vw_rows = []
for v in M.VIEWER:
    cls = 'have' if v['yr'] == 0 else 'add'
    tot = v['yr'] * M.FIRM['attributed']
    vw_rows.append(
      '<tr class="%s"><td><b>%s</b><span>%s</span></td>'
      '<td class="n">%s<span>per person/yr</span></td>'
      '<td class="n">%s<span>for %s people</span></td></tr>'
      '<tr class="why %s"><td colspan="3">%s%s%s</td></tr>'
      % (cls, esc(v['k']),
         'nothing to buy' if v['yr'] == 0 else 'a licence per head',
         'free' if v['yr'] == 0 else money(v['yr']),
         'nothing' if tot == 0 else money(tot),
         format(M.FIRM['attributed'], ','),
         cls, esc(v['why']),
         ' <b>' + RULING[v['ruling']] + '</b>' if v.get('ruling') else '',
         ' <i>Reseller must confirm this price.</i>' if v.get('src') == 'LIST-SEARCHED' else ''))
vw_rows = '\n'.join(vw_rows)

# Dataverse capacity. Only becomes a question at this size, so it gets checked
# rather than waved at.
raw7 = M.gb(M.rows_raw_time()) * M.RETAIN_YEARS
agg7 = M.gb(M.rows_agg_time()) * M.RETAIN_YEARS
pool = M.FIRM['full'] * M.DV_PER_PREMIUM_GB
payg_buy = max(0.0, agg7 - M.DV_PAYG_GB)
payg_buy_cost = payg_buy * M.DV_ADDON_GB_MONTH * 12

az_rows = '\n'.join(
  '<tr><td><b>%s</b><span>%s</span></td><td class="n">%s&ndash;%s</td></tr>'
  % (esc(a['n']), esc(a['b']), money(a['lo']), money(a['hi'])) for a in M.AZURE)

best, worst = min(M.SCENARIOS, key=lic), max(M.SCENARIOS, key=lic)

# The DESIGN case, which is not the cheapest case and must not be presented as
# it. The cheapest row on the page is an optimistic metering assumption; leading
# with it would be the same error as quoting a best case as a budget.
DESIGN_K = 'The stated 1,000 on Premium; the rest are records'
design = next((x for x in M.SCENARIOS if x['k'] == DESIGN_K), None)
if design is None:
    sys.exit('ERROR: the design scenario %r is gone from SCENARIOS. The page '
             'headlines it, and falling back to the cheapest row would quote '
             'an optimistic metering assumption as the budget.' % DESIGN_K)

# ---- Claude-assisted build -------------------------------------------------
days = sum(t['d'] for t in TEAM)

# CODE_SHARE is a judgement, but it must not drift from the team the deck
# actually staffs. The developer and the integration engineer are the code-heavy
# roles; if their share of the days moves, the assumption has to be re-argued
# rather than quietly inherited.
CODE_ROLES = ('Power Platform developer', 'Data / integration engineer')
actual = sum(t['d'] for t in TEAM if t['r'] in CODE_ROLES) / float(days)
if abs(actual - M.CODE_SHARE) > 0.03:
    sys.exit('ERROR: CODE_SHARE is %.2f but the staffed code-heavy roles are %.2f '
             'of the days. Re-argue the assumption in costmodel.py.'
             % (M.CODE_SHARE, actual))

code_d = days * M.CODE_SHARE
other_d = days - code_d
t_lo = other_d + code_d * (1 - M.SAVE_HI)     # most saving -> fewest days
t_hi = other_d + code_d * (1 - M.SAVE_LO)

fb_lo_d = BUILD['daysLo'] * (1 - M.CODE_SHARE) + BUILD['daysLo'] * M.CODE_SHARE * (1 - M.SAVE_HI)
fb_hi_d = BUILD['daysHi'] * (1 - M.CODE_SHARE) + BUILD['daysHi'] * M.CODE_SHARE * (1 - M.SAVE_LO)

claude_trial = M.CLAUDE_DEVS * M.CLAUDE_SEAT_MONTH * 3
claude_year = M.CLAUDE_DEVS * M.CLAUDE_SEAT_MONTH * 12
saved_trial_int = (days - t_hi) * BUILD['intRate']

role_rows = '\n'.join(
  '<tr><td><b>%s</b><span>%s</span></td><td class="n">%d days</td>'
  '<td class="n">%s</td></tr>'
  % (esc(t['r']), esc(t['n']), t['d'],
     'code-heavy' if t['r'].split()[0] in ('Power', 'Data') else 'mostly not code')
  for t in TEAM)

T = io.open(os.path.join(HERE, 'costs.tmpl.html'), encoding='utf-8').read()
vals = {
  'USERS': format(M.ASSUME['users'], ','),
  'FULL': format(M.FIRM['full'], ','),
  'ATTR': format(M.FIRM['attributed'], ','),
  'TOTAL': format(M.FIRM['total'], ','),
  'VW_ROWS': vw_rows,
  'PYR_SEATS': format(M.app_seats(M.FIRM['total']), ','),
  'PYR_GAP': format(M.FIRM['full'] - M.app_seats(M.FIRM['total']), ','),
  'PYR_GAP_MONEY': money((M.FIRM['full'] - M.app_seats(M.FIRM['total'])) * M.PREMIUM_YR),
  'ATTR_IF_PREMIUM': money(M.FIRM['attributed'] * M.PREMIUM_YR),
  'ATTR_IF_PAYG': money(M.FIRM['attributed'] * 120),
  'FULL_PREMIUM': money(M.FIRM['full'] * M.PREMIUM_YR),
  'FULL_PAYG': money(M.FIRM['full'] * M.PAYG_MONTH * M.APPS * 12),
  'RAW_ROWS': format(M.rows_raw_time(), ','),
  'AGG_ROWS': format(M.rows_agg_time(), ','),
  'RAW_7': '%.0f' % raw7,
  'AGG_7': '%.1f' % agg7,
  'DV_POOL': '%.0f' % pool,
  'DV_PAYG': '%.0f' % M.DV_PAYG_GB,
  'DV_BUY': '%.0f' % payg_buy,
  'DV_BUY_COST': money(payg_buy_cost),
  'DV_RATE': money(M.DV_ADDON_GB_MONTH),
  'RETAIN': str(M.RETAIN_YEARS),
  'PYR_ROWS': pyr_rows,
  'SIZE_ROWS': size_rows,
  'APP_SHARE': str(int(round(M.app_share()*100))),
  'APP_SEATS': format(M.app_seats(M.ASSUME['users']), ','),
  'CREW_SEATS': format(M.crew_seats(M.ASSUME['users']), ','),
  'SIZE_LO': format(M.SIZES[0], ','),
  'SIZE_HI': format(M.SIZES[-1], ','),
  'SEATS_LO': format(M.app_seats(M.SIZES[0]), ','),
  'SEATS_HI': format(M.app_seats(M.SIZES[-1]), ','),
  'LIC_LO': money(M.app_seats(M.SIZES[0])*M.PREMIUM_YR),
  'LIC_HI': money(M.app_seats(M.SIZES[-1])*M.PREMIUM_YR),
  'NAIVE_HI': money(M.SIZES[-1]*M.PREMIUM_YR),
  'SEAT_ROWS': seat_rows, 'SC_ROWS': sc_rows, 'AZ_ROWS': az_rows, 'ROLE_ROWS': role_rows,
  'PREMIUM_YR': money(M.PREMIUM_YR), 'PREMIUM_MO': money(M.PREMIUM_YR / 12),
  'PAYG_MO': money(M.PAYG_MONTH), 'PAYG_YR': money(M.PAYG_MONTH * 12),
  'PBI': money(168),
  'AZ_LO': money(az_lo), 'AZ_HI': money(az_hi), 'ADMIN': money(admin),
  'DESIGN': esc(design['k']), 'DESIGN_LIC': money(lic(design)),
  'DESIGN_ALL_LO': money(lic(design) + az_lo + admin),
  'DESIGN_ALL_HI': money(lic(design) + az_hi + admin),
  'DESIGN_DELTA': money(lic(worst) - lic(design)),
  'BEST': esc(best['k']), 'BEST_LIC': money(lic(best)),
  'BEST_ALL_LO': money(lic(best) + az_lo + admin), 'BEST_ALL_HI': money(lic(best) + az_hi + admin),
  'WORST': esc(worst['k']), 'WORST_LIC': money(lic(worst)),
  'WORST_ALL_LO': money(lic(worst) + az_lo + admin), 'WORST_ALL_HI': money(lic(worst) + az_hi + admin),
  'DELTA': money(lic(worst) - lic(best)),
  'DAYS': str(days), 'CODE_D': str(int(round(code_d))), 'OTHER_D': str(int(round(other_d))),
  'SAVE_LO': str(int(M.SAVE_LO * 100)), 'SAVE_HI': str(int(M.SAVE_HI * 100)),
  'T_LO': str(int(round(t_lo))), 'T_HI': str(int(round(t_hi))),
  'TRIAL_WAS_INT': money(days * BUILD['intRate']),
  'TRIAL_NOW_INT_LO': money(t_lo * BUILD['intRate']), 'TRIAL_NOW_INT_HI': money(t_hi * BUILD['intRate']),
  'FB_WAS': '%d&ndash;%d' % (BUILD['daysLo'], BUILD['daysHi']),
  'FB_NOW': '%d&ndash;%d' % (int(round(fb_lo_d)), int(round(fb_hi_d))),
  'FB_WAS_INT': mn(round((BUILD['daysLo'] + BUILD['daysHi']) / 2.0 * BUILD['intRate'] / 1000.0)),
  'FB_NOW_INT': mn(round((fb_lo_d + fb_hi_d) / 2.0 * BUILD['intRate'] / 1000.0)),
  'CLAUDE_TRIAL': money(claude_trial), 'CLAUDE_YEAR': money(claude_year),
  'CLAUDE_SEAT': money(M.CLAUDE_SEAT_MONTH), 'CLAUDE_DEVS': str(M.CLAUDE_DEVS),
  'CLAUDE_MODEL': M.CLAUDE_API['model'],
  'CLAUDE_IN': '%.2f' % M.CLAUDE_API['inp'], 'CLAUDE_OUT': '%.2f' % M.CLAUDE_API['out'],
  'SAVED_TRIAL': money(saved_trial_int),
  'INT_RATE': money(BUILD['intRate']), 'EXT_RATE': money(BUILD['extRate']),
}
for k, v in vals.items():
    T = T.replace('{{%s}}' % k, v)
left = re.findall(r'\{\{[A-Z_]+\}\}', T)
if left:
    sys.exit('ERROR: unfilled placeholders: %s' % sorted(set(left)))

os.makedirs(os.path.dirname(OUT), exist_ok=True)
io.open(OUT, 'w', encoding='utf-8').write(T)
print('wrote %s' % OUT)
print('  per-seat add-on      %s/user/yr (Power Apps Premium) -- everything else is already paid for or not needed'
      % money(M.PREMIUM_YR))
print('  licences, best case  %s   worst case %s   spread %s'
      % (money(lic(best)), money(lic(worst)), money(lic(worst) - lic(best))))
print('  all-in annual        %s-%s (best)  ..  %s-%s (worst)'
      % (money(lic(best) + az_lo + admin), money(lic(best) + az_hi + admin),
         money(lic(worst) + az_lo + admin), money(lic(worst) + az_hi + admin)))
print('  trial days           %d -> %d-%d with Claude   (%s saved internally)'
      % (days, t_lo, t_hi, money(saved_trial_int)))
print('  Claude itself        %s for the trial, %s a year' % (money(claude_trial), money(claude_year)))
