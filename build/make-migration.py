# -*- coding: utf-8 -*-
"""Generate migration/index.html, the admin request, and the load-file templates
from build/migrationspec.py, so the three can never disagree."""
import io, os, sys, csv
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import migrationspec as M

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def out(rel, text):
    p = os.path.join(ROOT, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    io.open(p, 'w', encoding='utf-8', newline='\n').write(text)
    return p

def esc(s):
    return (s.replace('&','&amp;').replace('<','&lt;').replace('>','&gt;'))

# --------------------------------------------------------------- CSV templates
made = []
for e in M.ENTITIES:
    rows = ['# %s  ->  Dataverse %s' % (e['sf'], e['dv']),
            '# %s' % e['note'],
            '# required columns: ' + ', '.join(c[0] for c in e['cols'] if c[1]=='yes')]
    body = ','.join(c[0] for c in e['cols'])
    made.append(out('migration/load-spec/%d-%s.csv' % (e['order'], e['name']),
                    '\n'.join(rows) + '\n' + body + '\n'))

# ----------------------------------------------------- the request to the admin
L = []
L.append('# Salesforce structure export: what we need\n')
L.append('Everything below is **metadata, not client data**: object and field')
L.append('definitions, picklists, rules, layouts and the security model. No client')
L.append('records are requested here, so this does not need the privacy review that')
L.append('moving data would.\n')
L.append('Most of it is one CLI session. The items marked **tier 1** block everything')
L.append('else; please send those first rather than waiting for a complete set.\n')
L.append('## The fastest route to most of it\n')
L.append('```bash')
L.append('sf project retrieve start \\')
L.append('  --metadata CustomObject,CustomField,GlobalValueSet,RecordType,Layout \\')
L.append('  --metadata ValidationRule,Flow,Workflow,ApexTrigger,ApexClass \\')
L.append('  --metadata Profile,PermissionSet,Role,SharingRules,Report,Dashboard')
L.append('')
L.append('sf sobject list --sobject all > objects.txt')
L.append('```\n')
L.append('That covers asks 2, 4, 5, 6, 7, 8, 9, 10 and 11. The rest need a report or')
L.append('a query, and ask 3 needs Field Trip from AppExchange, which is free.\n')
for t, lbl in ((1,'Tier 1 -- blocks everything else'),(2,'Tier 2 -- needed before mapping'),(3,'Tier 3 -- useful, not blocking')):
    L.append('\n## %s\n' % lbl)
    for a in [x for x in M.ASKS if x['tier']==t]:
        L.append('### %d. %s\n' % (a['n'], a['k']))
        L.append('**What:** %s\n' % a['what'])
        L.append('**How:** %s\n' % a['how'])
        L.append('**Why we need it:** %s\n' % a['why'])
L.append('\n## One thing that will not be on any export list\n')
L.append('There is almost certainly a spreadsheet somewhere holding the forecast')
L.append('that Salesforce could not. It is the single most useful artefact in this')
L.append('exercise and no metadata retrieve will find it. Please ask the practices')
L.append('directly.\n')
L.append('\n## Traps we would rather hit now than in week eight\n')
for k, v in M.TRAPS:
    L.append('- **%s.** %s' % (k, v))
L.append('')
out('migration/salesforce-export-request.md', '\n'.join(L))

# ------------------------------------------------------------------- the page
TIER = {1:('tier1','blocks everything'),2:('tier2','before mapping'),3:('tier3','useful')}
h = []
h.append('''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Coming off Salesforce</title>
<style>
:root{
  --bg:#0c0e11; --card:#14171c; --line:#262b33; --ink:#e9edf2; --dim:#9aa5b4;
  --accent:#5ec8c0; --warn:#e8b962; --good:#7fc98b; --ext:#9c8fd4;
  --mono:ui-monospace,SFMono-Regular,"SF Mono",Menlo,monospace;
  --sans:-apple-system,BlinkMacSystemFont,"Segoe UI",Inter,Roboto,sans-serif;
}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:400 15px/1.65 var(--sans);
  -webkit-font-smoothing:antialiased}
.wrap{max-width:900px;margin:0 auto;padding:30px 22px 90px}
a{color:var(--accent)}
.xref{display:inline-block;font:500 12px var(--sans);color:var(--dim);
  text-decoration:none;border:1px solid var(--line);border-radius:5px;
  padding:4px 9px;margin:0 6px 6px 0}
.xref:hover{color:var(--ink);border-color:var(--dim)}
h1{font:600 27px/1.25 var(--sans);margin:18px 0 8px;letter-spacing:-.2px}
h2{font:600 17px var(--sans);margin:40px 0 4px;letter-spacing:-.1px}
h2 .n{font:500 11px var(--mono);color:var(--accent);display:block;
  text-transform:uppercase;letter-spacing:.1em;margin-bottom:5px}
h3{font:600 14.5px var(--sans);margin:22px 0 5px}
p{margin:9px 0}
.sub{color:var(--dim);font-size:14px}
.card{background:var(--card);border:1px solid var(--line);border-radius:9px;
  padding:15px 17px;margin:13px 0}
code,.m{font:400 12.5px var(--mono);background:#1b1f26;padding:1.5px 5px;
  border-radius:3px;color:#cfe6e4}
pre{background:#0f1216;border:1px solid var(--line);border-radius:7px;
  padding:13px 15px;overflow-x:auto;font:400 12.5px/1.6 var(--mono);color:#cfe6e4}
pre code{background:none;padding:0}
.tag{display:inline-block;font:500 10px var(--mono);text-transform:uppercase;
  letter-spacing:.07em;padding:2px 7px;border-radius:4px;vertical-align:2px;margin-left:7px}
.tier1{background:rgba(232,185,98,.14);color:var(--warn);border:1px solid rgba(232,185,98,.3)}
.tier2{background:rgba(94,200,192,.12);color:var(--accent);border:1px solid rgba(94,200,192,.28)}
.tier3{background:rgba(154,165,180,.12);color:var(--dim);border:1px solid var(--line)}
.ask{border-left:2px solid var(--line);padding-left:15px;margin:20px 0}
.ask.t1{border-left-color:var(--warn)}
.ask.t2{border-left-color:var(--accent)}
.ask h3{margin-top:0}
.ask .lbl{font:500 10px var(--mono);text-transform:uppercase;letter-spacing:.07em;
  color:var(--dim);display:block;margin-top:9px}
table{width:100%;border-collapse:collapse;margin:11px 0;font-size:13.5px}
th{text-align:left;font:500 10px var(--mono);text-transform:uppercase;
  letter-spacing:.07em;color:var(--dim);border-bottom:1px solid var(--line);
  padding:0 9px 6px 0}
td{padding:7px 9px 7px 0;border-bottom:1px solid #1c2027;vertical-align:top}
td.c{font-family:var(--mono);font-size:12.5px;color:#cfe6e4;white-space:nowrap}
.req{color:var(--warn);font:500 10px var(--mono)}
.opt{color:var(--dim);font:500 10px var(--mono)}
ol.phases{list-style:none;padding:0;counter-reset:p -1}
ol.phases li{position:relative;padding:0 0 0 46px;margin:0 0 26px}
ol.phases li:before{counter-increment:p;content:counter(p);position:absolute;
  left:0;top:0;width:30px;height:30px;border-radius:50%;background:var(--card);
  border:1px solid var(--line);color:var(--accent);
  font:600 13px var(--mono);display:flex;align-items:center;justify-content:center}
.wks{font:500 11px var(--mono);color:var(--dim);margin-left:9px}
.gate{border-left:2px solid var(--good);padding-left:12px;margin-top:9px;
  font-size:13.5px;color:var(--dim)}
.gate b{color:var(--good);font:500 10px var(--mono);text-transform:uppercase;
  letter-spacing:.07em;display:block}
ul{padding-left:19px;margin:7px 0}li{margin:4px 0}
.foot{margin-top:50px;padding-top:18px;border-top:1px solid var(--line);
  color:var(--dim);font-size:13px}
</style></head><body><div class="wrap">''')

h.append('<a class="xref home" href="../index.html">&larr; All the pieces</a>')
h.append('<a class="xref" href="../enterprise/README.md">The build</a>')
h.append('<a class="xref" href="../glossary/index.html">Glossary</a>')
h.append('<a class="xref" href="salesforce-export-request.md">Hand this to the Salesforce admin &rarr;</a>')

h.append('<h1>Coming off Salesforce</h1>')
h.append('''<p class="sub">What to ask for, what to do with it, and what to leave
behind. Everything requested here is <b>structure, not data</b>: object and field
definitions, picklists, rules, layouts, the security model. No client records,
so none of it needs a privacy review before it moves.</p>''')

h.append('''<div class="card"><p style="margin-top:0"><b>The most valuable thing
on the list is not the field list.</b> It is <a href="#ask3">field usage</a>:
how many records actually have a value in each field. Every Salesforce org of
any age carries hundreds of fields added for a reason nobody remembers and
populated on two per cent of records. Migrating them is how a replacement
project acquires six months of work that produces nothing, and a population
count is the only argument against it that survives a meeting.</p>
<p style="margin-bottom:0" class="sub">The second most valuable thing is not on
any export list at all. See <a href="#spreadsheet">the spreadsheet</a>.</p></div>''')

h.append('<h2><span class="n">The fast route</span>Most of it is one CLI session</h2>')
h.append('''<pre><code>sf project retrieve start \\
  --metadata CustomObject,CustomField,GlobalValueSet,RecordType,Layout \\
  --metadata ValidationRule,Flow,Workflow,ApexTrigger,ApexClass \\
  --metadata Profile,PermissionSet,Role,SharingRules,Report,Dashboard

sf sobject list --sobject all &gt; objects.txt</code></pre>''')
h.append('''<p class="sub">That covers nine of the fifteen asks below. The rest
need a report or a query, and field usage needs Field Trip from AppExchange,
which is free. Commit the XML to a repository before anybody starts reading it:
the structure will change under you otherwise, and you want the diff.</p>''')

# Sorted by tier, not by list order: an ask added later carries the number it
# was given, and a tier-1 ask printed last reads as an afterthought when it is
# the opposite. Hard-coding "Fifteen" was the same bug in words.
h.append('<h2><span class="n">The asks</span>%d things, in the order they matter</h2>'
         % len(M.ASKS))
for a in sorted(M.ASKS, key=lambda x: (x['tier'], x['n'])):
    cls, lbl = TIER[a['tier']]
    anchor = ' id="ask3"' if a['n']==3 else ''
    h.append('<div class="ask t%d"%s>' % (a['tier'], anchor))
    h.append('<h3>%d. %s<span class="tag %s">%s</span></h3>' % (a['n'], esc(a['k']), cls, lbl))
    h.append('<p>%s</p>' % esc(a['what']))
    h.append('<span class="lbl">How to get it</span><p class="sub">%s</p>' % esc(a['how']))
    h.append('<span class="lbl">What it unblocks</span><p class="sub">%s</p>' % esc(a['why']))
    h.append('</div>')

h.append('<h2><span class="n">The load files</span>Eight files, loaded in this order</h2>')
h.append('''<p class="sub">Header-only templates are in
<code>migration/load-spec/</code>, generated from the same source as this page.
Order matters: a lookup cannot resolve before its target exists, and a load that
half-succeeds leaves orphans that are harder to find than a clean failure.</p>''')
for e in M.ENTITIES:
    h.append('<h3>%d. %s.csv</h3>' % (e['order'], e['name']))
    h.append('<p class="sub"><code>%s</code> &rarr; <code>%s</code></p>' % (esc(e['sf']), esc(e['dv'])))
    h.append('<p class="sub">%s</p>' % esc(e['note']))
    h.append('<table><tr><th>Column</th><th>Keep</th><th>Note</th></tr>')
    for c, req, note in e['cols']:
        h.append('<tr><td class="c">%s</td><td class="%s">%s</td><td class="sub">%s</td></tr>'
                 % (c, 'req' if req=='yes' else 'opt', req, esc(note)))
    h.append('</table>')

h.append('<h2><span class="n">What we leave</span>Deciding this early is what keeps the project finishable</h2>')
for k, v in M.LEAVE:
    h.append('<div class="card"><b>%s</b><p class="sub" style="margin-bottom:0">%s</p></div>' % (esc(k), esc(v)))

h.append('<h2><span class="n">The plan</span>Eight phases, each with a gate</h2>')
h.append('''<p class="sub">A migration without gates becomes one irreversible
weekend. Thirteen weeks assumes the structure freeze holds and the triage is
taken seriously; phase 2 is where the schedule is actually decided.</p>''')
h.append('<ol class="phases">')
for p in M.PHASES:
    h.append('<li><h3 style="display:inline">%s</h3><span class="wks">%s</span>' % (esc(p['k']), esc(p['wks'])))
    h.append('<ul>' + ''.join('<li>%s</li>' % esc(d) for d in p['do']) + '</ul>')
    h.append('<div class="gate"><b>Gate</b>%s</div></li>' % esc(p['gate']))
h.append('</ol>')

h.append('<h2><span class="n">Traps</span>Seven we would rather hit now</h2>')
h.append('<table><tr><th>Trap</th><th>Why it bites</th></tr>')
for k, v in M.TRAPS:
    h.append('<tr><td><b>%s</b></td><td class="sub">%s</td></tr>' % (esc(k), esc(v)))
h.append('</table>')

h.append('<h2 id="spreadsheet"><span class="n">The one that is not on any list</span>Ask the practices, not the admin</h2>')
h.append('''<div class="card"><p style="margin-top:0">There is a spreadsheet.
There is always a spreadsheet: a forecast kept outside Salesforce because
Salesforce could not hold a project crossed with a cost centre crossed with a
month. Somebody maintains it by hand, it is the number the practice actually
runs on, and no metadata retrieve will ever find it.</p>
<p style="margin-bottom:0">It is the most useful artefact in this exercise,
because it is a specification written by the people who need the thing. Ask for
it by name in phase 0.</p></div>''')

h.append('<p class="foot">Generated by <code>build/make-migration.py</code> from '
         '<code>build/migrationspec.py</code> &mdash; %d asks, %d load files, '
         '%d columns, %d phases. Edit the spec, not this page.</p>'
         % (len(M.ASKS), len(M.ENTITIES), sum(len(e['cols']) for e in M.ENTITIES), len(M.PHASES)))
h.append('</div></body></html>')
p = out('migration/index.html', '\n'.join(h))
print('wrote %s' % p)
print('wrote migration/salesforce-export-request.md')
print('wrote %d load-spec templates' % len(made))
