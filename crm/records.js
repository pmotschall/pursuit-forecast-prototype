/* The record pages: account, contact, our own people, pursuit, campaign,
   the relationship map, and the three things a user can create by hand.
   Each screen returns HTML. Events are handled centrally in app.js. */
(function (root) {
'use strict';
var C = root.CRM, U = root.UI;
var esc = U.esc, money = U.money, moneyK = U.moneyK;

function A(id, label, extra) {
  return '<a href="#/' + id + '"' + (extra || '') + '>' + esc(label) + '</a>';
}
function accLink(id) { var a = C.account(id); return a ? A('account/' + id, a.nm) : '--'; }
function conLink(id) { var c = C.contact(id); return c ? A('contact/' + id, c.nm) : '--'; }
function stfLink(id) { var s = C.staff(id); return s ? A('person/' + id, s.nm) : '--'; }
function purLink(id) { var p = C.pursuit(id); return p ? A('pursuit/' + id, p.nm) : '--'; }

/* The table of matters, used on nearly every page. value is the whole
   matter; where a page is asking about one cost centre it says so in the
   heading rather than silently showing a different number. */
function pursuitTable(list, opt) {
  opt = opt || {};
  var showAcc = !opt.noAccount;
  var cols = [{h:'Matter', nm:1}];
  if (showAcc) cols.push({h:'Account'});
  cols = cols.concat([{h:'Status'}, {h:'Home'}, {h:'Value', n:1},
    {h:opt.secondLabel || 'Backlog', n:1}, {h:'Liaison'}, {h:'Next step due'}]);
  var rows = list.slice().sort(function (a, b) { return b.value - a.value; }).map(function (p) {
    var s = C.statusOf(p.status), ser = C.pursuitSeries(p);
    /* For won work this is what is left to bill. For open work it is the
       same remainder at the status probability, which is a different
       thing, so the cell says which. */
    var second = s.open ? Math.round(ser.remaining * s.prob) : ser.remaining;
    var cells = [esc(p.nm) + '<div class="sub">' + esc(p.id) + '</div>'];
    if (showAcc) cells.push(accLink(p.acc));
    return {go: 'pursuit/' + p.id, cells:cells.concat([
      U.statusPill(p.status),
      '<span class="src">' + esc(p.cc) + '</span>',
      money(p.value),
      money(second) + (s.open ? '<div class="sub">weighted</div>' : ''),
      stfLink(p.liaison),
      esc(U.day(p.next.d))
    ])};
  });
  return U.table(cols, rows, {empty:opt.empty || 'No matters.'});
}

/* The two figures every page about a person or a team leads with, and
   the bar beside them. */
/* barOnly: where the page already leads with tiles carrying backlog and
   pipeline, repeating them three centimetres lower is noise -- the bar
   is the part that was not already said. */
function bookPanel(title, list, ccs, opt) {
  opt = opt || {};
  var bk = C.book(list, ccs || null);
  var sub = opt.sub || '';
  if (opt.barOnly) {
    return '<div class="card">' +
      (title ? '<div style="font:600 13px/1 var(--sans);margin-bottom:11px">' + esc(title) +
        (sub ? ' <span style="color:var(--dim);font-weight:400">' + esc(sub) + '</span>' : '') +
        '</div>' : '') +
      U.statusBar(bk, opt.measure || 'value', {tall:true}) + '</div>';
  }
  return '<div class="card">' +
    '<div style="display:flex;gap:18px;flex-wrap:wrap;align-items:flex-start">' +
      '<div style="min-width:120px"><div class="k" style="font:500 10.5px/1 var(--mono);color:var(--dim2);text-transform:uppercase;letter-spacing:.09em">Backlog</div>' +
      '<div style="font:700 22px/1.1 var(--sans);margin-top:7px;font-variant-numeric:tabular-nums">' +
      money(bk.total.backlog) + '</div>' +
      '<div style="color:var(--dim);font-size:12px;margin-top:4px">unbilled on won work</div></div>' +
      '<div style="min-width:120px"><div style="font:500 10.5px/1 var(--mono);color:var(--dim2);text-transform:uppercase;letter-spacing:.09em">Pipeline</div>' +
      '<div style="font:700 22px/1.1 var(--sans);margin-top:7px;font-variant-numeric:tabular-nums">' +
      money(bk.total.pipeline) + '</div>' +
      '<div style="color:var(--dim);font-size:12px;margin-top:4px">' + money(bk.total.weighted) +
      ' weighted</div></div>' +
      '<div style="flex:1;min-width:260px">' +
        (title ? '<div style="font:600 13px/1 var(--sans);margin-bottom:10px">' + esc(title) +
          (sub ? ' <span style="color:var(--dim);font-weight:400">' + esc(sub) + '</span>' : '') +
          '</div>' : '') +
        U.statusBar(bk, opt.measure || 'value', {tall:true}) +
      '</div>' +
    '</div></div>';
}

/* ------------------------------------------------------------------ *
 * Account                                                             *
 * ------------------------------------------------------------------ */
function screenAccount(id) {
  var a = C.account(id);
  if (!a) return notFound('account', id);
  var kind = C.ACC_KIND[a.kind];
  var list = C.pursuitsFor({acc:id});
  var people = C.contactsFor(id);
  var acts = C.activityForAccount(id);
  var bk = C.book(list);
  /* campaigns that have touched anyone at this account */
  var camps = {};
  people.forEach(function (c) {
    C.campaignsFor(c.id).forEach(function (m) { camps[m.id] = m; });
  });
  camps = Object.keys(camps).map(function (k) { return camps[k]; });
  var ties = C.ACC_TIES.filter(function (t) { return t.a === id || t.b === id; });
  var mapped = people.filter(function (c) { return c.tag !== 'none'; }).length;

  var h = '';
  h += '<h1 class="pg">' + esc(a.nm) + '</h1>';
  h += '<p class="pgsub">' + esc(kind.l) + ' &middot; ' + esc(a.ind) + ' &middot; ' + esc(a.hq) +
       (a.since ? ' &middot; client since ' + esc(a.since) : ' &middot; no engagement yet') + '</p>';

  h += '<div class="grid g4">' +
    U.tile('Billed, 12 months', money(a.billed12), a.ar ? money(a.ar) + ' unpaid, ' + a.arDays +
      ' days average age' : 'Nothing outstanding') +
    U.tile('Backlog', money(bk.total.backlog), U.plural(C.pursuitsFor({acc:id, open:false}).length, 'matter') + ' in delivery') +
    U.tile('Pipeline', money(bk.total.pipeline), money(bk.total.weighted) + ' weighted across ' +
      U.plural(C.pursuitsFor({acc:id, open:true}).length, 'open pursuit')) +
    U.tile('Contacts', String(people.length), mapped + ' of ' + people.length +
      ' mapped to a buying role' + (mapped < people.length ?
        ' <b>&middot; ' + (people.length - mapped) + ' not yet</b>' : '')) +
    '</div>';

  if (a.note) {
    h += '<div class="card" style="margin-top:14px;border-color:var(--line2)">' +
      '<div style="color:var(--ink2);font-size:13.5px">' + esc(a.note) + '</div></div>';
  }

  h += U.sectionHead('Matters', U.plural(list.length, 'matter'),
    '<a class="btn sm" href="#/new/pursuit?acc=' + esc(id) + '">New matter</a>');
  if (list.length) {
    h += '<div class="card" style="margin-bottom:14px">' + U.statusBar(bk, 'value') + '</div>';
  }
  h += pursuitTable(list, {noAccount:true, empty:'No matters on this account yet.'});

  h += U.sectionHead('People at ' + a.nm, U.plural(people.length, 'contact'),
    '<a class="btn sm" href="#/new/contact?acc=' + esc(id) + '">New contact</a>');
  h += contactTable(people);

  h += U.sectionHead('Relationships', C.graph({acc:id}).nodes.length + ' nodes',
    '<a class="btn sm" href="#/map?acc=' + esc(id) + '">Open the full map</a>');
  h += '<div class="gwrap">' + U.relMap(C.graph({acc:id}), {height:760, focus:id}) + '</div>';
  h += '<div class="slgd" style="margin-top:10px">' +
    '<span><i style="background:#2c333d;box-shadow:inset 0 0 0 1.5px #4a5563;border-radius:2px"></i>Account</span>' +
    '<span><i style="background:#1d4a48;box-shadow:inset 0 0 0 1.5px var(--accent);border-radius:50%"></i>One of ours</span>' +
    '<span style="color:var(--dim2)">Contacts are coloured and shaped by buying role &mdash; ' +
    A('map?acc=' + id, 'filter them on the map') + '</span></div>';

  if (ties.length) {
    h += U.sectionHead('Who else is involved', U.plural(ties.length, 'tie'));
    h += U.table([{h:'Organisation', nm:1}, {h:'Kind'}, {h:'How it is connected'}],
      ties.map(function (t) {
        var other = C.account(t.a === id ? t.b : t.a);
        return {go:'account/' + other.id, cells:[esc(other.nm),
          esc(C.ACC_KIND[other.kind].l), esc(t.l)]};
      }), {});
  }

  if (camps.length) {
    h += U.sectionHead('Campaigns that reached this account', U.plural(camps.length, 'campaign'));
    h += U.table([{h:'Campaign', nm:1}, {h:'Kind'}, {h:'Date'}, {h:'Who came'}, {h:'Cost', n:1}],
      camps.map(function (m) {
        var who = m.att.filter(function (x) {
          var c = C.contact(x.id); return c && c.acc === id;
        }).map(function (x) { return conLink(x.id) + ' <span class="sub">(' + esc(x.r) + ')</span>'; });
        return {go:'campaign/' + m.id, cells:[esc(m.nm), esc(m.kind), esc(U.day(m.d)),
          who.join('<br>'), moneyK(m.cost)]};
      }), {});
  }

  h += U.sectionHead('Activity', U.plural(acts.length, 'item'),
    '<button class="btn sm" data-act="log" data-acc="' + esc(id) + '">Log something</button>');
  h += U.feed(acts, {hideAcc:true, limit:30});
  return h;
}

function contactTable(people) {
  if (!people.length) {
    return '<div class="card"><div class="empty">No contacts yet.</div></div>';
  }
  var cols = [{h:'Name', nm:1}, {h:'Title'}, {h:'Buying role'}, {h:'Strength', n:1},
              {h:'Last contact'}, {h:'Owner'}, {h:'Matters', n:1}];
  var rows = people.slice().sort(function (a, b) {
    return C.strength(b).v - C.strength(a).v;
  }).map(function (c) {
    var s = C.strength(c);
    return {go:'contact/' + c.id, cells:[
      esc(c.nm) + (c.isNew ? ' <span class="pill ok">new</span>' : ''),
      esc(c.title),
      U.tagPill(c.tag),
      U.meter(s.v),
      esc(U.ago(c.sig.last)),
      stfLink(c.owner),
      String(C.pursuitsFor({contact:c.id}).length)
    ]};
  });
  return U.table(cols, rows, {});
}

/* ------------------------------------------------------------------ *
 * Contact                                                             *
 * ------------------------------------------------------------------ */
function screenContact(id) {
  var c = C.contact(id);
  if (!c) return notFound('contact', id);
  var a = C.account(c.acc);
  var s = C.strength(c);
  var list = C.pursuitsFor({contact:id});
  var camps = C.campaignsFor(id);
  var acts = C.activityForContact(id);
  var colleagues = C.contactsFor(c.acc).filter(function (x) { return x.id !== id; });

  var h = '';
  h += '<h1 class="pg">' + esc(c.nm) + '</h1>';
  h += '<p class="pgsub">' + esc(c.title) + ' at ' + accLink(c.acc) + '</p>';

  h += '<div class="grid g4">' +
    U.tile('Buying role', U.tagPill(c.tag) +
      (c.tagSetByHand ? ' <span class="pill warn">set by hand</span>' : ''),
      C.tagOf(c.tag).note + ' <button class="btn sm" data-act="retag" data-id="' + esc(id) +
      '" style="margin-top:8px">Change</button>', 'sm') +
    U.tile('Relationship strength', U.meter(s.v),
      c.sig.mt + ' meetings and ' + c.sig.em + ' tracked emails in twelve months' +
      (s.parts.rec < 0 ? '. <b>' + (s.parts.rec === -2 ? 'Two points off' : 'One point off') +
        ' for going quiet.</b>' : ''), 'sm') +
    U.tile('Last two-way contact', esc(U.ago(c.sig.last)),
      c.sig.last ? 'on ' + U.day(c.sig.last) : 'Nothing has come back from this person.') +
    U.tile('Relationship owner', stfLink(c.owner),
      'The one person asked to confirm this, and where a suggestion on their matters goes.') +
    '</div>';

  h += '<div class="grid g23" style="margin-top:14px">';
  h += '<div class="card"><h2 class="s">Record</h2><dl class="facts" style="margin-top:12px">' +
    '<dt>Email</dt><dd>' + esc(C.email(c)) + ' ' + U.srcChip('ol') + '</dd>' +
    '<dt>Account</dt><dd>' + accLink(c.acc) + ' &middot; ' + esc(C.ACC_KIND[a.kind].l) + '</dd>' +
    '<dt>Industry</dt><dd>' + esc(a.ind) + '</dd>' +
    (c.sig.ref ? '<dt>Matters referred</dt><dd>' + U.plural(c.sig.ref, 'matter') +
      (c.sig.fees ? ', ' + money(c.sig.fees) + ' in fees' : ', nothing billed yet') + ' ' +
      U.srcChip('wd') + '</dd>' : '') +
    '<dt>Meetings, 12 months</dt><dd>' + c.sig.mt + ' ' + U.srcChip('ol') + '</dd>' +
    '<dt>Tracked emails</dt><dd>' + c.sig.em + ' ' + U.srcChip('ol') + '</dd>' +
    '</dl>' + (c.note ? '<p style="color:var(--ink2);font-size:13.5px;margin:14px 0 0">' +
      esc(c.note) + '</p>' : '') + '</div>';
  h += '<div class="card"><h2 class="s">Where they sit</h2>' +
    '<div style="margin-top:10px">' + U.relMap(C.graph({acc:c.acc}), {height:700, focus:c.acc}) + '</div></div>';
  h += '</div>';

  h += U.sectionHead('Matters', U.plural(list.length, 'matter'));
  h += pursuitTable(list, {empty:'Not attached to any matter.'});

  h += U.sectionHead('Campaigns', U.plural(camps.length, 'campaign'));
  if (camps.length) {
    h += U.table([{h:'Campaign', nm:1}, {h:'Kind'}, {h:'Date'}, {h:'What they did'},
                  {h:'Charged to'}, {h:'Matters credited', n:1}],
      camps.map(function (m) {
        var att = C.attendanceOf(m.id, id);
        return {go:'campaign/' + m.id, cells:[esc(m.nm), esc(m.kind), esc(U.day(m.d)),
          esc(att.r), '<span class="src">' + esc(m.cc) + '</span>',
          String(C.pursuitsFor({campaign:m.id}).length)]};
      }), {});
  } else {
    h += '<div class="card"><div class="empty">Not on any campaign list. ' +
      'Everything we know about this person came from a conversation, not a mailing.</div></div>';
  }

  if (colleagues.length) {
    h += U.sectionHead('Others at ' + a.nm, U.plural(colleagues.length, 'contact'));
    h += contactTable(colleagues);
  }

  h += U.sectionHead('Activity', U.plural(acts.length, 'item'),
    '<button class="btn sm" data-act="log" data-acc="' + esc(c.acc) + '" data-with="' +
    esc(id) + '">Log something</button>');
  h += U.feed(acts, {limit:30});
  return h;
}

/* ------------------------------------------------------------------ *
 * One of ours                                                         *
 * ------------------------------------------------------------------ */
/* A control row on a record page. The goals screen has its own because
   it needs a select as well; this one is only chips. */
function pctl(label, opts, act, cur) {
  return '<div class="ctlrow"><span class="ctll">' + esc(label) + '</span><span class="ctlc">' +
    opts.map(function (o) {
      return '<button class="chip' + (o[1] === cur ? ' on' : '') + '" data-act="' + esc(act) +
        '" data-v="' + esc(o[1]) + '">' + esc(o[0]) + '</button>';
    }).join('') + '</span></div>';
}

function screenPerson(id) {
  var p = C.staff(id);
  if (!p) return notFound('person', id);
  var pr = C.practiceOf(p.cc), grp = C.groupOf(pr.group);
  var own = C.pursuitsFor({person:id});
  var led = C.pursuitsFor({liaison:id});
  var line = C.reportsOf(id).filter(function (x) { return x !== id; });
  var lineWork = line.length ? C.pursuitsForLine(id) : [];
  var acts = C.activityForStaff(id);
  var owned = C.CONTACTS.filter(function (c) { return c.owner === id; });
  var mgr = p.mgr ? C.staff(p.mgr) : null;
  var rate = C.CARD[p.gr];
  /* Hours and billing are what the record-only half of the firm is in the
     system for. Shown for everybody, because a manager asking "what has
     this person been doing" should not need a different screen. */
  var billed = Math.round(p.hrs * rate / 1000);

  var h = '';
  h += '<h1 class="pg">' + esc(p.nm) +
    (p.tier === 'record' ? ' <span class="pill dim" style="vertical-align:6px">No sign-in</span>' : '') +
    (p.left ? ' <span class="pill warn" style="vertical-align:6px">Left the firm</span>' : '') + '</h1>';
  h += '<p class="pgsub">' + esc(p.title) + ' &middot; ' + A('practice/' + p.cc, C.ccLabel(p.cc)) +
    ' &middot; ' + A('group/' + pr.group, grp.nm) + ' &middot; ' + esc(p.office) + '</p>';

  h += '<div class="grid g4">' +
    U.tile('Chargeable hours, 90 days', U.num(p.hrs),
      p.util === null ? 'No hours expected. This person has left.' :
      'Utilisation <b>' + p.util + '%</b> against target') +
    U.tile('Billed at the card rate', money(billed),
      '$' + rate + ' an hour for a ' + p.gr + ' &middot; ' + U.srcChip('wd')) +
    U.tile('Matters', String(own.length),
      led.length ? U.plural(led.length, 'matter') + ' where they are the liaison' :
        'Not the liaison on anything') +
    U.tile(line.length ? 'People reporting to them' : 'Access',
      line.length ? String(line.length) :
        (p.tier === 'full' ? 'Full user' : 'Record only'),
      line.length ? 'across ' + U.plural(C.pursuitsForLine(id).length, 'matter') :
        (p.tier === 'full' ? 'Signs in and works in the system.' :
         'In the system so hours and billing attribute to them. Never signs in, and holds no licence.')) +
    '</div>';

  h += '<div style="margin-top:14px">' +
    bookPanel('Their book', own, null, {sub:'every matter they are attached to, however it is owned'}) +
    '</div>';

  if (line.length) {
    h += '<div style="margin-top:14px">' +
      bookPanel('Their line', lineWork, null,
        {sub:'everything anyone reporting to them is attached to'}) + '</div>';
  }

  /* The same question a leader asks of a practice, asked of a person:
     what have they invoiced, what are they carrying, what is still to
     win. Two toggles rather than four -- there is no cost centre to
     choose and no goal to compare against, because the firm sets goals
     by cost centre and a person has none. */
  var aPeriod = root.APP.state.pPeriod || 'quarter';
  var aBasis = root.APP.state.pBasis === 'f' ? 'f' : 'w';
  var aRole = root.APP.state.pRole === 'liaison' ? 'liaison' : 'any';
  var aList = aRole === 'liaison' ? led : own;
  h += U.sectionHead('Invoiced, carried, and still to win', U.plural(aList.length, 'matter'),
    '<span style="color:var(--dim);font-size:12.5px">$K, ' +
    (aBasis === 'w' ? 'unsold work weighted' : 'unsold work at full value') + '</span>');
  h += '<div class="card ctl">' +
    pctl('Period', [['Month', 'month'], ['Quarter', 'quarter'], ['Year', 'year']],
         'pperiod', aPeriod) +
    pctl('Count unsold work', [['Weighted', 'w'], ['At full value', 'f']], 'pbasis', aBasis) +
    pctl('How involved', [['On the team', 'any'], ['Liaison only', 'liaison']], 'prole', aRole) +
    '</div>';
  if (!aList.length) {
    h += '<div class="card" style="margin-top:14px"><div class="empty">' + esc(p.nm) +
      ' is not the liaison on anything. They are on ' + U.plural(own.length, 'matter') +
      ' as a team member.</div></div>';
  } else {
    h += '<div style="margin-top:14px"></div>';
    h += attainBlock(aList, {ccs:null, period:aPeriod, basis:aBasis, goals:false,
      why:'There is no goal here because the firm sets goals by cost centre and not by person. ' +
          'Dividing a practice goal by headcount would invent a target nobody agreed to.'});
  }

  h += '<div class="grid g23" style="margin-top:14px">';
  h += '<div class="card"><h2 class="s">Month by month</h2>' +
    '<p style="color:var(--dim);font-size:12.5px;margin:4px 0 14px">' +
    'Their matters, every cost centre, ' + C.ACT_N + ' closed months then the estimate.</p>' +
    U.monthBars(C.monthly(own)) + '</div>';
  h += '<div class="card"><h2 class="s">Record</h2><dl class="facts" style="margin-top:12px">' +
    '<dt>Grade</dt><dd>' + esc(p.gr) + ' ' + U.srcChip('wd') + '</dd>' +
    '<dt>Cost centre</dt><dd>' + A('practice/' + p.cc, C.ccLabel(p.cc)) + '</dd>' +
    '<dt>Reports to</dt><dd>' + (mgr ? stfLink(p.mgr) : 'Nobody. Group leadership.') + '</dd>' +
    '<dt>Office</dt><dd>' + esc(p.office) + ' ' + U.srcChip('wd') + '</dd>' +
    '<dt>Access</dt><dd>' + (p.tier === 'full' ? 'Full user' : 'Record only, no licence') + '</dd>' +
    '<dt>Contacts owned</dt><dd>' + U.plural(owned.length, 'relationship') + '</dd>' +
    '</dl></div>';
  h += '</div>';

  h += U.sectionHead('Matters', U.plural(own.length, 'matter'));
  h += U.table([{h:'Matter', nm:1}, {h:'Account'}, {h:'Status'}, {h:'Their part'},
                {h:'Value', n:1}, {h:'Liaison'}],
    own.slice().sort(function (a, b) { return b.value - a.value; }).map(function (x) {
      var r = C.roleOnTeam(x, id);
      return {go:'pursuit/' + x.id, cells:[
        esc(x.nm) + '<div class="sub">' + esc(x.id) + '</div>', accLink(x.acc),
        U.statusPill(x.status),
        r === 'liaison' ? '<span class="pill ok">Liaison</span>' :
          r === 'pursuit' ? '<span class="pill">Pursuit team</span>' :
          '<span class="pill dim">Delivery</span>',
        money(x.value), stfLink(x.liaison)]};
    }), {empty:'Not attached to any matter.'});

  if (line.length) {
    h += U.sectionHead('Their people', U.plural(line.length, 'person'));
    h += staffCaption() + staffTable(line);
  }

  if (owned.length) {
    h += U.sectionHead('Relationships they own', U.plural(owned.length, 'contact'));
    h += contactTable(owned);
  }

  h += U.sectionHead('Activity', U.plural(acts.length, 'item'));
  h += U.feed(acts, {limit:25, empty:
    p.tier === 'record' ? 'No tracked mail or meetings. This person has no mailbox in the system, ' +
      'which is the point of the record-only tier.' : 'No activity recorded.'});
  return h;
}

/* A person's figures count the whole of every matter they are on, which
   is the only reading that answers "what is this person carrying". It
   means the column does not add up to the practice above it and is not
   supposed to: two people on the same matter are each carrying all of
   it. The caption says so, because a $1.9M row under a $645K tile looks
   like a bug otherwise. */
function staffCaption() {
  return '<p class="pgsub" style="margin:-4px 0 10px">Backlog and pipeline here ' +
    'count the whole of each matter a person is on, so two people on one matter ' +
    'each show all of it. These columns answer what somebody is carrying; they do ' +
    'not add up to the practice total above, which counts each matter once.</p>';
}

function staffTable(ids) {
  var cols = [{h:'Name', nm:1}, {h:'Grade'}, {h:'Cost centre'}, {h:'Access'},
              {h:'Hours, 90d', n:1}, {h:'Util.', n:1}, {h:'Matters', n:1},
              {h:'Backlog', n:1}, {h:'Pipeline', n:1}];
  var rows = ids.map(function (i) { return C.staff(i); }).filter(Boolean)
    .sort(function (a, b) {
      var g = ['SMD', 'MD', 'Director', 'Manager', 'Associate', 'Analyst'];
      return g.indexOf(a.gr) - g.indexOf(b.gr) || (a.nm < b.nm ? -1 : 1);
    }).map(function (s) {
      var own = C.pursuitsFor({person:s.id}), bk = C.book(own);
      return {go:'person/' + s.id, cells:[
        esc(s.nm) + (s.left ? ' <span class="pill warn">left</span>' : ''),
        esc(s.gr),
        '<span class="src">' + esc(s.cc) + '</span> ' + esc(C.practiceOf(s.cc).nm),
        s.tier === 'full' ? '<span class="pill ok">Full user</span>' :
          '<span class="pill dim">Record only</span>',
        U.num(s.hrs),
        s.util === null ? '--' : s.util + '%',
        String(own.length),
        money(bk.total.backlog),
        money(bk.total.pipeline)
      ]};
    });
  return U.table(cols, rows, {empty:'Nobody reports to this person.'});
}

/* Says, on this matter, which lines this person may change and why. The
   grid already marks them; this answers the next question, which is
   always "why that one and not the other". */
function editNote(p) {
  var mine = root.APP.editableCCs(p), all = p.split.length, who = C.staff(p.liaison);
  var t = '';
  if (!mine.length) {
    t = 'None of these figures is yours to change. The forecast on ' + esc(p.nm) +
      ' belongs to ' + stfLink(p.liaison) + ', the liaison' +
      (C.onTeam(p, root.APP.sessionId()) ? ', and to whoever is charged to each line' : '') + '.';
  } else if (p.liaison === root.APP.sessionId()) {
    t = 'You are the liaison, so every line here is yours to change. The people ' +
      'charged to each line can change their own.';
  } else if (mine.length === all) {
    t = 'Every line here is inside your scope, so all of them are yours to change. ' +
      stfLink(p.liaison) + ' is the liaison and owns the forecast as a whole.';
  } else {
    t = 'You can change ' + mine.map(function (cc) {
          return '<b>' + esc(C.ccLabel(cc)) + '</b>';
        }).join(' and ') + ', which your work on this matter is charged to. The other ' +
      (all - mine.length === 1 ? 'line belongs' : 'lines belong') + ' to another practice; ' +
      stfLink(p.liaison) + ', the liaison, can change any of them.';
  }
  return '<p class="pgsub" style="margin-top:10px">' + t + '</p>';
}

/* ------------------------------------------------------------------ *
 * Attainment: goals against the three bands, over any period          *
 * ------------------------------------------------------------------ *
 * Used by the goals screen and by a person's page, because a leader
 * asking "how is the practice doing" and "how is this person doing"
 * wants the same seven numbers and would not forgive them differing.
 *
 * opt.ccs     the cost centres the figures are drawn from
 * opt.period  'month' | 'quarter' | 'year'
 * opt.basis   'w' weighted, 'f' at full value
 * opt.goals   false where no goal exists to compare against
 * opt.why     a sentence explaining an absent goal
 */
function attainBlock(list, opt) {
  opt = opt || {};
  var ccs = opt.ccs, basis = opt.basis === 'f' ? 'f' : 'w';
  var pds = C.periodsOf(opt.period || 'month');
  var att = C.attainment(list, ccs);

  var rows = pds.map(function (pd) {
    var v = C.overPeriod(att, pd);
    var pipe = basis === 'w' ? v.pipelineW : v.pipeline;
    var goal = opt.goals === false ? 0 : C.goalOverPeriod(ccs, pd);
    return {l:pd.l, closed:pd.closed, actual:v.actual, backlog:v.backlog,
            pipeline:pipe, pipelineFull:v.pipeline, pipelineW:v.pipelineW,
            goal:goal, total:v.actual + v.backlog + pipe};
  });

  var h = U.attainChart(rows, {alt:'Invoiced, signed and unsold revenue against goal, by ' +
    (opt.period || 'month')});
  h += U.bandLegend(basis, opt.goals !== false);

  /* the numbers, because a bar is for the shape and a table is for the
     figure somebody has to repeat in a meeting */
  var cols = [{h:opt.period === 'year' ? 'Year' : opt.period === 'quarter' ? 'Quarter' : 'Month',
               nm:1}];
  rows.forEach(function (r) { cols.push({h:r.l, n:1}); });
  cols.push({h:'Total', n:1});

  var sum = function (k) { return rows.reduce(function (a, r) { return a + r[k]; }, 0); };
  var line = function (label, k, cls) {
    return '<tr class="' + (cls || '') + '"><td class="lbl">' + label + '</td>' +
      rows.map(function (r) {
        return '<td class="' + (r.closed === 'all' ? 'clsd' : '') + (r[k] ? '' : ' zero') + '">' +
          (Math.round(r[k]) || '&middot;') + '</td>';
      }).join('') + '<td>' + Math.round(sum(k)) + '</td></tr>';
  };

  var head = '<tr><th class="lbl">' + esc(cols[0].h) + '</th>' +
    rows.map(function (r) {
      return '<th class="' + (r.closed === 'all' ? 'clsd' : '') + '">' + esc(r.l) +
        (r.closed === 'part' ? '<span class="pt">part</span>' : '') + '</th>';
    }).join('') + '<th>Total</th></tr>';

  var body = line('Invoiced', 'actual') +
             line('Signed, not yet delivered', 'backlog') +
             line(basis === 'w' ? 'Not won yet, weighted' : 'Not won yet, at full value', 'pipeline') +
             line('<b>Total</b>', 'total', 'tot');

  if (opt.goals !== false) {
    body += line('Goal', 'goal', 'goal');
    body += '<tr class="goal"><td class="lbl">Against goal</td>' +
      rows.map(function (r) {
        var pc = r.goal ? Math.round(100 * r.total / r.goal) : null;
        return '<td class="' + (r.closed === 'all' ? 'clsd' : '') +
          (pc !== null && pc < 85 ? ' short' : '') + '">' +
          (pc === null ? '&mdash;' : pc + '%') + '</td>';
      }).join('') + '<td>' +
      (sum('goal') ? Math.round(100 * sum('total') / sum('goal')) + '%' : '&mdash;') + '</td></tr>';
    body += '<tr><td class="lbl">Gap to goal</td>' +
      rows.map(function (r) {
        var d = Math.round(r.total - r.goal);
        return '<td class="' + (r.closed === 'all' ? 'clsd' : '') + (d < 0 ? ' short' : '') + '">' +
          (r.goal ? (d >= 0 ? '+' : '') + d : '&mdash;') + '</td>';
      }).join('') + '<td>' + (function () {
        var d = Math.round(sum('total') - sum('goal'));
        return sum('goal') ? (d >= 0 ? '+' : '') + d : '&mdash;';
      })() + '</td></tr>';
  }

  h += '<div class="card pad0" style="margin-top:14px"><div class="scrollx">' +
    '<table class="fc at"><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div></div>';

  h += '<p class="pgsub" style="margin-top:10px">All figures are $K. ' +
    (basis === 'w'
      ? 'Weighted: work that is not won is counted at its status probability — ' +
        C.STATUS.filter(function (x) { return x.open; }).map(function (x) {
          return esc(x.l.toLowerCase()) + ' ' + Math.round(x.prob * 100) + '%';
        }).join(', ') + '. '
      : 'At full value: work that is not won is counted in full, as though every open ' +
        'matter lands. Useful for the ceiling, misleading as a forecast. ') +
    'A closed month is the invoice and cannot move. December 2026 is in the forecast grid ' +
    'and not here: it is 2026 revenue, and the goals in this system are 2027’s.' +
    (opt.why ? ' ' + opt.why : '') + '</p>';
  return h;
}

/* ------------------------------------------------------------------ *
 * Pursuit                                                             *
 * ------------------------------------------------------------------ */
function screenPursuit(id) {
  var p = C.pursuit(id);
  if (!p) return notFound('matter', id);
  var s = C.statusOf(p.status), ser = C.pursuitSeries(p);
  var a = C.account(p.acc);
  var acts = C.activityForPursuit(id);
  var canEdit = root.APP.canEdit(p);

  var h = '';
  h += '<h1 class="pg">' + esc(p.nm) + '</h1>';
  h += '<p class="pgsub">' + esc(p.id) + ' &middot; ' + accLink(p.acc) + ' &middot; home room ' +
    A('practice/' + p.cc, C.ccLabel(p.cc)) + ' &middot; opened ' + esc(p.since) + '</p>';

  h += '<div class="grid g4">' +
    U.tile('Status', U.statusPill(p.status) +
      (canEdit ? ' <button class="btn sm" data-act="status" data-id="' + esc(id) +
        '" style="margin-left:6px">Change</button>' : ''),
      esc(s.note), 'sm') +
    U.tile('Value', money(p.value),
      s.open ? money(Math.round(ser.remaining * s.prob)) + ' weighted at ' +
        Math.round(s.prob * 100) + '%' :
        money(ser.billed) + ' billed, ' + money(ser.remaining) + ' to come') +
    U.tile(s.open ? 'Expected to run' : 'Running',
      esc(dateSpan(p)), U.plural(p.months, 'month') +
      (ser.after ? ' &middot; <b>' + money(ser.after) + ' falls past December</b>' : '')) +
    U.tile('Liaison', stfLink(p.liaison),
      'Accountable for the forecast. ' + U.plural(p.team.length, 'person') + ' on the matter.') +
    '</div>';

  h += '<div class="card" style="margin-top:14px"><h2 class="s">What we are selling</h2>' +
    '<p style="color:var(--ink2);font-size:13.5px;margin:9px 0 0">' + esc(p.svc) + '</p></div>';

  /* next step */
  h += '<div class="card" style="margin-top:14px;border-color:' +
    (Date.parse(p.next.d) < Date.parse(C.TODAY) ? 'var(--flag)' : 'var(--line2)') + '">' +
    '<div style="display:flex;gap:12px;align-items:flex-start;flex-wrap:wrap">' +
    '<div style="flex:1;min-width:260px">' +
    '<div style="font:500 10.5px/1 var(--mono);color:var(--dim2);text-transform:uppercase;letter-spacing:.09em">Next step</div>' +
    '<p style="font-size:14.5px;margin:9px 0 0">' + esc(p.next.w) + '</p>' +
    '<div style="color:var(--dim);font-size:12px;margin-top:8px">Due ' + esc(U.day(p.next.d)) +
    ' &middot; ' + stfLink(p.next.who) + ' &middot; ' + U.srcChip(p.next.s === 'ai' ? 'me' : p.next.s) +
    (p.next.s === 'ai' ? ' <span class="pill warn">drafted, not yet edited</span>' : '') +
    '</div></div>' +
    (Date.parse(p.next.d) < Date.parse(C.TODAY) ?
      '<span class="pill warn">overdue</span>' : '') +
    '</div></div>';

  /* the forecast grid */
  var myCCs = root.APP.editableCCs(p);
  h += U.sectionHead('Forecast by cost centre and month',
    U.plural(p.split.length, 'cost centre'),
    myCCs.length ? '<span style="color:var(--dim);font-size:12.5px">Click an open month to ' +
      'change it</span>' : '<span class="pill dim">Read only for you</span>');
  h += forecastGrid([p], {
    editable: function (pid, cc) { return root.APP.canEditLine(p, cc); },
    pursuit: p.id
  });
  h += editNote(p);

  /* parties */
  h += U.sectionHead('Who is involved', U.plural(p.parties.length + (p.referral ? 1 : 0), 'party'));
  var prows = p.parties.map(function (x) {
    var o = C.account(x.acc);
    return {go:'account/' + x.acc, cells:[esc(x.role), esc(o.nm),
      esc(C.ACC_KIND[o.kind].l), esc(C.ACC_KIND[o.kind].note)]};
  });
  if (p.referral) {
    var rc = C.contact(p.referral.contact);
    prows.push({go:'contact/' + p.referral.contact, cells:['Referred by', esc(rc.nm) +
      ' <span class="sub">' + esc(C.account(rc.acc).nm) + '</span>', 'Referral credit',
      'Credited ' + p.referral.pct + ' percent. The credit follows the person, not their firm.']});
  }
  h += U.table([{h:'Role'}, {h:'Organisation', nm:1}, {h:'Kind'}, {h:'What that means'}], prows, {});

  /* client contacts */
  h += U.sectionHead('Their side', U.plural(p.contacts.length, 'contact'),
    canEdit ? '<button class="btn sm" data-act="addcontact" data-id="' + esc(id) +
      '">Add a contact</button>' : '');
  h += contactTable(p.contacts.map(function (x) { return C.contact(x); }).filter(Boolean));

  /* our side */
  h += U.sectionHead('Our side', U.plural(p.team.length, 'person'),
    canEdit ? '<button class="btn sm" data-act="addteam" data-id="' + esc(id) +
      '">Add somebody</button>' : '');
  var RL = {liaison:['Liaison', 'ok'], pursuit:['Pursuit team', ''], delivery:['Delivery', 'dim']};
  h += U.table([{h:'Name', nm:1}, {h:'Part'}, {h:'Charged to'}, {h:'Grade'},
                {h:'Card rate', n:1}, {h:'Access'}],
    p.team.map(function (t) {
      var st = C.staff(t.id), r = RL[t.r];
      return {go:'person/' + t.id, cells:[
        esc(st.nm) + (st.left ? ' <span class="pill warn">left</span>' : ''),
        '<span class="pill ' + r[1] + '">' + r[0] + '</span>',
        '<span class="src">' + esc(t.cc) + '</span>',
        esc(st.gr), '$' + C.CARD[st.gr],
        st.tier === 'full' ? 'Full user' : '<span style="color:var(--dim)">Record only</span>']};
    }), {});

  if (p.campaign) {
    var m = C.campaign(p.campaign);
    h += U.sectionHead('Where it came from');
    h += '<div class="card"><div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap">' +
      '<div style="flex:1;min-width:240px"><div style="font-weight:600">' +
      A('campaign/' + m.id, m.nm) + '</div>' +
      '<div style="color:var(--dim);font-size:12.5px;margin-top:4px">' + esc(m.kind) + ' &middot; ' +
      esc(U.day(m.d)) + ' &middot; charged to ' + esc(C.ccLabel(m.cc)) + ' &middot; ' +
      moneyK(m.cost) + '</div></div>' + U.srcChip('hs') + '</div></div>';
  }

  h += U.sectionHead('Activity', U.plural(acts.length, 'item'),
    '<button class="btn sm" data-act="log" data-acc="' + esc(p.acc) + '" data-pursuit="' +
    esc(id) + '">Log something</button>');
  h += U.feed(acts, {hidePursuit:true, limit:30});
  return h;
}

function dateSpan(p) {
  var a = p.start, b = p.start + p.months - 1;
  function lab(i) {
    if (i < 0) return 'before Dec 26';
    if (i >= C.MONTHS.length) return 'after Dec 27';
    return C.MONTHS[i].l;
  }
  return lab(a) + ' to ' + lab(b);
}

/* ------------------------------------------------------------------ *
 * The forecast grid                                                   *
 * ------------------------------------------------------------------ *
 * Rows are cost-centre lines; columns are months. The three closed
 * columns are shaded and refuse a write, because that figure is the
 * invoiced actual and it is changed in Workday. */
function forecastGrid(list, opt) {
  opt = opt || {};
  /* Two shapes of row.

     Flat (the default): one row per cost centre charged, which is the
     unit a forecast is actually owned in.

     Rolled up (opt.rollUp): one row per matter carrying the whole
     thing, with its cost centres as children you can open. This is
     how you see what the firm earns on a matter rather than what your
     own practice does -- and on the eight matters here that span both
     business groups, those are very different numbers. */
  var rows = [], i;
  var ours = opt.mine || function () { return true; };
  if (opt.rollUp) {
    list.forEach(function (p) {
      var m = C.matterMonths(p, ours);
      var kids = m.lines.map(function (L) {
        return {pid:p.id, nm:null, cc:L.cc, est:L.est, vals:L.vals,
                before:L.before, after:L.after, status:p.status,
                kid:true, mine:L.mine, group:L.group};
      });
      rows.push({pid:p.id, nm:p.nm, cc:null, est:m.est,
                 vals:m.total.map(function (v) { return {v:v, typed:false}; }),
                 before:m.before, after:m.after, status:p.status,
                 parent:true, kids:kids, crossGroup:m.crossGroup,
                 groups:m.groups, nMine:m.mine, nLines:m.lines.length});
    });
  } else {
    list.forEach(function (p) {
      C.pursuitSeries(p).lines.forEach(function (L) {
        rows.push({pid:p.id, nm:list.length > 1 ? p.nm : null, cc:L.cc, est:L.est,
                   vals:C.resolveLine(p, L), before:L.before, after:L.after,
                   status:p.status});
      });
    });
  }
  if (!rows.length) return '<div class="card"><div class="empty">Nothing to forecast.</div></div>';

  /* does this grid actually contain a matter broken across practices?
     and does any of it belong to another business group? */
  var byPid = {}, split = false, crossGroup = false, outside = false;
  rows.forEach(function (r) {
    if (r.parent) {
      if (r.nLines > 1) split = true;
      if (r.crossGroup) crossGroup = true;
      if (r.nMine < r.nLines) outside = true;
      return;
    }
    if (byPid[r.pid]) split = true;
    byPid[r.pid] = 1;
  });

  /* brk marks the last closed column, so the boundary between what was
     invoiced and what is still a forecast is a line on the page and not
     a shade of grey somebody has to notice. */
  var col = function (j, extra) {
    var c = [];
    if (C.isActual(j)) c.push('clsd');
    if (j === C.ACT_N - 1) c.push('brk');
    if (extra) c.push(extra);
    return c.join(' ');
  };
  /* One row per cost centre charged, not per matter: a matter split
     across two practices has two rows, each carrying that practice's
     share. Saying so beats leaving the reader to infer it from a
     repeated matter name. */
  var head = '<tr><th class="lbl">' + (list.length > 1 ? 'Matter and cost centre' : 'Cost centre') +
    '</th>' + C.MONTHS.map(function (m, j) {
      return '<th class="' + col(j) + '">' + esc(m.l) + '</th>';
    }).join('') + '<th>Total</th><th>Estimate</th></tr>';

  /* mine() answers per line, not per grid: on a matter split across two
     practices somebody may own one row of it and not the next. */
  var mine = typeof opt.editable === 'function' ? opt.editable
           : function () { return !!opt.editable; };
  var anyMine = false;

  var openRows = opt.open || {};

  function rowHtml(r) {
    var tot = r.vals.reduce(function (a, b) { return a + b.v; }, 0);
    /* A parent row is a sum across cost centres, several of which may
       not be yours. There is no single figure to type there, so it is
       never editable -- you open it and change your own line. */
    var own = !r.parent && mine(r.pid, r.cc);
    if (own) anyMine = true;
    var cells = r.vals.map(function (c, j) {
      var closed = C.isActual(j);
      var cls = ['cell', col(j), c.typed ? 'typd' : '', c.v ? '' : 'zero']
        .filter(Boolean).join(' ');
      var editable = own && !closed;
      return '<td class="' + cls + '"' +
        (editable ? ' data-edit="' + r.pid + '|' + r.cc + '|' + j + '"' +
                    ' data-v="' + c.v + '" tabindex="0"' : '') +
        ' title="' + esc(C.MONTHS[j].l + ' \u00b7 ' + (closed ? 'actual, from Workday' :
          c.typed ? 'typed by hand' : 'from the estimate and the dates') +
          (closed ? '' : own ? ' \u00b7 yours to change. Drag the corner to carry it across.'
                             : ' \u00b7 not yours to change')) + '">' +
        (c.v ? c.v : '&middot;') +
        /* The fill handle. Same gesture as a spreadsheet, because that
           is what everybody already knows: grab the corner and pull it
           along the row. Double-click it to run to December. */
        (editable ? '<span class="fh" data-fill="' + r.pid + '|' + r.cc + '|' + j + '"' +
                    ' title="Drag across to carry this figure along the row. ' +
                    'Double-click to fill to December."></span>' : '') +
        '</td>';
    }).join('');
    var opened = r.parent && openRows[r.pid];
    var label;
    if (r.parent) {
      label = '<button class="exp' + (opened ? ' on' : '') + '" data-act="fcexp" data-v="' +
          esc(r.pid) + '" aria-expanded="' + (opened ? 'true' : 'false') +
          '" title="' + (opened ? 'Close' : 'Open') + ' the cost centres on this matter">' +
          (opened ? '\u2212' : '+') + '</button>' +
        '<a href="#/pursuit/' + r.pid + '">' + esc(r.nm) + '</a>' +
        '<div class="sub" style="color:var(--dim2);font-size:11px">' +
          U.plural(r.nLines, 'cost centre') +
          (r.nMine < r.nLines ? ', ' + (r.nLines - r.nMine) + ' outside your scope' : '') +
          /* Name the other group, not both: the reader knows which one
             they are in, and "Advisory and Disputes and Investigations"
             is an unreadable way to say "shared with Advisory". */
          (r.crossGroup
            ? ' <span class="pill warn" title="Part of what this matter earns goes to ' +
              'another business group, and is included in the figures on this row">' +
              'Shared with ' +
              esc(r.groups.filter(function (g) { return g !== opt.myGroup; })
                   .map(function (g) { return C.groupOf(g).nm; }).join(' and ')) +
              '</span>'
            : '') +
        '</div>';
    } else {
      label = (r.nm ? '<a href="#/pursuit/' + r.pid + '">' + esc(r.nm) + '</a><br>' : '') +
        '<span class="src">' + esc(r.cc) + '</span> ' + esc(C.practiceOf(r.cc).nm) +
        (r.kid && !r.mine
          ? ' <span class="pill dim" title="Charged to a cost centre outside your scope">' +
            esc(C.groupOf(r.group).nm) + '</span>'
          : '');
    }
    return '<tr class="' +
      [own ? 'owned' : '', r.parent ? 'par' : '', opened ? 'opn' : '',
       r.kid ? 'kid' : '', r.kid && !r.mine ? 'notmine' : ''].filter(Boolean).join(' ') +
      '"><td class="lbl">' + label +
      (r.before ? '<div class="sub" style="color:var(--dim2);font-size:11px">' +
        moneyK(r.before) + ' before this window</div>' : '') +
      (r.after ? '<div class="sub" style="color:var(--dim2);font-size:11px">' +
        moneyK(r.after) + ' after December</div>' : '') +
      '</td>' + cells + '<td>' + tot + '</td><td style="color:var(--dim)">' + r.est + '</td></tr>';
  }

  var body = rows.map(function (r) {
    var h = rowHtml(r);
    if (r.parent && openRows[r.pid]) h += r.kids.map(rowHtml).join('');
    return h;
  }).join('');

  var totals = [];
  for (i = 0; i < C.MONTHS.length; i++) {
    totals.push(rows.reduce(function (a, r) { return a + r.vals[i].v; }, 0));
  }
  var grand = totals.reduce(function (a, b) { return a + b; }, 0);
  var totRow = '<tr class="tot' + (opt.goalCC ? '' : ' btm') + '"><td class="lbl">Total</td>' +
    totals.map(function (v, j) {
      return '<td class="' + col(j, v ? '' : 'zero') + '">' + (v || '&middot;') + '</td>';
    }).join('') + '<td>' + grand + '</td><td>' +
    rows.reduce(function (a, r) { return a + r.est; }, 0) + '</td></tr>';

  /* goal row, where the grid is about one cost centre */
  var goalRow = '';
  if (opt.goalCC) {
    var gs = C.goalSeries(opt.goalCC);
    goalRow = '<tr class="goal btm"><td class="lbl">Goal, ' + esc(opt.goalCC) + '</td>' +
      gs.map(function (v, j) {
        return '<td class="' + col(j) + '">' + (v === null ? '&mdash;' : v) + '</td>';
      }).join('') + '<td>' + C.goalFor(opt.goalCC).year + '</td><td>&mdash;</td></tr>';
  }

  return '<div class="card pad0"><div class="scrollx fcpane"><table class="fc"><thead>' + head +
    '</thead><tbody>' + body + totRow + goalRow + '</tbody></table></div></div>' +
    '<div class="slgd" style="margin-top:10px">' +
    '<span><i style="background:#0a0d11;box-shadow:inset 0 0 0 1px var(--line2)"></i>Left of the ' +
    'line: closed, the invoiced actual, changed in Workday</span>' +
    (anyMine ? '<span><i style="background:var(--accent)"></i>A row you can change &mdash; ' +
      'click any open month, or drag its corner along the row</span>' : '') +
    '<span><i style="background:var(--accent)"></i>Typed by hand</span>' +
    '<span style="color:var(--dim2)">Everything else is spread from the estimate and the dates</span>' +
    /* Only where it is actually on screen: on a grid with no split
       matter in it, explaining splits is noise. */
    (split && !opt.rollUp
      ? '<span style="color:var(--dim2)">A matter charged to two practices has a row each, ' +
        'carrying that practice\u2019s share of it</span>'
      : '') +
    (opt.rollUp && split
      ? '<span style="color:var(--dim2)">Each row is a whole matter. Open it with + to see ' +
        'what each cost centre contributes</span>'
      : '') +
    (outside
      ? '<span><i style="background:var(--line2)"></i>A cost centre outside your scope &mdash; ' +
        'shown because you asked for the whole matter, and not yours to change</span>'
      : '') +
    (crossGroup
      ? '<span style="color:var(--dim2)">Some of these matters are shared between business ' +
        'groups, so part of the total is earned by the other one</span>'
      : '') +
    '</div>';
}

/* ------------------------------------------------------------------ *
 * Campaign                                                            *
 * ------------------------------------------------------------------ */
function screenCampaign(id) {
  var m = C.campaign(id);
  if (!m) return notFound('campaign', id);
  var credited = C.pursuitsFor({campaign:id});
  var bk = C.book(credited);
  var won = credited.filter(function (p) { return p.status === 'won'; });
  var wonVal = won.reduce(function (a, p) { return a + p.value; }, 0);

  var h = '';
  h += '<h1 class="pg">' + esc(m.nm) + '</h1>';
  h += '<p class="pgsub">' + esc(m.kind) + ' &middot; ' + esc(U.day(m.d)) + ' &middot; charged to ' +
    A('practice/' + m.cc, C.ccLabel(m.cc)) + ' &middot; run by ' + stfLink(m.owner) + '</p>';

  h += '<div class="grid g4">' +
    U.tile('Cost', moneyK(m.cost), esc(m.reach.inv ? m.reach.inv + ' invited, ' + m.reach.came +
      ' came' : m.reach.reg + ' registered, ' + m.reach.came + ' came')) +
    U.tile('Matters credited', String(credited.length),
      credited.length ? money(bk.total.value) + ' of work carries this campaign' :
        'Nothing has come of it yet.') +
    U.tile('Won from it', won.length ? money(wonVal) : 'none',
      won.length ? U.plural(won.length, 'matter') + ' signed' :
        'No signed work traces back to this.') +
    U.tile('Contacts in the room', String(m.att.length),
      'Attendance comes from HubSpot. ' + U.srcChip('hs')) +
    '</div>';

  h += '<div class="card" style="margin-top:14px"><p style="color:var(--ink2);font-size:13.5px;margin:0">' +
    esc(m.note) + '</p>' +
    '<p style="color:var(--dim);font-size:12.5px;margin:10px 0 0">' + esc(m.reach.conv) +
    ' conversations were logged. A campaign is credited for a matter only where somebody ' +
    'put it on the matter, never because a contact happened to be in the audience.</p></div>';

  if (credited.length) {
    h += U.sectionHead('Matters credited to it', U.plural(credited.length, 'matter'));
    h += '<div class="card" style="margin-bottom:14px">' + U.statusBar(bk, 'value') + '</div>';
    h += pursuitTable(credited, {});
  }

  h += U.sectionHead('Who came', U.plural(m.att.length, 'person'));
  h += U.table([{h:'Name', nm:1}, {h:'Title'}, {h:'Organisation'}, {h:'What they did'},
                {h:'Buying role'}, {h:'Strength', n:1}, {h:'Owner'}],
    m.att.map(function (x) {
      var c = C.contact(x.id);
      return {go:'contact/' + x.id, cells:[esc(c.nm), esc(c.title), accLink(c.acc),
        esc(x.r), U.tagPill(c.tag), U.meter(C.strength(c).v), stfLink(c.owner)]};
    }), {});
  return h;
}

/* ------------------------------------------------------------------ *
 * The map, full page                                                  *
 * ------------------------------------------------------------------ */
function screenMap(q) {
  var accId = q.acc || '';
  var tags = root.APP.state.mapTags;
  var only = root.APP.filterOn() ? root.APP.filterSet() : null;
  var g = C.graph({acc:accId || null, tags:tags, only:only});
  var counts = {};
  C.TAGS.concat([C.TAG_NONE]).forEach(function (t) { counts[t.k] = 0; });
  C.CONTACTS.forEach(function (c) {
    if (only && !only.contacts[c.id]) return;
    if (accId) {
      var near = c.acc === accId || C.ACC_TIES.some(function (t) {
        return (t.a === accId && t.b === c.acc) || (t.b === accId && t.a === c.acc);
      });
      if (!near) return;
    }
    counts[c.tag] = (counts[c.tag] || 0) + 1;
  });

  var h = '';
  h += '<h1 class="pg">Relationships</h1>';
  h += '<p class="pgsub">Accounts, the people in them, and which of ours holds each ' +
    'relationship. Filter by buying role to see who is missing.</p>';

  h += '<div class="card" style="margin-bottom:14px">' +
    '<div class="fld" style="margin:0;max-width:420px"><label for="mapacc">Centre on an account</label>' +
    '<select id="mapacc" data-act="mapacc"><option value="">The whole web</option>' +
    C.ACCOUNTS.slice().sort(function (a, b) { return a.nm < b.nm ? -1 : 1; }).map(function (a) {
      return '<option value="' + esc(a.id) + '"' + (a.id === accId ? ' selected' : '') + '>' +
        esc(a.nm) + '</option>';
    }).join('') + '</select></div></div>';

  h += '<div class="gwrap"><div class="gfil">' + U.tagLegend(tags) +
    '<button class="chip" data-tag="*" style="margin-left:auto">' +
    (tags ? 'Show every role' : 'All roles shown') + '</button></div>' +
    U.relMap(g, {height:840, focus:accId || null}) + '</div>';

  h += '<div class="slgd" style="margin-top:12px">' +
    '<span><i style="background:#2c333d;box-shadow:inset 0 0 0 1.5px #4a5563;border-radius:2px"></i>Account</span>' +
    '<span><i style="background:#1d4a48;box-shadow:inset 0 0 0 1.5px var(--accent);border-radius:50%"></i>One of ours</span>' +
    '<span><i style="background:var(--accent);height:2px;border-radius:0"></i>Holds the relationship &mdash; thicker is stronger</span>' +
    '<span><i style="background:#4a5563;height:2px;border-radius:0"></i>Party to the same matter</span>' +
    '</div>';

  h += U.sectionHead('Coverage by buying role', U.plural(C.CONTACTS.length, 'contact'));
  h += U.table([{h:'Buying role', nm:1}, {h:'What it means'}, {h:'Contacts', n:1},
                {h:'Accounts covered', n:1}],
    C.TAGS.concat([C.TAG_NONE]).map(function (t) {
      var list = C.CONTACTS.filter(function (c) { return c.tag === t.k; });
      var accs = {};
      list.forEach(function (c) { accs[c.acc] = 1; });
      return {cells:[U.tagPill(t.k), esc(t.note), String(list.length),
        String(Object.keys(accs).length)]};
    }), {});

  var gaps = C.ACCOUNTS.filter(function (a) {
    var cs = C.contactsFor(a.id);
    return cs.length > 0 && !cs.some(function (c) { return c.tag === 'decision'; });
  });
  if (gaps.length) {
    h += U.sectionHead('Accounts with nobody tagged as the decision maker',
      U.plural(gaps.length, 'account'));
    h += U.table([{h:'Account', nm:1}, {h:'Kind'}, {h:'Contacts', n:1}, {h:'Open pipeline', n:1}],
      gaps.map(function (a) {
        var bk = C.book(C.pursuitsFor({acc:a.id, open:true}));
        return {go:'account/' + a.id, cells:[esc(a.nm), esc(C.ACC_KIND[a.kind].l),
          String(C.contactsFor(a.id).length), money(bk.total.pipeline)]};
      }), {});
  }
  return h;
}

/* ------------------------------------------------------------------ *
 * Creating things by hand                                             *
 * ------------------------------------------------------------------ */
function staffOptions(sel) {
  return root.APP.scopeStaff().map(function (i) { return C.staff(i); })
    .filter(function (s) { return s && s.tier === 'full'; })
    .sort(function (a, b) { return a.nm < b.nm ? -1 : 1; })
    .map(function (s) {
      return '<option value="' + esc(s.id) + '"' + (s.id === sel ? ' selected' : '') + '>' +
        esc(s.nm + ' \u00b7 ' + s.title) + '</option>';
    }).join('');
}
function accOptions(sel) {
  return C.ACCOUNTS.slice().sort(function (a, b) { return a.nm < b.nm ? -1 : 1; })
    .map(function (a) {
      return '<option value="' + esc(a.id) + '"' + (a.id === sel ? ' selected' : '') + '>' +
        esc(a.nm) + ' (' + esc(C.ACC_KIND[a.kind].l) + ')</option>';
    }).join('');
}

function screenNewAccount(q) {
  var h = '<h1 class="pg">New account</h1>' +
    '<p class="pgsub">An organisation. It appears on the relationship map as soon as it is saved.</p>' +
    '<form class="frm card" data-form="account">' +
    '<div class="fld"><label for="f-nm">Organisation name</label>' +
      '<input id="f-nm" name="nm" required autocomplete="off"></div>' +
    '<div class="frow">' +
      '<div class="fld"><label for="f-kind">What it is to us</label><select id="f-kind" name="kind">' +
        Object.keys(C.ACC_KIND).map(function (k) {
          return '<option value="' + k + '"' + (k === 'prospect' ? ' selected' : '') + '>' +
            esc(C.ACC_KIND[k].l) + '</option>';
        }).join('') + '</select>' +
        '<div class="h" style="margin:6px 0 0">A retaining counsel is billed; the value still rolls ' +
        'up to the end client.</div></div>' +
      '<div class="fld"><label for="f-owner">Account owner</label>' +
        '<select id="f-owner" name="owner">' + staffOptions(root.APP.sess().id) + '</select></div>' +
    '</div>' +
    '<div class="frow">' +
      '<div class="fld"><label for="f-ind">Industry</label><input id="f-ind" name="ind" autocomplete="off"></div>' +
      '<div class="fld"><label for="f-hq">Head office</label><input id="f-hq" name="hq" autocomplete="off"></div>' +
    '</div>' +
    '<div class="frow">' +
      '<div class="fld"><label for="f-tie">Connected to</label><select id="f-tie" name="tieTo">' +
        '<option value="">Nothing yet</option>' + accOptions('') + '</select>' +
        '<div class="h" style="margin:6px 0 0">Draws a line between the two on the map.</div></div>' +
      '<div class="fld"><label for="f-tiel">How they are connected</label>' +
        '<input id="f-tiel" name="tieLabel" placeholder="Counsel to them, funds the defence, introduced them" autocomplete="off"></div>' +
    '</div>' +
    '<div class="fld"><label for="f-note">Anything worth knowing</label>' +
      '<textarea id="f-note" name="note"></textarea></div>' +
    '<div style="display:flex;gap:10px;margin-top:4px">' +
      '<button class="btn pri" type="submit">Save account</button>' +
      '<button class="btn" type="button" data-act="back">Cancel</button></div>' +
    '</form>';
  return h;
}

function screenNewContact(q) {
  return '<h1 class="pg">New contact</h1>' +
    '<p class="pgsub">A person at an account. Give them a buying role and they are coloured ' +
    'and shaped on the map straight away.</p>' +
    '<form class="frm card" data-form="contact">' +
    '<div class="frow">' +
      '<div class="fld"><label for="f-nm">Name</label><input id="f-nm" name="nm" required autocomplete="off"></div>' +
      '<div class="fld"><label for="f-title">Title</label><input id="f-title" name="title" autocomplete="off"></div>' +
    '</div>' +
    '<div class="frow">' +
      '<div class="fld"><label for="f-acc">Account</label><select id="f-acc" name="acc" required>' +
        accOptions(q.acc || '') + '</select></div>' +
      '<div class="fld"><label for="f-owner">Relationship owner</label>' +
        '<select id="f-owner" name="owner">' + staffOptions(root.APP.sess().id) + '</select>' +
        '<div class="h" style="margin:6px 0 0">The one person asked to confirm this relationship.</div></div>' +
    '</div>' +
    '<div class="fld"><label for="f-tag">Buying role</label><select id="f-tag" name="tag">' +
      '<option value="none">Not yet mapped</option>' +
      C.TAGS.map(function (t) {
        return '<option value="' + t.k + '">' + esc(t.l) + ' \u00b7 ' + esc(t.note) + '</option>';
      }).join('') + '</select>' +
      '<div class="h" style="margin:6px 0 0">The one field no system can supply. Leave it unset and ' +
      'they show as an outline on the map, which is how a coverage gap becomes visible.</div></div>' +
    '<div class="fld"><label for="f-note">Anything worth knowing</label>' +
      '<textarea id="f-note" name="note"></textarea></div>' +
    '<div style="display:flex;gap:10px;margin-top:4px">' +
      '<button class="btn pri" type="submit">Save contact</button>' +
      '<button class="btn" type="button" data-act="back">Cancel</button></div>' +
    '</form>';
}

function screenNewPursuit(q) {
  var ccs = root.APP.scopeCCs();
  return '<h1 class="pg">New matter</h1>' +
    '<p class="pgsub">A pursuit. The monthly figures come from the value, the start and the ' +
    'length; any month can be typed over afterwards.</p>' +
    '<form class="frm card" data-form="pursuit">' +
    '<div class="fld"><label for="f-nm">What it is</label>' +
      '<input id="f-nm" name="nm" required placeholder="Account name, what the matter is" autocomplete="off"></div>' +
    '<div class="frow">' +
      '<div class="fld"><label for="f-acc">Account</label><select id="f-acc" name="acc" required>' +
        accOptions(q.acc || '') + '</select>' +
        '<div class="h" style="margin:6px 0 0">Not there? ' +
        '<a href="#/new/account">Create the account first</a>.</div></div>' +
      '<div class="fld"><label for="f-cc">Home cost centre</label><select id="f-cc" name="cc">' +
        ccs.map(function (cc) {
          return '<option value="' + cc + '">' + esc(C.ccLabel(cc)) + '</option>';
        }).join('') + '</select></div>' +
    '</div>' +
    '<div class="frow">' +
      '<div class="fld"><label for="f-liaison">Liaison</label><select id="f-liaison" name="liaison">' +
        staffOptions(root.APP.sess().id) + '</select>' +
        '<div class="h" style="margin:6px 0 0">Accountable for the forecast on it.</div></div>' +
      '<div class="fld"><label for="f-status">Status</label><select id="f-status" name="status">' +
        C.STATUS.filter(function (s) { return s.open; }).map(function (s) {
          return '<option value="' + s.k + '"' + (s.k === 'qualifying' ? ' selected' : '') + '>' +
            esc(s.l) + ' \u00b7 ' + esc(s.note) + '</option>';
        }).join('') + '</select></div>' +
    '</div>' +
    '<div class="frow">' +
      '<div class="fld"><label for="f-value">Value, $ thousands</label>' +
        '<input id="f-value" name="value" type="number" min="1" step="5" value="150" required></div>' +
      '<div class="fld"><label for="f-months">How many months</label>' +
        '<input id="f-months" name="months" type="number" min="1" max="24" value="6" required></div>' +
    '</div>' +
    '<div class="frow">' +
      '<div class="fld"><label for="f-start">Expected start</label><select id="f-start" name="start">' +
        C.MONTHS.map(function (m, i) {
          if (C.isActual(i)) return '';
          return '<option value="' + i + '"' + (i === C.ACT_N + 2 ? ' selected' : '') + '>' +
            esc(m.l) + '</option>';
        }).join('') + '<option value="' + C.MONTHS.length + '">After December 2027</option>' +
        '</select></div>' +
      '<div class="fld"><label for="f-campaign">Came from</label>' +
        '<select id="f-campaign" name="campaign"><option value="">Nothing in particular</option>' +
        C.CAMPAIGNS.map(function (m) {
          return '<option value="' + esc(m.id) + '">' + esc(m.nm) + '</option>';
        }).join('') + '</select></div>' +
    '</div>' +
    '<div class="fld"><label for="f-svc">What we would be selling</label>' +
      '<textarea id="f-svc" name="svc"></textarea></div>' +
    '<div class="fld"><label for="f-next">Next step</label>' +
      '<input id="f-next" name="next" placeholder="What happens next, and by when" autocomplete="off"></div>' +
    '<div style="display:flex;gap:10px;margin-top:4px">' +
      '<button class="btn pri" type="submit">Save matter</button>' +
      '<button class="btn" type="button" data-act="back">Cancel</button></div>' +
    '</form>';
}

function notFound(what, id) {
  return '<h1 class="pg">Not found</h1>' +
    '<p class="pgsub">There is no ' + esc(what) + ' with the reference ' +
    '<code>' + esc(id) + '</code>, or it is outside what you are allowed to see.</p>' +
    '<button class="btn" data-act="back">Go back</button>';
}

root.REC = {
  screenAccount:screenAccount, screenContact:screenContact, screenPerson:screenPerson,
  screenPursuit:screenPursuit, screenCampaign:screenCampaign, screenMap:screenMap,
  screenNewAccount:screenNewAccount, screenNewContact:screenNewContact,
  screenNewPursuit:screenNewPursuit,
  pursuitTable:pursuitTable, contactTable:contactTable, staffTable:staffTable, staffCaption:staffCaption, editNote:editNote, attainBlock:attainBlock,
  forecastGrid:forecastGrid, bookPanel:bookPanel, notFound:notFound,
  accLink:accLink, conLink:conLink, stfLink:stfLink, purLink:purLink, A:A,
  accOptions:accOptions, staffOptions:staffOptions, dateSpan:dateSpan
};
})(typeof window !== 'undefined' ? window : globalThis);
