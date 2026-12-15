/* Session, access, navigation and the role home screens.
   ----------------------------------------------------------------------
   Who you signed in as decides three things: which home screen you land
   on, which people you can drill into, and whether a month is editable.
   Nothing else about the application changes, because in a real tenant
   nothing else does. */
(function (root) {
'use strict';
var C = root.CRM, U = root.UI, R = root.REC;
var esc = U.esc, money = U.money;
var $ = function (id) { return document.getElementById(id); };

/* ------------------------------------------------------------------ *
 * Accounts you can sign in as                                         *
 * ------------------------------------------------------------------ */
var LOGINS = [
  {id:'l-okafor',   role:'member',
   rl:'Manager, Forensic Accounting',
   blurb:'Lands on their own book: the matters they are on, what is due, who owes them a reply.'},
  {id:'r-iyer',     role:'practice',
   rl:'Practice leader, Forensic Accounting',
   blurb:'Lands on the practice: its number against goal, its people, and every matter its people touch.'},
  {id:'r-whitlock', role:'group',
   rl:'Business group leader, Disputes and Investigations',
   blurb:'Lands on the four practices under them, each one openable, down to a single person.'}
];
var ROLE_L = {member:'Member', practice:'Practice leader', group:'Business group leader'};

var SESS = null;
var state = {mapTags:null, pipeScope:'mine', pipeStatus:null,
             fcCCs:null, fcBasis:'share', fcOpen:{}, toast:null,
             gPeriod:'quarter', gBasis:'w', gCC:null,
             pPeriod:'quarter', pBasis:'w', pRole:'any',
             fPerson:'', fMode:'any'};

function sess() { return SESS; }
function me() { return C.staff(SESS.id); }
function myPractice() { return C.practiceOf(me().cc); }
function myGroupId() {
  var m = me();
  return m.group || myPractice().group;
}

/* ---- what this account may see ------------------------------------- *
 * scopeCCs   the cost centres whose numbers are theirs to read
 * scopeStaff the people they may open a page for
 * canEdit    whether a forecast month is theirs to type in
 *
 * A role is a ceiling, not a preference. A practice leader cannot widen
 * the view to the firm, because the cost centres outside their practice
 * are not theirs to see. */
function scopeCCs() {
  if (SESS.role === 'group') return C.ccsOfGroup(myGroupId());
  if (SESS.role === 'practice') return [me().cc];
  return [me().cc];
}
var _scopeStaff = null;
function scopeStaff() {
  if (_scopeStaff) return _scopeStaff;
  var out = {};
  out[SESS.id] = 1;
  if (SESS.role === 'group') {
    C.staffInGroup(myGroupId()).forEach(function (s) { out[s.id] = 1; });
    C.reportsOf(SESS.id).forEach(function (i) { out[i] = 1; });
  } else if (SESS.role === 'practice') {
    C.staffInCC(me().cc).forEach(function (s) { out[s.id] = 1; });
    C.reportsOf(SESS.id).forEach(function (i) { out[i] = 1; });
  } else {
    /* A member sees the people they actually work with. Not the whole
       firm: at this size a directory of two thousand is not a feature. */
    C.pursuitsFor({person:SESS.id}).forEach(function (p) {
      C.teamIds(p).forEach(function (i) { out[i] = 1; });
    });
    if (me().mgr) out[me().mgr] = 1;
    C.reportsOf(SESS.id).forEach(function (i) { out[i] = 1; });
  }
  _scopeStaff = Object.keys(out);
  return _scopeStaff;
}
function canSeePerson(id) { return scopeStaff().indexOf(id) > -1; }
/* The matters in view. A leader's scope is their people, not the cost
   centre a matter is home-roomed to -- the home room both hides the work
   their people are lent to and shows work their people have nothing to
   do with. */
function scopePursuits() {
  /* RAW below: this works out what the role may see AT ALL. The person
     filter narrows that afterwards; it must not feed back into it. */
  if (SESS.role === 'member') return C.pursuitsFor({person:SESS.id});
  var seen = {}, out = [];
  C.pursuitsForLine(SESS.id).forEach(function (p) { if (!seen[p.id]) { seen[p.id] = 1; out.push(p); } });
  scopeCCs().forEach(function (cc) {
    C.pursuitsFor({cc:cc}).forEach(function (p) { if (!seen[p.id]) { seen[p.id] = 1; out.push(p); } });
  });
  return out;
}
/* Two different questions, and they have different answers.

   canEditLine -- who may change one month of one cost-centre line. The
   person doing the work knows before anyone else that next month's
   number is wrong, so anybody on the team may change the line their own
   work is charged to, whether they are selling the matter or delivering
   it. They cannot touch another cost centre's line: that is somebody
   else's practice and somebody else's number. The liaison may change
   every line, because the forecast as a whole is what they are
   accountable for. A leader may change any line inside their own scope
   and none outside it -- a 410 leader has no business typing over the
   440 figure on a shared matter, any more than they can open 440's page.

   canEdit -- who may change the matter itself: its status, who is on it,
   who is named against it. That stays with the liaison, the people
   selling it, and the leaders above them. An analyst billing hours to it
   can correct their own forecast line without being able to mark the
   whole thing Won.

   Both refuse a record-only person. They have no account to sign in
   with, so the question should never arise; the rule is written down
   rather than left resting on that. */
function teamLineCC(p, id) {
  for (var i = 0; i < p.team.length; i++) { if (p.team[i].id === id) return p.team[i].cc; }
  return null;
}
function canEditLine(p, cc) {
  if (me().tier !== 'full') return false;
  if (p.liaison === SESS.id) return true;
  var mine = teamLineCC(p, SESS.id);
  if (mine !== null) return mine === cc;
  if (SESS.role === 'member') return false;
  return C.teamIds(p).some(function (i) { return canSeePerson(i); }) &&
         scopeCCs().indexOf(cc) > -1;
}
function editableCCs(p) {
  var out = {};
  p.split.forEach(function (l) { if (canEditLine(p, l.cc)) out[l.cc] = 1; });
  return Object.keys(out);
}
function canEdit(p) {
  if (me().tier !== 'full') return false;
  if (p.liaison === SESS.id) return true;
  if (C.roleOnTeam(p, SESS.id) === 'pursuit') return true;
  if (SESS.role === 'member') return false;
  return C.teamIds(p).some(function (i) { return canSeePerson(i); }) &&
         scopeCCs().some(function (cc) { return p.split.some(function (l) { return l.cc === cc; }); });
}

/* ------------------------------------------------------------------ *
 * Sign in                                                             *
 * ------------------------------------------------------------------ */
function paintLogins() {
  $('accts').innerHTML = LOGINS.map(function (l) {
    var s = C.staff(l.id);
    return '<button class="acct" data-login="' + esc(l.id) + '">' +
      '<span class="av">' + esc(U.initials(s.nm)) + '</span>' +
      '<span><span class="nm">' + esc(s.nm) + '</span>' +
      '<span class="rl">' + esc(l.rl) + '</span></span>' +
      '<span class="ar">&rsaquo;</span></button>';
  }).join('') +
  '<div style="margin:16px 0 0;color:#605e5c;font-size:12.5px;line-height:1.55">' +
    LOGINS.map(function (l) {
      return '<div style="margin:0 0 6px"><b style="color:#323130">' +
        esc(C.staff(l.id).nm) + '</b> &mdash; ' + esc(l.blurb) + '</div>';
    }).join('') + '</div>';
}
function signIn(id) {
  var l = LOGINS.filter(function (x) { return x.id === id; })[0];
  if (!l) return;
  SESS = {id:l.id, role:l.role, rl:l.rl};
  _scopeStaff = null;
  /* Pipeline opens on "mine" for somebody who has a book and on their
     scope for somebody who does not. A group leader is staffed on no
     matter -- correctly, they do not bill to them -- and defaulting
     them to their own matters opened the page on an empty table. */
  state.pipeScope = C.pursuitsFor({person:l.id}).length ? 'mine' : 'scope';
  state.pipeStatus = null;
  state.fPerson = ''; state.fMode = 'any';
  state.gCC = null;
  state.fcCCs = null; state.fcBasis = 'share'; state.fcOpen = {};
  try {
    var keep = sessionStorage.getItem('pursuit.filter');
    if (keep) {
      var bits = keep.split('|');
      if (filterPool().some(function (x) { return x.id === bits[0]; })) {
        state.fPerson = bits[0]; state.fMode = bits[1] || 'any';
      } else {
        sessionStorage.removeItem('pursuit.filter');
      }
    }
  } catch (e) {}
  try { sessionStorage.setItem('pursuit.sess', id); } catch (e) {}
  $('signin').className = 'hide';
  $('shell').className = '';
  paintChrome();
  if (!location.hash || location.hash === '#' || location.hash === '#/') location.hash = '#/home';
  else render();
}
function signOut() {
  SESS = null; _scopeStaff = null;
  try { sessionStorage.removeItem('pursuit.sess'); } catch (e) {}
  closeMenu();
  $('shell').className = 'hide';
  $('signin').className = '';
  location.hash = '';
}

/* ------------------------------------------------------------------ *
 * Chrome                                                              *
 * ------------------------------------------------------------------ */
function navItems() {
  var m = me(), items = [];
  items.push({t:'Home', h:'#/home', ic:'■'});
  items.push({t:SESS.role === 'member' ? 'My matters' : 'Pipeline', h:'#/pipeline', ic:'≡',
              ct:scopePursuits().length});
  items.push({t:'Accounts', h:'#/accounts', ic:'○', ct:C.ACCOUNTS.length});
  items.push({t:'Contacts', h:'#/contacts', ic:'●', ct:C.CONTACTS.length});
  items.push({t:'Relationships', h:'#/map', ic:'✶'});
  items.push({sect:'The firm'});
  if (SESS.role === 'group') {
    items.push({t:'Practices', h:'#/group/' + myGroupId(), ic:'⌗',
                ct:C.practicesInGroup(myGroupId()).length});
  } else if (SESS.role === 'practice') {
    items.push({t:'My practice', h:'#/practice/' + m.cc, ic:'⌗'});
  }
  if (SESS.role !== 'member') {
    items.push({t:'People', h:'#/people', ic:'⚇', ct:scopeStaff().length});
    items.push({t:'Forecast', h:'#/forecast', ic:'⊞'});
  } else {
    /* A member can change the forecast on the matters they are on, so
       they get one grid to do it in rather than four matter pages. */
    items.push({t:'My forecast', h:'#/forecast', ic:'⊞'});
  }
  items.push({t:SESS.role === 'member' ? 'My numbers' : 'Goals', h:'#/goals', ic:'◔'});
  items.push({t:'Campaigns', h:'#/campaigns', ic:'⚑', ct:C.CAMPAIGNS.length});
  if (SESS.role === 'group') {
    items.push({sect:'Administration'});
    items.push({t:'Integrations', h:'#/admin', ic:'⇄'});
    items.push({t:'Access and licences', h:'#/licences', ic:'⚿'});
  }
  return items;
}
function paintChrome() {
  var m = me();
  $('brandsub').textContent = SESS.role === 'group' ? C.groupOf(myGroupId()).nm : C.practiceOf(m.cc).nm;
  $('whoav').textContent = U.initials(m.nm);
  $('whonm').textContent = m.nm;
  $('whorl').textContent = ROLE_L[SESS.role];
  var cur = (location.hash || '#/home').split('?')[0];
  $('navlist').innerHTML = navItems().map(function (x) {
    if (x.sect) return '<li class="sect">' + esc(x.sect) + '</li>';
    var on = cur === x.h || (x.h !== '#/home' && cur.indexOf(x.h) === 0);
    return '<li><a href="' + x.h + '"' + (on ? ' class="on"' : '') + '>' +
      '<span class="ic">' + x.ic + '</span>' + esc(x.t) +
      (x.ct !== undefined ? '<span class="ct">' + x.ct + '</span>' : '') + '</a></li>';
  }).join('');
  $('navfoot').innerHTML = 'Signed in as <b style="color:var(--ink2)">' + esc(m.nm) + '</b><br>' +
    esc(ROLE_L[SESS.role]) + '<br><span style="color:var(--dim2)">Data as at ' +
    esc(C.TODAY_LABEL) + '</span>';
}

/* ------------------------------------------------------------------ *
 * Home, three ways                                                    *
 * ------------------------------------------------------------------ */
function screenHome() {
  if (SESS.role === 'group') return homeGroup();
  if (SESS.role === 'practice') return homePractice();
  return homeMember();
}

/* --- a member: their own book --------------------------------------- */
function homeMember() {
  var m = me(), own = PF({person:SESS.id});
  var led = PF({liaison:SESS.id});
  var bk = C.book(own);
  var mine = C.CONTACTS.filter(function (c) { return c.owner === SESS.id; });
  var due = own.slice().sort(function (a, b) { return Date.parse(a.next.d) - Date.parse(b.next.d); });
  var overdue = due.filter(function (p) { return Date.parse(p.next.d) < Date.parse(C.TODAY); });
  var quiet = mine.filter(function (c) {
    var s = C.strength(c);
    return s.days === null || s.days > 60;
  });
  var acts = C.activityForStaff(SESS.id);

  var h = '';
  h += '<h1 class="pg">Good morning, ' + esc(m.nm.split(' ').pop()) + '</h1>';
  h += '<p class="pgsub">' + esc(m.title) + ', ' + esc(C.ccLabel(m.cc)) +
    ' &middot; ' + esc(C.TODAY_LABEL) + '</p>';

  h += '<div class="grid g4">' +
    U.tile('My backlog', money(bk.total.backlog),
      U.plural(PF({person:SESS.id, open:false}).length, 'matter') + ' in delivery') +
    U.tile('My pipeline', money(bk.total.pipeline),
      money(bk.total.weighted) + ' weighted across ' +
      U.plural(PF({person:SESS.id, open:true}).length, 'open pursuit')) +
    U.tile('I am the liaison on', String(led.length),
      led.length ? 'The forecast on ' + (led.length === 1 ? 'it is' : 'these is') + ' mine to keep right.' :
        'Nothing. I am on other people’s matters.') +
    U.tile('Overdue next steps', String(overdue.length),
      overdue.length ? '<b>' + esc(overdue[0].nm) + '</b> is the oldest.' :
        'Nothing has slipped.', overdue.length ? '' : '') +
    '</div>';

  h += '<div style="margin-top:14px">' + R.bookPanel('My matters by status', own, null,
    {barOnly:true, sub:'every matter I am attached to, however it is owned'}) + '</div>';

  h += U.sectionHead('What is due', U.plural(due.length, 'matter'));
  h += U.table([{h:'Due'}, {h:'Matter', nm:1}, {h:'Account'}, {h:'Status'},
                {h:'Next step'}, {h:'Mine?'}],
    due.map(function (p) {
      var late = Date.parse(p.next.d) < Date.parse(C.TODAY);
      return {go:'pursuit/' + p.id, cells:[
        (late ? '<span class="pill warn">' : '<span class="pill dim">') + esc(U.day(p.next.d)) + '</span>',
        esc(p.nm) + '<div class="sub">' + esc(p.id) + '</div>',
        R.accLink(p.acc), U.statusPill(p.status), esc(p.next.w),
        p.next.who === SESS.id ? '<span class="pill ok">Mine</span>' : R.stfLink(p.next.who)]};
    }), {empty:'Nothing due.'});

  h += '<div class="grid g2" style="margin-top:14px">';
  h += '<div><div class="sect-h" style="margin-top:0"><h2>Month by month</h2>' +
    '<span class="n">my matters</span></div>' +
    '<div class="card">' + U.monthBars(C.monthly(own)) + '</div></div>';
  h += '<div><div class="sect-h" style="margin-top:0"><h2>My relationships</h2>' +
    '<span class="n">' + U.plural(mine.length, 'contact') + '</span></div>' +
    '<div class="card">' +
    (quiet.length ? '<p style="font-size:13.5px;margin:0 0 12px"><b>' + quiet.length +
      '</b> of them have gone quiet or never replied.</p>' :
      '<p style="font-size:13.5px;margin:0 0 12px">All of them have been in touch recently.</p>') +
    '<ul class="feed">' + mine.slice(0, 6).map(function (c) {
      var s = C.strength(c);
      return '<li><div class="bd"><div class="w">' + R.conLink(c.id) +
        ' <span style="color:var(--dim)">' + esc(c.title) + '</span></div>' +
        '<div class="m">' + U.tagPill(c.tag) + '<b>' + esc(U.ago(c.sig.last)) + '</b>' +
        U.meter(s.v) + '</div></div></li>';
    }).join('') + '</ul>' +
    (mine.length > 6 ? '<div style="margin-top:10px"><a href="#/contacts">All ' + mine.length +
      '</a></div>' : '') + '</div></div>';
  h += '</div>';

  h += U.sectionHead('Recent activity on my matters');
  h += U.feed(fActivity(acts), {limit:12});
  return h;
}

/* --- a practice leader: the practice -------------------------------- */
function homePractice() {
  var cc = me().cc, pr = C.practiceOf(cc);
  return practiceBody(cc, {home:true, title:pr.nm,
    sub:'Practice leader view &middot; ' + C.TODAY_LABEL});
}

/* --- a group leader: the practices under them ----------------------- */
function homeGroup() {
  var gid = myGroupId(), g = C.groupOf(gid), ccs = C.ccsOfGroup(gid);
  var prs = C.practicesInGroup(gid);
  var all = fPursuits(C.PURSUITS.filter(function (p) {
    return p.split.some(function (l) { return ccs.indexOf(l.cc) > -1; });
  }));
  var bk = C.book(all, ccs);
  var com = C.committed(all, ccs);
  var goal = ccs.reduce(function (a, c) { return a + C.goalFor(c).year; }, 0);
  var people = C.staffInGroup(gid);
  var full = people.filter(function (s) { return s.tier === 'full'; }).length;

  var h = '';
  h += '<h1 class="pg">' + esc(g.nm) + '</h1>';
  h += '<p class="pgsub">' + U.plural(prs.length, 'practice') + ' &middot; ' +
    /* the headcount is a fact about the group, not about the work on
       screen; beside a filtered matter count it reads as though those
       22 people were on those 5 matters, so it comes out */
    (filterOn() ? '' : U.plural(people.length, 'person') + ' &middot; ') +
    U.plural(all.length, 'matter') +
    ' &middot; ' + esc(C.TODAY_LABEL) + '</p>';

  h += '<div class="grid g4">' +
    U.tile('Backlog', money(bk.total.backlog),
      'unbilled on won work \u2014 this group\u2019s share of it, not the whole matter') +
    U.tile('Pipeline', money(bk.total.pipeline), money(bk.total.weighted) + ' weighted') +
    (filterOn()
      ? U.tile('Committed', money(com.total),
          money(com.won) + ' won plus ' + money(com.weighted) + ' weighted. No goal shown: ' +
          'the group goal belongs to its cost centres, not to one person.')
      : U.tile('Against goal', U.pct(com.total, goal),
      money(com.total) + ' committed of ' + money(goal) + ' for 2027' +
      U.goalBar(com.total, goal))) +
    U.tile('People', String(people.length),
      filterOn()
        ? 'Everyone in the group. This count is about the group, not about the ' +
          'filtered figures beside it.'
        : full + ' sign in. The other ' + (people.length - full) +
      ' are in the system for their hours and billing only.') +
    '</div>';

  h += '<div style="margin-top:14px">' + R.bookPanel('The group by status', all, ccs,
    {sub:'this group\u2019s share of each matter, not the whole matter'}) + '</div>';

  h += U.sectionHead('The practices', U.plural(prs.length, 'sub-practice'),
    '<span style="color:var(--dim);font-size:12.5px">Open one to see its people</span>');
  h += '<div class="grid g2">' + prs.map(function (p) {
    var list = PF({cc:p.cc});
    var pbk = C.book(list, p.cc), pcom = C.committed(list, p.cc);
    var pgoal = C.goalFor(p.cc).year;
    var staff = C.staffInCC(p.cc);
    return '<a class="card" href="#/practice/' + p.cc + '" style="color:inherit;text-decoration:none;display:block">' +
      '<div style="display:flex;align-items:baseline;gap:9px">' +
        '<span class="src">' + esc(p.cc) + '</span>' +
        '<span style="font-weight:700;font-size:16px;letter-spacing:-.01em">' + esc(p.nm) + '</span>' +
        (filterOn()
          ? '<span style="margin-left:auto;font:500 12px/1 var(--mono);color:var(--dim)">' +
              money(pcom.total) + ' committed</span>'
          : '<span style="margin-left:auto;font:500 12px/1 var(--mono);color:' +
          (pcom.total >= pgoal ? 'var(--good)' : pcom.total >= pgoal * 0.9 ? 'var(--dim)' : 'var(--flag)') +
          '">' + U.pct(pcom.total, pgoal) + ' of goal</span>') +
      '</div>' +
      '<div style="color:var(--dim);font-size:12.5px;margin:5px 0 12px">' +
        esc(C.staff(p.lead).nm) + ' &middot; ' +
        (filterOn() ? '' : U.plural(staff.length, 'person') + ' &middot; ') +
        U.plural(list.length, 'matter') + '</div>' +
      U.statusBar(pbk, 'value', {tall:true}) +
      '<div style="display:flex;gap:20px;margin-top:13px">' +
        '<div><div style="font:500 10px/1 var(--mono);color:var(--dim2);text-transform:uppercase;letter-spacing:.09em">Backlog</div>' +
        '<div style="font:700 17px/1.1 var(--sans);margin-top:5px;font-variant-numeric:tabular-nums">' +
        money(pbk.total.backlog) + '</div></div>' +
        '<div><div style="font:500 10px/1 var(--mono);color:var(--dim2);text-transform:uppercase;letter-spacing:.09em">Pipeline</div>' +
        '<div style="font:700 17px/1.1 var(--sans);margin-top:5px;font-variant-numeric:tabular-nums">' +
        money(pbk.total.pipeline) + '</div></div>' +
        '<div><div style="font:500 10px/1 var(--mono);color:var(--dim2);text-transform:uppercase;letter-spacing:.09em">Weighted</div>' +
        '<div style="font:700 17px/1.1 var(--sans);margin-top:5px;font-variant-numeric:tabular-nums">' +
        money(pbk.total.weighted) + '</div></div>' +
      '</div>' + (filterOn() ? '' : U.goalBar(pcom.total, pgoal)) + '</a>';
  }).join('') + '</div>';

  h += U.sectionHead('Month by month, by practice', C.ACT_N + ' closed months then the estimate',
    '<a class="btn sm" href="#/forecast">Open the forecast</a>');
  h += practiceMonthGrid(ccs);

  h += U.sectionHead('Biggest matters in the group', 'top 10');
  h += R.pursuitTable(all.slice().sort(function (a, b) { return b.value - a.value; }).slice(0, 10), {});

  h += U.sectionHead('Needs somebody to look at it');
  h += attentionTable(all);

  h += U.sectionHead('Across the group');
  h += U.feed(fActivity(C.ACTIVITY.filter(function (a) {
    return !a.p || (C.pursuit(a.p) && C.pursuit(a.p).split.some(function (l) {
      return ccs.indexOf(l.cc) > -1;
    }));
  })).sort(function (a, b) { return Date.parse(b.d) - Date.parse(a.d); }), {limit:12});
  return h;
}

/* Month totals per cost centre, with the goal under each -- the grid a
   leader actually reads. */
function practiceMonthGrid(ccs) {
  /* Filtered to one person these columns are their slice of the month,
     and a cost-centre goal underneath would invite a division nobody
     should make. The goal rows come off and the legend says so. */
  var withGoals = !filterOn();
  var rows = ccs.map(function (cc) {
    var m = C.monthly(PF({cc:cc}), cc);
    var gs = C.goalSeries(cc);
    return {cc:cc, m:m, gs:gs};
  });
  var col = function (j, extra) {
    var c = [];
    if (C.isActual(j)) c.push('clsd');
    if (j === C.ACT_N - 1) c.push('brk');
    if (extra) c.push(extra);
    return c.join(' ');
  };
  var head = '<tr><th class="lbl">Cost centre</th>' + C.MONTHS.map(function (x, j) {
    return '<th class="' + col(j) + '">' + esc(x.l) + '</th>';
  }).join('') + '<th>Total</th><th>Goal 2027</th></tr>';
  var body = rows.map(function (r) {
    var tot = r.m.val.reduce(function (a, b) { return a + b; }, 0);
    return '<tr><td class="lbl"><a href="#/practice/' + r.cc + '"><span class="src">' + esc(r.cc) +
      '</span> ' + esc(C.practiceOf(r.cc).nm) + '</a></td>' +
      r.m.val.map(function (v, j) {
        var g = r.gs[j];
        var cls = col(j, (withGoals && g !== null && g > 0 && v < g * 0.85) ? 'zero' : '');
        return '<td class="' + cls + '">' + (v || '&middot;') + '</td>';
      }).join('') +
      '<td>' + tot + '</td><td style="color:var(--dim)">' +
      (withGoals ? C.goalFor(r.cc).year : '&mdash;') + '</td></tr>' +
      (withGoals
        ? '<tr class="goal"><td class="lbl" style="padding-left:22px">goal</td>' +
          r.gs.map(function (g, j) {
            return '<td class="' + col(j) + '">' + (g === null ? '&mdash;' : g) + '</td>';
          }).join('') + '<td>&mdash;</td><td>&mdash;</td></tr>'
        : '');
  }).join('');
  var tots = [];
  for (var i = 0; i < C.MONTHS.length; i++) {
    tots.push(rows.reduce(function (a, r) { return a + r.m.val[i]; }, 0));
  }
  var totRow = '<tr class="tot"><td class="lbl">Group total</td>' +
    tots.map(function (v, j) {
      return '<td class="' + col(j, v ? '' : 'zero') + '">' + (v || '&middot;') + '</td>';
    }).join('') + '<td>' + tots.reduce(function (a, b) { return a + b; }, 0) + '</td><td>' +
    (withGoals ? ccs.reduce(function (a, c) { return a + C.goalFor(c).year; }, 0) : '&mdash;') +
    '</td></tr>';
  return '<div class="card pad0"><div class="scrollx"><table class="fc"><thead>' + head +
    '</thead><tbody>' + body + totRow + '</tbody></table></div></div>' +
    '<div class="slgd" style="margin-top:10px">' +
    '<span><i style="background:#0a0d11;box-shadow:inset 0 0 0 1px var(--line2)"></i>Left of the line: closed, actual</span>' +
    '<span style="color:var(--dim2)">' + (withGoals
      ? 'A dimmed figure is below 85 percent of that month’s goal. ' +
        'December 2026 has no 2027 goal against it.'
      : 'No goal rows: these are one person’s lines, and the goal belongs to the ' +
        'cost centre.') + '</span></div>';
}

/* The short list of things a leader should chase, and why each one is on
   it. A list with no reason beside each row gets ignored. */
/* The short list of things a leader should chase, and why each one is on
   it. A list with no reason beside each row gets ignored.

   ONE ROW PER MATTER. An earlier version pushed a row per reason, so a
   matter with two problems appeared twice -- which reads as a bug in the
   list rather than two problems with the matter, and pushed the twelfth
   matter off the page. */
function attentionTable(list) {
  var flags = [];
  list.forEach(function (p) {
    var s = C.statusOf(p.status), why = [], worst = 'dim';
    if (Date.parse(p.next.d) < Date.parse(C.TODAY)) {
      why.push('Next step was due ' + U.day(p.next.d) + ' and is still open.');
      worst = 'warn';
    }
    var acts = C.activityForPursuit(p.id);
    var last = acts.length ? acts[0].d : null;
    var days = last ? Math.round((Date.parse(C.TODAY) - Date.parse(last)) / 86400000) : null;
    if (s.open && (days === null || days > 45)) {
      why.push(days === null ? 'Nothing has ever been logged against it.' :
        'No activity for ' + days + ' days on an open pursuit.');
      worst = 'warn';
    }
    if (s.open && p.contacts.length === 1) {
      why.push('A single contact on their side. If they move, we start again.');
    }
    if (p.next.s === 'ai') {
      why.push('The next step is still a machine draft that nobody has edited.');
    }
    if (why.length) flags.push({p:p, why:why, sev:worst});
  });
  flags.sort(function (a, b) {
    return (a.sev === 'warn' ? 0 : 1) - (b.sev === 'warn' ? 0 : 1) ||
           b.why.length - a.why.length || b.p.value - a.p.value;
  });
  return U.table([{h:'Matter', nm:1}, {h:'Status'}, {h:'Value', n:1}, {h:'Liaison'},
                  {h:'Why it is here'}],
    flags.slice(0, 12).map(function (f) {
      return {go:'pursuit/' + f.p.id, cells:[
        esc(f.p.nm) + '<div class="sub">' + esc(f.p.id) + '</div>',
        U.statusPill(f.p.status), money(f.p.value), R.stfLink(f.p.liaison),
        f.why.map(function (x, i) {
          return '<span class="pill ' + (i === 0 ? f.sev : 'dim') +
            '" style="margin:0 4px 4px 0">' + esc(x) + '</span>';
        }).join('')]};
    }), {empty:'Nothing is flagged.'});
}

/* ------------------------------------------------------------------ *
 * Group and practice pages                                            *
 * ------------------------------------------------------------------ */
function screenGroup(gid) {
  var g = C.groupOf(gid);
  if (!g) return R.notFound('group', gid);
  if (SESS.role !== 'group' || gid !== myGroupId()) {
    return R.notFound('group', gid);
  }
  return homeGroup();
}

function screenPractice(cc) {
  var pr = C.practiceOf(cc);
  if (!pr) return R.notFound('practice', cc);
  if (scopeCCs().indexOf(cc) < 0) return R.notFound('practice', cc);
  return practiceBody(cc, {title:pr.nm, sub:C.ccLabel(cc) + ' &middot; part of ' +
    C.groupOf(pr.group).nm + ' &middot; led by ' + C.staff(pr.lead).nm});
}

function practiceBody(cc, opt) {
  var pr = C.practiceOf(cc);
  var list = PF({cc:cc});
  var homed = PF({homeCC:cc});
  var bk = C.book(list, cc);
  var com = C.committed(list, cc), goal = C.goalFor(cc).year;
  var people = C.staffInCC(cc);
  var full = people.filter(function (s) { return s.tier === 'full'; }).length;
  var lent = list.filter(function (p) { return p.cc !== cc; });

  var h = '';
  h += '<h1 class="pg">' + esc(opt.title) + '</h1>';
  h += '<p class="pgsub">' + opt.sub + '</p>';

  h += '<div class="grid g4">' +
    U.tile('Backlog', money(bk.total.backlog),
      'unbilled on won work \u2014 ' + cc + '\u2019s share of it, not the whole matter') +
    U.tile('Pipeline', money(bk.total.pipeline), money(bk.total.weighted) + ' weighted') +
    /* A goal belongs to a cost centre. Filtered to one person there is
       nothing legitimate to divide, so the comparison comes off rather
       than being apportioned by headcount. */
    (filterOn()
      ? U.tile('Committed', money(com.total),
          money(com.won) + ' won plus ' + money(com.weighted) + ' weighted. No goal shown: ' +
          'the ' + cc + ' goal is the practice\u2019s, not one person\u2019s share of it.')
      : U.tile('Against goal', U.pct(com.total, goal),
      money(com.won) + ' won plus ' + money(com.weighted) + ' weighted, of ' + money(goal) +
      U.goalBar(com.total, goal))) +
    U.tile('People', String(people.length),
      filterOn()
        ? 'Everyone in ' + cc + '. This count is about the practice, not about the ' +
          'filtered figures beside it.'
        : full + ' of ' + people.length + ' sign in. The rest are here for hours and billing.') +
    '</div>';

  h += '<div style="margin-top:14px">' + R.bookPanel('By status', list, cc,
    {barOnly:true, sub:cc + '\u2019s share of each matter, including matters another ' +
     'practice runs and this one supplies people to'}) + '</div>';

  h += '<div class="grid g2" style="margin-top:14px">' +
    '<div class="card"><h2 class="s">Month by month</h2>' +
      '<p style="color:var(--dim);font-size:12.5px;margin:4px 0 14px">' + cc +
      '\u2019s share of each matter, not the whole matter. ' + C.ACT_N +
      ' closed months, then the estimate.</p>' +
      U.monthBars(C.monthly(list, cc)) + '</div>' +
    '<div class="card"><h2 class="s">Where the work comes from</h2>' +
      '<p style="color:var(--dim);font-size:12.5px;margin:4px 0 14px">' +
      U.plural(homed.length, 'matter') + ' ' + U.vb(homed.length, 'is', 'are') +
      ' run from here; ' + U.plural(lent.length, 'other') + ' ' +
      U.vb(lent.length, 'belongs', 'belong') +
      ' to another practice and this one supplies people to it.</p>' +
      '<dl class="facts">' +
        '<dt>Run from here</dt><dd>' + U.plural(homed.length, 'matter') + ', ' +
          money(C.book(homed, cc).total.value) + ' charged to ' + cc + '</dd>' +
        '<dt>Supplied to others</dt><dd>' + U.plural(lent.length, 'matter') + ', ' +
          money(C.book(lent, cc).total.value) + ' charged to ' + cc + '</dd>' +
        '<dt>Practice leader</dt><dd>' + R.stfLink(pr.lead) + '</dd>' +
        '<dt>Goal for 2027</dt><dd>' + money(goal) + ', set by month</dd>' +
      '</dl></div></div>';

  /* Under a filter this is no longer "the practice's roster" -- a full
     roster beside a filtered matter count reads as though all of them
     were on those matters. It becomes the same question the people
     directory answers: who here is in that person's orbit. */
  var pids = people.map(function (s) { return s.id; });
  if (filterOn()) {
    var orbit = matesIn(pids, filterWho());
    pids = pids.filter(function (i) { return orbit[i]; });
    h += U.sectionHead('The people', U.plural(pids.length, 'person'),
      '<span style="color:var(--dim);font-size:12.5px">In ' + esc(filterWho().nm) +
      '\u2019s orbit, of ' + people.length + ' here</span>');
    h += pids.length
      ? R.staffCaption() + R.staffTable(pids)
      : '<div class="card"><div class="empty">Nobody in ' + esc(cc) +
        ' shares work with ' + esc(filterWho().nm) + ' under this reading.</div></div>';
  } else {
    h += U.sectionHead('The people', U.plural(people.length, 'person'),
      '<span style="color:var(--dim);font-size:12.5px">Open anyone to see their book</span>');
    h += R.staffCaption() + R.staffTable(pids);
  }

  h += U.sectionHead('Matters', U.plural(list.length, 'matter'),
    '<a class="btn sm" href="#/new/pursuit">New matter</a>');
  h += R.pursuitTable(list, {});

  h += U.sectionHead('Forecast by matter and month', U.plural(list.length, 'matter'),
    '<span style="color:var(--dim);font-size:12.5px">' + cc +
    '\u2019s share of each matter</span>');
  h += R.forecastGrid(list.filter(function (p) {
    return p.split.some(function (l) { return l.cc === cc; });
  }).map(function (p) {
    /* show only this practice's line of each matter */
    return {id:p.id, nm:p.nm, status:p.status, value:p.value,
            split:p.split.filter(function (l) { return l.cc === cc; }),
            months:p.months, start:p.start, var:p.var};
    /* the goal is the cost centre's; filtered to one person the rows
       beneath it are a slice of it, and the two must not be read as a
       ratio */
  }), {editable:false, goalCC: filterOn() ? null : cc});

  h += U.sectionHead('Needs somebody to look at it');
  h += attentionTable(list);
  return h;
}

/* ------------------------------------------------------------------ *
 * Lists                                                               *
 * ------------------------------------------------------------------ */
function screenPipeline() {
  var mine = PF({person:SESS.id});
  var scope = fPursuits(scopePursuits());
  var list = state.pipeScope === 'mine' ? mine : scope;
  if (state.pipeStatus) {
    list = list.filter(function (p) { return p.status === state.pipeStatus; });
  }
  var bk = C.book(state.pipeScope === 'mine' ? mine : scope);

  var h = '';
  h += '<h1 class="pg">' + (SESS.role === 'member' ? 'My matters' : 'Pipeline') + '</h1>';
  h += '<p class="pgsub">' + (state.pipeScope === 'mine' ?
    'Every matter I am attached to, whoever owns it.' :
    SESS.role === 'group' ? 'Every matter my group’s people are attached to, and everything ' +
      'charged to its cost centres.' :
      'Every matter my practice’s people are attached to.') + '</p>';

  h += '<div class="card" style="margin-bottom:14px">' + U.statusBar(bk, 'value') + '</div>';

  h += '<div class="gfil" style="border:0;padding:0 0 14px">' +
    '<button class="chip' + (state.pipeScope === 'mine' ? ' on' : '') +
      '" data-act="pscope" data-v="mine">Mine (' + mine.length + ')</button>' +
    (SESS.role !== 'member' ?
      '<button class="chip' + (state.pipeScope === 'scope' ? ' on' : '') +
      '" data-act="pscope" data-v="scope">' +
      (SESS.role === 'group' ? 'My group' : 'My practice') + ' (' + scope.length + ')</button>' : '') +
    '<span style="width:14px"></span>' +
    '<button class="chip' + (!state.pipeStatus ? ' on' : '') +
      '" data-act="pstat" data-v="">Every status</button>' +
    C.STATUS.map(function (s) {
      var n = (state.pipeScope === 'mine' ? mine : scope)
        .filter(function (p) { return p.status === s.k; }).length;
      return '<button class="chip' + (state.pipeStatus === s.k ? ' on' : '') +
        '" data-act="pstat" data-v="' + s.k + '" style="' +
        (state.pipeStatus === s.k ? 'color:' + s.col : '') + '"><i class="circle" style="background:' +
        s.col + '"></i>' + esc(s.l) + ' (' + n + ')</button>';
    }).join('') + '</div>';

  h += R.pursuitTable(list, {empty:'Nothing matches that filter.'});

  h += U.sectionHead('Month by month', state.pipeScope === 'mine' ? 'my matters' : 'in scope');
  h += '<div class="card">' + U.monthBars(C.monthly(list)) + '</div>';
  return h;
}

function screenAccounts() {
  var accs = fAccounts(C.ACCOUNTS.slice());
  var rows = accs.map(function (a) {
    /* the matters shown against an account are narrowed too, or the
       count beside a filtered account would be the whole account's */
    var list = PF({acc:a.id}), bk = C.book(list);
    var cs = C.contactsFor(a.id);
    var mapped = cs.filter(function (c) { return c.tag !== 'none'; }).length;
    return {a:a, bk:bk, list:list, cs:cs, mapped:mapped,
            sort:bk.total.backlog + bk.total.pipeline + a.billed12};
  }).sort(function (x, y) { return y.sort - x.sort; });

  var h = '<h1 class="pg">Accounts</h1>' +
    '<p class="pgsub">' + U.plural(accs.length, 'organisation') +
    (filterOn() ? ' of ' + C.ACCOUNTS.length : '') +
    ' &middot; end clients, the law firms that engage us for them, insurers and introducers.</p>';
  h += U.table([{h:'Account', nm:1}, {h:'What it is to us'}, {h:'Owner'},
                {h:'Billed 12m', n:1}, {h:'Backlog', n:1}, {h:'Pipeline', n:1},
                {h:'Matters', n:1}, {h:'Contacts', n:1}],
    rows.map(function (r) {
      return {go:'account/' + r.a.id, cells:[
        esc(r.a.nm) + (r.a.isNew ? ' <span class="pill ok">new</span>' : '') +
          '<div class="sub">' + esc(r.a.ind) + '</div>',
        esc(C.ACC_KIND[r.a.kind].l),
        R.stfLink(r.a.owner),
        money(r.a.billed12),
        money(r.bk.total.backlog),
        money(r.bk.total.pipeline),
        String(r.list.length),
        r.cs.length ? r.mapped + ' of ' + r.cs.length +
          (r.mapped < r.cs.length ? ' <span class="pill dim">gap</span>' : '') : '0']};
    }), {empty:'No account matches that filter.'});
  return h;
}

function screenContacts() {
  var list = fContacts(C.CONTACTS.slice());
  var accN = {};
  list.forEach(function (c) { accN[c.acc] = 1; });
  var h = '<h1 class="pg">Contacts</h1>' +
    '<p class="pgsub">' + U.plural(list.length, 'person') +
    (filterOn() ? ' of ' + C.CONTACTS.length : '') + ' across ' +
    U.plural(Object.keys(accN).length, 'organisation') + '. The buying role is the one field ' +
    'no system supplies.</p>';
  var byTag = {};
  list.forEach(function (c) { byTag[c.tag] = (byTag[c.tag] || 0) + 1; });
  h += '<div class="gfil" style="border:0;padding:0 0 14px">' +
    C.TAGS.concat([C.TAG_NONE]).map(function (t) {
      return '<span class="chip on" style="color:' + t.col + ';cursor:default">' +
        '<i class="' + t.shape + '" style="background:' + (t.k === 'none' ? 'none' : t.col) +
        '"></i>' + esc(t.l) + ' (' + (byTag[t.k] || 0) + ')</span>';
    }).join('') + '</div>';
  h += R.contactTable(list);
  return h;
}

function screenPeople() {
  if (SESS.role === 'member') return R.notFound('page', 'people');
  var ids = scopeStaff();
  var who = filterWho();
  var h = '<h1 class="pg">People</h1>';

  /* Filtering a people directory to one person would show one row and
     answer nothing. The useful reading is who else is on their work,
     so that is what it shows -- and it is a different question, so the
     page says which one it is answering. */
  if (who) {
    var mates = matesIn(ids, who);
    delete mates[who.id];
    var list = Object.keys(mates);
    h += '<p class="pgsub">' + U.plural(list.length, 'person') + ' who work alongside <b>' +
      esc(who.nm) + '</b> \u2014 on the same matters, or in the room for the same meetings. ' +
      'This is the one list the filter cannot narrow to its subject, because a directory of ' +
      'one person answers nothing.</p>';
    if (!list.length) {
      h += '<div class="card"><div class="empty">Nobody in your scope shares work with ' +
        esc(who.nm) + ' under this reading.</div></div>';
      return h;
    }
    h += R.staffCaption() + R.staffTable([who.id].concat(list));
    return h;
  }

  var full = ids.filter(function (i) { return C.staff(i).tier === 'full'; }).length;
  h += '<p class="pgsub">' + U.plural(ids.length, 'person') + ' in ' +
    (SESS.role === 'group' ? C.groupOf(myGroupId()).nm : C.practiceOf(me().cc).nm) +
    ' &middot; ' + full + ' sign in, ' + (ids.length - full) +
    ' are here so their hours and billing attribute to them.</p>';
  h += R.staffCaption() + R.staffTable(ids);
  return h;
}

/* ------------------------------------------------------------------ *
 * The person filter, which is global                                  *
 * ------------------------------------------------------------------ *
 * One control, in the chrome, applying to every screen that shows more
 * than one record. A filter that lives on a single page is a filter
 * people forget they set and then re-set on the next page; one that
 * lives in the chrome is visible wherever it is doing something.
 *
 * It is a NARROWING and never a widening. The person must be inside
 * the scope the role already allows, and what comes back is always a
 * subset of what that role would have seen unfiltered. A member
 * filtering to their manager sees the manager's work on the matters
 * they share, and nothing else -- the filter cannot be used as a way
 * around the ceiling.
 */
function filterOn()   { return !!state.fPerson; }
function filterWho()  { return state.fPerson ? C.staff(state.fPerson) : null; }
function filterMode() { return state.fMode || 'any'; }
function filterSet()  { return C.touchedBy(state.fPerson, filterMode()); }

/* Who this session may filter to: their scope, and nobody else. */
function filterPool() {
  return scopeStaff().map(function (i) { return C.staff(i); }).filter(Boolean)
    .sort(function (a, b) { return a.nm < b.nm ? -1 : 1; });
}
function setFilter(id, mode) {
  if (id && filterPool().every(function (s) { return s.id !== id; })) return;
  state.fPerson = id || '';
  if (mode) state.fMode = mode;
  try {
    if (id) sessionStorage.setItem('pursuit.filter', state.fPerson + '|' + filterMode());
    else sessionStorage.removeItem('pursuit.filter');
  } catch (e) {}
  render();
}

/* The four narrowings. Each takes what the screen would have shown and
   returns the part of it this person touched. */
function fPursuits(list) {
  if (!filterOn()) return list;
  var t = filterSet();
  return list.filter(function (p) { return t.pursuits[p.id]; });
}
/* Every screen builds its matter list through this, never through
   C.pursuitsFor directly. The filter was bolted onto four list screens
   first, which meant the three home screens, the group page and the
   practice pages still showed everything -- and home is where you land.
   A screen that forgets the filter is a screen that lies about whose
   work it is showing, so the forgetting has to be impossible rather
   than merely discouraged.

   The exceptions are deliberate and marked RAW at the call site: the
   scope machinery that works out what a role may see at all, the
   people directory (which answers "who do they work with", so it needs
   everyone's matters), and the admin pages, which are about the system
   rather than about the work. */
function PF(f) { return fPursuits(C.pursuitsFor(f)); }

/* An activity feed names matters too, so it leaks just as readily as a
   table does -- and it was the last thing still doing so.

   A row belongs in a filtered feed if the person logged it, or if it is
   against a matter or an account the filter has already admitted. The
   first alone would be too narrow: under "liaison" you want to see what
   happened on their matters, including the parts somebody else did.

   Activity rows carry no id of their own, so this matches on what they
   point at rather than on identity. */
function fActivity(list) {
  if (!filterOn()) return list;
  var who = filterWho(), t = filterSet(), mode = filterMode();
  /* Under "liaison" or "on the team" the question is about a set of
     matters, so a row they logged against somebody else's matter is
     not in it -- otherwise the feed contradicts the count above it,
     which for a group leader reads nought. */
  var mine = mode === 'any' || mode === 'activity';
  return list.filter(function (a) {
    if (mine && a.who && a.who.indexOf(who.id) > -1) return true;
    if (a.p) return !!t.pursuits[a.p];
    return !!t.accounts[a.acc];
  });
}
/* Who, out of these people, is in the filtered person's orbit: on one
   of their matters, or in the room for one of their meetings. Shared by
   the people directory and the practice roster, so that a roster under
   a filter does not quietly list the whole practice beside a filtered
   matter count. Note t.activity holds indices into C.ACTIVITY, not rows. */
function matesIn(ids, who) {
  var t = filterSet(), mates = {};
  ids.forEach(function (i) {
    /* RAW: this asks who ELSE is on their matters, so it needs everyone's */
    if (C.pursuitsFor({person:i}).some(function (p) { return t.pursuits[p.id]; })) mates[i] = 1;
  });
  C.ACTIVITY.forEach(function (a, i) {
    if (t.activity.indexOf(i) < 0) return;
    a.who.forEach(function (x) { if (ids.indexOf(x) > -1) mates[x] = 1; });
  });
  return mates;
}

function fAccounts(list) {
  if (!filterOn()) return list;
  var t = filterSet();
  return list.filter(function (a) { return t.accounts[a.id]; });
}
function fContacts(list) {
  if (!filterOn()) return list;
  var t = filterSet();
  return list.filter(function (c) { return t.contacts[c.id]; });
}
function fCampaigns(list) {
  if (!filterOn()) return list;
  var t = filterSet();
  return list.filter(function (c) { return t.campaigns[c.id]; });
}

/* The control lives in the header, beside the search, because that is
   where something that applies to every page belongs. Tucked above a
   page title instead, it read as the first item of that page's content
   and disappeared against the background.

   What goes in the page is the NOTICE: a page showing a subset must
   never look like the whole, and that has to be where the eye is. */
function filterControl() {
  var pool = filterPool();
  var who = filterWho();
  if (who && pool.every(function (s) { return s.id !== who.id; })) {
    state.fPerson = ''; who = null;      /* scope changed under it */
  }
  var h = '<span class="fl">Whose work</span>';
  h += '<select class="sel" id="fsel" aria-label="Filter everything to one person">' +
    '<option value="">Everyone in scope</option>' +
    '<option value="' + esc(SESS.id) + '"' + (who && who.id === SESS.id ? ' selected' : '') +
      '>Just me</option>' +
    pool.filter(function (s) { return s.id !== SESS.id; }).map(function (s) {
      return '<option value="' + esc(s.id) + '"' + (who && who.id === s.id ? ' selected' : '') +
        '>' + esc(s.nm) + ' · ' + esc(s.gr) + ', ' + esc(s.cc) + '</option>';
    }).join('') + '</select>';

  return h;
}
function filterNotice(applies) {
  var who = filterWho();
  if (!who) return '';
  var mode = filterMode();
  var h = '';
  if (applies === false) {
    h += '<p class="fnote">This page is not filtered: it is about one record, or about ' +
      'something the filter has no bearing on. The filter is still set and will apply ' +
      'again on the next list.</p>';
  } else {
    /* The four readings sit with the results rather than in the header.
       They are a refinement of what is on the page, their counts only
       make sense next to the figures they change, and four chips plus
       a picker plus a search box is more than a header can hold. */
    var t = filterSet();
    var counts = C.touchCounts(who.id);
    var m = C.TOUCH_MODES.filter(function (x) { return x.k === mode; })[0];
    h += '<div class="fnote on">' +
      '<div class="fh"><span class="ft">Showing <b>' + esc(who.nm) + '</b> only</span>' +
      '<span class="fc">' + C.TOUCH_MODES.map(function (x) {
        return '<button class="chip' + (mode === x.k ? ' on' : '') +
          '" data-act="fmode" data-v="' + x.k + '" title="' + esc(x.note) + '">' + esc(x.l) +
          ' <span class="ct">' + counts[x.k] + '</span></button>';
      }).join('') + '<button class="btn sm" data-act="fclear">Clear</button></span></div>' +
      '<p class="fb">' + esc(m.l) + ': ' + esc(m.note) + ' ' +
      U.plural(t.nPursuits, 'matter') + ', ' + U.plural(t.nAccounts, 'account') + ', ' +
      U.plural(t.nContacts, 'contact') + '.' +
      (t.nPursuits === 0 && mode !== 'activity'
        ? ' <b>Nothing matches.</b> ' + esc(who.nm) + ' is on no matter under this reading; ' +
          'try <b>In touch</b>.' : '') + '</p></div>';
  }
  return h;
}

/* ------------------------------------------------------------------ *
 * Goals and attainment                                                *
 * ------------------------------------------------------------------ *
 * The question a leader opens the system with: are we going to make
 * the number, and if not, when does it go wrong.
 *
 * Three controls here, and a fourth in the chrome:
 *
 *   period      a month for the people running the work, a quarter for
 *               the people reporting it, the year for the board.
 *   basis       weighted says what we expect; at full value says what
 *               we could get if everything landed. Both are useful and
 *               only one of them is a forecast, so the page says which.
 *   cost centre a group leader's practices, one at a time or all.
 *
 *   whose       the person filter, which lives in the chrome because
 *               it applies to every screen and not only this one.
 */
function screenGoals() {
  var member = SESS.role === 'member';
  var ccs = scopeCCs();
  var cc = state.gCC && ccs.indexOf(state.gCC) > -1 ? state.gCC : null;
  var useCCs = cc ? [cc] : ccs;
  var period = state.gPeriod || 'quarter';
  var basis = state.gBasis === 'f' ? 'f' : 'w';
  var who = filterWho();

  var list = member ? PF({person:SESS.id}) : PF({cc:useCCs});

  /* A goal belongs to a cost centre. Once the figures are one person's
     there is nothing legitimate to divide, so the goal rows come off
     rather than being apportioned by headcount. */
  var goals = !who && !member;

  var h = '<h1 class="pg">' + (member ? 'My numbers' : 'Goals and attainment') + '</h1>' +
    '<p class="pgsub">What has been invoiced, what is signed and still to deliver, and what is ' +
    'not won yet' + (goals ? ' — against the goal' : '') +
    ', over whichever period the question is being asked about.</p>';

  h += '<div class="card ctl">';
  h += ctlRow('Period', C.PERIOD_KINDS.map(function (k) {
    return chip(k.l, 'gperiod', k.k, period === k.k);
  }).join(''));
  h += ctlRow('Count unsold work', chip('Weighted', 'gbasis', 'w', basis === 'w') +
    chip('At full value', 'gbasis', 'f', basis === 'f'));
  if (!member && ccs.length > 1) {
    h += ctlRow('Practice', chip('All ' + ccs.length, 'gcc', '', !cc) + ccs.map(function (x) {
      return chip(C.ccLabel(x), 'gcc', x, cc === x);
    }).join(''));
  }
  h += '</div>';

  h += '<p class="pgsub" style="margin:14px 0 10px">' +
    (member ? 'Every matter you are on'
            : (cc ? C.ccLabel(cc) : C.groupOf(myGroupId()) ? C.groupOf(myGroupId()).nm : 'Scope')) +
    ' · ' + U.plural(list.length, 'matter') +
    (who ? '' : ', every line charged to ' + useCCs.join(', ')) + '</p>';

  if (!list.length) {
    h += '<div class="card"><div class="empty">Nothing to show for this combination.</div></div>';
    return h;
  }

  h += R.attainBlock(list, {
    ccs: who || member ? null : useCCs, period: period, basis: basis, goals: goals,
    why: goals ? '' : 'There is no goal here because the firm sets goals by cost centre and ' +
      'not by person. Dividing a practice goal by headcount would invent a target nobody ' +
      'agreed to, and people would then be measured against it.'
  });

  if (goals) {
    h += U.sectionHead('By practice', U.plural(useCCs.length, 'cost centre'),
      '<span style="color:var(--dim);font-size:12.5px">' +
      (goals ? 'Against goal, same period and basis'
             : 'One person’s share, same period and basis. No goal to divide into.') +
      '</span>');
    h += byPracticeAttain(useCCs, period, basis, goals);
  }
  h += U.sectionHead(who || member ? 'The matters behind it' : 'Biggest matters in scope',
    U.plural(list.length, 'matter'));
  h += R.pursuitTable(who || member ? list : list.slice().sort(function (a, b) {
    return b.value - a.value;
  }).slice(0, 12), {});
  return h;
}

/* One row per practice: the same question, asked of each, so a group
   leader can see which one the gap is in without opening four pages. */
function byPracticeAttain(ccs, period, basis, goals) {
  var pds = C.periodsOf(period);
  var cols = [{h:'Practice', nm:1}];
  pds.forEach(function (pd) { cols.push({h:pd.l, n:1}); });
  cols.push({h:'Year', n:1});
  var yr = C.periodsOf('year')[0];
  var rows = ccs.map(function (cc) {
    var att = C.attainment(PF({cc:cc}), cc);
    var cell = function (pd) {
      var v = C.overPeriod(att, pd);
      var tot = v.actual + v.backlog + (basis === 'w' ? v.pipelineW : v.pipeline);
      if (!goals) return tot ? money(tot * 1000) : '&mdash;';
      var g = C.goalOverPeriod(cc, pd);
      if (!g) return '&mdash;';
      var pc = Math.round(100 * tot / g);
      return '<span class="' + (pc < 85 ? 'short' : pc >= 100 ? 'okpc' : '') + '">' + pc + '%</span>';
    };
    return {go:'practice/' + cc, cells:[
      '<span class="src">' + esc(cc) + '</span> ' + esc(C.practiceOf(cc).nm)
    ].concat(pds.map(cell)).concat([cell(yr)])};
  });
  return U.table(cols, rows, {});
}

function ctlRow(label, inner) {
  return '<div class="ctlrow"><span class="ctll">' + esc(label) + '</span>' +
    '<span class="ctlc">' + inner + '</span></div>';
}
function chip(label, act, v, on) {
  return '<button class="chip' + (on ? ' on' : '') + '" data-act="' + esc(act) +
    '" data-v="' + esc(v) + '">' + esc(label) + '</button>';
}

/* A member's forecast is the matters they are on, every line of each --
   the lines that are not theirs are shown because they are part of the
   same matter and the total is meaningless without them, and the grid
   marks which rows they may actually change. No goal: a practice goal is
   not a person's, and putting one here would invite reading a single
   person's number against the whole practice's target. */
function screenMyForecast() {
  var list = PF({person:SESS.id});
  var bk = C.book(list);
  var h = '<h1 class="pg">My forecast</h1>' +
    '<p class="pgsub">Every matter you are on, by cost centre and month. ' + C.ACT_N +
    ' closed months of actuals, then the estimate to December. You can change the line your ' +
    'own work is charged to, and every line on a matter you are the liaison for.</p>';
  h += '<div class="grid g3" style="margin-bottom:14px">' +
    U.tile('Matters', String(list.length), U.plural(
      list.filter(function (p) { return p.liaison === SESS.id; }).length, 'matter') +
      ' you are the liaison on') +
    U.tile('Backlog', money(bk.total.backlog), 'signed work still to deliver') +
    U.tile('Pipeline', money(bk.total.pipeline), money(bk.total.weighted) + ' weighted') +
    '</div>';
  h += R.forecastGrid(list, {
    editable: function (pid, ccx) {
      var p = C.pursuit(pid);
      return !!p && canEditLine(p, ccx);
    }
  });
  h += '<p style="color:var(--dim);font-size:12.5px;margin-top:12px">A row marked down its ' +
    'left edge is one you can change. The rest are another practice\u2019s share of the same ' +
    'matter, shown so the total means something. Click a figure to type over it, or drag the corner of a cell along the row to carry that figure across. Double-click the corner to run to December.</p>';
  return h;
}

function screenForecast() {
  if (SESS.role === 'member') return screenMyForecast();
  var ccs = scopeCCs();

  /* Which cost centres are on screen. More than one at a time, because
     a practice leader with two cost centres and a group leader with
     four were both being asked to look at them one after another and
     hold the comparison in their head. */
  var picked = (state.fcCCs || []).filter(function (x) { return ccs.indexOf(x) > -1; });
  if (!picked.length) picked = ccs.slice();
  var all = picked.length === ccs.length;

  /* Whose revenue the figures are. "Our share" is the money these cost
     centres earn, which is what a goal is set against. "Whole matter"
     is what the firm earns on the same work, including the practices
     and the other business group that share it -- a different and
     equally reasonable question, so it is a setting rather than a
     decision made for the reader. */
  var whole = state.fcBasis === 'whole';
  var inScope = {};
  picked.forEach(function (x) { inScope[x] = 1; });

  var list = PF({cc:picked});
  var com = C.committed(list, picked);
  var goal = picked.reduce(function (a, x) { return a + C.goalFor(x).year; }, 0);

  var h = '<h1 class="pg">Forecast</h1>' +
    '<p class="pgsub">Matter by cost centre by month. ' + C.ACT_N +
    ' closed months of actuals, then the estimate to December. A closed month cannot be typed ' +
    'over here &mdash; that figure is the invoice.</p>';

  h += '<div class="card ctl">';
  if (ccs.length > 1) {
    h += ctlRow('Cost centres',
      chip('All ' + ccs.length, 'fcall', '', all) +
      ccs.map(function (x) {
        return chip(C.ccLabel(x), 'fccc', x, !all && inScope[x]);
      }).join(''));
  }
  h += ctlRow('Count', chip('Our share', 'fcbasis', 'share', !whole) +
                       chip('Whole matter', 'fcbasis', 'whole', whole));
  h += '</div>';

  h += '<p style="color:var(--dim);font-size:12.5px;margin:10px 0 14px">' +
    (whole
      ? 'Every figure is the <b>whole matter</b> &mdash; every cost centre on it, including ' +
        'ones outside your scope and, where a matter is shared, the other business group. ' +
        'Open a row to see who contributes what. This is what the firm earns on the work, ' +
        'not what ' + (picked.length === 1 ? esc(C.ccLabel(picked[0])) : 'these cost centres') +
        ' ' + U.vb(picked.length, 'earns', 'earn') + ', so it does not divide into a goal.'
      : 'Every figure is <b>' + (all ? 'your' : 'the selected') + ' cost centres’ share</b> ' +
        'of each matter, which is the money the goal is set against. Switch to ' +
        '<b>whole matter</b> to see what the firm earns on the same work.') +
    '</p>';

  h += '<div class="grid g3" style="margin-bottom:14px">' +
    U.tile(whole ? 'Whole matter, 2027' : 'Committed, 2027',
      money(whole ? wholeTotal(list) : com.total),
      whole ? 'every cost centre on these matters, this group’s and anybody else’s'
            : money(com.won) + ' won, ' + money(com.weighted) + ' weighted open') +
    (whole || filterOn()
      ? U.tile('Goal, 2027', money(goal),
          whole
            ? 'The goal is set on our share, and these figures are the whole matter. ' +
              'The two do not divide into each other.'
            : 'The whole goal for ' + U.plural(picked.length, 'cost centre') +
              '. The figures beside it are one person’s.')
      : U.tile('Goal, 2027', money(goal), U.pct(com.total, goal) + ' of it' +
          U.goalBar(com.total, goal))) +
    U.tile('Matters', String(list.length),
      (function (n) {
        return U.plural(n, 'matter') + ' ' + U.vb(n, 'is', 'are') + ' run from ' +
          (picked.length === 1 ? 'here' : 'these cost centres');
      })(PF({homeCC:picked}).length)) +
    '</div>';

  h += R.forecastGrid(list, {
    rollUp: whole,
    open: state.fcOpen,
    mine: function (cc) { return !!inScope[cc]; },
    myGroup: myGroupId(),
    editable: function (pid, ccx) {
      var p = C.pursuit(pid);
      return !!p && canEditLine(p, ccx);
    },
    /* A goal belongs to our share. Against whole-matter figures, or a
       selection of several cost centres, there is no single goal line
       that means anything. */
    goalCC: (filterOn() || whole || picked.length !== 1) ? null : picked[0]
  });
  h += '<p style="color:var(--dim);font-size:12.5px;margin-top:12px">A row marked down its ' +
    'left edge is one you can change. The rest belong to the liaison on that matter, or to ' +
    'the practice the line is charged to. Click a figure to type over it, or drag the corner ' +
    'of a cell along the row to carry that figure across. Double-click the corner to fill to ' +
    'December.' +
    (whole ? ' A matter row is a sum across cost centres, so there is nothing to type on it ' +
             '— open it and change your own line.' : '') + '</p>';
  return h;
}

/* The whole-matter total: every line of every matter on screen, not
   just the lines charged to the cost centres being looked at. */
function wholeTotal(list) {
  return list.reduce(function (a, p) {
    var m = C.matterMonths(p, null);
    return a + m.total.reduce(function (x, v) { return x + v; }, 0);
  }, 0);                         /* already in thousands, like every figure here */
}

function screenCampaigns() {
  var camps = fCampaigns(C.CAMPAIGNS.slice());
  var h = '<h1 class="pg">Campaigns</h1>' +
    '<p class="pgsub">' + U.plural(camps.length, 'campaign') +
    (filterOn() ? ' of ' + C.CAMPAIGNS.length : '') +
    '. A campaign is credited for a matter only where somebody put it on the matter.</p>';
  var tc = camps.reduce(function (a, m) { return a + m.cost; }, 0);
  var credited = fPursuits(C.PURSUITS.filter(function (p) { return p.campaign; }));
  var cval = credited.reduce(function (a, p) { return a + p.value; }, 0);
  var cwon = credited.filter(function (p) { return p.status === 'won'; })
    .reduce(function (a, p) { return a + p.value; }, 0);
  h += '<div class="grid g4" style="margin-bottom:14px">' +
    U.tile('Spent', money(tc), 'across ' + U.plural(camps.length, 'campaign')) +
    U.tile('Matters credited', String(credited.length), money(cval) + ' of work') +
    U.tile('Won from them', money(cwon),
      credited.filter(function (p) { return p.status === 'won'; }).length + ' signed') +
    U.tile('Contacts reached', String(camps.reduce(function (a, m) {
      return a + m.att.length; }, 0)), 'attendance from HubSpot ' + U.srcChip('hs')) +
    '</div>';
  h += U.table([{h:'Campaign', nm:1}, {h:'Kind'}, {h:'Date'}, {h:'Charged to'}, {h:'Owner'},
                {h:'Cost', n:1}, {h:'Came', n:1}, {h:'Matters', n:1}, {h:'Value credited', n:1}],
    camps.sort(function (a, b) { return Date.parse(b.d) - Date.parse(a.d); })
      .map(function (m) {
        var cr = PF({campaign:m.id});
        return {go:'campaign/' + m.id, cells:[esc(m.nm), esc(m.kind), esc(U.day(m.d)),
          '<span class="src">' + esc(m.cc) + '</span>', R.stfLink(m.owner), money(m.cost),
          String(m.reach.came), String(cr.length),
          money(cr.reduce(function (a, p) { return a + p.value; }, 0))]};
      }), {empty:'No campaign matches that filter.'});
  return h;
}

/* ------------------------------------------------------------------ *
 * Administration                                                      *
 * ------------------------------------------------------------------ */
function screenAdmin() {
  if (SESS.role !== 'group') return R.notFound('page', 'admin');
  var h = '<h1 class="pg">Integrations</h1>' +
    '<p class="pgsub">What feeds this, how often, and when it last ran. Most of what is on ' +
    'every screen arrived without anybody typing it.</p>';
  var bad = C.CONNECTORS.filter(function (x) { return !x.ok; });
  h += '<div class="grid g3" style="margin-bottom:14px">' +
    U.tile('Connectors', String(C.CONNECTORS.length),
      C.CONNECTORS.filter(function (x) { return x.ok; }).length + ' healthy') +
    U.tile('Needs attention', String(bad.length),
      bad.length ? esc(bad[0].nm) : 'Nothing') +
    U.tile('Hand-typed figures', String(Object.keys(C.TYPED).length),
      C.EDITS.length ? 'last by ' + esc((C.staff(C.EDITS[0].who) || {}).nm || C.EDITS[0].who) :
        'Nobody has typed over a month this session.') +
    '</div>';
  h += U.table([{h:'Connector', nm:1}, {h:'What it carries'}, {h:'Direction'}, {h:'Cadence'},
                {h:'Last run'}, {h:'Volume'}, {h:'State'}],
    C.CONNECTORS.map(function (x) {
      return {cells:[esc(x.nm), esc(x.what),
        x.dir === 'in' ? 'Inbound' : x.dir === 'out' ? 'Outbound' : 'Both ways',
        esc(x.cadence), esc(x.last), esc(x.rows),
        x.ok ? '<span class="pill ok">Healthy</span>' :
          '<span class="pill warn">' + esc(x.why) + '</span>']};
    }), {});

  if (C.EDITS.length) {
    h += U.sectionHead('Changes made by hand', U.plural(C.EDITS.length, 'change'));
    h += U.table([{h:'When'}, {h:'Who'}, {h:'What'}, {h:'Was', n:1}, {h:'Now', n:1}],
      C.EDITS.map(function (e) {
        return {cells:[esc(U.day(e.when)), R.stfLink(e.who), esc(e.what),
          typeof e.was === 'number' ? String(e.was) : esc(e.was),
          typeof e.now === 'number' ? String(e.now) : esc(e.now)]};
      }), {});
  }
  return h;
}

function screenLicences() {
  if (SESS.role !== 'group') return R.notFound('page', 'licences');
  var people = C.staffInGroup(myGroupId());
  var full = people.filter(function (s) { return s.tier === 'full'; });
  var rec = people.filter(function (s) { return s.tier === 'record'; });
  var h = '<h1 class="pg">Access and licences</h1>' +
    '<p class="pgsub">Who signs in, who does not, and what each one costs. ' +
    'The tier is a field on the person, not a guess from their grade.</p>' +
    '<div class="card" style="margin-bottom:14px"><b>What a full user may change</b>' +
    '<p class="pgsub" style="margin:6px 0 0">Anybody who signs in can change the forecast ' +
    'line their own work on a matter is charged to &mdash; the person doing the work knows ' +
    'first when next month\u2019s figure is wrong, and making them send it to somebody else ' +
    'is how a forecast goes stale. They cannot touch another practice\u2019s line on the same ' +
    'matter, and they cannot change the matter itself: its status, its team and who is named ' +
    'against it stay with the liaison, the people selling it, and the leaders above them. ' +
    'A liaison changes every line of their own matters. A leader changes any line inside ' +
    'their own scope and none outside it. Record-only people change nothing; they have no ' +
    'account.</p></div>';
  h += '<div class="grid g4" style="margin-bottom:14px">' +
    U.tile('Full users', String(full.length), 'sign in and work in the system') +
    U.tile('Record only', String(rec.length),
      'in the system so hours and billing attribute to them, never sign in') +
    U.tile('Licences needed', String(full.length), 'one each, at the premium tier') +
    U.tile('Licences saved', String(rec.length),
      'There is no read-only tier. Opening the app costs the same whether you type in it or not.') +
    '</div>';
  /* The gap the write rule opens up, in the group's own numbers. A
     sponsor deciding the licence count should see the people it is
     about, not a percentage in a slide. */
  /* RAW: licensing is a fact about the system, not about whose work is on screen */
  var stranded = rec.filter(function (x) { return C.pursuitsFor({person:x.id}).length > 0; });
  if (stranded.length) {
    h += '<div class="card" style="margin-bottom:14px;border-color:#5a4a2a">' +
      '<b>' + stranded.length + ' of these ' + rec.length + ' are on a matter and cannot ' +
      'correct its forecast</b>' +
      '<p class="pgsub" style="margin:6px 0 0">' + stranded.map(function (x) {
        return esc(x.nm) + ' (' + U.plural(C.pursuitsFor({person:x.id}).length, 'matter') + ')';
      }).join(', ') + '. They bill the hours on this work and are the first to know when next ' +
      'month\u2019s figure is wrong, and they have no account to say so with. Licensing them ' +
      'is a cost decision, not a permissions one: the rule already lets anybody who signs in ' +
      'change the line their own work is charged to.</p></div>';
  }
  h += U.table([{h:'Name', nm:1}, {h:'Grade'}, {h:'Cost centre'}, {h:'Reports to'},
                {h:'Access'}, {h:'Why'}],
    people.slice().sort(function (a, b) { return a.nm < b.nm ? -1 : 1; }).map(function (s) {
      return {go:'person/' + s.id, cells:[esc(s.nm), esc(s.gr),
        '<span class="src">' + esc(s.cc) + '</span>',
        s.mgr ? R.stfLink(s.mgr) : 'Group leadership',
        s.tier === 'full' ? '<span class="pill ok">Full user</span>' :
          '<span class="pill dim">Record only</span>',
        s.tier === 'full' ? 'Signs in. Changes the forecast lines their work is charged to.' :
          'Bills hours to matters. Their figures are read by their manager here, ' +
          'and their own hours are in Workday.']};
    }), {});
  return h;
}

/* ------------------------------------------------------------------ *
 * Search                                                              *
 * ------------------------------------------------------------------ */
function search(q) {
  q = q.trim().toLowerCase();
  if (q.length < 2) return [];
  var out = [];
  function m(s) { return String(s).toLowerCase().indexOf(q) > -1; }
  C.ACCOUNTS.forEach(function (a) {
    if (m(a.nm) || m(a.ind)) out.push({h:'account/' + a.id, t:a.nm,
      s:C.ACC_KIND[a.kind].l + ' · ' + a.ind});
  });
  C.CONTACTS.forEach(function (c) {
    if (m(c.nm) || m(c.title)) out.push({h:'contact/' + c.id, t:c.nm,
      s:c.title + ' · ' + C.account(c.acc).nm});
  });
  C.PURSUITS.forEach(function (p) {
    if (m(p.nm) || m(p.id)) out.push({h:'pursuit/' + p.id, t:p.nm,
      s:p.id + ' · ' + C.statusOf(p.status).l + ' · ' + money(p.value)});
  });
  C.STAFF.forEach(function (s) {
    if ((m(s.nm) || m(s.title)) && canSeePerson(s.id)) out.push({h:'person/' + s.id, t:s.nm,
      s:s.title});
  });
  C.CAMPAIGNS.forEach(function (x) {
    if (m(x.nm)) out.push({h:'campaign/' + x.id, t:x.nm, s:x.kind + ' · ' + U.day(x.d)});
  });
  return out.slice(0, 12);
}
function paintSearch() {
  var box = $('qres'), v = $('q').value;
  var hits = search(v);
  if (v.trim().length < 2) { box.className = 'hide'; box.innerHTML = ''; return; }
  box.className = '';
  box.innerHTML = hits.length ? hits.map(function (x) {
    return '<a href="#/' + esc(x.h) + '" data-hit="1">' + esc(x.t) +
      '<span>' + esc(x.s) + '</span></a>';
  }).join('') : '<div class="no">Nothing matches &ldquo;' + esc(v) + '&rdquo;.</div>';
}

/* ------------------------------------------------------------------ *
 * Dialogs                                                             *
 * ------------------------------------------------------------------ */
function modal(title, body, onOK, okLabel) {
  var el = document.createElement('div');
  el.id = 'modal';
  el.style.cssText = 'position:fixed;inset:0;background:rgba(6,8,10,.72);z-index:70;' +
    'display:flex;align-items:center;justify-content:center;padding:24px';
  el.innerHTML = '<div class="card" style="width:520px;max-width:100%;max-height:86vh;overflow:auto;' +
    'border-color:var(--line2)"><h2 class="s" style="margin-bottom:12px">' + esc(title) + '</h2>' +
    '<form id="mform">' + body +
    '<div style="display:flex;gap:10px;margin-top:16px">' +
    '<button class="btn pri" type="submit">' + esc(okLabel || 'Save') + '</button>' +
    '<button class="btn" type="button" id="mcancel">Cancel</button></div></form></div>';
  document.body.appendChild(el);
  var first = el.querySelector('select,input,textarea');
  if (first) first.focus();
  el.querySelector('#mcancel').onclick = closeModal;
  el.onclick = function (e) { if (e.target === el) closeModal(); };
  el.querySelector('#mform').onsubmit = function (e) {
    e.preventDefault();
    var data = {};
    Array.prototype.forEach.call(e.target.elements, function (f) {
      if (f.name) data[f.name] = f.value;
    });
    if (onOK(data) !== false) closeModal();
  };
}
function closeModal() {
  var el = $('modal');
  if (el) el.parentNode.removeChild(el);
}
function toast(msg, isErr) {
  var old = document.querySelector('.toast');
  if (old) old.parentNode.removeChild(old);
  var el = document.createElement('div');
  el.className = 'toast' + (isErr ? ' err' : '');
  el.innerHTML = msg;
  document.body.appendChild(el);
  setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 5200);
}

/* ------------------------------------------------------------------ *
 * Router                                                              *
 * ------------------------------------------------------------------ */
function parse() {
  var raw = (location.hash || '#/home').replace(/^#\/?/, '');
  var qs = {}, qi = raw.indexOf('?');
  if (qi > -1) {
    raw.slice(qi + 1).split('&').forEach(function (kv) {
      var b = kv.split('=');
      qs[decodeURIComponent(b[0])] = decodeURIComponent(b[1] || '');
    });
    raw = raw.slice(0, qi);
  }
  var parts = raw.split('/').filter(Boolean);
  return {page:parts[0] || 'home', id:parts[1] ? decodeURIComponent(parts[1]) : null,
          sub:parts[2] || null, q:qs};
}
var CRUMB = {
  home:'Home', pipeline:'Pipeline', accounts:'Accounts', contacts:'Contacts',
  people:'People', forecast:'Forecast', campaigns:'Campaigns', map:'Relationships',
  admin:'Integrations', licences:'Access and licences',
  goals:'Goals and attainment'
};
function crumbs(r) {
  var bits = ['<a href="#/home">Pursuit</a>'];
  if (r.page === 'account') {
    bits.push('<a href="#/accounts">Accounts</a>');
    var a = C.account(r.id);
    bits.push('<b>' + esc(a ? a.nm : r.id) + '</b>');
  } else if (r.page === 'contact') {
    var c = C.contact(r.id);
    bits.push('<a href="#/contacts">Contacts</a>');
    if (c) bits.push('<a href="#/account/' + c.acc + '">' + esc(C.account(c.acc).nm) + '</a>');
    bits.push('<b>' + esc(c ? c.nm : r.id) + '</b>');
  } else if (r.page === 'person') {
    var s = C.staff(r.id);
    if (SESS.role !== 'member') bits.push('<a href="#/people">People</a>');
    if (s) bits.push('<a href="#/practice/' + s.cc + '">' + esc(C.practiceOf(s.cc).nm) + '</a>');
    bits.push('<b>' + esc(s ? s.nm : r.id) + '</b>');
  } else if (r.page === 'pursuit') {
    var p = C.pursuit(r.id);
    bits.push('<a href="#/pipeline">Pipeline</a>');
    if (p) bits.push('<a href="#/account/' + p.acc + '">' + esc(C.account(p.acc).nm) + '</a>');
    bits.push('<b>' + esc(p ? p.nm : r.id) + '</b>');
  } else if (r.page === 'campaign') {
    var m2 = C.campaign(r.id);
    bits.push('<a href="#/campaigns">Campaigns</a>');
    bits.push('<b>' + esc(m2 ? m2.nm : r.id) + '</b>');
  } else if (r.page === 'practice') {
    var pr = C.practiceOf(r.id);
    if (SESS.role === 'group') {
      bits.push('<a href="#/group/' + myGroupId() + '">' + esc(C.groupOf(myGroupId()).nm) + '</a>');
    }
    bits.push('<b>' + esc(pr ? pr.nm : r.id) + '</b>');
  } else if (r.page === 'group') {
    bits.push('<b>' + esc((C.groupOf(r.id) || {}).nm || r.id) + '</b>');
  } else if (r.page === 'new') {
    var NEWL = {pursuit:'New matter', account:'New account', contact:'New contact'};
    bits.push('<b>' + esc(NEWL[r.id] || 'New record') + '</b>');
  } else {
    bits.push('<b>' + esc(CRUMB[r.page] || r.page) + '</b>');
  }
  return bits.join(' <span style="color:var(--line2)">/</span> ');
}

function render() {
  if (!SESS) return;
  var r = parse(), h;
  try {
    switch (r.page) {
      case 'home':      h = screenHome(); break;
      case 'pipeline':  h = screenPipeline(); break;
      case 'accounts':  h = screenAccounts(); break;
      case 'account':   h = R.screenAccount(r.id); break;
      case 'contacts':  h = screenContacts(); break;
      case 'contact':   h = R.screenContact(r.id); break;
      case 'people':    h = screenPeople(); break;
      case 'person':    h = canSeePerson(r.id) ? R.screenPerson(r.id) :
                            R.notFound('person', r.id); break;
      case 'pursuit':   h = R.screenPursuit(r.id); break;
      case 'campaigns': h = screenCampaigns(); break;
      case 'campaign':  h = R.screenCampaign(r.id); break;
      case 'practice':  h = screenPractice(r.id); break;
      case 'group':     h = screenGroup(r.id); break;
      case 'goals':     h = screenGoals(); break;
      case 'forecast':  h = screenForecast(); break;
      case 'map':       h = R.screenMap(r.q); break;
      case 'admin':     h = screenAdmin(); break;
      case 'licences':  h = screenLicences(); break;
      case 'new':
        h = r.id === 'account' ? R.screenNewAccount(r.q) :
            r.id === 'contact' ? R.screenNewContact(r.q) :
            r.id === 'pursuit' ? R.screenNewPursuit(r.q) : R.notFound('page', r.id);
        break;
      default:          h = R.notFound('page', r.page);
    }
  } catch (err) {
    h = '<h1 class="pg">Something broke</h1><p class="pgsub">' + esc(String(err && err.message)) +
      '</p><pre style="color:var(--dim);font-size:12px;white-space:pre-wrap">' +
      esc(String(err && err.stack || '')) + '</pre>';
    if (root.console) root.console.error(err);
  }
  /* The pages the filter has nothing to say about: a single record is
     already one thing, and the administration screens are about the
     system rather than the work. The bar still shows, so the filter is
     never silently on. */
  var NOFILTER = {person:1, pursuit:1, account:1, contact:1, campaign:1,
                  admin:1, licences:1, 'new':1};
  h = filterNotice(!NOFILTER[r.page]) + h;
  $('view').innerHTML = h;
  $('crumb').innerHTML = crumbs(r);
  $('fbar').innerHTML = filterControl();
  $('fbar').className = filterOn() ? 'on' : '';
  paintChrome();
  window.scrollTo(0, 0);
}

/* ------------------------------------------------------------------ *
 * Events                                                              *
 * ------------------------------------------------------------------ */
function closeMenu() { var m = $('menu'); if (m) m.parentNode.removeChild(m); }

document.addEventListener('click', function (e) {
  var t = e.target;

  var login = t.closest && t.closest('[data-login]');
  if (login) { signIn(login.getAttribute('data-login')); return; }
  if (!SESS) return;

  /* search result picked */
  if (t.closest && t.closest('[data-hit]')) {
    $('q').value = ''; $('qres').className = 'hide'; $('qres').innerHTML = '';
    return;
  }
  /* row click -> navigate, unless a link inside it was the target */
  var row = t.closest && t.closest('[data-go]');
  if (row && !(t.closest('a'))) { location.hash = '#/' + row.getAttribute('data-go'); return; }

  var act = t.closest && t.closest('[data-act]');
  if (act) {
    var k = act.getAttribute('data-act');
    if (k === 'back') { history.back(); return; }
    if (k === 'pscope') { state.pipeScope = act.getAttribute('data-v'); render(); return; }
    if (k === 'pstat') { state.pipeStatus = act.getAttribute('data-v') || null; render(); return; }
    /* The cost-centre picker is a multi-select. Clicking the last one
       off would leave an empty grid saying nothing, so the last one
       standing stays on -- "none" is not a question anybody is asking. */
    if (k === 'fccc') {
      var want = act.getAttribute('data-v');
      var ccs = scopeCCs();
      var cur = (state.fcCCs || []).filter(function (x) { return ccs.indexOf(x) > -1; });
      if (!cur.length || cur.length === ccs.length) cur = [want];
      else if (cur.indexOf(want) > -1) {
        if (cur.length > 1) cur = cur.filter(function (x) { return x !== want; });
      } else cur = cur.concat([want]);
      state.fcCCs = cur;
      render(); return;
    }
    if (k === 'fcall') { state.fcCCs = null; render(); return; }
    if (k === 'fcbasis') {
      state.fcBasis = act.getAttribute('data-v');
      if (state.fcBasis !== 'whole') state.fcOpen = {};
      render(); return;
    }
    if (k === 'fcexp') {
      var pid = act.getAttribute('data-v');
      if (state.fcOpen[pid]) delete state.fcOpen[pid]; else state.fcOpen[pid] = 1;
      render(); return;
    }
    if (k === 'gperiod') { state.gPeriod = act.getAttribute('data-v'); render(); return; }
    if (k === 'gbasis')  { state.gBasis  = act.getAttribute('data-v'); render(); return; }
    if (k === 'gcc')     { state.gCC = act.getAttribute('data-v') || null; render(); return; }
    if (k === 'pperiod') { state.pPeriod = act.getAttribute('data-v'); render(); return; }
    if (k === 'pbasis')  { state.pBasis  = act.getAttribute('data-v'); render(); return; }
    if (k === 'prole')   { state.pRole   = act.getAttribute('data-v'); render(); return; }
    if (k === 'fmode')  { setFilter(state.fPerson, act.getAttribute('data-v')); return; }
    if (k === 'fclear') { setFilter('', 'any'); return; }
    if (k === 'retag') { dlgRetag(act.getAttribute('data-id')); return; }
    if (k === 'status') { dlgStatus(act.getAttribute('data-id')); return; }
    if (k === 'addteam') { dlgAddTeam(act.getAttribute('data-id')); return; }
    if (k === 'addcontact') { dlgAddContact(act.getAttribute('data-id')); return; }
    if (k === 'log') {
      dlgLog(act.getAttribute('data-acc'), act.getAttribute('data-pursuit'),
             act.getAttribute('data-with'));
      return;
    }
  }
  /* map tag filter */
  var tag = t.closest && t.closest('[data-tag]');
  if (tag) {
    var key = tag.getAttribute('data-tag');
    if (key === '*') state.mapTags = null;
    else {
      var cur = state.mapTags ? state.mapTags.slice() :
        C.TAGS.map(function (x) { return x.k; }).concat(['none']);
      var i = cur.indexOf(key);
      if (i > -1) cur.splice(i, 1); else cur.push(key);
      state.mapTags = cur.length ? cur : null;
    }
    render();
    return;
  }
  /* who menu */
  if (t.closest && t.closest('#whobtn')) {
    if ($('menu')) { closeMenu(); return; }
    var m = me(), el = document.createElement('div');
    el.id = 'menu';
    el.innerHTML = '<div class="hd"><div class="nm">' + esc(m.nm) + '</div>' +
      '<div class="rl">' + esc(m.title) + '</div>' +
      '<div class="em">' + esc(m.nm.toLowerCase().replace(/[^a-z]/g, '.') +
        '@thefirm.example') + '</div></div>' +
      '<button data-act="back" data-nav="person">My own page</button>' +
      '<button data-nav="switch">Sign in as somebody else</button>' +
      '<button data-nav="out">Sign out</button>';
    document.body.appendChild(el);
    el.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-nav]');
      if (!b) return;
      var n = b.getAttribute('data-nav');
      closeMenu();
      if (n === 'person') location.hash = '#/person/' + SESS.id;
      if (n === 'out' || n === 'switch') signOut();
    });
    return;
  }
  if ($('menu') && !(t.closest && t.closest('#menu'))) closeMenu();
  if ($('qres') && !(t.closest && (t.closest('#qres') || t.closest('#q')))) {
    $('qres').className = 'hide';
  }

  /* new button */
  if (t.closest && t.closest('#newbtn')) {
    modal('What are you creating?',
      '<div class="fld"><label for="m-what">Record</label><select id="m-what" name="what">' +
      '<option value="pursuit">A matter &mdash; a pursuit or a signed engagement</option>' +
      '<option value="contact">A contact at an account</option>' +
      '<option value="account">An account &mdash; a client, a law firm, an insurer</option>' +
      '</select></div>', function (d) { location.hash = '#/new/' + d.what; });
    return;
  }

  /* a forecast cell -- but not its fill handle, which is a drag */
  if (t.closest && t.closest('[data-fill]')) return;
  var cell = t.closest && t.closest('[data-edit]');
  if (cell) { editCell(cell); return; }
}, false);

/* ---- fill handle: drag, and double-click to run to December -------- */
document.addEventListener('pointerdown', function (e) {
  var h = e.target.closest && e.target.closest('[data-fill]');
  if (h) fillStart(h, e);
}, false);
document.addEventListener('pointermove', fillMove, false);
document.addEventListener('pointerup', fillEnd, false);
document.addEventListener('pointercancel', fillEnd, false);

document.addEventListener('dblclick', function (e) {
  var h = e.target.closest && e.target.closest('[data-fill]');
  if (!h) return;
  e.preventDefault();
  var ref = h.getAttribute('data-fill').split('|');
  var td = h.closest('td');
  fillRun(ref[0], ref[1], +ref[2], C.MONTHS.length - 1, +(td.getAttribute('data-v') || 0));
}, false);

document.addEventListener('input', function (e) {
  if (e.target.id === 'q') paintSearch();
}, false);

document.addEventListener('change', function (e) {
  if (e.target.id === 'mapacc') {
    location.hash = '#/map' + (e.target.value ? '?acc=' + encodeURIComponent(e.target.value) : '');
  }
  if (e.target.id === 'fsel') { setFilter(e.target.value, null); }
}, false);

document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape') { closeModal(); closeMenu(); $('qres').className = 'hide'; }
  if (e.key === 'Enter' && e.target.hasAttribute && e.target.hasAttribute('data-edit')) {
    editCell(e.target);
  }
  /* A drag is unreachable without a pointer, so the same job has a key:
     shift with an arrow carries the figure that way, shift-End to the
     end of the row. */
  if (e.shiftKey && e.target.hasAttribute && e.target.hasAttribute('data-edit')) {
    var K = {ArrowRight:1, ArrowLeft:-1, End:0, Home:0};
    if (!(e.key in K)) return;
    e.preventDefault();
    var ref = e.target.getAttribute('data-edit').split('|');
    var from = +ref[2];
    var to = e.key === 'End' ? C.MONTHS.length - 1
           : e.key === 'Home' ? 0
           : from + K[e.key];
    fillRun(ref[0], ref[1], from, Math.max(0, Math.min(C.MONTHS.length - 1, to)),
            +(e.target.getAttribute('data-v') || 0));
  }
}, false);

document.addEventListener('submit', function (e) {
  var f = e.target.closest && e.target.closest('[data-form]');
  if (!f) return;
  e.preventDefault();
  var kind = f.getAttribute('data-form'), d = {};
  Array.prototype.forEach.call(f.elements, function (x) { if (x.name) d[x.name] = x.value.trim(); });
  if (kind === 'account') {
    if (!d.nm) { toast('An account needs a name.', true); return; }
    var a = C.addAccount(d);
    C.addActivity({acc:a.id, k:'note', s:'me', who:[SESS.id],
      w:'Account created by hand by ' + me().nm + '.'});
    toast('<b>' + esc(a.nm) + '</b> created. It is on the relationship map now.');
    location.hash = '#/account/' + a.id;
  } else if (kind === 'contact') {
    if (!d.nm) { toast('A contact needs a name.', true); return; }
    if (!d.acc) { toast('Pick the account they work for.', true); return; }
    var c = C.addContact(d);
    C.addActivity({acc:c.acc, k:'note', s:'me', who:[SESS.id], with:[c.id],
      w:'Contact created by hand by ' + me().nm + '. Buying role: ' + C.tagOf(c.tag).l + '.'});
    toast('<b>' + esc(c.nm) + '</b> added to ' + esc(C.account(c.acc).nm) + '.');
    location.hash = '#/contact/' + c.id;
  } else if (kind === 'pursuit') {
    if (!d.nm) { toast('A matter needs a name.', true); return; }
    var v = +d.value, mo = +d.months, st = +d.start;
    if (!(v > 0)) { toast('Give the matter a value in $ thousands.', true); return; }
    if (!(mo > 0)) { toast('Say how many months it runs.', true); return; }
    var p = C.addPursuit({nm:d.nm, acc:d.acc, cc:d.cc, liaison:d.liaison, status:d.status,
      value:v, months:mo, start:st, campaign:d.campaign || null, svc:d.svc || undefined,
      next:d.next || undefined});
    C.addActivity({acc:p.acc, p:p.id, k:'note', s:'me', who:[SESS.id],
      w:'Pursuit opened by hand by ' + me().nm + ', ' + money(p.value) + ' over ' +
        U.plural(p.months, 'month') + '.'});
    toast('<b>' + esc(p.id) + '</b> opened. The monthly figures were spread from the value and ' +
      'the dates &mdash; type over any of them.');
    location.hash = '#/pursuit/' + p.id;
  }
}, false);

window.addEventListener('hashchange', render);

/* ---- editing a forecast cell ---------------------------------------- */
function editCell(td) {
  if (td.querySelector('input')) return;
  var ref = td.getAttribute('data-edit').split('|');
  var pid = ref[0], cc = ref[1], mi = +ref[2];
  var p = C.pursuit(pid);
  if (!p) return;
  if (!canEditLine(p, cc)) {
    var mine = editableCCs(p);
    toast(mine.length
      ? 'That line is charged to <b>' + esc(C.ccLabel(cc)) + '</b>, which is not yours. You ' +
        'can change ' + mine.map(function (x) { return '<b>' + esc(C.ccLabel(x)) + '</b>'; })
          .join(' and ') + ' on this matter, and <b>' + esc(C.staff(p.liaison).nm) +
        '</b>, the liaison, can change any of it.'
      : 'That figure belongs to <b>' + esc(C.staff(p.liaison).nm) + '</b>, the liaison on ' +
        esc(p.nm) + ', and to whoever is charged to the line. You can see it; it is not ' +
        'yours to change.', true);
    return;
  }
  var was = td.textContent.trim() === '·' ? '' : td.textContent.trim();
  td.className += ' ed';
  td.innerHTML = '<input type="number" min="0" step="1" value="' + esc(was) + '">';
  var inp = td.querySelector('input');
  inp.focus(); inp.select();
  function done(save) {
    var v = inp.value;
    if (save && v !== '' && !isNaN(+v)) {
      var res = C.setTyped(pid, cc, mi, +v, SESS.id);
      if (!res.ok) { toast(esc(res.why), true); }
      else { toast('Set ' + esc(C.MONTHS[mi].l) + ' on ' + esc(p.nm) + ', ' + esc(cc) +
        ', to <b>$' + Math.round(+v) + 'K</b>.'); }
    }
    render();
  }
  inp.onblur = function () { done(true); };
  inp.onkeydown = function (ev) {
    if (ev.key === 'Enter') { ev.preventDefault(); inp.onblur = null; done(true); }
    if (ev.key === 'Escape') { ev.preventDefault(); inp.onblur = null; done(false); }
  };
}

/* ---- dragging a figure across a row --------------------------------- *
 * Typing the same number into nine cells is nine chances to mistype it.
 * The gesture is the spreadsheet one -- grab the corner of a cell and
 * pull it along the row -- because that is the one people already have
 * in their hands, and a forecast is the kind of thing that genuinely is
 * flat for months at a stretch.
 *
 * Closed months inside the run are skipped, not refused: dragging from
 * March back to January should fill what is open and say what it left
 * alone. The write goes through C.setTypedRange, so every month lands
 * in the edit log on its own and can be argued with on its own.         */
var FILL = null;

function fillCells(row) {
  return Array.prototype.filter.call(row.querySelectorAll('td[data-edit]'), function (td) {
    return true;
  });
}
function fillIndexOf(td) { return +td.getAttribute('data-edit').split('|')[2]; }

/* One marquee round the run, not a box round each cell: the ends are
   marked separately so the range reads as a single selection. */
function fillPaint(row, lo, hi) {
  Array.prototype.forEach.call(row.querySelectorAll('td'), function (td) {
    td.classList.remove('fillto'); td.classList.remove('fillA'); td.classList.remove('fillZ');
  });
  var inRun = fillCells(row).filter(function (td) {
    var j = fillIndexOf(td);
    return j >= lo && j <= hi;
  });
  inRun.forEach(function (td) { td.classList.add('fillto'); });
  if (inRun.length) {
    inRun[0].classList.add('fillA');
    inRun[inRun.length - 1].classList.add('fillZ');
  }
}

function fillStart(handle, ev) {
  var td = handle.closest('td'), row = td.closest('tr');
  var ref = handle.getAttribute('data-fill').split('|');
  var p = C.pursuit(ref[0]);
  if (!p || !canEditLine(p, ref[1])) return;
  FILL = {pid:ref[0], cc:ref[1], from:+ref[2], to:+ref[2], row:row,
          v:+(td.getAttribute('data-v') || 0), moved:false};
  row.classList.add('filling');
  fillPaint(row, FILL.from, FILL.from);
  if (handle.setPointerCapture && ev.pointerId !== undefined) {
    try { handle.setPointerCapture(ev.pointerId); } catch (e) {}
  }
  ev.preventDefault();
}

function fillMove(ev) {
  if (!FILL) return;
  var el = document.elementFromPoint(ev.clientX, ev.clientY);
  var td = el && el.closest && el.closest('td[data-edit]');
  if (!td || td.closest('tr') !== FILL.row) return;
  var j = fillIndexOf(td);
  if (j === FILL.to) return;
  FILL.to = j;
  FILL.moved = true;
  fillPaint(FILL.row, Math.min(FILL.from, j), Math.max(FILL.from, j));
}

function fillEnd() {
  if (!FILL) return;
  var f = FILL;
  FILL = null;
  f.row.classList.remove('filling');
  Array.prototype.forEach.call(f.row.querySelectorAll('td'), function (td) {
    td.classList.remove('fillto');
  });
  if (!f.moved || f.to === f.from) return;
  fillRun(f.pid, f.cc, f.from, f.to, f.v);
}

/* Shared by the drag and the double-click, so the two cannot drift. */
function fillRun(pid, cc, from, to, v) {
  var p = C.pursuit(pid);
  if (!p || !canEditLine(p, cc)) return;
  var res = C.setTypedRange(pid, cc, from, to, v, SESS.id);
  if (!res.ok) { toast(esc(res.why), true); render(); return; }
  var ms = res.months;
  if (!ms.length) {
    toast('Nothing to fill: every month in that run is closed.', true);
    render(); return;
  }
  toast('Set <b>$' + Math.round(v) + 'K</b> across ' +
    esc(C.MONTHS[ms[0]].l) + (ms.length > 1 ? ' to ' + esc(C.MONTHS[ms[ms.length - 1]].l) : '') +
    ' on ' + esc(p.nm) + ', ' + esc(cc) + ' — ' + U.plural(ms.length, 'month') + '.' +
    (res.closed.length
      ? ' ' + U.plural(res.closed.length, 'closed month') + ' left alone.' : ''));
  render();
}

/* ---- the small dialogs ---------------------------------------------- */
function dlgRetag(id) {
  var c = C.contact(id);
  if (!c) return;
  modal('Buying role for ' + c.nm,
    '<div class="fld"><div class="h">What part does this person play in a decision? ' +
    'Nothing supplies this; somebody who was in the room has to say.</div>' +
    '<select name="tag">' +
    C.TAGS.concat([C.TAG_NONE]).map(function (t) {
      return '<option value="' + t.k + '"' + (t.k === c.tag ? ' selected' : '') + '>' +
        esc(t.l) + ' \u00b7 ' + esc(t.note) + '</option>';
    }).join('') + '</select></div>', function (d) {
      var was = C.tagOf(c.tag).l;
      C.setTag(id, d.tag);
      C.addActivity({acc:c.acc, k:'note', s:'me', who:[SESS.id], with:[id],
        w:'Buying role changed from ' + was + ' to ' + C.tagOf(d.tag).l + ' by ' + me().nm + '.'});
      toast('<b>' + esc(c.nm) + '</b> is now ' + esc(C.tagOf(d.tag).l) +
        '. The map has recoloured.');
      render();
    }, 'Set the role');
}
function dlgStatus(id) {
  var p = C.pursuit(id);
  if (!p) return;
  if (!canEdit(p)) {
    toast('The status of <b>' + esc(p.nm) + '</b> belongs to ' + esc(C.staff(p.liaison).nm) + '.', true);
    return;
  }
  modal('Status of ' + p.nm,
    '<div class="fld"><select name="status">' + C.STATUS.map(function (s) {
      return '<option value="' + s.k + '"' + (s.k === p.status ? ' selected' : '') + '>' +
        esc(s.l) + ' \u00b7 ' + esc(s.note) + '</option>';
    }).join('') + '</select>' +
    '<div class="h" style="margin:8px 0 0">Moving it to Won turns its remaining months from ' +
    'pipeline into backlog on every screen that counts them.</div></div>', function (d) {
      var was = C.statusOf(p.status).l;
      C.setStatus(id, d.status, SESS.id);
      C.addActivity({acc:p.acc, p:p.id, k:'note', s:'me', who:[SESS.id],
        w:'Status moved from ' + was + ' to ' + C.statusOf(d.status).l + ' by ' + me().nm + '.'});
      toast('<b>' + esc(p.nm) + '</b> moved from ' + esc(was) + ' to ' +
        esc(C.statusOf(d.status).l) + '.');
      render();
    }, 'Move it');
}
function dlgAddTeam(id) {
  var p = C.pursuit(id);
  if (!p) return;
  var avail = scopeStaff().filter(function (i) { return !C.onTeam(p, i); });
  if (!avail.length) { toast('Everybody you can see is already on it.', true); return; }
  modal('Add somebody to ' + p.nm,
    '<div class="fld"><label>Person</label><select name="id">' +
    avail.map(function (i) {
      var s = C.staff(i);
      return '<option value="' + i + '">' + esc(s.nm + ' \u00b7 ' + s.title) + '</option>';
    }).join('') + '</select></div>' +
    '<div class="fld"><label>Their part</label><select name="r">' +
    '<option value="delivery">Delivery -- bills the hours</option>' +
    '<option value="pursuit">Pursuit team -- accountable alongside the liaison</option>' +
    '</select></div>', function (d) {
      C.addTeamMember(id, d.id, d.r);
      toast('<b>' + esc(C.staff(d.id).nm) + '</b> added to ' + esc(p.nm) + '.');
      render();
    }, 'Add them');
}
function dlgAddContact(id) {
  var p = C.pursuit(id);
  if (!p) return;
  var avail = C.CONTACTS.filter(function (c) { return p.contacts.indexOf(c.id) < 0; });
  modal('Add a contact to ' + p.nm,
    '<div class="fld"><label>Contact</label><select name="id">' +
    avail.sort(function (a, b) { return a.nm < b.nm ? -1 : 1; }).map(function (c) {
      return '<option value="' + esc(c.id) + '">' + esc(c.nm + ' \u00b7 ' + c.title + ', ' +
        C.account(c.acc).nm) + '</option>';
    }).join('') + '</select>' +
    '<div class="h" style="margin:8px 0 0">Not there? ' +
    '<a href="#/new/contact?acc=' + esc(p.acc) + '">Create the contact first</a>.</div></div>',
    function (d) {
      C.linkContact(id, d.id);
      toast('<b>' + esc(C.contact(d.id).nm) + '</b> added to ' + esc(p.nm) + '.');
      render();
    }, 'Add them');
}
function dlgLog(accId, pid, withId) {
  var a = C.account(accId);
  modal('Log something against ' + (a ? a.nm : 'this account'),
    '<div class="fld"><label>What happened</label>' +
    '<textarea name="w" required placeholder="A sentence. Who, what, and what comes of it."></textarea></div>' +
    '<div class="frow">' +
    '<div class="fld"><label>Kind</label><select name="k">' +
    Object.keys(C.ACT_KINDS).filter(function (k) { return k !== 'invoice' && k !== 'news'; })
      .map(function (k) {
        return '<option value="' + k + '"' + (k === 'meeting' ? ' selected' : '') + '>' +
          esc(C.ACT_KINDS[k].l) + '</option>';
      }).join('') + '</select></div>' +
    '<div class="fld"><label>With</label><select name="with">' +
    '<option value="">Nobody in particular</option>' +
    C.contactsFor(accId).map(function (c) {
      return '<option value="' + esc(c.id) + '"' + (c.id === withId ? ' selected' : '') + '>' +
        esc(c.nm) + '</option>';
    }).join('') + '</select></div></div>', function (d) {
      if (!d.w) { toast('Say what happened.', true); return false; }
      C.addActivity({acc:accId, p:pid || null, k:d.k, s:'me', who:[SESS.id],
        with:d.with ? [d.with] : [], w:d.w});
      toast('Logged.');
      render();
    }, 'Log it');
}

/* ------------------------------------------------------------------ *
 * Boot                                                                *
 * ------------------------------------------------------------------ */
root.APP = {sess:sess, me:me, sessionId:function () { return SESS.id; },
            filterOn:filterOn, filterSet:filterSet, filterWho:filterWho,
            setFilter:setFilter, filterPool:filterPool,
            scopeCCs:scopeCCs, scopeStaff:scopeStaff,
            scopePursuits:scopePursuits, canEdit:canEdit, canEditLine:canEditLine,
            editableCCs:editableCCs, canSeePerson:canSeePerson,
            state:state, render:render, toast:toast, LOGINS:LOGINS, signIn:signIn,
            search:search, fillRun:fillRun};

paintLogins();
(function () {
  /* ?as=<account> signs straight in, so a link can be sent that lands on
     one role's view. Sessions otherwise survive a reload but not a new
     tab, which is what sessionStorage gives and is the right lifetime
     for something nobody should mistake for a real sign-in. */
  var want = null;
  var m = /[?&]as=([a-z-]+)/.exec(location.search || '');
  if (m) want = m[1];
  if (!want) {
    try { want = sessionStorage.getItem('pursuit.sess'); } catch (e) {}
  }
  if (want && LOGINS.some(function (l) { return l.id === want; })) signIn(want);

  /* ?f=<person>&fm=<reading> opens on a filtered view, so "here is
     R. Iyer's book" can be sent as a link rather than described. It
     goes through setFilter, so a link naming somebody outside the
     recipient's scope is refused the same as picking them would be --
     a URL is not a way around the ceiling either. */
  if (SESS) {
    var fp = /[?&]f=([a-z-]+)/.exec(location.search || '');
    var fm = /[?&]fm=(any|liaison|team|activity)/.exec(location.search || '');
    if (fp) setFilter(fp[1], fm ? fm[1] : 'any');
  }
})();
})(typeof window !== 'undefined' ? window : globalThis);
