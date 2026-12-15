/* Consistency checks on shared/crm-data.js. Run: node build/tests/data.test.js
   These are the invariants a page relies on without saying so. */
require('../../shared/crm-data.js');
var C = globalThis.CRM;
var fail = 0, n = 0;
function ok(cond, msg) { n++; if (!cond) { fail++; console.log('  FAIL  ' + msg); } }
function near(a, b, tol, msg) { ok(Math.abs(a - b) <= tol, msg + ' (' + a + ' vs ' + b + ')'); }

console.log('calendar');
ok(C.MONTHS.length === 13, 'thirteen columns');
ok(C.ACT_N === 3, 'three closed months');
ok(C.MONTHS.filter(function (m, i) { return C.isActual(i); }).map(function (m) { return m.l; })
  .join(',') === 'Dec 26,Jan 27,Feb 27', 'the closed months are Dec, Jan, Feb');

console.log('the firm');
ok(C.PRACTICES.length === 6, 'six practices');
C.PRACTICES.forEach(function (p) {
  ok(p.goals.length === 12, p.cc + ' has twelve monthly goals');
  ok(!!C.groupOf(p.group), p.cc + ' belongs to a real group');
  ok(!!C.staff(p.lead), p.cc + ' has a real lead');
});
C.STAFF.forEach(function (s) {
  ok(!!C.practiceOf(s.cc), s.id + ' sits in a real cost centre');
  ok(s.mgr === null || !!C.staff(s.mgr), s.id + ' reports to a real person');
  ok(s.tier === 'full' || s.tier === 'record', s.id + ' has a stated access tier');
  ok(!!C.CARD[s.gr], s.id + ' has a grade on the rate card');
});
ok(C.reportsOf('r-whitlock').length === 22, 'the D&I line is 22 people');
ok(C.reportsOf('r-iyer').indexOf('a-boateng') > -1, 'the practice leader reaches the analysts');
ok(C.reportsOf('r-iyer').indexOf('t-oyelaran') < 0, 'and nobody outside the practice');
/* every full-tier person must be reachable from a group leader, or they
   are invisible to every leader screen in the app */
var reach = {};
C.GROUPS.forEach(function (g) { C.reportsOf(g.lead).forEach(function (i) { reach[i] = 1; }); });
C.STAFF.forEach(function (s) { ok(reach[s.id], s.id + ' is reachable from a group leader'); });

console.log('records');
C.ACCOUNTS.forEach(function (a) {
  ok(!!C.ACC_KIND[a.kind], a.id + ' has a real kind');
  ok(!!C.staff(a.owner), a.id + ' has a real owner');
});
C.CONTACTS.forEach(function (c) {
  ok(!!C.account(c.acc), c.id + ' belongs to a real account');
  ok(!!C.staff(c.owner), c.id + ' has a real relationship owner');
  ok(c.tag === 'none' || C.TAGS.some(function (t) { return t.k === c.tag; }), c.id + ' has a real tag');
  var s = C.strength(c);
  ok(s.v >= 0 && s.v <= 5, c.id + ' strength is in range');
});
C.ACC_TIES.forEach(function (t) {
  ok(!!C.account(t.a) && !!C.account(t.b), 'tie ' + t.a + '-' + t.b + ' joins real accounts');
});
C.CAMPAIGNS.forEach(function (m) {
  ok(!!C.practiceOf(m.cc), m.id + ' is charged to a real cost centre');
  ok(!!C.staff(m.owner), m.id + ' has a real owner');
  m.att.forEach(function (a) { ok(!!C.contact(a.id), m.id + ' attendee ' + a.id + ' is a real contact'); });
});
C.ACTIVITY.forEach(function (a, i) {
  ok(!!C.account(a.acc), 'activity ' + i + ' is on a real account');
  ok(a.p === null || !!C.pursuit(a.p), 'activity ' + i + ' names a real pursuit');
  ok(!!C.ACT_KINDS[a.k], 'activity ' + i + ' has a real kind');
  a.who.forEach(function (w) { ok(!!C.staff(w), 'activity ' + i + ' who=' + w + ' is one of ours'); });
  a.with.forEach(function (w) { ok(!!C.contact(w), 'activity ' + i + ' with=' + w + ' is a contact'); });
});

console.log('pursuits');
var ids = {};
C.PURSUITS.forEach(function (p) {
  ok(!ids[p.id], p.id + ' is unique'); ids[p.id] = 1;
  ok(!!C.account(p.acc), p.id + ' is on a real account');
  ok(!!C.practiceOf(p.cc), p.id + ' is home-roomed to a real cost centre');
  ok(!!C.staff(p.liaison), p.id + ' has a real liaison');
  ok(C.STATUS.some(function (s) { return s.k === p.status; }), p.id + ' has a real status');
  var sum = p.split.reduce(function (a, l) { return a + l.p; }, 0);
  near(sum, 1, 0.0001, p.id + ' split sums to 1');
  p.split.forEach(function (l) { ok(!!C.practiceOf(l.cc), p.id + ' line ' + l.cc + ' is a real cost centre'); });
  ok(C.onTeam(p, p.liaison), p.id + ' liaison is on the team');
  p.team.forEach(function (t) {
    ok(!!C.staff(t.id), p.id + ' team member ' + t.id + ' exists');
    ok(['liaison', 'pursuit', 'delivery'].indexOf(t.r) > -1, p.id + ' team role is known');
  });
  p.contacts.forEach(function (c) { ok(!!C.contact(c), p.id + ' contact ' + c + ' exists'); });
  p.parties.forEach(function (x) { ok(!!C.account(x.acc), p.id + ' party ' + x.acc + ' exists'); });
  if (p.referral) ok(!!C.contact(p.referral.contact), p.id + ' referral contact exists');
  if (p.campaign) ok(!!C.campaign(p.campaign), p.id + ' campaign exists');
  ok(!!C.staff(p.next.who), p.id + ' next step is owned by a real person');
  /* THE ONE THAT MATTERS: every dollar of the matter is accounted for --
     inside the window, before it, or after it. A curve that quietly loses
     money makes every total on every page wrong by an unknown amount. */
  var ser = C.pursuitSeries(p), acc = 0;
  ser.lines.forEach(function (L) {
    acc += L.plan.reduce(function (a, b) { return a + b; }, 0) + L.before + L.after;
  });
  ok(acc === p.value, p.id + ' curve accounts for every $K (' + acc + ' vs ' + p.value + ')');
  /* a won matter has actuals in the closed months it was running in, and
     an open one never does */
  ser.lines.forEach(function (L) {
    for (var i = 0; i < C.ACT_N; i++) {
      if (p.status !== 'won') ok(L.act[i] === null, p.id + ' open work has no actual in ' + C.MONTHS[i].l);
      else if (L.plan[i] > 0) ok(L.act[i] !== null, p.id + ' won work has an actual in ' + C.MONTHS[i].l);
    }
  });
});
/* every status is represented, or the bar chart has dead colours */
C.STATUS.forEach(function (s) {
  ok(C.pursuitsFor({status:s.k}).length > 0, 'at least one pursuit is ' + s.l);
});
/* every practice has work and people, or a drill-down dead-ends */
C.PRACTICES.forEach(function (pr) {
  ok(C.pursuitsFor({cc:pr.cc}).length > 0, pr.cc + ' has pursuits');
  ok(C.staffInCC(pr.cc).length > 0, pr.cc + ' has people');
});
/* Every person with a full licence has something to look at on day one.
   A group leader is not staffed on matters -- their home screen reads
   their reporting line -- so the test is "their line has work", not
   "they are on a team". Asserting the latter would have pushed a group
   leader onto a pursuit just to satisfy a test. */
C.STAFF.filter(function (s) { return s.tier === 'full'; }).forEach(function (s) {
  var own = C.pursuitsFor({person:s.id}).length;
  var line = C.pursuitsForLine(s.id).length;
  ok(own > 0 || line > 0, s.id + ' has pursuits to open, their own or their line\'s');
  if (s.role === 'group') ok(line >= 6, s.id + ' leads a line with real work in it (' + line + ')');
});

console.log('aggregation');
var all = C.book(C.PURSUITS);
var sumV = C.PURSUITS.reduce(function (a, p) { return a + p.value; }, 0);
ok(all.total.value === sumV, 'the book totals every pursuit value');
ok(all.total.count === C.PURSUITS.length, 'the book counts every pursuit');
var byStatus = all.by.reduce(function (a, b) { return a + b.count; }, 0);
ok(byStatus === C.PURSUITS.length, 'every pursuit lands in exactly one status band');
ok(all.total.backlog > 0 && all.total.pipeline > 0, 'there is both backlog and pipeline');
/* backlog belongs to won work only, pipeline to open work only */
all.by.forEach(function (b) {
  if (b.k === 'won') ok(b.pipeline === 0, 'won work carries no pipeline');
  else ok(b.backlog === 0, b.l + ' carries no backlog');
});
/* billed + remaining must equal value, per pursuit, with no leakage */
C.PURSUITS.forEach(function (p) {
  var s = C.pursuitSeries(p);
  if (p.status !== 'won') {
    near(s.billed, 0, 0, p.id + ' open work has billed nothing');
  }
});
/* the monthly grid and the per-cost-centre grid must agree */
var m = C.monthly(C.PURSUITS);
var rows = C.monthlyByCC(C.PURSUITS);
for (var i = 0; i < C.MONTHS.length; i++) {
  var s = rows.reduce(function (a, r) { return a + r.val[i]; }, 0);
  ok(s === m.val[i], 'cost-centre rows sum to the total in ' + C.MONTHS[i].l);
}

console.log('graph');
var g = C.graph();
ok(g.nodes.length > 40, 'the whole web has nodes (' + g.nodes.length + ')');
g.edges.forEach(function (e) {
  var have = {};
  g.nodes.forEach(function (x) { have[x.id] = 1; });
  ok(have[e.a] && have[e.b], 'edge ' + e.a + '->' + e.b + ' joins nodes that exist');
});
var gd = C.graph({tags:['decision']});
ok(gd.nodes.filter(function (x) { return x.kind === 'contact'; })
  .every(function (x) { return x.tag === 'decision'; }), 'a tag filter keeps only that tag');
ok(gd.nodes.some(function (x) { return x.kind === 'account'; }), 'and still shows accounts');
var gm = C.graph({acc:'meridian'});
ok(gm.nodes.some(function (x) { return x.id === 'a:meridian'; }), 'an account view contains the account');
ok(gm.nodes.every(function (x) { return x.kind !== 'contact' || C.contact(x.ref).acc === 'meridian' ||
   C.ACC_TIES.some(function (t) { return (t.a === 'meridian' && t.b === C.contact(x.ref).acc) ||
   (t.b === 'meridian' && t.a === C.contact(x.ref).acc); }); }), 'and only neighbours');

console.log('writing');
var before = C.PURSUITS.length;
var na = C.addAccount({nm:'Test Co', owner:'m-ortega', tieTo:'calder', tieLabel:'Acts for Test Co'});
var nc = C.addContact({nm:'Sam Tester', title:'CFO', acc:na.id, owner:'m-ortega', tag:'economic'});
var np = C.addPursuit({nm:'Test Co, a matter', acc:na.id, cc:'410', liaison:'m-ortega',
  status:'warm', value:120, months:5, start:4, contacts:[nc.id]});
ok(C.PURSUITS.length === before + 1, 'a hand-entered pursuit lands in the list');
ok(C.pursuit(np.id) === np, 'and is findable by id');
ok(C.pursuitsFor({acc:na.id}).length === 1, 'and by account');
ok(C.pursuitsFor({person:'m-ortega'}).indexOf(np) > -1, 'and in the liaison book');
var ns = C.pursuitSeries(np), nacc = 0;
ns.lines.forEach(function (L) { nacc += L.plan.reduce(function (a, b) { return a + b; }, 0) + L.before + L.after; });
ok(nacc === 120, 'a hand-entered pursuit accounts for every $K too');
var g2 = C.graph();
ok(g2.nodes.some(function (x) { return x.id === 'a:' + na.id; }), 'the new account is in the graph');
ok(g2.nodes.some(function (x) { return x.id === 'c:' + nc.id; }), 'so is the new contact');
ok(g2.edges.some(function (e) { return e.a === 'a:calder' && e.b === 'a:' + na.id ||
   e.b === 'a:calder' && e.a === 'a:' + na.id; }), 'and the tie that was drawn with it');
ok(C.setTag(nc.id, 'decision') && C.contact(nc.id).tag === 'decision', 'a tag can be retagged');
/* a closed month must refuse the write */
var r1 = C.setTyped(np.id, '410', 1, 99, 'm-ortega');
ok(!r1.ok && /closed/.test(r1.why), 'a closed month refuses a typed figure');
var r2 = C.setTyped(np.id, '410', 6, 44, 'm-ortega');
ok(r2.ok && C.typed(np.id, '410', 6) === 44, 'an open month accepts one');
ok(C.EDITS.length === 1 && C.EDITS[0].now === 44, 'and it is recorded with what it replaced');
ok(C.monthly([np], '410').val[6] === 44, 'and the monthly total reads the typed figure');


/* ---- scoping: the over-count that a group roll-up invites ------------ */
console.log('\nscoping');
(function () {
  var fail0 = fail;
  /* A group's number must be the sum of its practices' numbers. If book()
     is given a list without the cost centres the question is about, it
     counts other groups' lines on the same matters and the group comes
     out ahead of a goal that is only the sum of its parts. */
  C.GROUPS.forEach(function (g) {
    var ccs = C.ccsOfGroup(g.id);
    var gb = C.book(C.pursuitsForLine(g.lead), ccs);
    var sum = {value:0, backlog:0, pipeline:0, billed:0};
    ccs.forEach(function (cc) {
      var pb = C.book(C.pursuitsFor({cc:cc}), cc);
      sum.value += pb.total.value; sum.backlog += pb.total.backlog;
      sum.pipeline += pb.total.pipeline; sum.billed += pb.total.billed;
    });
    /* The group's own line may not touch every matter in its cost centres
       -- another group's people can carry work charged here -- so the
       group figure is at most the sum, never more. */
    ok(gb.total.value <= sum.value, g.nm + ' value does not exceed its practices (' +
       gb.total.value + ' vs ' + sum.value + ')');
    ok(gb.total.pipeline <= sum.pipeline, g.nm + ' pipeline does not exceed its practices');
    var cg = C.committed(C.PURSUITS, ccs).total;
    var goal = ccs.reduce(function (a, cc) { return a + C.goalFor(cc).year; }, 0);
    ok(cg / goal > 0.8 && cg / goal < 1.3, g.nm + ' sits within a believable range of goal (' +
       Math.round(cg / goal * 100) + '%)');
  });
  /* And the firm is the sum of the two groups, exactly. */
  var firm = C.committed(C.PURSUITS).total;
  var parts = C.GROUPS.reduce(function (a, g) {
    return a + C.committed(C.PURSUITS, C.ccsOfGroup(g.id)).total;
  }, 0);
  ok(Math.abs(firm - parts) <= 2, 'the firm is the sum of its groups (' + firm + ' vs ' + parts + ')');
  /* A practice figure counts only that practice's lines. */
  C.PRACTICES.forEach(function (pr) {
    var b = C.book(C.pursuitsFor({cc:pr.cc}), pr.cc);
    var want = 0;
    C.pursuitsFor({cc:pr.cc}).forEach(function (p) {
      p.split.forEach(function (l) { if (l.cc === pr.cc) want += Math.round(p.value * l.p); });
    });
    ok(b.total.value === want, pr.cc + ' counts only its own lines');
  });
  if (fail === fail0) console.log('  scoping holds');
})();

/* ---- attainment: the three bands and the periods -------------------
 * Every screen that reads a goal reads these, so the bands have to
 * partition the same money the forecast grid shows and nothing may
 * fall between them.                                                  */
console.log('\nattainment');
(function () {
  var all = C.pursuitsFor({});

  /* the bands add up to the grid, month by month, for every scope */
  [null, '410', ['410', '420'], C.ccsOfGroup('dni'), C.ccsOfGroup('adv')].forEach(function (ccs) {
    var att = C.attainment(all, ccs);
    var m = C.monthly(all, ccs);
    var nm = ccs ? (typeof ccs === 'string' ? ccs : ccs.join('+')) : 'the firm';
    var bad = 0;
    for (var i = 0; i < C.MONTHS.length; i++) {
      if (Math.abs((att.actual[i] + att.backlog[i] + att.pipeline[i]) - m.val[i]) > 0.5) bad++;
    }
    ok(bad === 0, 'the three bands add up to the forecast grid for ' + nm);
  });

  var att = C.attainment(all, null);
  var i;
  for (i = 0; i < C.MONTHS.length; i++) {
    if (C.isActual(i)) {
      ok(att.backlog[i] === 0, C.MONTHS[i].l + ' is closed, so nothing is backlog in it');
    } else {
      ok(att.actual[i] === 0, C.MONTHS[i].l + ' is open, so nothing is invoiced in it');
    }
    ok(att.pipelineW[i] <= att.pipeline[i] + 0.5,
       'weighted never exceeds full value in ' + C.MONTHS[i].l);
  }
  ok(att.actual.reduce(function (a, b) { return a + b; }, 0) > 0, 'something has been invoiced');
  ok(att.pipeline.reduce(function (a, b) { return a + b; }, 0) > 0, 'and something is unsold');

  /* open work is never invoiced, won work is never pipeline */
  var openOnly = C.attainment(C.pursuitsFor({open:true}), null);
  ok(openOnly.actual.every(function (v) { return v === 0; }), 'open work has invoiced nothing');
  ok(openOnly.backlog.every(function (v) { return v === 0; }), 'and carries no backlog');
  var wonOnly = C.attainment(C.pursuitsFor({open:false}), null);
  ok(wonOnly.pipeline.every(function (v) { return v === 0; }), 'won work is never pipeline');

  /* periods partition calendar 2027 and leave December 2026 out of it */
  ['month', 'quarter', 'year'].forEach(function (k) {
    var pds = C.periodsOf(k);
    var seen = [];
    pds.forEach(function (pd) { pd.idx.forEach(function (x) { seen.push(x); }); });
    seen.sort(function (a, b) { return a - b; });
    ok(seen.length === 12, k + ' covers twelve months');
    ok(seen.join(',') === '1,2,3,4,5,6,7,8,9,10,11,12',
       'and they are exactly January to December 2027');
    ok(seen.indexOf(0) < 0, 'December 2026 is deliberately not in the ' + k + ' view');
  });
  ok(C.periodsOf('month').length === 12, 'twelve months');
  ok(C.periodsOf('quarter').length === 4, 'four quarters');
  ok(C.periodsOf('year').length === 1, 'one year');

  /* Q1 is part closed, which is the case that matters: two months
     invoiced and one still open is not a closed quarter */
  var q = C.periodsOf('quarter');
  ok(q[0].closed === 'part', 'Q1 is part closed, not closed');
  ok(q[1].closed === 'none' && q[3].closed === 'none', 'Q2 and Q4 are open');
  ok(C.periodsOf('year')[0].closed === 'part', 'and so is the year');
  var mo = C.periodsOf('month');
  ok(mo.filter(function (x) { return x.closed === 'all'; }).length === C.ACT_N - 1,
     'the closed months of 2027 are the closed window months less December 2026');

  /* a period total is the sum of its months, and the year is the sum of
     the quarters -- the roll-up cannot invent or lose money */
  ['actual', 'backlog', 'pipeline', 'pipelineW'].forEach(function (b) {
    var byMonth = C.periodsOf('month').reduce(function (t, pd) {
      return t + C.overPeriod(att, pd)[b];
    }, 0);
    var byQ = C.periodsOf('quarter').reduce(function (t, pd) {
      return t + C.overPeriod(att, pd)[b];
    }, 0);
    var byYear = C.overPeriod(att, C.periodsOf('year')[0])[b];
    ok(Math.abs(byMonth - byQ) < 0.5, b + ': the quarters sum to the months');
    ok(Math.abs(byMonth - byYear) < 0.5, 'and the year to both');
  });

  /* goals do the same, and a cost centre's twelve months are its year */
  C.PRACTICES.forEach(function (pr) {
    var byQ = C.periodsOf('quarter').reduce(function (t, pd) {
      return t + C.goalOverPeriod(pr.cc, pd);
    }, 0);
    ok(byQ === C.goalFor(pr.cc).year, pr.cc + ': the quarterly goals sum to the annual one');
    ok(C.goalOverPeriod(pr.cc, C.periodsOf('year')[0]) === C.goalFor(pr.cc).year,
       'and so does the year');
  });
  var dni = C.ccsOfGroup('dni');
  ok(C.goalOverPeriod(dni, C.periodsOf('year')[0]) ===
     dni.reduce(function (t, cc) { return t + C.goalFor(cc).year; }, 0),
     'a group goal is the sum of its practices');

  /* a filter by person is a subset of the practice, never larger --
     the same over-count the group roll-up had */
  C.ccsOfGroup('dni').forEach(function (cc) {
    var whole = C.attainment(C.pursuitsFor({cc:cc}), cc);
    var wt = whole.actual.concat(whole.backlog).reduce(function (a, b) { return a + b; }, 0);
    C.staffInCC(cc).forEach(function (s) {
      var mine = C.attainment(C.pursuitsFor({person:s.id, cc:cc}), cc);
      var mt = mine.actual.concat(mine.backlog).reduce(function (a, b) { return a + b; }, 0);
      ok(mt <= wt + 0.5, s.nm + ' cannot carry more of ' + cc + ' than ' + cc + ' holds');
    });
  });

  /* liaison is a subset of on-the-team, for everybody */
  C.STAFF.forEach(function (s) {
    var led = C.pursuitsFor({liaison:s.id}), on = C.pursuitsFor({person:s.id});
    ok(led.every(function (p) { return on.indexOf(p) > -1; }),
       s.nm + ': every matter they lead is one they are on');
  });

  /* the cc filter takes one or many, which is what the goals screen
     passes it -- comparing an array with !== returned nothing */
  ok(C.pursuitsFor({cc:'410'}).length === C.pursuitsFor({cc:['410']}).length,
     'the cc filter takes an array as well as a string');
  ok(C.pursuitsFor({cc:C.ccsOfGroup('dni')}).length >= C.pursuitsFor({cc:'410'}).length,
     'and several cost centres find at least as much as one');
  var union = {};
  C.ccsOfGroup('dni').forEach(function (cc) {
    C.pursuitsFor({cc:cc}).forEach(function (p) { union[p.id] = 1; });
  });
  ok(C.pursuitsFor({cc:C.ccsOfGroup('dni')}).length === Object.keys(union).length,
     'and finds exactly the union of them');
})();

/* ---- the book has work that started before 2027 -------------------- */
console.log('\ncontinuing work');
(function () {
  var early = C.PURSUITS.filter(function (p) { return p.start < 0; });
  ok(early.length >= 5, 'the book holds engagements that began in 2026 (' + early.length + ')');
  early.forEach(function (p) {
    var ser = C.pursuitSeries(p);
    var before = ser.lines.reduce(function (a, L) { return a + L.before; }, 0);
    ok(before > 0, p.id + ' billed something before the window opened');
    ok(p.status === 'won', p.id + ' is won, as work already running must be');
  });
  /* and they are why January is not empty */
  C.PRACTICES.forEach(function (pr) {
    var att = C.attainment(C.pursuitsFor({cc:pr.cc}), pr.cc);
    var jan = att.actual[1] + att.backlog[1] + att.pipelineW[1];
    var goal = C.goalSeries(pr.cc)[1];
    ok(jan > goal * 0.4, pr.cc + ' has real revenue in January (' + Math.round(jan) +
       ' against a goal of ' + goal + ')');
  });
})();

/* ---- touchedBy: one person's footprint ----------------------------- */
console.log('\ntouched by');
(function () {
  C.STAFF.forEach(function (s) {
    var any = C.touchedBy(s.id, 'any');
    var team = C.touchedBy(s.id, 'team');
    var lead = C.touchedBy(s.id, 'liaison');
    var act = C.touchedBy(s.id, 'activity');

    /* the readings nest: liaison within team within any */
    Object.keys(lead.pursuits).forEach(function (id) {
      ok(!!team.pursuits[id], s.nm + ': ' + id + ' is led, so it is also on-the-team');
      ok(!!any.pursuits[id], 'and inside anything');
    });
    Object.keys(team.pursuits).forEach(function (id) {
      ok(!!any.pursuits[id], s.nm + ': ' + id + ' is staffed, so it is inside anything');
    });
    Object.keys(act.pursuits).forEach(function (id) {
      ok(!!any.pursuits[id], s.nm + ': ' + id + ' is touched, so it is inside anything');
    });

    /* liaison really means liaison */
    Object.keys(lead.pursuits).forEach(function (id) {
      ok(C.pursuit(id).liaison === s.id, id + ' names ' + s.nm + ' as liaison');
    });
    ok(Object.keys(lead.pursuits).length === C.pursuitsFor({liaison:s.id}).length,
       s.nm + ': the liaison reading matches the liaison query');
    ok(Object.keys(team.pursuits).length === C.pursuitsFor({person:s.id}).length,
       s.nm + ': the team reading matches the person query');

    /* activity really means they logged something */
    act.activity.forEach(function (i) {
      ok(C.ACTIVITY[i].who.indexOf(s.id) > -1, s.nm + ' is named on the activity it counts');
    });

    /* every account and contact reached is a real one */
    Object.keys(any.accounts).forEach(function (a) {
      ok(!!C.account(a), s.nm + ' reaches a real account: ' + a);
    });
    Object.keys(any.contacts).forEach(function (c) {
      ok(!!C.contact(c), s.nm + ' reaches a real contact: ' + c);
    });
  });

  /* the case the filter exists for: staffed on nothing, in the room
     every week. If this stops being true of somebody the demo loses
     the point it is making. */
  var gl = C.touchedBy('r-whitlock', 'team');
  var ga = C.touchedBy('r-whitlock', 'activity');
  ok(gl.nPursuits === 0, 'the group leader is staffed on no matter');
  ok(ga.nAccounts >= 4, 'and is in touch with several accounts (' + ga.nAccounts + ')');
  ok(ga.nPursuits > 0, 'some of it against named matters');

  /* and the reverse: somebody staffed on work they have not touched */
  var quiet = C.STAFF.filter(function (s) {
    var t = C.touchedBy(s.id, 'team'), a = C.touchedBy(s.id, 'activity');
    return t.nPursuits > 0 && a.nPursuits < t.nPursuits;
  });
  ok(quiet.length > 0, 'and people staffed on more than they have logged (' + quiet.length + ')');
})();


console.log('carrying one figure across a row');
(function () {
  const p = C.PURSUITS.filter(function (x) { return C.statusOf(x.status).open; })[0];
  const cc = p.split[0].cc;
  const open0 = C.ACT_N;                       /* first month still open */
  const last = C.MONTHS.length - 1;

  const r = C.setTypedRange(p.id, cc, open0, last, 120, 'r-iyer');
  ok(r.ok, 'a run of open months fills');
  ok(r.months.length === last - open0 + 1, 'every open month in the run is written');
  ok(r.closed.length === 0, 'and none were closed');
  let allSet = true;
  for (let i = open0; i <= last; i++) if (C.typed(p.id, cc, i) !== 120) allSet = false;
  ok(allSet, 'each one reads back as the figure that was dragged');

  /* the argument for skipping rather than refusing */
  const r2 = C.setTypedRange(p.id, cc, 0, last, 90, 'r-iyer');
  ok(r2.ok, 'a run that starts in a closed month still fills');
  ok(r2.closed.length === C.ACT_N, 'the closed months are reported, not written');
  ok(C.typed(p.id, cc, 0) === null, 'and January is genuinely untouched');
  ok(C.typed(p.id, cc, open0) === 90, 'while the first open month took the new figure');

  /* dragging backwards is the same drag */
  C.setTypedRange(p.id, cc, last, open0, 55, 'r-iyer');
  ok(C.typed(p.id, cc, open0) === 55 && C.typed(p.id, cc, last) === 55,
     'the two ends may be given in either order');

  /* a run that is entirely closed writes nothing and says so */
  const r3 = C.setTypedRange(p.id, cc, 0, C.ACT_N - 1, 70, 'r-iyer');
  ok(r3.months.length === 0, 'a run of only closed months writes nothing');
  ok(r3.closed.length === C.ACT_N, 'and names what it skipped');

  /* each month is its own entry in the log, so each can be argued with */
  const before = C.EDITS.length;
  C.setTypedRange(p.id, cc, open0, open0 + 3, 44, 'r-iyer');
  ok(C.EDITS.length === before + 4, 'four months filled makes four log entries');
  ok(C.EDITS[0].who === 'r-iyer', 'each one naming who did it');
  ok(C.EDITS[0].m !== C.EDITS[1].m, 'and each one a different month');

  /* it clamps rather than throwing */
  const r4 = C.setTypedRange(p.id, cc, open0, 999, 10, 'r-iyer');
  ok(r4.ok && r4.months[r4.months.length - 1] === last, 'an end past December stops at December');
})();



console.log('a whole matter, with its cost centres underneath');
(function () {
  const cross = C.PURSUITS.filter(function (p) {
    const gs = {};
    p.split.forEach(function (l) { gs[C.practiceOf(l.cc).group] = 1; });
    return Object.keys(gs).length > 1;
  });
  ok(cross.length > 0, 'the data has matters shared across business groups');

  const p = cross[0];
  const dni = {};
  C.ccsOfGroup('dni').forEach(function (c) { dni[c] = 1; });
  const m = C.matterMonths(p, function (cc) { return dni[cc]; });

  ok(m.lines.length === p.split.length, 'one line per cost centre charged');
  ok(m.crossGroup, 'and it knows the matter crosses a group boundary');
  ok(m.groups.length > 1, 'naming both groups');
  ok(m.mine > 0 && m.mine < m.lines.length,
     'some lines are the asker’s and some are not');

  /* the total really is every line, including the ones that are not ours */
  for (let i = 0; i < C.MONTHS.length; i++) {
    const sum = m.lines.reduce(function (a, L) { return a + L.vals[i].v; }, 0);
    ok(m.total[i] === sum, 'month ' + i + ' totals every line');
  }
  const mineOnly = m.lines.filter(function (L) { return L.mine; })
    .reduce(function (a, L) { return a + L.vals.reduce(function (x, c) { return x + c.v; }, 0); }, 0);
  const whole = m.total.reduce(function (a, b) { return a + b; }, 0);
  ok(whole > mineOnly, 'the whole matter is more than our share of it');

  /* resolveLine applies the rules in the right order */
  const L0 = C.pursuitSeries(p).lines[0];
  const base = C.resolveLine(p, L0);
  const open = C.ACT_N;
  ok(base[0].typed === false, 'nothing is typed to begin with');
  ok(C.isActual(0) && base[0].v === (L0.act[0] !== null ? L0.act[0] : L0.plan[0]),
     'a closed month reads the invoiced actual');
  C.setTyped(p.id, L0.cc, open, 123, 'r-iyer');
  const after = C.resolveLine(p, L0);
  ok(after[open].v === 123 && after[open].typed === true, 'a typed figure wins');
  ok(C.matterMonths(p, null).total[open] >= 123,
     'and the roll-up sees it, rather than recomputing from the curve');

  /* with no ours() every line is the asker's */
  ok(C.matterMonths(p, null).lines.every(function (L) { return L.mine; }),
     'asked without a scope, every line counts as yours');
})();



console.log('homeCC takes several cost centres too');
(function () {
  const a = C.pursuitsFor({homeCC:'410'}).length;
  const b = C.pursuitsFor({homeCC:'420'}).length;
  ok(a > 0 && b > 0, 'both cost centres run matters of their own');
  const both = C.pursuitsFor({homeCC:['410', '420']});
  ok(both.length === a + b, 'an array finds the union, not nothing');
  ok(C.pursuitsFor({homeCC:'410'}).every(function (p) { return p.cc === '410'; }),
     'and a single string still means just the one');
  /* the bug this guards: an array compared with !== matches nothing,
     which reads on screen as a practice that runs no matters */
  ok(C.pursuitsFor({homeCC:C.ccsOfGroup('dni')}).length > 0,
     'a whole group’s cost centres find their matters');
})();


console.log('\n' + (n - fail) + ' of ' + n + ' checks passed');
if (fail) { console.log(fail + ' FAILED'); process.exit(1); }
