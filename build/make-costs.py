#!/usr/bin/env python3
"""Generate the cost page from the business case's own constants.

Hand-writing it would mean a second copy of every figure, and a cost page that
disagrees with its source is precisely the failure this whole project exists to
refuse -- an earlier draft of the business case quoted a run cost that did not
match the per-user figure in its own footnote.

So the numbers are read out of film/business-case.html and the derived totals are
computed with the same formulas. Re-run after changing anything in there.
"""
import io, json, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
SRC  = os.path.join(REPO, 'film', 'business-case.html')
OUT  = os.path.join(REPO, 'costs', 'index.html')


def literal(name, src):
    """Pull a JS object/array literal out of the page and parse it.

    The keys are unquoted, so this is not JSON. node is already a dependency of
    the repo and will read it exactly as the browser does, which is the point:
    no second parser to disagree with the first.
    """
    m = re.search(r'\b' + name + r'\s*=\s*(\{.*?\}|\[.*?\])\s*;', src, re.S)
    if not m:
        sys.exit('ERROR: %s not found in %s' % (name, SRC))
    r = subprocess.run(['node', '-e', 'process.stdout.write(JSON.stringify(%s))' % m.group(1)],
                       capture_output=True, text=True)
    if r.returncode:
        sys.exit('ERROR: could not parse %s: %s' % (name, r.stderr[:200]))
    return json.loads(r.stdout)


src  = io.open(SRC, encoding='utf-8').read()
PLAT = literal('PLAT', src)
TEAM = literal('TEAM', src)
RUN  = literal('RUN',  src)
BUILD = literal('BUILD', src)

# ---- the same arithmetic as the business case, not a retyping of its answers --
days   = sum(t['d'] for t in TEAM)
ext    = days * BUILD['extRate']
intl   = days * BUILD['intRate']
# the mixed case the business case models: the two senior roles on contract
mixed  = (TEAM[0]['d'] + TEAM[1]['d']) * BUILD['extRate'] \
       + sum(t['d'] for t in TEAM[2:]) * BUILD['intRate']
platLo = sum(p['lo'] for p in PLAT)
platHi = sum(p['hi'] for p in PLAT)

runLo  = round(RUN['users'] * RUN['licLo'] / 1000.0) + RUN['azure'] \
       + RUN['adminFte'] * RUN['adminLoaded']
runHi  = round(RUN['users'] * RUN['licHi'] / 1000.0) + RUN['azure'] \
       + RUN['adminFte'] * RUN['adminLoaded']
runMid = round((runLo + runHi) / 2.0)
dMid   = (BUILD['daysLo'] + BUILD['daysHi']) / 2.0
bInt   = round(dMid * BUILD['intRate'] / 1000.0)
bExt   = round(dMid * BUILD['extRate'] / 1000.0)
payback_floor = runMid + 60          # the business case's own stated threshold

PART_HOURS = 80                      # 40 people x 10 min/wk x 12 wks
PART_LOADED, PART_CHARGE = 6000, 32000


def money(n):
    return '$' + format(int(round(n)), ',')


def mn(k):
    """Thousands, the way the business case prints them."""
    if k >= 1000:
        return '$' + re.sub(r'\.?0+$', '', '%.2f' % (k / 1000.0)) + 'M'
    return '$' + str(int(round(k))) + 'K'


def esc(t):
    return (str(t).replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;'))


def bars(rows, unit=money):
    """One table, a magnitude bar per row: a single hue, light to dark by length.
    No second axis, no colour carrying a second meaning."""
    top = max((r[2] for r in rows)) or 1
    out = []
    for label, note, val, *rest in rows:
        firm = rest[0] if rest else None
        out.append(
            '<tr><td><b>%s</b>%s</td>'
            '<td class="bar"><i style="width:%d%%"></i></td>'
            '<td class="n">%s%s</td></tr>' % (
                esc(label),
                '<span>%s</span>' % esc(note) if note else '',
                int(round(val / float(top) * 100)),
                unit(val),
                '<span>%s</span>' % esc(firm) if firm else ''))
    return '\n'.join(out)


plat_rows = bars([(p['i'], p['b'], p['hi'],
                   'firm' if p['lo'] == p['hi'] else 'from ' + money(p['lo']))
                  for p in PLAT])

people_rows = bars([
    ('All internal', '%d person-days at %s/day' % (days, money(BUILD['intRate'])), intl),
    ('Mixed', 'the two senior roles on contract, the rest internal', mixed),
    ('All external', '%d person-days at %s/day' % (days, money(BUILD['extRate'])), ext),
])

team_rows = '\n'.join(
    '<tr><td><b>%s</b><span>%s</span></td><td class="n">%s FTE</td>'
    '<td class="n">%d days</td></tr>' % (esc(t['r']), esc(t['n']), t['f'], t['d'])
    for t in TEAM)


def payback(build, net):
    if net <= 0:
        return 'never, on cost alone'
    yrs = build / float(net)
    return 'beyond any sensible horizon' if yrs > 8 else '%.1f years' % yrs


be_rows = []
for s in (250, 400, 600):
    net = s - runMid
    cls = ' class="bad"' if net <= 0 or (bInt / float(net)) > 8 else ''
    be_rows.append('<tr%s><td><b>%s</b> a year</td><td class="n">%s</td>'
                   '<td>%s</td><td>%s</td></tr>'
                   % (cls, mn(s), mn(net), payback(bInt, net), payback(bExt, net)))
be_rows = '\n'.join(be_rows)

T = io.open(os.path.join(HERE, 'costs.tmpl.html'), encoding='utf-8').read()
html = T
for k, v in {
    'TRIAL_LO': money(intl + platLo), 'TRIAL_HI': money(ext + platHi),
    'PLAT_LO': money(platLo), 'PLAT_HI': money(platHi),
    'PEOPLE_LO': money(intl), 'PEOPLE_HI': money(ext), 'PEOPLE_MIX': money(mixed),
    'DAYS': str(days), 'PLAT_ROWS': plat_rows, 'PEOPLE_ROWS': people_rows,
    'TEAM_ROWS': team_rows, 'BE_ROWS': be_rows,
    'RUN_LO': mn(runLo), 'RUN_HI': mn(runHi), 'RUN_MID': mn(runMid),
    'USERS': str(RUN['users']), 'LIC_LO': str(RUN['licLo']), 'LIC_HI': str(RUN['licHi']),
    'AZURE': mn(RUN['azure']), 'ADMIN_FTE': str(RUN['adminFte']),
    'ADMIN_LOADED': mn(RUN['adminLoaded']),
    'BUILD_LO': str(BUILD['daysLo']), 'BUILD_HI': str(BUILD['daysHi']),
    'BUILD_INT': mn(bInt), 'BUILD_EXT': mn(bExt),
    'FLOOR': mn(payback_floor),
    'PART_HOURS': str(PART_HOURS), 'PART_LOADED': money(PART_LOADED),
    'PART_CHARGE': money(PART_CHARGE),
    'INT_RATE': money(BUILD['intRate']), 'EXT_RATE': money(BUILD['extRate']),
}.items():
    html = html.replace('{{%s}}' % k, v)

left = re.findall(r'\{\{[A-Z_]+\}\}', html)
if left:
    sys.exit('ERROR: unfilled placeholders remain: %s' % sorted(set(left)))

os.makedirs(os.path.dirname(OUT), exist_ok=True)
io.open(OUT, 'w', encoding='utf-8').write(html)
print('wrote %s' % OUT)
print('  trial %s-%s   run %s-%s/yr   full build %s-%s'
      % (money(intl + platLo), money(ext + platHi), mn(runLo), mn(runHi), mn(bInt), mn(bExt)))
