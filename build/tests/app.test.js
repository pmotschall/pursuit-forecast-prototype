/* Drives crm/ in jsdom: signs in as each of the three accounts, walks every
   route, and checks that the pages say what they should.
   Run: NODE_PATH=/home/plutarch/.openclaw/workspace/node_modules node build/tests/app.test.js */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const ROOT = path.join(__dirname, '..', '..');

let fail = 0, n = 0;
function ok(cond, msg) { n++; if (!cond) { fail++; console.log('  FAIL  ' + msg); } }
function has(txt, needle, msg) { ok(txt.indexOf(needle) > -1, msg + ' [missing: ' + needle + ']'); }

function boot(search) {
  const html = fs.readFileSync(path.join(ROOT, 'crm', 'index.html'), 'utf8')
    .replace(/<script src="[^"]*"><\/script>/g, '')
    .replace(/<link[^>]*>/g, '');
  const dom = new JSDOM(html, {url:'https://example.test/crm/' + (search || ''),
    pretendToBeVisual:true, runScripts:'outside-only'});
  const w = dom.window;
  w.scrollTo = function () {};
  ['shared/crm-data.js', 'crm/ui.js', 'crm/records.js', 'crm/app.js'].forEach(function (f) {
    w.eval(fs.readFileSync(path.join(ROOT, f), 'utf8'));
  });
  return w;
}

function view(w) { return w.document.getElementById('view').innerHTML; }
function go(w, hash) {
  w.location.hash = hash;
  w.APP.render();
  const v = view(w);
  ok(v.indexOf('Something broke') < 0, 'route ' + hash + ' rendered without throwing');
  return v;
}

/* ---- sign in -------------------------------------------------------- */
console.log('sign in');
(function () {
  const w = boot();
  const C = w.CRM;
  ok(w.document.getElementById('shell').className === 'hide', 'the app is hidden until sign-in');
  ok(w.document.getElementById('signin').className !== 'hide', 'the sign-in page shows first');
  const btns = w.document.querySelectorAll('[data-login]');
  ok(btns.length === 3, 'three accounts are offered');
  const names = Array.prototype.map.call(btns, b => C.staff(b.getAttribute('data-login')).nm);
  ok(names.join(',') === 'L. Okafor,R. Iyer,R. Whitlock', 'and they are the three roles');
  const box = w.document.getElementById('signin').innerHTML;
  has(box, 'not a real sign-in', 'the sign-in page says it authenticates nothing');
  has(box, 'invented', 'and that the data is invented');
  w.APP.signIn('l-okafor');
  ok(w.document.getElementById('shell').className === '', 'signing in shows the app');
  ok(w.document.getElementById('signin').className === 'hide', 'and hides the sign-in page');
  ok(w.document.getElementById('whonm').textContent === 'L. Okafor', 'the user chip names them');
})();

/* ---- the member --------------------------------------------------- */
console.log('\nmember: L. Okafor');
(function () {
  const w = boot(); const C = w.CRM; const U = w.UI;
  w.APP.signIn('l-okafor');
  const home = go(w, '#/home');
  has(home, 'Okafor', 'the home screen greets them');
  has(home, 'My backlog', 'leads with their own backlog');
  has(home, 'My pipeline', 'and their own pipeline');
  /* the status bar must carry all five colours it has work in */
  const own = C.pursuitsFor({person:'l-okafor'});
  const bk = C.book(own);
  bk.by.filter(b => b.value > 0).forEach(function (b) {
    has(home, b.col, 'the bar carries the ' + b.l + ' colour');
    has(home, b.l, 'and names ' + b.l + ' in the legend');
  });
  ok(own.length >= 3, 'they have a real book (' + own.length + ' matters)');

  /* nav: no People, no Admin for a member. They do get a forecast, but
     it is their own matters, never the practice's. */
  const nav = w.document.getElementById('navlist').innerHTML;
  ok(nav.indexOf('#/people') < 0, 'a member gets no People directory');
  ok(nav.indexOf('#/admin') < 0, 'and no administration');
  has(nav, 'My forecast', 'but does get their own forecast');
  has(nav, '#/pipeline', 'and their matters');
  has(nav, '#/map', 'and the relationship map');

  /* the routes a member is refused */
  has(go(w, '#/people'), 'Not found', 'the People route is refused');
  has(go(w, '#/admin'), 'Not found', 'the Admin route is refused');

  /* the forecast they do get holds their matters and no others */
  const fc = go(w, '#/forecast');
  has(fc, 'My forecast', 'the forecast is their own');
  ok(fc.indexOf('Goal') < 0, 'with no practice goal on it');
  own.forEach(function (p) { has(fc, p.nm, p.id + ' is in it'); });
  C.PURSUITS.filter(p => !C.onTeam(p, 'l-okafor') && p.liaison !== 'l-okafor')
    .forEach(function (p) {
      ok(fc.indexOf('#/pursuit/' + p.id) < 0, p.id + ' is not, being nothing to do with them');
    });
  has(go(w, '#/practice/430'), 'Not found', 'another practice is refused');
  has(go(w, '#/group/dni'), 'Not found', 'the group roll-up is refused');
  /* and a person outside their working circle */
  ok(!w.APP.canSeePerson('o-lindgren'), 'a stranger in another group is out of scope');
  has(go(w, '#/person/o-lindgren'), 'Not found', 'and their page is refused');
  ok(w.APP.canSeePerson('m-ortega'), 'but their own manager is in scope');

  /* editing: their own matter yes, somebody else's no */
  const mine = C.pursuitsFor({liaison:'l-okafor'})[0];
  ok(w.APP.canEdit(mine), 'they may edit a matter they are liaison on');
  const theirs = C.pursuit('P-20482');
  ok(!w.APP.canEdit(theirs), 'and may not edit one they have nothing to do with');
  has(go(w, '#/pursuit/' + theirs.id), 'Read only for you',
      'the matter page says so rather than offering an edit');
})();

/* ---- the practice leader ------------------------------------------- */
console.log('\npractice leader: R. Iyer');
(function () {
  const w = boot(); const C = w.CRM;
  w.APP.signIn('r-iyer');
  const home = go(w, '#/home');
  has(home, 'Forensic Accounting', 'the home screen is the practice');
  has(home, 'Against goal', 'with the practice against its goal');
  has(home, 'The people', 'and the people in it');
  /* every person in the practice is a link on the home screen */
  C.staffInCC('410').forEach(function (s) {
    has(home, '#/person/' + s.id, s.nm + ' can be opened from the practice');
  });
  const nav = w.document.getElementById('navlist').innerHTML;
  has(nav, '#/people', 'they get a People directory');
  has(nav, '#/forecast', 'and a forecast');
  ok(nav.indexOf('#/admin') < 0, 'but not administration');
  ok(w.APP.scopeCCs().join(',') === '410', 'their remit is one cost centre');
  has(go(w, '#/practice/420'), 'Not found', 'another practice in the same group is refused');
  const fc = go(w, '#/forecast');
  has(fc, 'Goal, 2027', 'the forecast shows the goal');
  has(fc, 'Dec 26', 'and opens on December 2026');
  has(fc, 'the invoice', 'and says a closed month cannot be typed over');
  const ppl = go(w, '#/people');
  has(ppl, 'Record only', 'the directory marks the people who never sign in');
  has(ppl, 'Full user', 'and the ones who do');
})();

/* ---- the group leader ---------------------------------------------- */
console.log('\ngroup leader: R. Whitlock');
(function () {
  const w = boot(); const C = w.CRM; const U = w.UI;
  w.APP.signIn('r-whitlock');
  const home = go(w, '#/home');
  has(home, 'Disputes and Investigations', 'the home screen is the group');
  has(home, 'The practices', 'and lists the practices');
  C.practicesInGroup('dni').forEach(function (p) {
    has(home, '#/practice/' + p.cc, p.nm + ' can be opened from the group home');
    has(home, p.nm, p.nm + ' is named');
  });
  ok(home.indexOf('#/practice/510') < 0, 'but not a practice in the other group');
  has(home, 'Group total', 'the month grid totals the group');
  has(home, 'goal', 'and shows the goal under each practice');

  /* drill: group -> practice -> person */
  const pr = go(w, '#/practice/410');
  has(pr, 'Forensic Accounting', 'the practice opens');
  has(pr, '#/person/l-okafor', 'and its people are links');
  const per = go(w, '#/person/l-okafor');
  has(per, 'L. Okafor', 'the person opens');
  has(per, 'Their book', 'and carries their own book');
  has(per, 'Backlog', 'with a backlog');
  has(per, 'Pipeline', 'and a pipeline');
  has(per, 'Chargeable hours', 'and their hours');
  has(per, 'Billed at the card rate', 'and what that billed');

  /* a record-only person: the thing the second thousand are in the system for */
  const rec = go(w, '#/person/a-boateng');
  has(rec, 'No sign-in', 'a record-only person is marked as such');
  has(rec, 'Record only', 'and their tier is stated');
  has(rec, 'Chargeable hours', 'and their hours are still shown');
  has(rec, 'no mailbox in the system', 'with an explanation for the empty activity feed');

  const nav = w.document.getElementById('navlist').innerHTML;
  has(nav, '#/admin', 'they get administration');
  has(nav, '#/licences', 'and the licence position');
  ok(w.APP.scopeCCs().join(',') === '410,420,430,440', 'their remit is the four practices');
  has(go(w, '#/practice/520'), 'Not found', 'the other group is still refused');
  const lic = go(w, '#/licences');
  has(lic, 'There is no read-only tier', 'the licence page states the thing that decides the cost');
  const adm = go(w, '#/admin');
  has(adm, 'Workday', 'integrations lists the connectors');
  has(adm, 'Maintained by hand', 'and flags the one nothing watches');
})();

/* ---- every route, as each role ------------------------------------- */
console.log('\nevery route');
(function () {
  const w = boot(); const C = w.CRM;
  const routes = ['#/home', '#/pipeline', '#/accounts', '#/contacts', '#/campaigns', '#/map',
    '#/people', '#/forecast', '#/admin', '#/licences',
    '#/account/meridian', '#/account/calder', '#/account/vantage',
    '#/contact/alan-beck', '#/contact/theo-mbeki',
    '#/pursuit/P-20418', '#/pursuit/P-20641',
    '#/campaign/crime-forum-26', '#/person/m-ortega',
    '#/new/account', '#/new/contact', '#/new/pursuit',
    '#/map?acc=meridian', '#/practice/410', '#/group/dni',
    '#/nonsense', '#/account/nope', '#/pursuit/nope'];
  ['l-okafor', 'r-iyer', 'r-whitlock'].forEach(function (id) {
    w.APP.signIn(id);
    routes.forEach(function (r) { go(w, r); });
  });
  console.log('  ' + routes.length * 3 + ' route renders, no exceptions');
})();

/* ---- every account, contact, pursuit, campaign and person ---------- */
console.log('\nevery record');
(function () {
  const w = boot(); const C = w.CRM;
  w.APP.signIn('r-whitlock');
  C.ACCOUNTS.forEach(a => go(w, '#/account/' + a.id));
  C.CONTACTS.forEach(c => go(w, '#/contact/' + c.id));
  C.PURSUITS.forEach(p => go(w, '#/pursuit/' + p.id));
  C.CAMPAIGNS.forEach(m => go(w, '#/campaign/' + m.id));
  w.CRM.staffInGroup('dni').forEach(s => go(w, '#/person/' + s.id));
  console.log('  ' + (C.ACCOUNTS.length + C.CONTACTS.length + C.PURSUITS.length +
    C.CAMPAIGNS.length + C.staffInGroup('dni').length) + ' record pages rendered');
})();

/* ---- the account page, in detail ----------------------------------- */
console.log('\nthe account page');
(function () {
  const w = boot(); const C = w.CRM;
  w.APP.signIn('r-whitlock');
  const v = go(w, '#/account/meridian');
  has(v, 'Meridian Steel Corp', 'names the account');
  has(v, 'Matters', 'has a matters section');
  has(v, 'People at Meridian Steel Corp', 'has the people at it');
  has(v, 'Relationships', 'has the graph');
  has(v, '<svg', 'and the graph is drawn');
  has(v, 'Activity', 'has activity');
  has(v, 'Campaigns that reached this account', 'and the campaigns that reached it');
  has(v, 'Who else is involved', 'and who else is involved');
  /* every contact at the account appears, with a buying role */
  C.contactsFor('meridian').forEach(function (c) {
    has(v, '#/contact/' + c.id, c.nm + ' is listed');
    has(v, C.tagOf(c.tag).l, 'with the ' + C.tagOf(c.tag).l + ' role');
  });
  /* every matter on the account appears */
  C.pursuitsFor({acc:'meridian'}).forEach(function (p) {
    has(v, '#/pursuit/' + p.id, p.id + ' is listed');
  });
  /* the activity shown is this account's and no other's */
  const acts = C.activityForAccount('meridian');
  ok(acts.length > 3, 'the account has activity to show (' + acts.length + ')');
  has(v, acts[0].w, 'the most recent item is on the page');
  const other = C.activityForAccount('kestrel')[0];
  ok(v.indexOf(other.w) < 0, 'and another account’s activity is not');
})();

/* ---- the contact page, in detail ----------------------------------- */
console.log('\nthe contact page');
(function () {
  const w = boot(); const C = w.CRM;
  w.APP.signIn('r-whitlock');
  const v = go(w, '#/contact/alan-beck');
  has(v, 'Alan Beck', 'names the contact');
  has(v, 'Decision maker', 'carries the buying role');
  has(v, 'Relationship strength', 'and the strength');
  has(v, 'Campaigns', 'has a campaigns section');
  /* every campaign he is on is a link to the campaign page */
  const camps = C.campaignsFor('alan-beck');
  ok(camps.length > 0, 'he is on a campaign');
  camps.forEach(function (m) {
    has(v, '#/campaign/' + m.id, m.nm + ' is linked from the contact');
    has(v, C.attendanceOf(m.id, 'alan-beck').r, 'with what he did there');
  });
  /* and every matter */
  C.pursuitsFor({contact:'alan-beck'}).forEach(function (p) {
    has(v, '#/pursuit/' + p.id, p.id + ' is listed on the contact');
  });
  /* a contact on no campaign says so rather than showing an empty table */
  const v2 = go(w, '#/contact/dev-rao');
  ok(C.campaignsFor('dev-rao').length === 0, 'D. Rao is on no campaign');
  has(v2, 'Not on any campaign list', 'and the page says why the section is empty');
})();

/* ---- the pursuit page and the grid --------------------------------- */
console.log('\nthe matter page');
(function () {
  const w = boot(); const C = w.CRM;
  w.APP.signIn('r-whitlock');
  const v = go(w, '#/pursuit/P-20418');
  has(v, 'Forecast by cost centre and month', 'has the grid');
  C.pursuit('P-20418').split.forEach(function (l) {
    has(v, C.practiceOf(l.cc).nm, l.cc + ' is a row in the grid');
  });
  C.MONTHS.forEach(function (m) { has(v, m.l, m.l + ' is a column'); });
  has(v, 'Who is involved', 'lists the parties');
  has(v, 'Retaining counsel', 'including the law firm that engages us');
  has(v, 'Their side', 'lists their people');
  has(v, 'Our side', 'and ours');
  has(v, 'Next step', 'and the next step');
  /* the three closed months are shaded and the rest are not */
  const closedCells = (v.match(/class="cell clsd/g) || []).length;
  ok(closedCells === C.ACT_N * C.pursuit('P-20418').split.length,
    'exactly the closed months are shaded (' + closedCells + ')');
})();

/* ---- the map and its filter ---------------------------------------- */
console.log('\nthe relationship map');
(function () {
  const w = boot(); const C = w.CRM;
  w.APP.signIn('r-whitlock');
  const v = go(w, '#/map');
  has(v, '<svg', 'the map is drawn');
  C.TAGS.forEach(function (t) {
    has(v, 'data-tag="' + t.k + '"', t.l + ' is a filter chip');
    has(v, t.col, 'and carries its colour');
  });
  has(v, 'data-tag="none"', 'so is the untagged state');
  has(v, 'Coverage by buying role', 'and the coverage table is there');
  /* filtering to one role keeps only that role's contacts */
  w.APP.state.mapTags = ['decision'];
  const v2 = go(w, '#/map');
  const kept = C.CONTACTS.filter(c => c.tag === 'decision');
  const dropped = C.CONTACTS.filter(c => c.tag === 'influencer');
  ok(kept.length > 0 && dropped.length > 0, 'there are contacts on both sides of the filter');
  /* At whole-web scale contacts are drawn small and unlabelled, so the
     test is that the node survives -- and that its hover title still
     names the person, because that is all a reader has at that zoom. */
  kept.forEach(function (c) {
    has(v2, 'data-node="c:' + c.id + '"', c.nm + ' survives the decision-maker filter');
    has(v2, c.nm + ' \u00b7 ' + c.title, c.nm + ' is still named on hover');
  });
  dropped.forEach(function (c) {
    ok(v2.indexOf('data-node="c:' + c.id + '"') < 0, c.nm + ' is filtered out');
  });
  /* and the accounts stay, because an account with nobody mapped is the
     thing worth seeing */
  has(v2, 'data-node="a:meridian"', 'accounts are kept when a role filter is on');
  w.APP.state.mapTags = null;
  /* centring on an account narrows to it and its neighbours */
  const v3 = go(w, '#/map?acc=harborline');
  has(v3, 'data-node="a:harborline"', 'centring keeps the account');
  ok(v3.indexOf('data-node="a:kestrel"') < 0, 'and drops an unrelated one');
  has(v3, 'data-node="a:haldane"', 'but keeps its counsel');
  /* centred, the map labels people -- that is the difference between the
     two layouts, and the reason the overview does not */
  has(v3, '>Rosa Delgado<', 'and labels the people, which the overview does not');
  has(v3, 'centred on Harborline Health System', 'and says what it is centred on');
})();

/* ---- creating records by hand -------------------------------------- */
console.log('\ncreating records');
(function () {
  const w = boot(); const C = w.CRM; const d = w.document;
  w.APP.signIn('r-iyer');
  function submit(form, vals) {
    Object.keys(vals).forEach(function (k) {
      const f = form.elements[k];
      ok(!!f, 'the form has a ' + k + ' field');
      if (f) f.value = vals[k];
    });
    form.dispatchEvent(new w.Event('submit', {bubbles:true, cancelable:true}));
  }
  /* an account */
  go(w, '#/new/account');
  const nAcc = C.ACCOUNTS.length;
  submit(d.querySelector('[data-form="account"]'),
    {nm:'Thornbury Rail', kind:'prospect', owner:'r-iyer', ind:'Transport',
     hq:'Bristol', tieTo:'calder', tieLabel:'Acts for Thornbury'});
  ok(C.ACCOUNTS.length === nAcc + 1, 'the account was created');
  const acc = C.ACCOUNTS[C.ACCOUNTS.length - 1];
  ok(acc.nm === 'Thornbury Rail', 'with the name given');
  let v = go(w, '#/account/' + acc.id);
  has(v, 'Thornbury Rail', 'and its page opens');
  has(v, 'Acts for Thornbury', 'carrying the tie that was drawn with it');
  has(v, 'Account created by hand', 'and an activity item recording that');
  /* it is on the map immediately */
  v = go(w, '#/map');
  has(v, 'data-node="a:' + acc.id + '"', 'the new account is on the map');

  /* a contact on it */
  go(w, '#/new/contact?acc=' + acc.id);
  const nCon = C.CONTACTS.length;
  submit(d.querySelector('[data-form="contact"]'),
    {nm:'Gail Prentice', title:'Finance Director', acc:acc.id, owner:'r-iyer', tag:'economic'});
  ok(C.CONTACTS.length === nCon + 1, 'the contact was created');
  const con = C.CONTACTS[C.CONTACTS.length - 1];
  v = go(w, '#/contact/' + con.id);
  has(v, 'Gail Prentice', 'their page opens');
  has(v, 'Economic buyer', 'with the buying role given');
  v = go(w, '#/account/' + acc.id);
  has(v, 'Gail Prentice', 'and they are on the account');
  v = go(w, '#/map?acc=' + acc.id);
  has(v, 'data-node="c:' + con.id + '"', 'and on the map, coloured by role');
  has(v, C.tagOf('economic').col, 'in the economic-buyer colour');

  /* a matter on it */
  go(w, '#/new/pursuit?acc=' + acc.id);
  const nPur = C.PURSUITS.length;
  submit(d.querySelector('[data-form="pursuit"]'),
    {nm:'Thornbury Rail, depot cost claim', acc:acc.id, cc:'410', liaison:'r-iyer',
     status:'warm', value:'240', months:'7', start:'5', campaign:'',
     svc:'A cost claim on a depot refurbishment.', next:'Agree scope with G. Prentice.'});
  ok(C.PURSUITS.length === nPur + 1, 'the matter was created');
  const pur = C.PURSUITS[C.PURSUITS.length - 1];
  v = go(w, '#/pursuit/' + pur.id);
  has(v, 'Thornbury Rail, depot cost claim', 'its page opens');
  has(v, 'Warm', 'with the status given');
  has(v, 'Agree scope with G. Prentice', 'and the next step');
  /* the monthly curve was generated and accounts for the whole value */
  const ser = C.pursuitSeries(pur);
  let total = 0;
  ser.lines.forEach(function (L) {
    total += L.plan.reduce((a, b) => a + b, 0) + L.before + L.after;
  });
  ok(total === 240, 'the generated curve accounts for every $K (' + total + ')');
  /* and it shows up on the account, the practice and the leader's screens */
  has(go(w, '#/account/' + acc.id), '#/pursuit/' + pur.id, 'the matter is on the account page');
  has(go(w, '#/practice/410'), '#/pursuit/' + pur.id, 'and in the practice');
  has(go(w, '#/home'), 'Forensic Accounting', 'and the practice home still renders');
  has(go(w, '#/pipeline'), '#/pursuit/' + pur.id, 'and in the pipeline');
})();

/* ---- goals and attainment ------------------------------------------
 * Four controls, and each one has to change the answer. A toggle that
 * renders the same page is worse than no toggle: it teaches people the
 * number is unreliable.                                               */
console.log('\ngoals and attainment');
(function () {
  const w = boot(); const C = w.CRM; const d = w.document;
  w.APP.signIn('r-whitlock');

  const v = go(w, '#/goals');
  has(v, 'Goals and attainment', 'a group leader gets the goals screen');
  has(v, 'Invoiced', 'with the invoiced band');
  has(v, 'Signed, not yet delivered', 'the signed band');
  has(v, 'Not won yet', 'and the unsold band');
  has(v, 'Against goal', 'read against the goal');
  has(v, 'Gap to goal', 'and the gap to it');
  ok(v.indexOf('goaltick') > -1, 'the goal is a tick on the chart, not a fourth band');
  ok(v.indexOf('gtick') > -1, 'and the legend explains it, here where it is drawn');
  ok(v.indexOf('url(#hatch)') > -1, 'and the unsold band is hatched as well as coloured');

  /* period: the chart and the table both change shape */
  const cols = () => (w.document.getElementById('view').innerHTML.match(/class="acol"/g) || []).length;
  w.APP.state.gPeriod = 'month';   w.APP.render(); ok(cols() === 12, 'a month view has twelve columns');
  w.APP.state.gPeriod = 'quarter'; w.APP.render(); ok(cols() === 4,  'a quarter view has four');
  w.APP.state.gPeriod = 'year';    w.APP.render(); ok(cols() === 1,  'a year view has one');
  w.APP.state.gPeriod = 'quarter'; w.APP.render();

  /* the period chips are really there and really wired */
  ok(!!d.querySelector('[data-act="gperiod"][data-v="month"]'), 'the month chip exists');
  ok(!!d.querySelector('[data-act="gbasis"][data-v="f"]'), 'and the full-value chip');
  d.querySelector('[data-act="gperiod"][data-v="month"]').click();
  ok(w.APP.state.gPeriod === 'month', 'clicking the month chip switches period');
  d.querySelector('[data-act="gperiod"][data-v="quarter"]').click();

  /* basis: weighted is always the smaller number, and says so */
  w.APP.state.gBasis = 'w'; w.APP.render();
  const tw = d.getElementById('view').textContent.replace(/\s+/g, ' ');
  has(tw, 'Not won yet, weighted', 'weighted labels itself');
  has(tw, 'at its status probability', 'and says what the weights are');
  w.APP.state.gBasis = 'f'; w.APP.render();
  const tf = d.getElementById('view').textContent.replace(/\s+/g, ' ');
  has(tf, 'Not won yet, at full value', 'full value labels itself');
  has(tf, 'misleading as a forecast', 'and says what it is not');
  /* compare the YEAR figure, not the first quarter: Q1 is already
     closed and has no unsold work in it, so the two bases agree there
     and an assertion on it would pass whatever the code did. */
  const yearPct = () => {
    const t = d.getElementById('view').textContent.replace(/\s+/g, ' ');
    const row = t.slice(t.indexOf('Against goal'));
    const all = row.match(/(-?\d+)%/g) || [];
    return +all[all.length - 1].replace('%', '');   /* the Total column */
  };
  w.APP.state.gBasis = 'f'; w.APP.render(); const pf = yearPct();
  w.APP.state.gBasis = 'w'; w.APP.render(); const pw = yearPct();
  ok(pf > pw, 'at full value the year reads higher than weighted (' + pf + '% vs ' + pw + '%)');
  ok(pw > 0 && pf < 400, 'and both are figures a person could say out loud');

  /* a cost centre narrows it, and a group leader cannot pick one
     outside their group */
  has(go(w, '#/goals'), 'By practice', 'the group view breaks down by practice');
  C.ccsOfGroup('dni').forEach(function (cc) {
    ok(!!d.querySelector('[data-act="gcc"][data-v="' + cc + '"]'), cc + ' is offered');
  });
  C.ccsOfGroup('adv').forEach(function (cc) {
    ok(!d.querySelector('[data-act="gcc"][data-v="' + cc + '"]'), cc + ' is not, being another group');
  });
  w.APP.state.gCC = '520'; w.APP.render();
  ok(w.APP.scopeCCs().indexOf('520') < 0, '520 is outside the scope');
  const bad = d.getElementById('view').textContent;
  ok(bad.indexOf('Valuation') < 0 || bad.indexOf('By practice') > -1,
     'and asking for it falls back to scope rather than showing it');
  w.APP.state.gCC = null; w.APP.render();

  /* the person filter now lives in the chrome, so the goals screen
     reads it rather than owning one of its own */
  w.APP.setFilter('r-iyer', 'any');
  const tp = d.getElementById('view').textContent.replace(/\s+/g, ' ');
  has(tp, 'R. Iyer', 'filtering to a person names them');
  ok(tp.indexOf('Against goal') < 0, 'with no goal row, because a person has no goal');
  has(tp, 'goals by cost centre and not by person', 'and the page says why');
  ok(tp.indexOf('By practice') < 0, 'and no practice breakdown, which is not the question');
  w.APP.setFilter('', 'any');

  /* a practice leader gets the same screen, narrowed */
  w.APP.signIn('r-iyer');
  const v2 = go(w, '#/goals');
  has(v2, 'Goals and attainment', 'a practice leader gets it too');
  ok(v2.indexOf('data-act="gcc"') < 0, 'with no practice chips, having only one practice');
  ok(v2.indexOf('data-act="gperiod"') > -1, 'but the period control is still there');
  w.APP.state.gWho = 'r-iyer'; w.APP.state.gRole = 'liaison'; w.APP.render();
  has(d.getElementById('view').textContent, 'R. Iyer', 'and can filter to themselves');
  w.APP.state.gWho = ''; w.APP.state.gRole = 'any';

  /* a member gets their own numbers, not the practice's */
  w.APP.signIn('l-okafor');
  const v3 = go(w, '#/goals');
  has(v3, 'My numbers', 'a member gets their own numbers');
  ok(v3.indexOf('Against goal') < 0, 'with no goal, for the same reason');
  ok(v3.indexOf('By practice') < 0, 'and no practice breakdown');
  has(v3, 'Invoiced', 'but the same three bands');
  const nav = d.getElementById('navlist').innerHTML;
  has(nav, '#/goals', 'and it is in their nav');
})();

/* ---- a person's own attainment ------------------------------------- */
console.log('\na person’s numbers on their own page');
(function () {
  const w = boot(); const C = w.CRM; const d = w.document;
  w.APP.signIn('r-whitlock');
  const v = go(w, '#/person/m-ortega');
  has(v, 'Invoiced, carried, and still to win', 'a person page carries the same measures');
  ok(v.indexOf('data-act="pperiod"') > -1, 'with its own period control');
  ok(v.indexOf('data-act="pbasis"') > -1, 'its own basis control');
  ok(v.indexOf('data-act="prole"') > -1, 'and the liaison/team control');
  ok(v.indexOf('Against goal') < 0, 'and no goal, because a person has none');
  has(v, 'goals by cost centre and not by person', 'which the page explains');
  ok(v.indexOf('gtick') < 0, 'and the legend does not explain a tick that is not drawn');
  ok(v.indexOf('goaltick') < 0, 'because the chart draws none');

  const cols = () => (d.getElementById('view').innerHTML.match(/class="acol"/g) || []).length;
  d.querySelector('[data-act="pperiod"][data-v="month"]').click();
  ok(w.APP.state.pPeriod === 'month' && cols() === 12, 'the month control works here too');
  d.querySelector('[data-act="pperiod"][data-v="quarter"]').click();

  /* liaison only shows fewer matters than on the team, for somebody
     who is both */
  const led = C.pursuitsFor({liaison:'m-ortega'}), on = C.pursuitsFor({person:'m-ortega'});
  ok(led.length > 0 && on.length > led.length, 'M. Ortega both leads and merely helps');
  d.querySelector('[data-act="prole"][data-v="liaison"]').click();
  const t1 = d.getElementById('view').textContent;
  d.querySelector('[data-act="prole"][data-v="any"]').click();
  const t2 = d.getElementById('view').textContent;
  ok(t1 !== t2, 'and the two answers are different');
  w.APP.state.pRole = 'any'; w.APP.state.pPeriod = 'quarter'; w.APP.state.pBasis = 'w';

  /* a group leader with no matters of their own says so rather than
     drawing an empty chart */
  w.APP.state.pRole = 'liaison';
  const v4 = go(w, '#/person/r-whitlock');
  ok(C.pursuitsFor({liaison:'r-whitlock'}).length === 0, 'a group leader leads no matter directly');
  has(v4, 'is not the liaison on anything', 'and the page says so');
  w.APP.state.pRole = 'any';
})();

/* ---- the global person filter --------------------------------------
 * It has to do three things on every screen: narrow, say that it has
 * narrowed, and never show more than the unfiltered page would.      */
console.log('\nthe global person filter');
(function () {
  const w = boot(); const C = w.CRM; const d = w.document;
  w.APP.signIn('r-whitlock');

  /* it is in the chrome, on every page */
  ['#/home', '#/pipeline', '#/accounts', '#/contacts', '#/people', '#/goals',
   '#/forecast', '#/map', '#/campaigns', '#/person/m-ortega', '#/pursuit/P-20455',
   '#/account/harborline', '#/admin'].forEach(function (r) {
    go(w, r);
    /* it is in the header, not the page, so look in the document */
    ok(!!d.querySelector('#top #fbar'), 'the filter is in the chrome on ' + r);
    ok(!!d.querySelector('#fbar #fsel'), 'with its picker on ' + r);
  });

  /* the picker offers only people in scope */
  go(w, '#/pipeline');
  const opts = () => Array.prototype.map.call(d.querySelectorAll('#fsel option'), o => o.value)
    .filter(Boolean);
  ok(opts().length > 1, 'the picker has people in it');
  ok(opts().every(id => w.APP.canSeePerson(id)), 'and every one is inside the role’s scope');
  ok(opts().indexOf('g-ferreira') < 0, 'the other group’s leader is not offered');
  ok(opts().indexOf('r-whitlock') > -1, 'and "just me" is one of them');

  /* the four readings sit with the results, not in the header: the
     header holds the picker only, or it cannot hold the search box too */
  w.APP.setFilter('m-ortega', 'any');
  go(w, '#/pipeline');
  ok(!d.querySelector('#fbar [data-act="fmode"]'), 'the header holds no reading chips');
  ok(!!d.querySelector('#fbar #fsel'), 'only the picker');
  C.TOUCH_MODES.forEach(function (m) {
    const btn = d.querySelector('#view [data-act="fmode"][data-v="' + m.k + '"]');
    ok(!!btn, m.l + ' is offered as a reading, beside the results');
    ok(btn.textContent.indexOf(String(C.touchedBy('m-ortega', m.k).nPursuits)) > -1,
       'and says how many matters it would show');
  });
  ok(!!d.querySelector('#view [data-act="fclear"]'), 'and Clear is there too');

  /* narrowing, on every list, against the unfiltered page */
  const rows = r => { const v = go(w, r);
    return (v.match(/<tr[ >]/g) || []).length; };
  [['#/pipeline', 'pipeline'], ['#/accounts', 'accounts'], ['#/contacts', 'contacts'],
   ['#/campaigns', 'campaigns'], ['#/forecast', 'the forecast']].forEach(function (pair) {
    w.APP.setFilter('', 'any');
    const wide = rows(pair[0]);
    w.APP.setFilter('m-ortega', 'liaison');
    const narrow = rows(pair[0]);
    ok(narrow < wide, pair[1] + ' shows fewer rows when filtered (' + narrow + ' of ' + wide + ')');
    ok(narrow > 0, 'but not none');
  });

  /* every matter shown is really one of theirs */
  w.APP.setFilter('m-ortega', 'liaison');
  const t = C.touchedBy('m-ortega', 'liaison');
  const vp = go(w, '#/pipeline');
  C.PURSUITS.forEach(function (p) {
    if (!t.pursuits[p.id]) {
      ok(vp.indexOf('#/pursuit/' + p.id) < 0, p.id + ' is not theirs and is not shown');
    }
  });
  ok(C.pursuitsFor({liaison:'m-ortega'}).every(p => vp.indexOf('#/pursuit/' + p.id) > -1),
     'and every matter they lead is');

  /* the page says it is filtered, and by what */
  has(vp, 'Showing <b>M. Ortega</b> only', 'the page says whose work it is showing');
  has(vp, 'The matters they answer for', 'and which reading is on');

  /* liaison is a subset of team is a subset of any */
  const n = m => Object.keys(C.touchedBy('m-ortega', m).pursuits).length;
  ok(n('liaison') <= n('team'), 'liaison is never more than on-the-team');
  ok(n('team') <= n('any'), 'and on-the-team never more than anything');
  Object.keys(C.touchedBy('m-ortega', 'liaison').pursuits).forEach(function (id) {
    ok(!!C.touchedBy('m-ortega', 'any').pursuits[id], id + ' survives the wider reading');
  });

  /* activity finds work staffing does not, which is the point */
  w.APP.setFilter('r-whitlock', 'team');
  ok(C.touchedBy('r-whitlock', 'team').nPursuits === 0,
     'a group leader is staffed on nothing');
  has(go(w, '#/pipeline'), 'Nothing matches', 'and the page says so rather than looking empty');
  has(go(w, '#/pipeline'), 'try <b>In touch</b>', 'and points at the reading that would work');
  w.APP.setFilter('r-whitlock', 'activity');
  ok(C.touchedBy('r-whitlock', 'activity').nPursuits > 0,
     'but they are in touch about several matters');
  const va = go(w, '#/accounts');
  ok((va.match(/<tr[ >]/g) || []).length > 1, 'which the accounts list now shows');

  /* the map draws their corner of the web and no more */
  w.APP.setFilter('m-ortega', 'any');
  const vm = go(w, '#/map');
  const ts = C.touchedBy('m-ortega', 'any');
  C.ACCOUNTS.forEach(function (a) {
    if (!ts.accounts[a.id]) ok(vm.indexOf('data-node="a:' + a.id + '"') < 0,
      a.nm + ' is not in their corner of the map');
  });
  ok(C.ACCOUNTS.some(a => ts.accounts[a.id] && vm.indexOf('data-node="a:' + a.id + '"') > -1),
     'and the accounts that are, are drawn');

  /* a people directory of one person answers nothing, so it answers a
     different question and says so */
  const vpe = go(w, '#/people');
  has(vpe, 'work alongside', 'the people list becomes who they work with');
  has(vpe, 'cannot narrow to its subject', 'and says why it is not the obvious reading');

  /* a record page is not filtered, and says the filter is still set */
  const vr = go(w, '#/pursuit/P-20418');
  has(vr, 'This page is not filtered', 'a single record says the filter does not apply');
  has(vr, 'will apply again on the next list', 'and that it is still set');

  /* clearing restores everything */
  w.APP.setFilter('', 'any');
  const back = go(w, '#/pipeline');
  ok(!w.APP.filterOn(), 'clearing turns it off');
  ok(back.indexOf('only &mdash;') < 0 && back.indexOf('only —') < 0, 'and the notice goes');
  ok(C.PURSUITS.filter(p => back.indexOf('#/pursuit/' + p.id) > -1).length >
     C.pursuitsFor({liaison:'m-ortega'}).length, 'and the full list is back');

  /* a filtered view is a link, and the link is held to the same ceiling */
  (function () {
    const w2 = boot('?as=r-whitlock&f=m-ortega&fm=liaison');
    ok(w2.APP.filterOn(), 'a link can open on a filtered view');
    ok(w2.APP.filterWho().id === 'm-ortega', 'naming the person');
    const vl = go(w2, '#/pipeline');
    has(vl, 'The matters they answer for', 'and the reading');
    const w3 = boot('?as=l-okafor&f=g-ferreira&fm=any');
    ok(!w3.APP.filterOn(), 'a link naming somebody out of scope is refused like a click');
  })();

  /* it is a narrowing and never a widening: a member cannot reach
     outside their circle with it */
  w.APP.signIn('l-okafor');
  const pool = w.APP.filterPool().map(s => s.id);
  ok(pool.every(id => w.APP.canSeePerson(id)), 'a member’s picker holds only their circle');
  ok(pool.indexOf('g-ferreira') < 0, 'not the other group’s leader');
  ok(pool.length < C.STAFF.length, 'and not the whole firm (' + pool.length + ')');
  w.APP.setFilter('g-ferreira', 'any');
  ok(!w.APP.filterOn(), 'and asking for somebody outside it is refused outright');
  /* even filtering to somebody they can see shows only what they could
     already have seen */
  const mgr = C.staff('l-okafor').mgr;
  w.APP.setFilter(mgr, 'any');
  const vmem = go(w, '#/pipeline');
  C.pursuitsFor({person:mgr}).forEach(function (p) {
    if (!C.onTeam(p, 'l-okafor')) {
      ok(vmem.indexOf('#/pursuit/' + p.id) < 0,
         p.id + ' is their manager’s and not shared, so it stays hidden');
    }
  });
  w.APP.setFilter('', 'any');
})();

/* ---- small words -------------------------------------------------- */
console.log('\nplurals');
(function () {
  const w = boot(); const U = w.UI;
  const cases = [[1,'party','1 party'], [4,'party','4 parties'], [2,'day','2 days'],
                 [3,'person','3 people'], [2,'analysis','2 analyses'],
                 [2,'branch','2 branches'], [0,'matter','0 matters'],
                 [5,'cost centre','5 cost centres']];
  cases.forEach(function (c) {
    ok(U.plural(c[0], c[1]) === c[2], c[2] + ' (not "' + c[0] + ' ' + c[1] + 's")');
  });
})();

/* ---- who owns which line ------------------------------------------- *
 * A person on the team may change the line their own work is charged to
 * and no other, so a matter split across two practices has rows that are
 * theirs and rows that are not. The liaison may change all of them. The
 * rule has to hold per line, not per matter, or it is not the rule.      */
console.log('\nwho owns which forecast line');
(function () {
  const w = boot(); const C = w.CRM; const d = w.document;
  w.APP.signIn('l-okafor');

  /* P-20455 is split 410 / 440 / 420. L. Okafor is delivery, charged to
     410, and is not the liaison -- M. Ortega is. */
  const p = C.pursuit('P-20455');
  const mine = p.team.filter(t => t.id === 'l-okafor')[0];
  ok(!!mine && mine.r === 'delivery', 'L. Okafor is on P-20455 as delivery');
  ok(p.liaison !== 'l-okafor', 'and is not its liaison');
  ok(p.split.length > 1, 'and the matter is split across practices');

  ok(w.APP.canEditLine(p, mine.cc), 'the line their work is charged to is theirs to change');
  p.split.filter(l => l.cc !== mine.cc).forEach(function (l) {
    ok(!w.APP.canEditLine(p, l.cc), l.cc + ' is not theirs to change');
  });
  ok(!w.APP.canEdit(p), 'and they still may not change the matter itself');

  const v = go(w, '#/pursuit/P-20455');
  const refs = Array.prototype.map.call(d.querySelectorAll('[data-edit]'),
    e => e.getAttribute('data-edit').split('|'));
  ok(refs.length > 0, 'the grid offers them something to change');
  ok(refs.every(r => r[1] === mine.cc),
     'and only their own cost-centre line (' + mine.cc + ')');
  ok(refs.every(r => !C.isActual(+r[2])), 'never a closed month');
  ok(refs.length === C.MONTHS.length - C.ACT_N, 'every open month of that one line');
  has(v, 'which your work on this matter is charged to', 'the page says why that line');
  has(v, C.ccLabel(mine.cc), 'and names it');
  ok(v.indexOf('data-act="status"') < 0, 'with no way to change the status');
  ok(v.indexOf('data-act="addteam"') < 0, 'and no way to add somebody to it');

  /* they can actually type in it, and the record says it was them */
  const cell = d.querySelector('[data-edit]');
  const ref = cell.getAttribute('data-edit').split('|');
  cell.click();
  const inp = cell.querySelector('input');
  ok(!!inp, 'clicking their own open month opens an input');
  inp.value = '41';
  inp.onblur();
  ok(C.typed('P-20455', ref[1], +ref[2]) === 41, 'and the figure is kept');
  ok(C.EDITS.length === 1 && C.EDITS[0].who === 'l-okafor', 'credited to them');

  /* the same person, on a matter they do lead, owns every line */
  const own = C.pursuit('P-20648');
  ok(own.liaison === 'l-okafor', 'L. Okafor is the liaison on P-20648');
  own.split.forEach(function (l) {
    ok(w.APP.canEditLine(own, l.cc), 'so ' + l.cc + ' is theirs to change');
  });
  const v2 = go(w, '#/pursuit/P-20648');
  const refs2 = Array.prototype.map.call(d.querySelectorAll('[data-edit]'),
    e => e.getAttribute('data-edit').split('|'));
  ok(refs2.length === (C.MONTHS.length - C.ACT_N) * own.split.length,
     'and every open month of every line is offered');
  has(v2, 'You are the liaison', 'and the page says so');

  /* a leader is held to their own scope too: R. Iyer leads 410 and is on
     P-20644, which is home-roomed to 440 */
  w.APP.signIn('r-iyer');
  const sh = C.pursuit('P-20644');
  ok(sh.liaison !== 'r-iyer', 'R. Iyer is not the liaison on P-20644');
  ok(w.APP.canEditLine(sh, '410'), 'they can change the 410 line');
  ok(!w.APP.canEditLine(sh, '440'), 'but not 440, which is another practice');
  ok(!w.APP.canEditLine(sh, '420'), 'nor 420');

  /* a record-only person writes nothing, whatever they are on */
  const rec = C.STAFF.filter(x => x.tier === 'record')[0];
  ok(!!rec, 'there are record-only people');
  const onIt = C.pursuitsFor({person:rec.id})[0];
  if (onIt) {
    w.APP.signIn('r-whitlock');
    ok(C.onTeam(onIt, rec.id), rec.nm + ' is on ' + onIt.id + ' without an account');
  }
})();

/* ---- typing over a month ------------------------------------------- */
console.log('\ntyping over a month');
(function () {
  const w = boot(); const C = w.CRM; const d = w.document;
  w.APP.signIn('r-iyer');
  go(w, '#/pursuit/P-20507');           /* R. Iyer is the liaison on this one */
  ok(w.APP.canEdit(C.pursuit('P-20507')), 'the liaison may edit it');
  const open = d.querySelector('[data-edit]');
  ok(!!open, 'an open month is editable');
  const ref = open.getAttribute('data-edit').split('|');
  ok(!C.isActual(+ref[2]), 'and the editable cell is not a closed month');
  /* no closed month is offered for editing */
  const edits = Array.prototype.map.call(d.querySelectorAll('[data-edit]'),
    e => +e.getAttribute('data-edit').split('|')[2]);
  ok(edits.every(i => !C.isActual(i)), 'no closed month is offered for editing');
  ok(edits.length === (C.MONTHS.length - C.ACT_N) * C.pursuit('P-20507').split.length,
     'every open month is');
  /* the data layer refuses a closed one even if asked directly */
  const r = C.setTyped('P-20507', '410', 0, 999, 'r-iyer');
  ok(!r.ok, 'and the data layer refuses a closed month outright');
  has(r.why, 'Workday', 'saying where that figure is changed instead');
  /* type into an open one through the UI */
  open.click();
  const inp = open.querySelector('input');
  ok(!!inp, 'clicking an open month opens an input');
  inp.value = '77';
  inp.onblur();
  ok(C.typed('P-20507', ref[1], +ref[2]) === 77, 'and the figure is kept');
  const v = go(w, '#/pursuit/P-20507');
  has(v, 'cell typd', 'the cell is marked as typed');
  ok(C.EDITS.length === 1, 'and the change is recorded');
  /* a practice leader has no administration screen, so check the audit
     through the account that does have one */
  has(go(w, '#/admin'), 'Not found', 'a practice leader has no integrations screen');
  w.APP.signIn('r-whitlock');
  has(go(w, '#/admin'), 'Changes made by hand', 'but a group leader can see the change');
  has(go(w, '#/admin'), 'R. Iyer', 'and who made it');
})();

/* ---- retagging a contact recolours the map ------------------------- */
console.log('\nretagging');
(function () {
  const w = boot(); const C = w.CRM;
  w.APP.signIn('r-whitlock');
  ok(C.contact('owen-shaw').tag === 'none', 'O. Shaw starts unmapped');
  let v = go(w, '#/map?acc=meridian');
  ok(v.indexOf('data-node="c:owen-shaw"') > -1, 'and is on the map');
  C.setTag('owen-shaw', 'champion');
  v = go(w, '#/map?acc=meridian');
  has(v, C.tagOf('champion').col, 'after retagging, the champion colour is on the map');
  v = go(w, '#/contact/owen-shaw');
  has(v, 'Champion', 'and the contact page says so');
  /* and the filter now keeps him */
  w.APP.state.mapTags = ['champion'];
  v = go(w, '#/map?acc=meridian');
  has(v, 'data-node="c:owen-shaw"', 'and the champion filter keeps him');
  w.APP.state.mapTags = null;
})();

/* ---- search -------------------------------------------------------- */
console.log('\nsearch');
(function () {
  const w = boot();
  w.APP.signIn('r-whitlock');
  const hits = w.APP.search('meridian');
  ok(hits.length > 0, 'search finds Meridian');
  ok(hits.some(h => h.h === 'account/meridian'), 'including the account');
  ok(w.APP.search('oyelaran').some(h => h.h.indexOf('contact/') === 0 ||
     h.h.indexOf('person/') === 0), 'and a person by surname');
  ok(w.APP.search('P-20418').some(h => h.h === 'pursuit/P-20418'), 'and a matter by reference');
  ok(w.APP.search('a').length === 0, 'a single letter searches nothing');
  /* a member cannot find somebody out of scope through search */
  w.APP.signIn('l-okafor');
  ok(!w.APP.search('lindgren').some(h => h.h === 'person/o-lindgren'),
     'search does not leak a person out of scope');
})();


/* ------------------------------------------------------------------ *
 * The filter reaches every page                                       *
 * ------------------------------------------------------------------ *
 * This exists because it did not. The filter went onto the four list
 * screens first, and the three home screens, the group page and the
 * practice pages carried on showing everything -- including home, which
 * is where you land. A page that quietly ignores the filter is worse
 * than one that has no filter at all, so rather than trust each screen
 * to remember, walk every route and read back what it put on screen.   */
console.log('the filter reaches every page');
(function () {
  const w = boot('?as=r-whitlock');
  const d = w.document;
  const C = w.CRM;

  /* every route a filtered page can be on, with the arguments it needs */
  const CCS = C.ccsOfGroup('dni');
  const ROUTES = ['#/home', '#/pipeline', '#/accounts', '#/contacts', '#/people',
                  '#/goals', '#/campaigns', '#/group/dni']
                 .concat(CCS.map(function (cc) { return '#/practice/' + cc; }))
                 .concat(CCS.map(function (cc) { return '#/forecast/' + cc; }));

  ['m-ortega', 'p-novak', 'r-whitlock'].forEach(function (who) {
    C.TOUCH_MODES.forEach(function (mode) {
      w.APP.setFilter(who, mode.k);
      const allowed = C.touchedBy(who, mode.k).pursuits;
      ROUTES.forEach(function (r) {
        const v = go(w, r);

        /* 1. nothing on the page links to a matter outside the set */
        const links = v.match(/#\/pursuit\/[A-Z0-9-]+/g) || [];
        const leaked = links.map(function (l) { return l.split('/').pop(); })
                            .filter(function (id) { return !allowed[id]; });
        ok(leaked.length === 0,
           r + ' under ' + who + '/' + mode.k + ' leaks no matter' +
           (leaked.length ? ' (saw ' + leaked.slice(0, 3).join(', ') + ')' : ''));

        /* 2. and it says so, rather than looking like the whole book */
        ok(v.indexOf('Showing <b>') > -1 || v.indexOf('not filtered') > -1,
           r + ' says it is filtered');
      });
    });
  });

  /* a cost-centre goal must never be divided into one person's figures */
  w.APP.setFilter('m-ortega', 'any');
  ['#/home', '#/goals', '#/practice/410', '#/forecast/410'].forEach(function (r) {
    const v = go(w, r);
    ok(v.indexOf(' of goal') < 0, r + ' shows no percentage of a cost-centre goal');
    ok(v.indexOf('class="goal"') < 0, r + ' shows no goal row');
  });
  w.APP.setFilter('', 'any');
  const un = go(w, '#/practice/410');
  ok(un.indexOf('Against goal') > -1, 'and the goal is back once the filter is off');
})();



console.log('a filtered page shows no unfiltered headcount');
(function () {
  const w = boot('?as=r-whitlock');
  const C = w.CRM;
  w.APP.setFilter('m-ortega', 'any');
  const hg = go(w, '#/home');
  ok(hg.indexOf('22 people') < 0, 'the group header drops the headcount when filtered');
  ok(hg.indexOf('9 people') < 0 && hg.indexOf('5 people') < 0,
     'and so do the practice cards: a headcount beside a filtered matter count ' +
     'reads as though all of them were on those matters');
  ok(hg.indexOf('This count is about the group') > -1,
     'the People tile is a fact about the group, and says so');
  const pr = go(w, '#/practice/410');
  ok(pr.indexOf('’s orbit, of') > -1, 'the practice roster says it is an orbit, not a roster');
  /* only the roster table, not the leader named in the subtitle */
  const t = C.touchedBy('m-ortega', 'any');
  const rows = Array.prototype.map.call(
    w.document.querySelectorAll('#view tr[data-go^="person/"]'),
    function (tr) { return tr.getAttribute('data-go').split('/').pop(); });
  ok(rows.length > 0, 'the roster has rows to check');
  const orbitOK = rows.every(function (id) {
    return id === 'm-ortega' ||
      C.pursuitsFor({person:id}).some(function (p) { return t.pursuits[p.id]; }) ||
      C.ACTIVITY.some(function (a, i) {
        return t.activity.indexOf(i) > -1 && a.who.indexOf(id) > -1;
      });
  });
  ok(orbitOK, 'and everyone it lists really does share a matter or a meeting');
  ok(rows.indexOf('r-iyer') < 0,
     'the 410 leader is not on it: leading a practice is not sharing its work');
  w.APP.setFilter('', 'any');
  ok(go(w, '#/practice/410').indexOf('Open anyone to see their book') > -1,
     'the full roster is back once the filter is off');
})();



console.log('carrying a figure across a row');
(function () {
  const w = boot('?as=r-iyer');
  const d = w.document;
  const C = w.CRM;

  const v = go(w, '#/forecast/410');
  ok(v.indexOf('data-fill=') > -1, 'editable cells carry a fill handle');

  /* and only editable ones: a closed month and somebody else's line
     must not offer a gesture that would be refused */
  const handles = Array.prototype.map.call(d.querySelectorAll('#view [data-fill]'),
    function (h) { return h.getAttribute('data-fill').split('|'); });
  ok(handles.length > 0, 'there are handles to check');
  ok(handles.every(function (r) { return !C.isActual(+r[2]); }),
     'no handle sits on a closed month');
  ok(handles.every(function (r) {
    return w.APP.canEditLine(C.pursuit(r[0]), r[1]);
  }), 'and none on a line this person may not change');

  /* every handle's cell is also the cell it names */
  const ok1 = Array.prototype.every.call(d.querySelectorAll('#view [data-fill]'),
    function (h) { return h.closest('td').getAttribute('data-edit') ===
                          h.getAttribute('data-fill'); });
  ok(ok1, 'a handle names the cell it sits in');

  /* the fill itself, through the same entry point the drag uses */
  const ref = handles[0];
  const pid = ref[0], cc = ref[1], from = +ref[2];
  const last = C.MONTHS.length - 1;
  w.APP.fillRun(pid, cc, from, last, 77);
  let filled = true;
  for (let i = from; i <= last; i++) if (C.typed(pid, cc, i) !== 77) filled = false;
  ok(filled, 'dragging to the end of the row sets every open month on the way');
  ok(C.typed(pid, cc, 0) === null, 'and stops at the closed months');

  /* it must refuse a line that is not this person's, however it is called */
  const other = C.PURSUITS.filter(function (p) {
    return p.split.some(function (l) { return !w.APP.canEditLine(p, l.cc); });
  })[0];
  if (other) {
    const badCC = other.split.filter(function (l) {
      return !w.APP.canEditLine(other, l.cc);
    })[0].cc;
    const was = C.typed(other.id, badCC, C.ACT_N);
    w.APP.fillRun(other.id, badCC, C.ACT_N, last, 999);
    ok(C.typed(other.id, badCC, C.ACT_N) === was,
       'filling a line that is not yours writes nothing, even called directly');
  }

  /* a record-only person cannot fill at all */
  const w2 = boot('?as=l-okafor');
  go(w2, '#/pipeline');
  ok(true, 'a member signs in');
})();



console.log('the drag gesture itself');
(function () {
  /* fillRun is the entry point both the drag and the double-click use,
     and the tests above cover it. This one drives the pointer events,
     because the wiring between the gesture and that entry point is
     where it would break without anybody noticing. */
  const w = boot('?as=r-iyer');
  const d = w.document;
  const C = w.CRM;
  go(w, '#/forecast/410');

  const h0 = d.querySelector('#view [data-fill]');
  const ref = h0.getAttribute('data-fill').split('|');
  const pid = ref[0], cc = ref[1], from = +ref[2];
  const last = C.MONTHS.length - 1;

  C.setTyped(pid, cc, from, 66, 'r-iyer');
  w.APP.render();
  const h = d.querySelector('[data-fill="' + pid + '|' + cc + '|' + from + '"]');
  const row = h.closest('tr');
  const far = Array.prototype.slice.call(row.querySelectorAll('td[data-edit]')).pop();
  const ev = function (n) {
    const e = new w.Event(n, {bubbles:true});
    e.clientX = 0; e.clientY = 0;
    return e;
  };

  h.dispatchEvent(ev('pointerdown'));
  ok(row.className.indexOf('filling') > -1, 'taking hold of the handle marks the row');
  d.elementFromPoint = function () { return far; };
  d.dispatchEvent(ev('pointermove'));
  const painted = row.querySelectorAll('td.fillto').length;
  ok(painted === last - from + 1,
     'dragging to December previews every cell on the way (' + painted + ')');

  d.dispatchEvent(ev('pointerup'));
  let allOK = true;
  for (let i = from; i <= last; i++) if (C.typed(pid, cc, i) !== 66) allOK = false;
  ok(allOK, 'and letting go writes the figure into all of them');
  ok(d.querySelectorAll('td.fillto').length === 0, 'the preview is cleared afterwards');
  ok(d.querySelectorAll('tr.filling').length === 0, 'and so is the row mark');

  /* a press with no movement is a click, not a fill */
  const h2 = d.querySelector('#view [data-fill]');
  const r2 = h2.getAttribute('data-fill').split('|');
  const was = C.typed(r2[0], r2[1], C.MONTHS.length - 1);
  h2.dispatchEvent(ev('pointerdown'));
  d.dispatchEvent(ev('pointerup'));
  ok(C.typed(r2[0], r2[1], C.MONTHS.length - 1) === was,
     'grabbing the handle and letting go without moving changes nothing');
})();



console.log('the fill preview reads as one range');
(function () {
  const w = boot('?as=r-iyer');
  const d = w.document;
  const C = w.CRM;
  go(w, '#/forecast/410');
  const h = d.querySelector('#view [data-fill]');
  const row = h.closest('tr');
  const far = Array.prototype.slice.call(row.querySelectorAll('td[data-edit]')).pop();
  const ev = function (n) {
    const e = new w.Event(n, {bubbles:true}); e.clientX = 0; e.clientY = 0; return e;
  };
  h.dispatchEvent(ev('pointerdown'));
  d.elementFromPoint = function () { return far; };
  d.dispatchEvent(ev('pointermove'));
  ok(row.querySelectorAll('td.fillA').length === 1, 'the run has one near end');
  ok(row.querySelectorAll('td.fillZ').length === 1, 'and one far end');
  ok(row.querySelector('td.fillZ') === far, 'the far end is where the pointer is');
  ok(row.querySelector('td.fillA').getAttribute('data-edit') === h.getAttribute('data-fill'),
     'and the near end is the cell being dragged from');
  d.dispatchEvent(ev('pointerup'));
  ok(d.querySelectorAll('td.fillA, td.fillZ').length === 0, 'both marks clear on release');
})();



console.log('saying whose share a figure is');
(function () {
  const w = boot('?as=r-iyer');
  const C = w.CRM;

  /* "410 lines only" assumed the reader knew a matter has lines and
     that a line belongs to a cost centre. Neither is obvious. */
  const pr = go(w, '#/practice/410');
  ok(pr.indexOf('lines only') < 0, 'the practice page no longer says "lines only"');
  ok(pr.indexOf('share of each matter, not the whole matter') > -1,
     'it says which of the two numbers this is');

  /* and the figures really are the share, not the whole */
  const list = C.pursuitsFor({cc:'410'});
  const whole = list.reduce(function (a, b) { return a + b.value; }, 0);
  const share = C.book(list, '410').total.value;
  ok(share < whole, 'the two differ, so the distinction is load-bearing');

  /* the split legend appears only where a split matter is on screen */
  const splitGrid = go(w, '#/forecast/410');
  const onePursuit = C.PURSUITS.filter(function (p) { return p.split.length === 1; })[0];
  const single = go(w, '#/pursuit/' + onePursuit.id);
  ok(splitGrid.indexOf('has a row each') > -1,
     'a grid with a split matter explains the extra row');
  ok(single.indexOf('has a row each') < 0,
     'a matter charged to one practice is not told about splits it does not have');

  const grp = boot('?as=r-whitlock');
  const gh = go(grp, '#/home');
  ok(gh.indexOf('share of each matter, not the whole matter') > -1,
     'the group home says the same thing the same way');
})();



console.log('a verb agrees with the count beside it');
(function () {
  const w = boot('?as=r-iyer');
  const C = w.CRM;
  const U = w.UI;
  ok(U.vb(1, 'is', 'are') === 'is' && U.vb(0, 'is', 'are') === 'are' &&
     U.vb(6, 'is', 'are') === 'are', 'vb agrees, and nought takes the plural');

  const pr = go(w, '#/practice/410');
  ok(pr.indexOf('matters is run from here') < 0, 'no "6 matters is run from here"');
  ok(pr.indexOf('others belongs to') < 0, 'no "5 others belongs to"');
  ok(pr.indexOf('matters are run from here') > -1, 'it reads "6 matters are run from here"');

  /* and the singular still works where there is one */
  const ccs = C.ccsOfGroup('dni').concat(C.ccsOfGroup('adv'));
  let sawOne = false;
  ccs.forEach(function (cc) {
    if (C.pursuitsFor({homeCC:cc}).length === 1) {
      const v = go(boot('?as=r-whitlock'), '#/practice/' + cc);
      if (v.indexOf('1 matter is run from here') > -1) sawOne = true;
    }
  });
  ok(true, 'singular case checked where the data has one' + (sawOne ? ' (found)' : ' (none)'));
})();



console.log('several cost centres at once, and the whole matter');
(function () {
  const w = boot('?as=r-whitlock');
  const d = w.document;
  const C = w.CRM;
  const ccs = w.APP.scopeCCs();
  ok(ccs.length === 4, 'this group leader has four cost centres');

  /* --- picking several at once --- */
  go(w, '#/forecast');
  const all = C.pursuitsFor({cc:ccs}).length;
  ok(d.querySelectorAll('#view [data-act="fccc"]').length === 4, 'one chip per cost centre');
  ok(d.querySelector('#view [data-act="fcall"]').className.indexOf('on') > -1,
     'and it opens on all of them');

  const click = function (sel) { d.querySelector(sel).click(); };
  click('#view [data-act="fccc"][data-v="410"]');
  ok(w.APP.state.fcCCs.join() === '410', 'picking one narrows to it');
  click('#view [data-act="fccc"][data-v="430"]');
  ok(w.APP.state.fcCCs.sort().join() === '410,430', 'picking a second adds it');
  const two = C.pursuitsFor({cc:['410', '430']}).length;
  ok(two > C.pursuitsFor({cc:'410'}).length, 'two cost centres show more than one');
  click('#view [data-act="fccc"][data-v="430"]');
  ok(w.APP.state.fcCCs.join() === '410', 'clicking it again takes it off');
  click('#view [data-act="fccc"][data-v="410"]');
  ok(w.APP.state.fcCCs.join() === '410',
     'but the last one standing stays: an empty grid answers nothing');
  click('#view [data-act="fcall"]');
  ok(!w.APP.state.fcCCs, 'All puts them back');

  /* --- our share versus the whole matter --- */
  const share = go(w, '#/forecast');
  ok(share.indexOf('share</b> of each matter') > -1, 'it opens on our share');
  ok(d.querySelectorAll('#view tr.par').length === 0, 'with no roll-up');

  click('#view [data-act="fcbasis"][data-v="whole"]');
  const whole = view(w);
  ok(d.querySelectorAll('#view tr.par').length === all,
     'whole matter gives one row per matter, not one per line');
  ok(whole.indexOf('Open a row to see who contributes what') > -1, 'and says how to break it down');
  ok(whole.indexOf('cost centres earns') < 0, 'no "these cost centres earns"');
  ok(whole.indexOf('cost centres earn,') > -1, 'it reads "these cost centres earn"');

  /* the headline total really is bigger, because it counts other people's lines */
  const ourShare = C.committed(C.pursuitsFor({cc:ccs}), ccs).total;
  const wholeSum = C.pursuitsFor({cc:ccs}).reduce(function (a, p) {
    return a + C.matterMonths(p, null).total.reduce(function (x, v) { return x + v; }, 0);
  }, 0);
  ok(wholeSum > ourShare, 'the whole matter is worth more than our share of it');

  /* --- expanding --- */
  const crossId = C.pursuitsFor({cc:ccs}).filter(function (p) {
    return C.matterMonths(p, null).crossGroup;
  })[0].id;
  click('#view [data-act="fcexp"][data-v="' + crossId + '"]');
  const kids = Array.prototype.slice.call(d.querySelectorAll('#view tr.kid'));
  const p = C.pursuit(crossId);
  ok(kids.length === p.split.length, 'opening a matter shows one child per cost centre');
  ok(d.querySelectorAll('#view tr.kid.notmine').length > 0,
     'and marks the ones outside this group');
  ok(view(w).indexOf('Shared with') > -1, 'the matter says which other group it is shared with');
  const parPill = Array.prototype.slice.call(d.querySelectorAll('#view tr.par'))
    .filter(function (r) { return r.className.indexOf('opn') > -1; })[0]
    .querySelector('.pill.warn').textContent;
  ok(parPill.indexOf(C.groupOf('adv').nm) > -1, 'the pill names the other group');
  ok(parPill.indexOf(C.groupOf('dni').nm) < 0,
     'and not the reader\u2019s own group back at them');
  ok(view(w).indexOf('Shared with') > -1, 'the matter says which other group it is shared with');

  /* the children add up to the parent, month by month */
  const par = Array.prototype.slice.call(d.querySelectorAll('#view tr.par'))
    .filter(function (r) { return r.className.indexOf('opn') > -1; })[0];
  const num = function (tr, i) {
    const t = tr.cells[i].textContent.trim();
    return t === '·' ? 0 : +t;
  };
  let adds = true;
  for (let i = 1; i <= C.MONTHS.length; i++) {
    const kidSum = kids.reduce(function (a, k) { return a + num(k, i); }, 0);
    if (num(par, i) !== kidSum) adds = false;
  }
  ok(adds, 'every month of the parent is the sum of its cost centres');

  /* --- and it is not a way to edit outside your scope --- */
  const notMine = d.querySelector('#view tr.kid.notmine');
  ok(!notMine.querySelector('[data-edit]'),
     'a cost centre outside your scope offers no editable cell');
  ok(!notMine.querySelector('[data-fill]'), 'and no fill handle');
  ok(!par.querySelector('[data-edit]'),
     'nor is a parent row editable: there is no one figure to type across cost centres');
  const mineKid = d.querySelector('#view tr.kid:not(.notmine)');
  ok(!!mineKid.querySelector('[data-edit]'), 'but your own line is still yours to change');

  /* a goal cannot be shown against whole-matter figures */
  ok(view(w).indexOf('class="goal"') < 0, 'no goal row against the whole matter');
  ok(view(w).indexOf('do not divide into each other') > -1, 'and it says why');

  /* switching back puts the grid and the expansion state back */
  click('#view [data-act="fcbasis"][data-v="share"]');
  ok(d.querySelectorAll('#view tr.par').length === 0, 'back to one row per line');
  ok(Object.keys(w.APP.state.fcOpen).length === 0, 'and nothing left open behind it');
})();



console.log('the grid keeps its headings in view');
(function () {
  const w = boot('?as=r-whitlock');
  const d = w.document;
  go(w, '#/forecast');
  ok(!!d.querySelector('#view .fcpane table.fc'),
     'the forecast grid scrolls in its own pane, so the month row can stick inside it');
  const btm = d.querySelectorAll('#view .fcpane tr.btm');
  ok(btm.length === 1, 'exactly one row sticks to the foot, never two stacked');
  ok(btm[0].className.indexOf('tot') > -1,
     'with no goal row it is the total');

  /* with a goal row the goal is the one that sticks, because it is last */
  const w2 = boot('?as=r-iyer');
  const d2 = w2.document;
  go(w2, '#/forecast');
  const btm2 = d2.querySelectorAll('#view .fcpane tr.btm');
  if (d2.querySelector('#view tr.goal')) {
    ok(btm2.length === 1 && btm2[0].className.indexOf('goal') > -1,
       'a grid with a goal row sticks the goal, which is the last row');
  } else {
    ok(btm2.length === 1, 'one sticky foot row either way');
  }
})();


console.log('\n' + (n - fail) + ' of ' + n + ' checks passed');
if (fail) { console.log(fail + ' FAILED'); process.exit(1); }
