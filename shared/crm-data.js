/* The dataset the product demo runs on.
   ----------------------------------------------------------------------
   One source of truth for crm/: the firm's own hierarchy, its people, its
   accounts and contacts, its pursuits, the monthly numbers, the activity
   feed and the campaigns. crm/app.js and crm/records.js read it; nothing
   here touches the DOM, so it can be exercised in node.

   EVERY ORGANISATION, PERSON, MATTER, FIGURE AND NEWS ITEM IS INVENTED.

   Money is in $ thousands throughout. Hours are hours.
   "Today" is 10 March 2027, which is why the three closed months are
   December, January and February and the estimates start in March. */
(function (root) {
'use strict';

/* ------------------------------------------------------------------ *
 * 1. Calendar                                                         *
 * ------------------------------------------------------------------ */

var TODAY = '2027-03-10';
var TODAY_LABEL = '10 March 2027';

/* Thirteen columns: three closed months of actuals, then ten open months
   of estimate. ACT_N is the boundary and is used everywhere rather than a
   literal 3, because a demo that disagrees with itself about which months
   are closed is worse than no demo. */
var MONTHS = [
  {k:'2026-12', l:'Dec 26', q:'Q4 26'},
  {k:'2027-01', l:'Jan 27', q:'Q1 27'},
  {k:'2027-02', l:'Feb 27', q:'Q1 27'},
  {k:'2027-03', l:'Mar 27', q:'Q1 27'},
  {k:'2027-04', l:'Apr 27', q:'Q2 27'},
  {k:'2027-05', l:'May 27', q:'Q2 27'},
  {k:'2027-06', l:'Jun 27', q:'Q2 27'},
  {k:'2027-07', l:'Jul 27', q:'Q3 27'},
  {k:'2027-08', l:'Aug 27', q:'Q3 27'},
  {k:'2027-09', l:'Sep 27', q:'Q3 27'},
  {k:'2027-10', l:'Oct 27', q:'Q4 27'},
  {k:'2027-11', l:'Nov 27', q:'Q4 27'},
  {k:'2027-12', l:'Dec 27', q:'Q4 27'}
];
var ACT_N = 3;                       /* Dec, Jan, Feb are closed */
var isActual = function (i) { return i < ACT_N; };
var monthIdx = function (key) {
  for (var i = 0; i < MONTHS.length; i++) { if (MONTHS[i].k === key) return i; }
  return -1;
};

/* ------------------------------------------------------------------ *
 * 2. Taxonomies                                                       *
 * ------------------------------------------------------------------ */

/* The five pursuit statuses, in the order a pursuit moves through them
   backwards: won first because it is what a bar should start from.
   Colours are a lightness ladder, not five hues at one lightness: every
   adjacent pair clears 19.8 OKLab normal, 14.2 deuteranopia and 9.5
   protanopia against the card surface. Never the only cue -- every bar
   segment is also in the legend and in the table underneath it. */
var STATUS = [
  {k:'won',         l:'Won',         col:'#2a8256', prob:1.00, open:false,
   note:'Signed and in delivery. Its remaining months are backlog, not pipeline.'},
  {k:'hot',         l:'Hot',         col:'#f4857c', prob:0.70, open:true,
   note:'Scope agreed or a proposal out with a date on it.'},
  {k:'warm',        l:'Warm',        col:'#f0cf5a', prob:0.45, open:true,
   note:'A live conversation, no decision date.'},
  {k:'qualifying',  l:'Qualifying',  col:'#5aa9f0', prob:0.25, open:true,
   note:'We are working out whether there is a matter here at all.'},
  {k:'prospecting', l:'Prospecting', col:'#6d4fbf', prob:0.10, open:true,
   note:'One-way contact. No reply yet.'}
];
var statusOf = function (k) {
  for (var i = 0; i < STATUS.length; i++) { if (STATUS[i].k === k) return STATUS[i]; }
  return STATUS[STATUS.length - 1];
};

/* How a contact sits in a buying decision. Five tagged roles and an
   untagged state. The untagged state is drawn as an outline with no fill
   rather than given a sixth hue, because a sixth hue at this lightness
   cannot be told from the fifth under protanopia. */
var TAGS = [
  {k:'decision',   l:'Decision maker',  col:'#f4857c', shape:'circle',
   note:'Signs, or can kill it on their own.'},
  {k:'economic',   l:'Economic buyer',  col:'#f0cf5a', shape:'diamond',
   note:'Owns the budget the fee comes out of.'},
  {k:'champion',   l:'Champion',        col:'#2a8256', shape:'triangle',
   note:'Argues our case internally when we are not in the room.'},
  {k:'influencer', l:'Influencer',      col:'#5aa9f0', shape:'square',
   note:'No budget and no signature, but the decision maker asks them.'},
  {k:'gatekeeper', l:'Gatekeeper',      col:'#6d4fbf', shape:'hex',
   note:'Controls access, procurement or the panel. Can stop a pitch reaching anyone.'}
];
var TAG_NONE = {k:'none', l:'Not yet mapped', col:'#7e8b9c', shape:'outline',
  note:'We hold the contact, but nobody has said what part they play.'};
var tagOf = function (k) {
  for (var i = 0; i < TAGS.length; i++) { if (TAGS[i].k === k) return TAGS[i]; }
  return TAG_NONE;
};

/* Where a field came from. Kept because the automation is the point of the
   design, but worn as a one-word chip on a record rather than explained. */
var SRC = {
  wd:{l:'Workday',  c:'#5ec8c0'},
  ol:{l:'Outlook',  c:'#7fb2f0'},
  hs:{l:'HubSpot',  c:'#f09a6a'},
  ia:{l:'Intapp',   c:'#c79af0'},
  nw:{l:'News feed',c:'#9aa5b4'},
  me:{l:'Entered',  c:'#8c97a8'},
  ca:{l:'Calculated',c:'#8c97a8'}
};

/* ------------------------------------------------------------------ *
 * 3. The firm                                                         *
 * ------------------------------------------------------------------ */

var GROUPS = [
  {id:'dni', nm:'Disputes and Investigations', lead:'r-whitlock'},
  {id:'adv', nm:'Advisory',                    lead:'g-ferreira'}
];

/* A practice is one cost centre here. Goal is the annual revenue target in
   $K, set by month and summed -- never the other way round. */
var PRACTICES = [
  {cc:'410', nm:'Forensic Accounting',  group:'dni', lead:'r-iyer',
   goals:[94,107,117,114,118,120,101,82,76,73,63,50]},
  {cc:'420', nm:'Data Analytics',       group:'dni', lead:'s-chen',
   goals:[128,137,144,139,153,162,140,126,108,93,76,59]},
  {cc:'430', nm:'Economic Damages',     group:'dni', lead:'p-novak',
   goals:[132,129,122,122,146,149,151,142,137,116,85,64]},
  {cc:'440', nm:'Investigations',       group:'dni', lead:'j-haig',
   goals:[80,89,90,90,102,112,102,82,63,56,53,41]},
  {cc:'510', nm:'Construction Advisory',group:'adv', lead:'t-reyes',
   goals:[76,89,92,92,83,76,84,85,91,88,78,66]},
  {cc:'520', nm:'Valuation',            group:'adv', lead:'k-osei',
   goals:[77,91,91,84,84,91,91,84,81,75,61,45]}
];
var practiceOf = function (cc) {
  for (var i = 0; i < PRACTICES.length; i++) { if (PRACTICES[i].cc === cc) return PRACTICES[i]; }
  return null;
};
var groupOf = function (id) {
  for (var i = 0; i < GROUPS.length; i++) { if (GROUPS[i].id === id) return GROUPS[i]; }
  return null;
};
var practicesInGroup = function (gid) {
  return PRACTICES.filter(function (p) { return p.group === gid; });
};
var ccsOfGroup = function (gid) {
  return practicesInGroup(gid).map(function (p) { return p.cc; });
};
var ccLabel = function (cc) { var p = practiceOf(cc); return p ? cc + ' ' + p.nm : cc; };

/* ------------------------------------------------------------------ *
 * 4. Our people                                                       *
 * ------------------------------------------------------------------ *
 * grade drives the rate card and, with it, whether the person is
 * expected to hold a licence. tier is stated, not inferred:
 *   full    signs in and works in the system
 *   record  exists so hours and billing attribute to them, never signs in
 * mgr is the reporting line, which exists for all of them -- including the
 * ones with no sign-in, which is why it cannot hang off a system user. */

var STAFF = [
  /* group leadership */
  {id:'r-whitlock', nm:'R. Whitlock',  gr:'SMD', cc:'410', mgr:null, tier:'full',
   role:'group', group:'dni', title:'Business group leader, Disputes and Investigations',
   office:'New York', hrs:96,  util:38},
  {id:'g-ferreira', nm:'G. Ferreira',  gr:'SMD', cc:'510', mgr:null, tier:'full',
   role:'group', group:'adv', title:'Business group leader, Advisory',
   office:'Houston', hrs:104, util:41},

  /* 410 Forensic Accounting */
  {id:'r-iyer',     nm:'R. Iyer',      gr:'SMD', cc:'410', mgr:'r-whitlock', tier:'full',
   role:'practice', title:'Practice leader, Forensic Accounting', office:'New York', hrs:168, util:61},
  {id:'m-ortega',   nm:'M. Ortega',    gr:'MD',  cc:'410', mgr:'r-iyer', tier:'full',
   title:'Managing director', office:'Chicago', hrs:338, util:88},
  {id:'h-lindqvist',nm:'H. Lindqvist', gr:'Director', cc:'410', mgr:'m-ortega', tier:'full',
   title:'Director', office:'Chicago', hrs:392, util:94},
  {id:'d-alvarez',  nm:'D. Alvarez',   gr:'Manager', cc:'410', mgr:'m-ortega', tier:'full',
   title:'Manager', office:'Chicago', hrs:446, util:102},
  {id:'l-okafor',   nm:'L. Okafor',    gr:'Manager', cc:'410', mgr:'m-ortega', tier:'full',
   title:'Manager', office:'Chicago', hrs:424, util:99},
  {id:'r-iqbal',    nm:'R. Iqbal',     gr:'Associate', cc:'410', mgr:'h-lindqvist', tier:'record',
   title:'Associate', office:'Chicago', hrs:468, util:106},
  {id:'a-boateng',  nm:'A. Boateng',   gr:'Analyst', cc:'410', mgr:'d-alvarez', tier:'record',
   title:'Analyst', office:'Chicago', hrs:502, util:111},
  {id:'e-fairhurst',nm:'E. Fairhurst', gr:'Manager', cc:'410', mgr:'m-ortega', tier:'record',
   title:'Manager. Left in October; still owns history.', office:'Chicago', hrs:0, util:null, left:true},

  /* 420 Data Analytics */
  {id:'s-chen',     nm:'S. Chen',      gr:'SMD', cc:'420', mgr:'r-whitlock', tier:'full',
   role:'practice', title:'Practice leader, Data Analytics', office:'San Francisco', hrs:205, util:72},
  {id:'j-park',     nm:'J. Park',      gr:'MD',  cc:'420', mgr:'s-chen', tier:'full',
   title:'Managing director', office:'San Francisco', hrs:361, util:91},
  {id:'n-varga',    nm:'N. Varga',     gr:'Director', cc:'420', mgr:'j-park', tier:'full',
   title:'Director', office:'Chicago', hrs:388, util:93},
  {id:'f-dupont',   nm:'F. Dupont',    gr:'Associate', cc:'420', mgr:'n-varga', tier:'record',
   title:'Associate', office:'San Francisco', hrs:455, util:104},
  {id:'t-oyelaran', nm:'T. Oyelaran',  gr:'Analyst', cc:'420', mgr:'n-varga', tier:'record',
   title:'Analyst', office:'San Francisco', hrs:512, util:113},

  /* 430 Economic Damages */
  {id:'p-novak',    nm:'P. Novak',     gr:'SMD', cc:'430', mgr:'r-whitlock', tier:'full',
   role:'practice', title:'Practice leader, Economic Damages', office:'Chicago', hrs:301, util:86},
  {id:'e-rossi',    nm:'E. Rossi',     gr:'Director', cc:'430', mgr:'p-novak', tier:'full',
   title:'Director', office:'New York', hrs:375, util:92},
  {id:'m-sandoval', nm:'M. Sandoval',  gr:'Manager', cc:'430', mgr:'e-rossi', tier:'full',
   title:'Manager', office:'New York', hrs:438, util:101},
  {id:'p-achebe',   nm:'P. Achebe',    gr:'Analyst', cc:'430', mgr:'m-sandoval', tier:'record',
   title:'Analyst', office:'New York', hrs:488, util:109},

  /* 440 Investigations */
  {id:'j-haig',     nm:'J. Haig',      gr:'SMD', cc:'440', mgr:'r-whitlock', tier:'full',
   role:'practice', title:'Practice leader, Investigations', office:'Washington DC', hrs:224, util:74},
  {id:'c-moreau',   nm:'C. Moreau',    gr:'Director', cc:'440', mgr:'j-haig', tier:'full',
   title:'Director', office:'Washington DC', hrs:366, util:90},
  {id:'y-tanaka',   nm:'Y. Tanaka',    gr:'Manager', cc:'440', mgr:'c-moreau', tier:'full',
   title:'Manager', office:'Washington DC', hrs:430, util:100},
  {id:'b-adeyemi',  nm:'B. Adeyemi',   gr:'Associate', cc:'440', mgr:'c-moreau', tier:'record',
   title:'Associate', office:'Washington DC', hrs:462, util:105},

  /* 510 Construction Advisory */
  {id:'t-reyes',    nm:'T. Reyes',     gr:'SMD', cc:'510', mgr:'g-ferreira', tier:'full',
   role:'practice', title:'Practice leader, Construction Advisory', office:'Houston', hrs:289, util:83},
  {id:'i-kovac',    nm:'I. Kovac',     gr:'Manager', cc:'510', mgr:'t-reyes', tier:'full',
   title:'Manager', office:'Houston', hrs:441, util:101},
  {id:'s-brandt',   nm:'S. Brandt',    gr:'Analyst', cc:'510', mgr:'i-kovac', tier:'record',
   title:'Analyst', office:'Houston', hrs:496, util:110},

  /* 520 Valuation */
  {id:'k-osei',     nm:'K. Osei',      gr:'SMD', cc:'520', mgr:'g-ferreira', tier:'full',
   role:'practice', title:'Practice leader, Valuation', office:'London', hrs:248, util:78},
  {id:'w-nkemelu',  nm:'W. Nkemelu',   gr:'Manager', cc:'520', mgr:'k-osei', tier:'full',
   title:'Manager', office:'London', hrs:434, util:100},
  {id:'o-lindgren',  nm:'O. Lindgren', gr:'Analyst', cc:'520', mgr:'w-nkemelu', tier:'record',
   title:'Analyst', office:'London', hrs:481, util:108}
];

/* Standard charge-out rate by grade, $ per hour. The card; what was
   actually billed may differ, and where it does the difference is shown. */
var CARD = {SMD:620, MD:520, Director:420, Manager:330, Associate:230, Analyst:165};

var _staffById = {};
STAFF.forEach(function (p) { _staffById[p.id] = p; });
var staff = function (id) { return _staffById[id] || null; };

/* Children by manager, indexed once. Scanning the list per person is
   O(n squared) and becomes a visible stutter well before this firm's real
   size. */
var _kids = null;
function kids(id) {
  if (!_kids) {
    _kids = {};
    STAFF.forEach(function (p) {
      if (!p.mgr) return;
      (_kids[p.mgr] = _kids[p.mgr] || []).push(p.id);
    });
  }
  return _kids[id] || [];
}
/* Everyone at or below a person in the reporting line. Cycle-safe.
   Leavers are included: they own history, and dropping them makes last
   quarter irreproducible. */
function reportsOf(id) {
  var out = [], seen = {}, stack = [id];
  while (stack.length) {
    var cur = stack.pop();
    if (seen[cur]) continue;
    seen[cur] = 1;
    if (_staffById[cur]) out.push(cur);
    kids(cur).forEach(function (k) { stack.push(k); });
  }
  return out;
}
var staffInCC    = function (cc)  { return STAFF.filter(function (p) { return p.cc === cc; }); };
var staffInGroup = function (gid) {
  var ccs = practicesInGroup(gid).map(function (p) { return p.cc; });
  return STAFF.filter(function (p) { return ccs.indexOf(p.cc) > -1; });
};

/* ------------------------------------------------------------------ *
 * 5. Accounts                                                         *
 * ------------------------------------------------------------------ *
 * kind matters more here than in a product CRM. A disputes firm is
 * routinely engaged by a law firm on behalf of somebody else, so the
 * party that pays the invoice is often not the party whose dispute it
 * is. Value rolls up to the end client; invoices go to the intermediary. */

var ACC_KIND = {
  client:      {l:'End client',       note:'The party whose dispute this is. Value rolls up here.'},
  counsel:     {l:'Retaining counsel',note:'A law firm that engages us for its client. Invoices go here.'},
  cocounsel:   {l:'Co-counsel',       note:'A second firm on the same matter. No fee share, but it must clear conflicts.'},
  insurer:     {l:'Insurer',          note:'Funds a defence and approves the budget. Not the client of record.'},
  introducer:  {l:'Introducer',       note:'Brings us work for a share of the referral credit.'},
  prospect:    {l:'Prospect',         note:'No engagement yet.'}
};

var ACCOUNTS = [
  {id:'meridian',  nm:'Meridian Steel Corp',      kind:'client',  owner:'p-novak',
   ind:'Metals and mining', since:'2019', hq:'Cleveland, Ohio', emp:'11,400',
   dom:'meridiansteel', billed12:1180, ar:410, arDays:38,
   note:'Cleared annually. Two live matters and the widest buying committee on the book.'},
  {id:'harborline', nm:'Harborline Health System', kind:'client', owner:'m-ortega',
   ind:'Healthcare', since:'2026', hq:'Portland, Maine', emp:'8,900',
   dom:'harborlinehealth', billed12:310, ar:96, arDays:22,
   note:'Cleared with an ethical wall to the Meridian team.'},
  {id:'atlas',     nm:'Atlas Energy Partners',    kind:'client',  owner:'t-reyes',
   ind:'Energy', since:'2026', hq:'Houston, Texas', emp:'3,200',
   dom:'atlasenergy', billed12:520, ar:140, arDays:31},
  {id:'calder',    nm:'Calder and Voss LLP',      kind:'counsel', owner:'p-novak',
   ind:'Legal', since:'2017', hq:'Chicago, Illinois', emp:'640',
   dom:'caldervoss', billed12:2200, ar:218, arDays:44,
   note:'Nine matters referred since 2017, six of them won. Our largest single source of work.'},
  {id:'haldane',   nm:'Haldane Price LLP',        kind:'counsel', owner:'m-ortega',
   ind:'Legal', since:'2026', hq:'Boston, Massachusetts', emp:'310',
   dom:'haldaneprice', billed12:780, ar:62, arDays:19},
  {id:'pell',      nm:'Pell and Marchetti',       kind:'cocounsel', owner:'m-ortega',
   ind:'Legal', since:'2026', hq:'Portland, Maine', emp:'85',
   dom:'pellmarchetti', billed12:0, ar:0, arDays:0},
  {id:'barrow',    nm:'Barrow Mutual',            kind:'insurer', owner:'s-chen',
   ind:'Insurance', since:'2021', hq:'Hartford, Connecticut', emp:'5,100',
   dom:'barrowins', billed12:640, ar:0, arDays:0,
   note:'We sit on its expert panel to 2028.'},
  {id:'peregrine', nm:'Peregrine Consulting',     kind:'introducer', owner:'t-reyes',
   ind:'Consulting', since:'2022', hq:'Houston, Texas', emp:'120',
   dom:'peregrineco', billed12:208, ar:0, arDays:0,
   note:'Two to three introductions a year, mostly energy. Credited 40 percent.'},
  {id:'northwind', nm:'Northwind Logistics',      kind:'prospect', owner:'p-novak',
   ind:'Transport and logistics', since:null, hq:'Minneapolis, Minnesota', emp:'6,700',
   dom:'northwind', billed12:0, ar:0, arDays:0},
  {id:'sable',     nm:'Sable Insurance Group',    kind:'prospect', owner:'m-ortega',
   ind:'Insurance', since:null, hq:'Des Moines, Iowa', emp:'2,400',
   dom:'sableins', billed12:0, ar:0, arDays:0,
   note:'An insurer buying for itself. Unlike Barrow Mutual it would be the client, not the funder.'},
  {id:'cobalt',    nm:'Cobalt Mining Group',      kind:'prospect', owner:'t-reyes',
   ind:'Metals and mining', since:null, hq:'Salt Lake City, Utah', emp:'4,050',
   dom:'cobaltmining', billed12:0, ar:0, arDays:0},
  {id:'vantage',   nm:'Vantage Payments',         kind:'prospect', owner:'l-okafor',
   ind:'Financial services', since:null, hq:'Austin, Texas', emp:'980',
   dom:'vantagepay', billed12:0, ar:0, arDays:0},
  {id:'brightwell',nm:'Brightwell Pharma',        kind:'client',  owner:'j-haig',
   ind:'Pharmaceuticals', since:'2024', hq:'Raleigh, North Carolina', emp:'7,300',
   dom:'brightwellpharma', billed12:445, ar:88, arDays:26},
  {id:'kestrel',   nm:'Kestrel Grid Holdings',    kind:'client',  owner:'k-osei',
   ind:'Utilities', since:'2025', hq:'Leeds, United Kingdom', emp:'2,100',
   dom:'kestrelgrid', billed12:296, ar:54, arDays:29},
  {id:'arden',     nm:'Arden Carrow LLP',         kind:'counsel', owner:'j-haig',
   ind:'Legal', since:'2023', hq:'Washington DC', emp:'420',
   dom:'ardencarrow', billed12:510, ar:71, arDays:24},
  {id:'glenmoor',  nm:'Glenmoor Transit Authority', kind:'prospect', owner:'t-reyes',
   ind:'Public sector', since:null, hq:'Denver, Colorado', emp:'3,800',
   dom:'glenmoortransit', billed12:0, ar:0, arDays:0},
  {id:'lanstead',  nm:'Lanstead Foods',           kind:'prospect', owner:'s-chen',
   ind:'Consumer goods', since:null, hq:'Omaha, Nebraska', emp:'14,200',
   dom:'lansteadfoods', billed12:0, ar:0, arDays:0},
  {id:'ravenhill', nm:'Ravenhill Capital',        kind:'client',  owner:'p-novak',
   ind:'Asset management', since:'2022', hq:'New York, New York', emp:'610',
   dom:'ravenhillcap', billed12:612, ar:130, arDays:33}
];
var _accById = {};
ACCOUNTS.forEach(function (a) { _accById[a.id] = a; });
var account = function (id) { return _accById[id] || null; };

/* Ties between accounts, drawn as dashed lines on the relationship map.
   These are the ones that explain an invoice: who acts for whom, who funds
   what, who introduced whom. */
var ACC_TIES = [
  {a:'calder',    b:'meridian',   l:'Counsel to Meridian'},
  {a:'calder',    b:'atlas',      l:'Counsel to Atlas'},
  {a:'calder',    b:'northwind',  l:'Would act on the antitrust claim'},
  {a:'barrow',    b:'meridian',   l:'Funds the defence'},
  {a:'haldane',   b:'harborline', l:'Counsel to Harborline'},
  {a:'haldane',   b:'sable',      l:'Coverage counsel'},
  {a:'pell',      b:'harborline', l:'Co-counsel'},
  {a:'pell',      b:'haldane',    l:'Co-counsel on the same matter'},
  {a:'peregrine', b:'atlas',      l:'Introduced Atlas'},
  {a:'peregrine', b:'cobalt',     l:'Introduced Cobalt'},
  {a:'arden',     b:'brightwell', l:'Counsel to Brightwell'},
  {a:'arden',     b:'ravenhill',  l:'Counsel on the valuation dispute'},
  {a:'calder',    b:'lanstead',   l:'Acts for Lanstead elsewhere'}
];

/* ------------------------------------------------------------------ *
 * 6. Contacts                                                         *
 * ------------------------------------------------------------------ *
 * tag is the buying role, and it is editable in the app -- it is the one
 * field here that only a person can supply. sig is the activity signal
 * behind the relationship strength: meetings and tracked emails in twelve
 * months, matters referred, and the date of the last two-way contact.
 * owner is the one person asked to confirm the relationship. */

var CONTACTS = [
  /* Meridian Steel: a wide committee, which is what good coverage looks like */
  {id:'dana-whitfield', nm:'Dana Whitfield', title:'Chief Financial Officer', acc:'meridian',
   tag:'decision', owner:'p-novak', sig:{mt:6, em:18, ref:0, last:'2027-03-04'},
   note:'Signs the fee estimate and chairs the April scope review.'},
  {id:'hal-brenner', nm:'Hal Brenner', title:'VP Finance', acc:'meridian',
   tag:'economic', owner:'p-novak', sig:{mt:7, em:31, ref:0, last:'2027-03-03'}},
  {id:'maya-oyelaran', nm:'Maya Oyelaran', title:'Associate General Counsel', acc:'meridian',
   tag:'influencer', owner:'p-novak', sig:{mt:9, em:58, ref:0, last:'2027-03-06'}},
  {id:'theo-kraus', nm:'Theo Kraus', title:'Head of Procurement', acc:'meridian',
   tag:'gatekeeper', owner:'p-novak', sig:{mt:3, em:14, ref:0, last:'2027-01-22'},
   note:'Runs the panel review that sets our rates. Cut the panel from nine firms to five in 2025.'},
  {id:'dev-rao', nm:'Dev Rao', title:'Plant Controller', acc:'meridian',
   tag:'champion', owner:'d-alvarez', sig:{mt:4, em:26, ref:0, last:'2027-02-27'}},
  {id:'nora-ellis', nm:'Nora Ellis', title:'Director of Litigation Support', acc:'meridian',
   tag:'influencer', owner:'d-alvarez', sig:{mt:9, em:52, ref:0, last:'2027-03-05'}},
  {id:'owen-shaw', nm:'Owen Shaw', title:'Director of Pricing', acc:'meridian',
   tag:'none', owner:'j-park', sig:{mt:2, em:8, ref:0, last:'2027-02-12'}},
  {id:'ella-finch', nm:'Ella Finch', title:'Head of Internal Audit', acc:'meridian',
   tag:'none', owner:'r-iyer', sig:{mt:1, em:4, ref:0, last:'2026-11-10'},
   note:'Owns the Ohio mill controls review nobody has bid.'},

  /* Harborline Health */
  {id:'grant-holloway', nm:'Grant Holloway', title:'Audit Committee Chair', acc:'harborline',
   tag:'decision', owner:'m-ortega', sig:{mt:3, em:9, ref:0, last:'2027-02-20'}},
  {id:'rosa-delgado', nm:'Rosa Delgado', title:'Chief Compliance Officer', acc:'harborline',
   tag:'champion', owner:'r-iyer', sig:{mt:6, em:29, ref:0, last:'2027-03-01'}},
  {id:'marcus-lau', nm:'Marcus Lau', title:'VP Internal Audit', acc:'harborline',
   tag:'influencer', owner:'l-okafor', sig:{mt:8, em:41, ref:0, last:'2027-03-06'}},
  {id:'abby-stern', nm:'Abby Stern', title:'Deputy General Counsel', acc:'harborline',
   tag:'gatekeeper', owner:'m-ortega', sig:{mt:3, em:12, ref:0, last:'2027-02-14'}},
  {id:'kenji-mori', nm:'Kenji Mori', title:'Head of Internal Audit', acc:'harborline',
   tag:'champion', owner:'l-okafor', sig:{mt:5, em:34, ref:0, last:'2027-03-05'}},
  {id:'liam-foster', nm:'Liam Foster', title:'VP Revenue Cycle', acc:'harborline',
   tag:'none', owner:'l-okafor', sig:{mt:0, em:3, ref:0, last:null},
   note:'Owns the billing data the clinics acquisition will need reviewed. Two emails, no reply.'},

  /* Calder and Voss: the referral source the whole relationship runs through */
  {id:'alan-beck', nm:'Alan Beck', title:'Partner, Antitrust', acc:'calder',
   tag:'decision', owner:'p-novak', sig:{mt:11, em:46, ref:9, fees:2200, last:'2026-11-19'},
   note:'Nine matters since 2017. If he moves firm the credit follows him, not Calder.'},
  {id:'nadia-oakes', nm:'Nadia Oakes', title:'Partner, Antitrust', acc:'calder',
   tag:'champion', owner:'p-novak', sig:{mt:4, em:19, ref:1, fees:0, last:'2027-02-25'}},
  {id:'peter-lund', nm:'Peter Lund', title:'Partner, Intellectual Property', acc:'calder',
   tag:'influencer', owner:'p-novak', sig:{mt:6, em:22, ref:3, fees:640, last:'2027-01-29'}},
  {id:'simon-ward', nm:'Simon Ward', title:'Partner, Product Liability', acc:'calder',
   tag:'none', owner:'p-novak', sig:{mt:1, em:3, ref:0, last:'2027-02-08'},
   note:'One of four partners who joined from a defence boutique in December 2026.'},
  {id:'clara-benitez', nm:'Clara Benitez', title:'Counsel, Energy', acc:'calder',
   tag:'none', owner:'t-reyes', sig:{mt:1, em:5, ref:0, last:'2026-12-16'},
   note:'Houston. The only contact we have in that office.'},
  {id:'jo-adeyemi', nm:'Jo Adeyemi', title:'Practice Manager', acc:'calder',
   tag:'gatekeeper', owner:'d-alvarez', sig:{mt:2, em:37, ref:0, last:'2027-03-04'},
   note:'Books the engagement letters and chases our conflicts clearances.'},

  /* the rest */
  {id:'priya-raman', nm:'Priya Raman', title:'Partner, Healthcare Regulatory', acc:'haldane',
   tag:'decision', owner:'m-ortega', sig:{mt:5, em:23, ref:2, fees:310, last:'2027-01-18'}},
  {id:'victor-mensah', nm:'Victor Mensah', title:'Head of Expert Panels', acc:'barrow',
   tag:'gatekeeper', owner:'s-chen', sig:{mt:2, em:7, ref:0, last:'2027-02-10'},
   note:'Sets the expert fee guidelines our rates are tested against.'},
  {id:'ben-ortiz', nm:'Ben Ortiz', title:'General Counsel', acc:'atlas',
   tag:'decision', owner:'t-reyes', sig:{mt:4, em:15, ref:0, last:'2027-02-26'}},
  {id:'ines-duarte', nm:'Ines Duarte', title:'Partner, Energy', acc:'peregrine',
   tag:'champion', owner:'t-reyes', sig:{mt:3, em:11, ref:2, fees:208, last:'2027-01-29'}},
  {id:'ruth-castellan', nm:'Ruth Castellan', title:'General Counsel', acc:'northwind',
   tag:'economic', owner:'p-novak', sig:{mt:4, em:11, ref:0, last:'2027-03-02'}},
  {id:'omar-haddad', nm:'Omar Haddad', title:'Chief Claims Officer', acc:'sable',
   tag:'economic', owner:'m-ortega', sig:{mt:2, em:9, ref:0, last:'2027-01-18'}},
  {id:'lena-fischer', nm:'Lena Fischer', title:'VP Commercial', acc:'cobalt',
   tag:'influencer', owner:'t-reyes', sig:{mt:1, em:5, ref:0, last:'2027-02-16'}},
  {id:'theo-mbeki', nm:'Theo Mbeki', title:'Head of Financial Crime', acc:'vantage',
   tag:'none', owner:'l-okafor', sig:{mt:0, em:2, ref:0, last:null},
   note:'A webinar registration and two unanswered emails.'},
  {id:'carla-benn', nm:'Carla Benn', title:'General Counsel', acc:'brightwell',
   tag:'decision', owner:'j-haig', sig:{mt:5, em:21, ref:0, last:'2027-02-28'}},
  {id:'ivo-petrov', nm:'Ivo Petrov', title:'Head of Compliance', acc:'brightwell',
   tag:'champion', owner:'c-moreau', sig:{mt:7, em:33, ref:0, last:'2027-03-05'}},
  {id:'sunita-rao', nm:'Sunita Rao', title:'Chief Financial Officer', acc:'kestrel',
   tag:'economic', owner:'k-osei', sig:{mt:4, em:16, ref:0, last:'2027-02-21'}},
  {id:'gordon-flett', nm:'Gordon Flett', title:'Director of Regulation', acc:'kestrel',
   tag:'influencer', owner:'w-nkemelu', sig:{mt:3, em:14, ref:0, last:'2027-03-02'}},
  {id:'mira-sanchez', nm:'Mira Sanchez', title:'Partner, White Collar', acc:'arden',
   tag:'decision', owner:'j-haig', sig:{mt:8, em:27, ref:4, fees:510, last:'2027-03-03'}},
  {id:'ed-tolliver', nm:'Ed Tolliver', title:'Chief Operating Officer', acc:'glenmoor',
   tag:'none', owner:'t-reyes', sig:{mt:1, em:2, ref:0, last:'2027-01-09'}},
  {id:'nina-brandt', nm:'Nina Brandt', title:'VP Supply Chain', acc:'lanstead',
   tag:'influencer', owner:'s-chen', sig:{mt:2, em:6, ref:0, last:'2027-02-05'}},
  {id:'julian-roy', nm:'Julian Roy', title:'Chief Investment Officer', acc:'ravenhill',
   tag:'decision', owner:'p-novak', sig:{mt:6, em:24, ref:0, last:'2027-03-01'}},
  {id:'anita-kaur', nm:'Anita Kaur', title:'Head of Valuations', acc:'ravenhill',
   tag:'influencer', owner:'k-osei', sig:{mt:5, em:19, ref:0, last:'2027-02-24'}}
];
var _conById = {};
CONTACTS.forEach(function (c) { _conById[c.id] = c; });
var contact = function (id) { return _conById[id] || null; };
var contactsFor = function (accId) {
  return CONTACTS.filter(function (c) { return c.acc === accId; });
};
var email = function (c) {
  var a = account(c.acc);
  return c.nm.charAt(0).toLowerCase() + '.' +
         c.nm.split(' ').pop().toLowerCase() + '@' + ((a && a.dom) || 'example') + '.example';
};

/* Relationship strength, 0 to 5, from the activity signal. Owners may
   overrule it; the app records that they did and shows both. */
function strength(c) {
  var s = c.sig || {mt:0, em:0, ref:0, last:null};
  var mt = s.mt >= 6 ? 3 : s.mt >= 3 ? 2 : s.mt >= 1 ? 1 : 0;
  var em = s.em >= 25 ? 2 : s.em >= 8 ? 1 : 0;
  var ref = s.ref >= 4 ? 2 : s.ref >= 1 ? 1 : 0;
  var days = s.last ? Math.round((Date.parse(TODAY) - Date.parse(s.last)) / 86400000) : null;
  var rec = days === null ? -2 : days <= 60 ? 0 : days <= 150 ? -1 : -2;
  var v = Math.min(mt + em, 4) + ref + rec;
  return {v:Math.max(0, Math.min(5, v)), days:days,
          parts:{mt:mt, em:em, ref:ref, rec:rec}};
}

/* ------------------------------------------------------------------ *
 * 7. Campaigns                                                        *
 * ------------------------------------------------------------------ *
 * Marketing spend, and the people it actually put in a room. att is the
 * attendance list: a contact, what they did, and the date. A campaign
 * earns credit for a pursuit only through the pursuit's own campaign
 * field, never by having had somebody in the audience. */

var CAMPAIGNS = [
  {id:'crime-forum-26', nm:'Financial Crime Forum 2026', kind:'Conference, sponsored',
   d:'2026-09-09', cc:'410', owner:'m-ortega', cost:42,
   reach:{inv:null, reg:410, came:410, conv:38},
   note:'Booth and a panel seat. Our largest marketing spend of the year.',
   att:[{id:'rosa-delgado', r:'Attended'}, {id:'omar-haddad', r:'Attended, twice'},
        {id:'mira-sanchez', r:'Attended'}, {id:'carla-benn', r:'Attended'},
        {id:'victor-mensah', r:'Declined'}]},
  {id:'roundtable-chi', nm:'Damages roundtable, Chicago', kind:'Hosted roundtable',
   d:'2026-10-15', cc:'430', owner:'p-novak', cost:18,
   reach:{inv:32, reg:28, came:24, conv:11},
   note:'Invitation only. Attendance is the signal here, not lead volume.',
   att:[{id:'ruth-castellan', r:'Attended'}, {id:'nadia-oakes', r:'Attended'},
        {id:'alan-beck', r:'Spoke, chaired the panel'}, {id:'julian-roy', r:'Attended'},
        {id:'peter-lund', r:'Attended'}]},
  {id:'ediscovery-web', nm:'Webinar: eDiscovery under the new rules', kind:'Webinar',
   d:'2026-11-06', cc:'420', owner:'s-chen', cost:4,
   reach:{inv:null, reg:212, came:96, conv:7},
   note:'Cheap and wide. A single registration is a weak signal and the statuses reflect it.',
   att:[{id:'theo-mbeki', r:'Registered, watched the recording'},
        {id:'nora-ellis', r:'Attended live'}, {id:'nina-brandt', r:'Attended live'},
        {id:'owen-shaw', r:'Registered, did not attend'}]},
  {id:'energy-summit', nm:'Energy Disputes Summit', kind:'Conference, invited speaker',
   d:'2026-11-12', cc:'510', owner:'t-reyes', cost:9,
   reach:{inv:null, reg:180, came:180, conv:14},
   note:'An invitation rather than a sponsorship, which is why the cost is small.',
   att:[{id:'lena-fischer', r:'Attended, approached the panel'},
        {id:'clara-benitez', r:'Attended'}, {id:'ben-ortiz', r:'Attended'},
        {id:'ed-tolliver', r:'Attended'}]},
  {id:'alumni-dinner', nm:'Alumni dinner, New York', kind:'Hosted dinner',
   d:'2026-12-03', cc:'410', owner:'j-park', cost:12,
   reach:{inv:40, reg:34, came:31, conv:9},
   note:'Alumni move in-house and become buyers. The slowest and most reliable source we have.',
   att:[{id:'hal-brenner', r:'Attended'}, {id:'abby-stern', r:'Attended'},
        {id:'sunita-rao', r:'Attended'}, {id:'anita-kaur', r:'Attended'}]},
  {id:'valuation-brief', nm:'Valuation briefing series, London', kind:'Breakfast briefing',
   d:'2027-01-21', cc:'520', owner:'k-osei', cost:7,
   reach:{inv:55, reg:41, came:33, conv:6},
   note:'Three mornings, same audience. Run to keep a quiet practice visible.',
   att:[{id:'gordon-flett', r:'Attended all three'}, {id:'anita-kaur', r:'Attended'},
        {id:'sunita-rao', r:'Attended'}]},
  {id:'pharma-forum-27', nm:'Pharma Compliance Forum 2027', kind:'Conference, sponsored',
   d:'2027-02-04', cc:'440', owner:'j-haig', cost:28,
   reach:{inv:null, reg:260, came:240, conv:21},
   note:'First year sponsoring. Too early to say whether it repeats.',
   att:[{id:'ivo-petrov', r:'Spoke, joint panel with J. Haig'},
        {id:'carla-benn', r:'Attended'}, {id:'mira-sanchez', r:'Attended'}]}
];
var _cmpById = {};
CAMPAIGNS.forEach(function (c) { _cmpById[c.id] = c; });
var campaign = function (id) { return _cmpById[id] || null; };
/* Every campaign a contact appears in. Built by scan: the list is short
   and an index that goes stale after a hand-entered attendance is worse
   than a scan. */
var campaignsFor = function (contactId) {
  return CAMPAIGNS.filter(function (c) {
    return c.att.some(function (a) { return a.id === contactId; });
  });
};
var attendanceOf = function (campId, contactId) {
  var c = campaign(campId);
  if (!c) return null;
  for (var i = 0; i < c.att.length; i++) { if (c.att[i].id === contactId) return c.att[i]; }
  return null;
};

/* ------------------------------------------------------------------ *
 * 8. Pursuits                                                         *
 * ------------------------------------------------------------------ *
 * value   the whole matter in $K, won or not
 * split   how that value divides between cost centres. Must sum to 1.
 * start   the month it begins, as an index into MONTHS. Negative means it
 *         began before this window; past the end means it starts after.
 * months  how long it runs. start + months may run past the window, and
 *         the part that does is reported as "beyond the window" rather
 *         than quietly folded into December.
 * team    who is on it. 'liaison' is accountable for the forecast;
 *         'pursuit' sits alongside; 'delivery' bills the hours.
 * var     closed-month variance against plan. 1.0 is on plan. Only won
 *         work has it, because only won work has actuals. */

var PURSUITS = [
  /* ---- Work sold in 2026 and still running -----------------------
     Every other matter here opened in 2027, which gave the book a shape
     no practice has ever had: nothing running in January, everything
     starting at once in the spring. A real book always has engagements
     winding down from the year before, and they are most of what a
     practice invoices in its first quarter. Without them the attainment
     view reads 43 percent in January and looks broken when it is only
     incomplete.

     These start before the forecast window opens, so most of each one's
     value sits in `before` -- 2026 revenue the window never shows -- and
     only the tail lands in the closed months of 2027. That is exactly
     what a continuing engagement looks like in a January report. */
  {id:'P-20388', nm:'Meridian Steel, 2026 expert report, phase two', acc:'meridian', cc:'430',
   liaison:'p-novak', status:'won', since:'2026-06', start:-5, months:9, value:690, var:0.97,
   campaign:null, split:[{cc:'430', p:0.68}, {cc:'420', p:0.32}],
   parties:[{role:'End client', acc:'meridian'}, {role:'Retaining counsel', acc:'calder'},
            {role:'Insurer', acc:'barrow'}],
   referral:null,
   contacts:['dana-whitfield', 'hal-brenner', 'alan-beck', 'victor-mensah'],
   team:[{id:'p-novak', r:'liaison', cc:'430'}, {id:'e-rossi', r:'delivery', cc:'430'},
         {id:'m-sandoval', r:'delivery', cc:'430'}, {id:'p-achebe', r:'delivery', cc:'430'},
         {id:'f-dupont', r:'delivery', cc:'420'}],
   svc:'The second phase of the quantum report served in 2026: rebuttal, the supplemental damages model, and deposition support through the February hearing.',
   next:{w:'Agree the final invoice with H. Brenner. The matter closes in March and the last two months are not yet billed.', d:'2027-03-18', who:'p-novak', s:'me'}},

  {id:'P-20402', nm:'Harborline Health, 2026 monitorship reporting', acc:'harborline', cc:'410',
   liaison:'m-ortega', status:'won', since:'2026-04', start:-7, months:11, value:620, var:0.98,
   campaign:null, split:[{cc:'410', p:0.74}, {cc:'420', p:0.26}],
   parties:[{role:'End client', acc:'harborline'}, {role:'Retaining counsel', acc:'haldane'}],
   referral:null,
   contacts:['grant-holloway', 'abby-stern', 'priya-raman'],
   team:[{id:'m-ortega', r:'liaison', cc:'410'}, {id:'d-alvarez', r:'delivery', cc:'410'},
         {id:'r-iqbal', r:'delivery', cc:'410'}, {id:'a-boateng', r:'delivery', cc:'410'},
         {id:'t-oyelaran', r:'delivery', cc:'420'}],
   svc:'Quarterly reporting under the 2026 monitorship: testing the remediation plan and reporting to the audit committee until the undertaking expires.',
   next:{w:'A. Stern wants the final quarter\u2019s report two weeks early, before the board changes over.', d:'2027-03-20', who:'d-alvarez', s:'ol'}},

  {id:'P-20415', nm:'Atlas Energy, 2026 royalty audit, remaining fields', acc:'atlas', cc:'420',
   liaison:'s-chen', status:'won', since:'2026-08', start:-4, months:8, value:430, var:0.96,
   campaign:'energy-summit', split:[{cc:'420', p:0.81}, {cc:'430', p:0.19}],
   parties:[{role:'End client', acc:'atlas'}, {role:'Retaining counsel', acc:'calder'},
            {role:'Introduced by', acc:'peregrine'}],
   referral:null,
   contacts:['ben-ortiz', 'nadia-oakes'],
   team:[{id:'s-chen', r:'liaison', cc:'420'}, {id:'n-varga', r:'delivery', cc:'420'},
         {id:'f-dupont', r:'delivery', cc:'420'}, {id:'p-achebe', r:'delivery', cc:'430'}],
   svc:'The last four fields of the royalty audit begun in 2026: volume reconciliation, deduction testing and a schedule the operator can respond to field by field.',
   next:{w:'B. Ortiz has not signed off the field three schedule. Nothing can be billed until he does.', d:'2027-03-24', who:'n-varga', s:'ai'}},

  {id:'P-20427', nm:'Brightwell Pharma, 2026 supply-chain review, final phase', acc:'brightwell', cc:'440',
   liaison:'j-haig', status:'won', since:'2026-07', start:-5, months:9, value:470, var:0.97,
   campaign:null, split:[{cc:'440', p:0.77}, {cc:'410', p:0.23}],
   parties:[{role:'End client', acc:'brightwell'}, {role:'Retaining counsel', acc:'arden'}],
   referral:null,
   contacts:['carla-benn', 'ivo-petrov'],
   team:[{id:'j-haig', r:'liaison', cc:'440'}, {id:'c-moreau', r:'delivery', cc:'440'},
         {id:'y-tanaka', r:'delivery', cc:'440'}, {id:'b-adeyemi', r:'delivery', cc:'440'},
         {id:'e-fairhurst', r:'delivery', cc:'410'}],
   svc:'Closing out the supply-chain integrity review: the last two distributor sites, the consolidated findings and a remediation plan the regulator has already asked to see.',
   next:{w:'C. Benn wants the two site reports merged into one before it goes to the board on 31 March.', d:'2027-03-26', who:'c-moreau', s:'me'}},

  {id:'P-20433', nm:'Ravenhill Capital, 2026 valuation dispute, trial support', acc:'ravenhill', cc:'520',
   liaison:'k-osei', status:'won', since:'2026-09', start:-3, months:7, value:385, var:0.98,
   campaign:'valuation-brief', split:[{cc:'520', p:0.84}, {cc:'430', p:0.16}],
   parties:[{role:'End client', acc:'ravenhill'}, {role:'Retaining counsel', acc:'arden'}],
   referral:null,
   contacts:['julian-roy', 'anita-kaur'],
   team:[{id:'k-osei', r:'liaison', cc:'520'}, {id:'w-nkemelu', r:'delivery', cc:'520'},
         {id:'o-lindgren', r:'delivery', cc:'520'}, {id:'e-rossi', r:'delivery', cc:'430'}],
   svc:'Trial support on the 2026 valuation dispute: rebuttal of the other side\u2019s discount rate, cross-examination preparation and attendance at the March hearing.',
   next:{w:'The hearing moved to 7 April. Re-plan the last two months before the forecast says otherwise.', d:'2027-03-16', who:'k-osei', s:'ai'}},

  {id:'P-20441', nm:'Kestrel Grid, 2026 contract claim, quantum update', acc:'kestrel', cc:'510',
   liaison:'t-reyes', status:'won', since:'2026-10', start:-2, months:8, value:340, var:0.97,
   campaign:null, split:[{cc:'510', p:0.88}, {cc:'430', p:0.12}],
   parties:[{role:'End client', acc:'kestrel'}, {role:'Retaining counsel', acc:'calder'}],
   referral:null,
   contacts:['sunita-rao', 'gordon-flett'],
   team:[{id:'t-reyes', r:'liaison', cc:'510'}, {id:'i-kovac', r:'delivery', cc:'510'},
         {id:'s-brandt', r:'delivery', cc:'510'}, {id:'m-sandoval', r:'delivery', cc:'430'}],
   svc:'Updating the 2026 quantum on the contract claim for the amended pleading: re-measurement of the delay window and a revised prolongation schedule.',
   next:{w:'S. Rao has the revised schedule and has not come back. Chase before the pleading deadline.', d:'2027-03-19', who:'i-kovac', s:'ol'}},

  {id:'P-20418', nm:'Meridian Steel, patent damages', acc:'meridian', cc:'430',
   liaison:'p-novak', status:'won', since:'2027-01', start:1, months:10, value:755, var:1.04,
   campaign:null, split:[{cc:'430', p:0.61}, {cc:'420', p:0.39}],
   parties:[{role:'End client', acc:'meridian'}, {role:'Retaining counsel', acc:'calder'},
            {role:'Insurer funding the defence', acc:'barrow'}],
   referral:{contact:'alan-beck', pct:100},
   contacts:['dana-whitfield', 'nora-ellis', 'alan-beck', 'victor-mensah', 'hal-brenner', 'maya-oyelaran'],
   team:[{id:'p-novak', r:'liaison', cc:'430'}, {id:'m-ortega', r:'pursuit', cc:'410'},
         {id:'d-alvarez', r:'delivery', cc:'410'}, {id:'r-iqbal', r:'delivery', cc:'410'},
         {id:'t-oyelaran', r:'delivery', cc:'420'}, {id:'j-park', r:'delivery', cc:'420'}],
   svc:'Quantum of damages on a patent infringement claim: lost profits and a reasonable royalty, a rebuttal of the claimant expert, and testimony at trial.',
   next:{w:'Hold the April scope review with D. Whitfield, and put the moved analytics work in writing before the June forecast locks.', d:'2027-03-12', who:'p-novak', s:'me'}},

  {id:'P-20455', nm:'Harborline Health, FCPA investigation', acc:'harborline', cc:'410',
   liaison:'m-ortega', status:'won', since:'2027-01', start:1, months:8, value:765, var:0.96,
   campaign:'crime-forum-26', split:[{cc:'410', p:0.45}, {cc:'440', p:0.23}, {cc:'420', p:0.32}],
   parties:[{role:'End client', acc:'harborline'}, {role:'Retaining counsel', acc:'haldane'},
            {role:'Co-counsel', acc:'pell'}],
   referral:{contact:'priya-raman', pct:100},
   contacts:['grant-holloway', 'marcus-lau', 'priya-raman', 'rosa-delgado', 'abby-stern', 'kenji-mori'],
   team:[{id:'m-ortega', r:'liaison', cc:'410'}, {id:'j-haig', r:'pursuit', cc:'440'},
         {id:'h-lindqvist', r:'delivery', cc:'410'}, {id:'l-okafor', r:'delivery', cc:'410'},
         {id:'t-oyelaran', r:'delivery', cc:'420'}, {id:'e-fairhurst', r:'delivery', cc:'410'},
         {id:'y-tanaka', r:'delivery', cc:'440'}],
   svc:'An FCPA investigation for the audit committee: transaction testing across three subsidiaries, interviews with eleven employees, and a report the retaining counsel can hand to the Department of Justice.',
   next:{w:'Send M. Lau the outstanding data request list. He asked for it on 6 March and has not had it.', d:'2027-03-10', who:'l-okafor', s:'ai'}},

  {id:'P-20501', nm:'Atlas Energy, construction claim', acc:'atlas', cc:'510',
   liaison:'t-reyes', status:'won', since:'2026-11', start:-1, months:14, value:745, var:1.01,
   campaign:null, split:[{cc:'510', p:0.53}, {cc:'520', p:0.20}, {cc:'410', p:0.27}],
   parties:[{role:'End client', acc:'atlas'}, {role:'Retaining counsel', acc:'calder'},
            {role:'Introduced by', acc:'peregrine'}],
   referral:{contact:'ines-duarte', pct:40},
   contacts:['ben-ortiz', 'alan-beck', 'ines-duarte', 'clara-benitez'],
   team:[{id:'t-reyes', r:'liaison', cc:'510'}, {id:'m-ortega', r:'pursuit', cc:'410'},
         {id:'i-kovac', r:'delivery', cc:'510'}, {id:'s-brandt', r:'delivery', cc:'510'},
         {id:'r-iqbal', r:'delivery', cc:'410'}, {id:'w-nkemelu', r:'delivery', cc:'520'}],
   svc:'A construction claim defence: delay analysis, measured mile productivity loss, and a quantum report on the disputed variations at the Westcourt plant.',
   next:{w:'Get a written position from Atlas on the Westcourt stoppage before rolling the later months forward.', d:'2027-03-15', who:'t-reyes', s:'me'}},

  {id:'P-20470', nm:'Brightwell Pharma, promotional practices review', acc:'brightwell', cc:'440',
   liaison:'j-haig', status:'won', since:'2026-12', start:0, months:9, value:530, var:0.98,
   campaign:'pharma-forum-27', split:[{cc:'440', p:0.62}, {cc:'420', p:0.38}],
   parties:[{role:'End client', acc:'brightwell'}, {role:'Retaining counsel', acc:'arden'}],
   referral:{contact:'mira-sanchez', pct:100},
   contacts:['carla-benn', 'ivo-petrov', 'mira-sanchez'],
   team:[{id:'j-haig', r:'liaison', cc:'440'}, {id:'c-moreau', r:'pursuit', cc:'440'},
         {id:'y-tanaka', r:'delivery', cc:'440'}, {id:'b-adeyemi', r:'delivery', cc:'440'},
         {id:'f-dupont', r:'delivery', cc:'420'}],
   svc:'A review of promotional practices across two therapeutic areas, with a remediation plan the compliance committee can act on.',
   next:{w:'Agree the second-phase scope with C. Benn before the April committee.', d:'2027-03-18', who:'c-moreau', s:'me'}},

  {id:'P-20482', nm:'Ravenhill Capital, portfolio valuation dispute', acc:'ravenhill', cc:'520',
   liaison:'k-osei', status:'won', since:'2026-12', start:0, months:11, value:612, var:1.07,
   campaign:null, split:[{cc:'520', p:0.58}, {cc:'430', p:0.42}],
   parties:[{role:'End client', acc:'ravenhill'}, {role:'Retaining counsel', acc:'arden'}],
   referral:{contact:'mira-sanchez', pct:100},
   contacts:['julian-roy', 'anita-kaur', 'mira-sanchez'],
   team:[{id:'k-osei', r:'liaison', cc:'520'}, {id:'p-novak', r:'pursuit', cc:'430'},
         {id:'w-nkemelu', r:'delivery', cc:'520'}, {id:'o-lindgren', r:'delivery', cc:'520'},
         {id:'m-sandoval', r:'delivery', cc:'430'}],
   svc:'An independent valuation of eleven illiquid positions, and a report for the dispute with the fund administrator.',
   next:{w:'Send A. Kaur the revised position list. Two of the eleven have moved since January.', d:'2027-03-13', who:'w-nkemelu', s:'ai'}},

  {id:'P-20494', nm:'Kestrel Grid, regulatory cost allocation', acc:'kestrel', cc:'520',
   liaison:'k-osei', status:'won', since:'2027-02', start:2, months:7, value:296, var:0.94,
   campaign:'valuation-brief', split:[{cc:'520', p:0.66}, {cc:'510', p:0.34}],
   parties:[{role:'End client', acc:'kestrel'}],
   referral:null,
   contacts:['sunita-rao', 'gordon-flett'],
   team:[{id:'k-osei', r:'liaison', cc:'520'}, {id:'t-reyes', r:'pursuit', cc:'510'},
         {id:'o-lindgren', r:'delivery', cc:'520'}, {id:'i-kovac', r:'delivery', cc:'510'}],
   svc:'Cost allocation evidence for a price control review, with a defence of the methodology at the hearing.',
   next:{w:'Confirm the hearing date with G. Flett. Everything after June depends on it.', d:'2027-03-20', who:'k-osei', s:'me'}},

  {id:'P-20507', nm:'Meridian Steel, Ohio mill controls review', acc:'meridian', cc:'410',
   liaison:'r-iyer', status:'won', since:'2027-02', start:2, months:6, value:238, var:1.00,
   campaign:null, split:[{cc:'410', p:0.72}, {cc:'440', p:0.28}],
   parties:[{role:'End client', acc:'meridian'}],
   referral:null,
   contacts:['ella-finch', 'dana-whitfield'],
   team:[{id:'r-iyer', r:'liaison', cc:'410'}, {id:'d-alvarez', r:'delivery', cc:'410'},
         {id:'a-boateng', r:'delivery', cc:'410'}, {id:'b-adeyemi', r:'delivery', cc:'440'}],
   svc:'A controls review of the new Ohio rolling mill, covering procurement and inventory, for internal audit.',
   next:{w:'Walk E. Finch through the first three findings before they reach the audit committee pack.', d:'2027-03-24', who:'r-iyer', s:'me'}},

  {id:'P-20515', nm:'Harborline Health, clinics acquisition diligence', acc:'harborline', cc:'420',
   liaison:'s-chen', status:'won', since:'2027-02', start:2, months:5, value:184, var:1.02,
   campaign:null, split:[{cc:'420', p:0.78}, {cc:'410', p:0.22}],
   parties:[{role:'End client', acc:'harborline'}, {role:'Retaining counsel', acc:'haldane'}],
   referral:{contact:'priya-raman', pct:100},
   contacts:['liam-foster', 'abby-stern'],
   team:[{id:'s-chen', r:'liaison', cc:'420'}, {id:'n-varga', r:'delivery', cc:'420'},
         {id:'f-dupont', r:'delivery', cc:'420'}, {id:'l-okafor', r:'delivery', cc:'410'}],
   svc:'Financial and billing diligence on two clinic acquisitions, including a revenue cycle review.',
   next:{w:'L. Foster still has not sent the billing extract. Escalate to A. Stern this week.', d:'2027-03-11', who:'l-okafor', s:'ai'}},

  {id:'P-20610', nm:'Northwind Logistics, antitrust damages', acc:'northwind', cc:'430',
   liaison:'p-novak', status:'hot', since:'2026-10', start:5, months:7, value:510,
   campaign:'roundtable-chi', split:[{cc:'430', p:0.51}, {cc:'420', p:0.31}, {cc:'440', p:0.18}],
   parties:[{role:'End client', acc:'northwind'}, {role:'Retaining counsel', acc:'calder'}],
   referral:{contact:'alan-beck', pct:100},
   contacts:['ruth-castellan', 'alan-beck', 'nadia-oakes'],
   team:[{id:'p-novak', r:'liaison', cc:'430'}, {id:'e-rossi', r:'pursuit', cc:'430'},
         {id:'m-sandoval', r:'delivery', cc:'430'}],
   svc:'Antitrust damages for a claimant: an overcharge estimate, a pass-on analysis, and expert testimony.',
   next:{w:'Get the engagement letter signed. Scope was agreed on the 2 March call and the letter was asked for the same week.', d:'2027-03-11', who:'p-novak', s:'me'}},

  {id:'P-20618', nm:'Brightwell Pharma, second therapeutic area', acc:'brightwell', cc:'440',
   liaison:'j-haig', status:'hot', since:'2027-01', start:4, months:6, value:340,
   campaign:'pharma-forum-27', split:[{cc:'440', p:0.70}, {cc:'420', p:0.30}],
   parties:[{role:'End client', acc:'brightwell'}, {role:'Retaining counsel', acc:'arden'}],
   referral:{contact:'mira-sanchez', pct:100},
   contacts:['ivo-petrov', 'carla-benn'],
   team:[{id:'j-haig', r:'liaison', cc:'440'}, {id:'c-moreau', r:'pursuit', cc:'440'}],
   svc:'The same review extended to oncology, which the committee asked for in February.',
   next:{w:'Price it. I. Petrov wants a number before the April committee and we have not sent one.', d:'2027-03-16', who:'j-haig', s:'me'}},

  {id:'P-20624', nm:'Ravenhill Capital, fee reconstruction', acc:'ravenhill', cc:'430',
   liaison:'p-novak', status:'hot', since:'2027-01', start:4, months:5, value:265,
   campaign:'roundtable-chi', split:[{cc:'430', p:0.64}, {cc:'420', p:0.36}],
   parties:[{role:'End client', acc:'ravenhill'}],
   referral:null,
   contacts:['julian-roy'],
   team:[{id:'p-novak', r:'liaison', cc:'430'}, {id:'e-rossi', r:'pursuit', cc:'430'}],
   svc:'A reconstruction of management and performance fees across six years for a limited partner dispute.',
   next:{w:'J. Roy asked for a fixed fee. Decide whether we will quote one.', d:'2027-03-17', who:'p-novak', s:'me'}},

  {id:'P-20629', nm:'Atlas Energy, second claim package', acc:'atlas', cc:'510',
   liaison:'t-reyes', status:'hot', since:'2027-02', start:6, months:8, value:420,
   campaign:'energy-summit', split:[{cc:'510', p:0.60}, {cc:'520', p:0.25}, {cc:'430', p:0.15}],
   parties:[{role:'End client', acc:'atlas'}, {role:'Retaining counsel', acc:'calder'},
            {role:'Introduced by', acc:'peregrine'}],
   referral:{contact:'ines-duarte', pct:40},
   contacts:['ben-ortiz', 'alan-beck', 'ines-duarte'],
   team:[{id:'t-reyes', r:'liaison', cc:'510'}, {id:'i-kovac', r:'pursuit', cc:'510'}],
   svc:'A second package of variations at Westcourt, following the stoppage.',
   next:{w:'B. Ortiz will not scope it until the stoppage resolves. Review again in April.', d:'2027-04-06', who:'t-reyes', s:'me'}},

  {id:'P-20622', nm:'Sable Insurance, claims leakage review', acc:'sable', cc:'410',
   liaison:'m-ortega', status:'warm', since:'2026-09', start:6, months:5, value:300,
   campaign:'crime-forum-26', split:[{cc:'410', p:0.60}, {cc:'420', p:0.40}],
   parties:[{role:'End client', acc:'sable'}, {role:'Coverage counsel', acc:'haldane'}],
   referral:{contact:'priya-raman', pct:100},
   contacts:['omar-haddad', 'priya-raman'],
   team:[{id:'m-ortega', r:'liaison', cc:'410'}, {id:'r-iqbal', r:'delivery', cc:'410'}],
   svc:'A claims leakage review across motor and property books: sampling, root cause, and a remediation plan for the board.',
   next:{w:'Chase O. Haddad. The scoping note went out on 18 January and there has been no reply in seven weeks.', d:'2027-03-09', who:'m-ortega', s:'ai'}},

  {id:'P-20636', nm:'Lanstead Foods, supplier overcharge claim', acc:'lanstead', cc:'420',
   liaison:'s-chen', status:'warm', since:'2027-01', start:5, months:6, value:285,
   campaign:'ediscovery-web', split:[{cc:'420', p:0.55}, {cc:'430', p:0.45}],
   parties:[{role:'End client', acc:'lanstead'}, {role:'Retaining counsel', acc:'calder'}],
   referral:{contact:'alan-beck', pct:100},
   contacts:['nina-brandt', 'alan-beck'],
   team:[{id:'s-chen', r:'liaison', cc:'420'}, {id:'n-varga', r:'pursuit', cc:'420'}],
   svc:'Rebuilding four years of purchase records to quantify an overcharge, with a pass-on analysis.',
   next:{w:'N. Brandt wants a sample of the data work before committing. Scope a two-week pilot.', d:'2027-03-19', who:'n-varga', s:'me'}},

  {id:'P-20640', nm:'Kestrel Grid, asset life review', acc:'kestrel', cc:'520',
   liaison:'k-osei', status:'warm', since:'2027-02', start:7, months:5, value:175,
   campaign:'valuation-brief', split:[{cc:'520', p:1.00}],
   parties:[{role:'End client', acc:'kestrel'}],
   referral:null,
   contacts:['gordon-flett'],
   team:[{id:'k-osei', r:'liaison', cc:'520'}, {id:'w-nkemelu', r:'pursuit', cc:'520'}],
   svc:'A review of asset lives and depreciation assumptions for the next price control.',
   next:{w:'Wait for the cost allocation hearing. Pitching this before it would confuse both.', d:'2027-05-04', who:'k-osei', s:'me'}},

  {id:'P-20644', nm:'Meridian Steel, supplier fraud investigation', acc:'meridian', cc:'440',
   liaison:'j-haig', status:'warm', since:'2027-02', start:6, months:7, value:390,
   campaign:null, split:[{cc:'440', p:0.55}, {cc:'410', p:0.27}, {cc:'420', p:0.18}],
   parties:[{role:'End client', acc:'meridian'}, {role:'Retaining counsel', acc:'calder'}],
   referral:{contact:'peter-lund', pct:100},
   contacts:['dana-whitfield', 'theo-kraus', 'peter-lund'],
   team:[{id:'j-haig', r:'liaison', cc:'440'}, {id:'r-iyer', r:'pursuit', cc:'410'}],
   svc:'An investigation into a supplier kickback allegation raised by internal audit.',
   next:{w:'T. Kraus is the subject of part of it. Agree with Legal who inside Meridian we may speak to.', d:'2027-03-12', who:'j-haig', s:'me'}},

  {id:'P-20648', nm:'Harborline Health, payer audit defence', acc:'harborline', cc:'410',
   liaison:'l-okafor', status:'warm', since:'2027-02', start:7, months:6, value:225,
   campaign:null, split:[{cc:'410', p:0.64}, {cc:'420', p:0.36}],
   parties:[{role:'End client', acc:'harborline'}],
   referral:null,
   contacts:['marcus-lau', 'liam-foster'],
   team:[{id:'l-okafor', r:'liaison', cc:'410'}, {id:'a-boateng', r:'pursuit', cc:'410'}],
   svc:'Defence of a payer audit covering three years of inpatient coding.',
   next:{w:'M. Lau wants this to follow the FCPA work rather than run alongside it. Hold until June.', d:'2027-06-01', who:'l-okafor', s:'me'}},

  {id:'P-20634', nm:'Cobalt Mining, royalty dispute', acc:'cobalt', cc:'510',
   liaison:'t-reyes', status:'qualifying', since:'2026-11', start:7, months:9, value:660,
   campaign:'energy-summit', split:[{cc:'510', p:0.45}, {cc:'430', p:0.37}, {cc:'520', p:0.18}],
   parties:[{role:'End client', acc:'cobalt'}, {role:'Introducer', acc:'peregrine'}],
   referral:{contact:'ines-duarte', pct:40},
   contacts:['lena-fischer', 'ines-duarte'],
   team:[{id:'t-reyes', r:'liaison', cc:'510'}],
   svc:'A recalculation of royalties due under a contract whose price index was withdrawn.',
   next:{w:'Run conflicts in Intapp. It has never been run on Cobalt and a proposal cannot go out until it clears.', d:'2027-03-12', who:'t-reyes', s:'me'}},

  {id:'P-20652', nm:'Glenmoor Transit, programme cost review', acc:'glenmoor', cc:'510',
   liaison:'t-reyes', status:'qualifying', since:'2027-01', start:8, months:7, value:310,
   campaign:'energy-summit', split:[{cc:'510', p:0.72}, {cc:'420', p:0.28}],
   parties:[{role:'End client', acc:'glenmoor'}],
   referral:null,
   contacts:['ed-tolliver'],
   team:[{id:'t-reyes', r:'liaison', cc:'510'}, {id:'i-kovac', r:'pursuit', cc:'510'}],
   svc:'An independent cost review of a light rail extension running over budget.',
   next:{w:'Find out whether this has to be publicly tendered before spending more time on it.', d:'2027-03-23', who:'i-kovac', s:'me'}},

  {id:'P-20656', nm:'Lanstead Foods, recall cost quantification', acc:'lanstead', cc:'430',
   liaison:'p-novak', status:'qualifying', since:'2027-02', start:8, months:5, value:195,
   campaign:'ediscovery-web', split:[{cc:'430', p:0.68}, {cc:'440', p:0.32}],
   parties:[{role:'End client', acc:'lanstead'}],
   referral:null,
   contacts:['nina-brandt'],
   team:[{id:'p-novak', r:'liaison', cc:'430'}],
   svc:'Quantification of recall costs for an insurance claim, including business interruption.',
   next:{w:'Ask N. Brandt whether the insurer has appointed anyone yet. If it has, we may be on the wrong side.', d:'2027-03-21', who:'p-novak', s:'me'}},

  {id:'P-20660', nm:'Ravenhill Capital, succession valuation', acc:'ravenhill', cc:'520',
   liaison:'k-osei', status:'qualifying', since:'2027-02', start:9, months:4, value:140,
   campaign:'valuation-brief', split:[{cc:'520', p:1.00}],
   parties:[{role:'End client', acc:'ravenhill'}],
   referral:null,
   contacts:['anita-kaur', 'julian-roy'],
   team:[{id:'k-osei', r:'liaison', cc:'520'}],
   svc:'A valuation of the management company for an internal succession.',
   next:{w:'A. Kaur raised it informally. Nothing in writing yet, and no budget named.', d:'2027-03-30', who:'k-osei', s:'me'}},

  {id:'P-20641', nm:'Vantage Payments, AML lookback', acc:'vantage', cc:'410',
   liaison:'l-okafor', status:'prospecting', since:'2026-11', start:12, months:6, value:260,
   campaign:'ediscovery-web', split:[{cc:'410', p:0.70}, {cc:'420', p:0.30}],
   parties:[{role:'End client', acc:'vantage'}],
   referral:null,
   contacts:['theo-mbeki'],
   team:[{id:'l-okafor', r:'liaison', cc:'410'}],
   svc:'Re-screening four years of payments against the current rules, with a report for the regulator.',
   next:{w:'Decide whether to keep this open. A webinar registration, no reply to two emails, nothing due to start until next year.', d:'2027-03-19', who:'l-okafor', s:'me'}},

  {id:'P-20664', nm:'Glenmoor Transit, fare revenue assurance', acc:'glenmoor', cc:'420',
   liaison:'s-chen', status:'prospecting', since:'2027-01', start:10, months:5, value:165,
   campaign:null, split:[{cc:'420', p:1.00}],
   parties:[{role:'End client', acc:'glenmoor'}],
   referral:null,
   contacts:['ed-tolliver'],
   team:[{id:'s-chen', r:'liaison', cc:'420'}],
   svc:'A revenue assurance review of the fare collection system.',
   next:{w:'One email, no reply. Leave it with the transit programme review rather than chasing separately.', d:'2027-04-13', who:'s-chen', s:'me'}},

  {id:'P-20668', nm:'Sable Insurance, reserving methodology review', acc:'sable', cc:'430',
   liaison:'p-novak', status:'prospecting', since:'2027-02', start:10, months:6, value:230,
   campaign:'crime-forum-26', split:[{cc:'430', p:0.62}, {cc:'520', p:0.38}],
   parties:[{role:'End client', acc:'sable'}],
   referral:null,
   contacts:['omar-haddad'],
   team:[{id:'p-novak', r:'liaison', cc:'430'}],
   svc:'An independent review of case reserving methodology across two lines.',
   next:{w:'The same contact as the leakage review and the same silence. Do not open a third approach.', d:'2027-03-26', who:'p-novak', s:'me'}},

  {id:'P-20672', nm:'Kestrel Grid, procurement investigation', acc:'kestrel', cc:'440',
   liaison:'j-haig', status:'prospecting', since:'2027-03', start:11, months:5, value:210,
   campaign:null, split:[{cc:'440', p:0.74}, {cc:'410', p:0.26}],
   parties:[{role:'End client', acc:'kestrel'}],
   referral:null,
   contacts:['sunita-rao'],
   team:[{id:'j-haig', r:'liaison', cc:'440'}],
   svc:'An investigation into a procurement irregularity flagged by the regulator.',
   next:{w:'S. Rao mentioned it at the valuation briefing. Confirm whether they want us or their auditor.', d:'2027-03-27', who:'j-haig', s:'me'}}
];

/* ------------------------------------------------------------------ *
 * 9. The monthly engine                                               *
 * ------------------------------------------------------------------ *
 * A matter's money is not typed month by month. It is a total, a start
 * and a length, shaped into a curve that ramps up, plateaus and tapers,
 * then held steady by a seed so the same matter gives the same curve on
 * every load. Closed months carry an actual instead, which is the plan
 * moved by that matter's variance. Anyone may type over a month in the
 * app, and a typed figure always wins. */

function _hash(s) {
  var h = 2166136261;
  for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function _rng(seed) {
  var a = seed >>> 0;
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    var t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
/* Whole $K that sums exactly to the estimate. The residue from rounding
   goes on the largest month, not spread, so the column total and the
   stated estimate always agree. */
function _curve(total, months, seed) {
  if (months < 1) return [total];
  var r = _rng(seed), w = [], i;
  var ramp = Math.max(1, Math.round(months * 0.25));
  var taper = Math.max(1, Math.round(months * 0.20));
  for (i = 0; i < months; i++) {
    var v = 1;
    if (i < ramp) v = (i + 1) / (ramp + 1);
    if (i >= months - taper) v = Math.min(v, (months - i) / (taper + 1));
    w.push(v * (0.88 + 0.24 * r()));
  }
  var sw = w.reduce(function (a, b) { return a + b; }, 0);
  var out = w.map(function (x) { return Math.round(total * x / sw); });
  var diff = total - out.reduce(function (a, b) { return a + b; }, 0);
  if (diff !== 0) {
    var big = 0;
    for (i = 1; i < out.length; i++) { if (out[i] > out[big]) big = i; }
    out[big] += diff;
  }
  return out;
}

var _series = {};
function clearCache() { _series = {}; _accActs = null; _kids = null; _touch = {}; }

/* One cost-centre line of one pursuit, laid out across the window.
   plan[i]  the estimate for window month i, 0 outside the dates
   act[i]   the actual, for closed months only; null elsewhere
   before   value that fell before this window opened
   after    value that falls after it closes */
function lineSeries(p, line) {
  var key = p.id + '|' + line.cc;
  if (_series[key]) return _series[key];
  var est = Math.round(p.value * line.p);
  var c = _curve(est, p.months, _hash(key));
  var plan = [], act = [], i, before = 0, after = 0;
  for (i = 0; i < MONTHS.length; i++) { plan.push(0); act.push(null); }
  var vr = _rng(_hash(key + 'v'));
  for (i = 0; i < p.months; i++) {
    var col = p.start + i;
    if (col < 0) { before += c[i]; continue; }
    if (col >= MONTHS.length) { after += c[i]; continue; }
    plan[col] = c[i];
    if (isActual(col) && p.status === 'won') {
      /* The variance is the matter's, with a little month-on-month wobble
         on top. A flat multiple on every month would never happen. */
      act[col] = Math.max(0, Math.round(c[i] * (p.var || 1) * (0.93 + 0.14 * vr())));
    }
  }
  var o = {cc:line.cc, est:est, plan:plan, act:act, before:before, after:after,
           typed:line.typed || null};
  _series[key] = o;
  return o;
}
/* Every line of a pursuit, plus the figures a page actually puts in a tile. */
function pursuitSeries(p) {
  var lines = p.split.map(function (l) { return lineSeries(p, l); });
  var billed = 0, remaining = 0, i;
  lines.forEach(function (L) {
    for (i = 0; i < MONTHS.length; i++) {
      var v = typed(p.id, L.cc, i);
      if (v === null) v = isActual(i) && L.act[i] !== null ? L.act[i] : L.plan[i];
      if (isActual(i)) billed += v; else remaining += v;
    }
    remaining += L.after;
  });
  return {lines:lines, billed:billed, remaining:remaining,
          before:lines.reduce(function (a, L) { return a + L.before; }, 0),
          after:lines.reduce(function (a, L) { return a + L.after; }, 0)};
}

/* Figures typed over a generated month. Keyed pursuit|cc|month. A typed
   figure beats both the curve and the actual, and it is kept apart from
   the dataset so "what did a person change" is answerable. */
var TYPED = {};
var EDITS = [];
function typed(pid, cc, i) {
  var v = TYPED[pid + '|' + cc + '|' + i];
  return v === undefined ? null : v;
}
function setTyped(pid, cc, i, val, who) {
  var p = pursuit(pid);
  if (!p) return {ok:false, why:'No such pursuit.'};
  if (isActual(i)) {
    return {ok:false, why:MONTHS[i].l + ' is closed. That figure is the invoiced actual and it is changed in Workday, not here.'};
  }
  var k = pid + '|' + cc + '|' + i;
  var was = typed(pid, cc, i);
  if (was === null) {
    var L = lineSeries(p, p.split.filter(function (x) { return x.cc === cc; })[0]);
    was = L.plan[i];
  }
  TYPED[k] = Math.max(0, Math.round(val));
  EDITS.unshift({when:TODAY, who:who, pid:pid, cc:cc, m:i,
                 was:was, now:TYPED[k],
                 what:p.nm + ', ' + ccLabel(cc) + ', ' + MONTHS[i].l});
  return {ok:true};
}

/* One line of a matter, month by month, with every rule applied in the
   order that matters: a typed figure beats everything, a closed month
   falls back to the invoiced actual, and anything left comes off the
   curve. The grid used to work this out inline, which meant the
   roll-up view would have had to work it out a second time and the two
   could drift. */
function resolveLine(p, L) {
  var out = [];
  for (var i = 0; i < MONTHS.length; i++) {
    var t = typed(p.id, L.cc, i);
    out.push({v: t !== null ? t : (isActual(i) && L.act[i] !== null ? L.act[i] : L.plan[i]),
              typed: t !== null});
  }
  return out;
}

/* A whole matter, month by month, with its cost centres underneath.
   ours() says which lines belong to the person asking; the rest are
   another practice's, or another business group's, and the caller
   decides whether to show them. The total is the total of every line,
   because the point of asking for the whole matter is to see what the
   firm earns on it, not what you do. */
function matterMonths(p, ours) {
  var lines = p.split.map(function (l) {
    var L = lineSeries(p, l);
    return {cc:l.cc, share:l.p, vals:resolveLine(p, L), est:L.est,
            before:L.before, after:L.after,
            mine: ours ? !!ours(l.cc) : true,
            group: practiceOf(l.cc).group};
  });
  var total = [];
  for (var i = 0; i < MONTHS.length; i++) {
    total.push(lines.reduce(function (a, L) { return a + L.vals[i].v; }, 0));
  }
  var groups = {};
  lines.forEach(function (L) { groups[L.group] = 1; });
  return {lines:lines, total:total,
          est: lines.reduce(function (a, L) { return a + L.est; }, 0),
          before: lines.reduce(function (a, L) { return a + L.before; }, 0),
          after: lines.reduce(function (a, L) { return a + L.after; }, 0),
          mine: lines.filter(function (L) { return L.mine; }).length,
          groups: Object.keys(groups),
          crossGroup: Object.keys(groups).length > 1};
}

/* Carry one figure across a run of months, the way a spreadsheet fills
   a row. The caller gives two column indices in either order; closed
   months inside the run are skipped rather than refused, because
   dragging from March to December should not fail on account of
   January being shut -- it should fill the nine that are open and say
   so. Each month still goes through setTyped, so each one lands in the
   edit log separately and can be undone separately. */
function setTypedRange(pid, cc, from, to, val, who) {
  var a = Math.max(0, Math.min(from, to));
  var b = Math.min(MONTHS.length - 1, Math.max(from, to));
  var done = [], shut = [], bad = null;
  for (var i = a; i <= b; i++) {
    if (isActual(i)) { shut.push(i); continue; }
    var r = setTyped(pid, cc, i, val, who);
    if (!r.ok) { bad = r.why; break; }
    done.push(i);
  }
  if (bad && !done.length) return {ok:false, why:bad, months:[], closed:shut};
  return {ok:true, months:done, closed:shut, why:bad};
}

/* ------------------------------------------------------------------ *
 * 10. Pursuit queries                                                 *
 * ------------------------------------------------------------------ */

var _purById = {};
function reindexPursuits() {
  _purById = {};
  PURSUITS.forEach(function (p) { _purById[p.id] = p; });
}
reindexPursuits();
var pursuit = function (id) { return _purById[id] || null; };

var isOpen       = function (p) { return statusOf(p.status).open; };
var teamIds      = function (p) { return p.team.map(function (t) { return t.id; }); };
var onTeam       = function (p, id) { return teamIds(p).indexOf(id) > -1; };
var roleOnTeam   = function (p, id) {
  for (var i = 0; i < p.team.length; i++) { if (p.team[i].id === id) return p.team[i].r; }
  return null;
};
var pursuitsFor  = function (f) {
  f = f || {};
  /* cc takes one cost centre or several. book(), monthly() and
     committed() all already do, and a filter that silently returned
     nothing for an array -- which is what comparing one with !== does --
     is the kind of bug that looks like an empty practice. */
  var set = function (v) {
    if (!v) return null;
    var o = {};
    (typeof v === 'string' ? [v] : v).forEach(function (c) { o[c] = 1; });
    return o;
  };
  var wantCC = set(f.cc);
  var wantHome = set(f.homeCC);   /* same rule: homeCC silently matched
                                     nothing when given an array */
  return PURSUITS.filter(function (p) {
    if (f.acc && p.acc !== f.acc) return false;
    if (wantCC && p.split.every(function (l) { return !wantCC[l.cc]; })) return false;
    if (wantHome && !wantHome[p.cc]) return false;
    if (f.status && p.status !== f.status) return false;
    if (f.open === true && !isOpen(p)) return false;
    if (f.open === false && isOpen(p)) return false;
    if (f.person && !onTeam(p, f.person)) return false;
    if (f.liaison && p.liaison !== f.liaison) return false;
    if (f.campaign && p.campaign !== f.campaign) return false;
    if (f.contact && p.contacts.indexOf(f.contact) < 0) return false;
    return true;
  });
};
/* Everything anybody in a reporting line is attached to, however it is
   owned. This is the set a leader is asking about when they ask what
   their group is doing -- not the set home-roomed to their cost centre,
   which both hides the matters their people are lent to and shows
   matters their people have nothing to do with. */
var pursuitsForLine = function (rootId) {
  var want = {};
  reportsOf(rootId).forEach(function (i) { want[i] = 1; });
  return PURSUITS.filter(function (p) {
    return teamIds(p).some(function (i) { return want[i]; });
  });
};

/* The bar every page draws: one segment per status, plus the totals that
   go beside it.

   ccs MATTERS, and getting it wrong is the easiest over-count in the
   whole application. A matter run out of Economic Damages with a Data
   Analytics line on it belongs partly to each. Asked for the Disputes
   group's number you may count both lines; asked for Data Analytics'
   number you may count one. Passing the matter's whole value either time
   is how a group total comes out at 118 percent of a goal that is the
   sum of its practices' goals. Pass the cost centres the question is
   about, and only those lines are counted.

     value     the part of the matter charged to those cost centres
     billed    the closed months, actuals where there are any
     backlog   what is left on won work
     pipeline  open value, unweighted
     weighted  open value at the status probability */
function book(list, ccs) {
  var want = null;
  if (ccs) { want = {}; (typeof ccs === 'string' ? [ccs] : ccs).forEach(function (c) { want[c] = 1; }); }
  var by = {}, total = {count:0, value:0, backlog:0, pipeline:0, weighted:0, billed:0};
  STATUS.forEach(function (s) {
    by[s.k] = {k:s.k, l:s.l, col:s.col, count:0, value:0, backlog:0, pipeline:0, weighted:0, billed:0};
  });
  list.forEach(function (p) {
    var s = statusOf(p.status), b = by[s.k];
    var value = 0, billed = 0, remaining = 0;
    pursuitSeries(p).lines.forEach(function (L) {
      if (want && !want[L.cc]) return;
      value += L.est;
      for (var i = 0; i < MONTHS.length; i++) {
        var v = typed(p.id, L.cc, i);
        if (v === null) v = isActual(i) && L.act[i] !== null ? L.act[i] : L.plan[i];
        if (isActual(i)) billed += v; else remaining += v;
      }
      remaining += L.after;
      billed += L.before;   /* months that closed before this window opened */
    });
    if (want && value === 0) return;   /* nothing of this matter is theirs */
    var pipeline = s.open ? remaining : 0;
    var backlog  = s.open ? 0 : remaining;
    b.count++;   total.count++;
    b.value    += value;     total.value    += value;
    b.billed   += billed;    total.billed   += billed;
    b.backlog  += backlog;   total.backlog  += backlog;
    b.pipeline += pipeline;  total.pipeline += pipeline;
    var w = Math.round(pipeline * s.prob);
    b.weighted += w;         total.weighted += w;
  });
  return {by:STATUS.map(function (s) { return by[s.k]; }), total:total};
}

/* Monthly totals for a list of pursuits, optionally restricted to one
   cost centre. Returns actual-or-estimate per month and the two apart,
   because a chart that mixes them without saying so is a lie. */
function monthly(list, cc) {
  var val = [], act = [], est = [], i, want = null;
  if (cc) { want = {}; (typeof cc === 'string' ? [cc] : cc).forEach(function (c) { want[c] = 1; }); }
  for (i = 0; i < MONTHS.length; i++) { val.push(0); act.push(0); est.push(0); }
  list.forEach(function (p) {
    pursuitSeries(p).lines.forEach(function (L) {
      if (want && !want[L.cc]) return;
      for (i = 0; i < MONTHS.length; i++) {
        var t = typed(p.id, L.cc, i);
        var v = t !== null ? t : (isActual(i) && L.act[i] !== null ? L.act[i] : L.plan[i]);
        val[i] += v;
        if (isActual(i)) act[i] += v; else est[i] += v;
      }
    });
  });
  return {val:val, act:act, est:est};
}
/* The same, split by cost centre -- the breakdown every grid needs. */
function monthlyByCC(list) {
  var seen = {}, rows = [];
  list.forEach(function (p) { p.split.forEach(function (l) { seen[l.cc] = 1; }); });
  PRACTICES.forEach(function (pr) {
    if (!seen[pr.cc]) return;
    var m = monthly(list, pr.cc);
    rows.push({cc:pr.cc, nm:pr.nm, val:m.val, act:m.act, est:m.est,
               total:m.val.reduce(function (a, b) { return a + b; }, 0)});
  });
  return rows;
}
/* Goal for a cost centre over the ten open months, and over all thirteen
   columns. The window opens in December, which belongs to the year
   before, so the two are deliberately separate numbers. */
/* The goal is a calendar-2027 number. Window column 0 is December 2026,
   which belongs to the year before, so goalSeries() puts null there
   rather than a share of this year's target. Comparing thirteen months
   of revenue against twelve months of goal is the easiest way to make a
   practice look better than it is, and it is always in that direction. */
function goalFor(cc) {
  var pr = practiceOf(cc);
  if (!pr) return {year:0, months:[]};
  return {year:pr.goals.reduce(function (a, b) { return a + b; }, 0), months:pr.goals};
}
function goalSeries(cc) {
  var g = goalFor(cc), out = [null], i;
  for (i = 0; i < 12; i++) out.push(g.months[i] || 0);
  return out;
}
/* What a set of pursuits is worth against a goal: won revenue in full,
   open work at its status probability. Calendar 2027 only. */
function committed(list, cc) {
  var won = 0, wtd = 0, want = null;
  if (cc) { want = {}; (typeof cc === 'string' ? [cc] : cc).forEach(function (c) { want[c] = 1; }); }
  list.forEach(function (p) {
    var s = statusOf(p.status);
    pursuitSeries(p).lines.forEach(function (L) {
      if (want && !want[L.cc]) return;
      var t = 0;
      for (var i = 1; i < MONTHS.length; i++) {
        var v = typed(p.id, L.cc, i);
        if (v === null) v = isActual(i) && L.act[i] !== null ? L.act[i] : L.plan[i];
        t += v;
      }
      if (s.open) wtd += t * s.prob; else won += t;
    });
  });
  return {won:Math.round(won), weighted:Math.round(wtd), total:Math.round(won + wtd)};
}

/* ------------------------------------------------------------------ *
 * Touched by: one person's footprint across the whole system          *
 * ------------------------------------------------------------------ *
 * "Show me R. Iyer's" is four different questions and people say it as
 * though it were one:
 *
 *   liaison   the matters they answer for. Their book, in the sense a
 *             compensation conversation means it.
 *   team      the matters they are staffed on, leading or not. Their
 *             workload.
 *   activity  the matters, accounts and people they have actually been
 *             in contact with. Their footprint, which is not the same
 *             as their staffing: an SMD who is on nothing can still be
 *             the person every client calls.
 *   any       all of the above, plus the relationships they own.
 *
 * The gap between the second and the third is the interesting one. A
 * partner staffed on four matters who has logged nothing against three
 * of them is a different problem from one who is staffed on nothing and
 * in the room every week, and a single "their matters" list hides both.
 *
 * Returns sets rather than lists, because every screen wants a
 * different slice of it and all of them want to ask "is this one in".
 */
var TOUCH_MODES = [
  {k:'any',      l:'Anything',    note:'Staffed on it, leading it, in touch about it, or the relationship is theirs.'},
  {k:'liaison',  l:'Liaison',     note:'The matters they answer for.'},
  {k:'team',     l:'On the team', note:'Staffed on it, leading it or not.'},
  {k:'activity', l:'In touch',    note:'They have logged a call, a meeting or an email against it.'}
];
var _touch = {};
function touchedBy(id, mode) {
  mode = mode || 'any';
  var key = id + '|' + mode;
  if (_touch[key]) return _touch[key];

  var pur = {}, acc = {}, con = {}, acts = [], camp = {};
  var wantTeam = mode === 'any' || mode === 'team';
  var wantLead = mode === 'any' || mode === 'team' || mode === 'liaison';
  var wantAct  = mode === 'any' || mode === 'activity';

  PURSUITS.forEach(function (p) {
    var hit = (wantLead && p.liaison === id) || (wantTeam && onTeam(p, id));
    if (!hit) return;
    pur[p.id] = 1; acc[p.acc] = 1;
    if (p.campaign) camp[p.campaign] = 1;
    p.parties.forEach(function (x) { acc[x.acc] = 1; });
    p.contacts.forEach(function (c) { con[c] = 1; });
  });

  if (wantAct) {
    ACTIVITY.forEach(function (a, i) {
      if (a.who.indexOf(id) < 0) return;
      acts.push(i);
      if (a.acc) acc[a.acc] = 1;
      if (a.p) { pur[a.p] = 1; var pp = pursuit(a.p); if (pp && pp.campaign) camp[pp.campaign] = 1; }
      (a['with'] || []).forEach(function (c) { con[c] = 1; });
    });
  }

  if (mode === 'any') {
    CONTACTS.forEach(function (c) { if (c.owner === id) { con[c.id] = 1; acc[c.acc] = 1; } });
    ACCOUNTS.forEach(function (a) { if (a.owner === id) acc[a.id] = 1; });
    CAMPAIGNS.forEach(function (c) { if (c.owner === id) camp[c.id] = 1; });
  }

  var out = {
    id:id, mode:mode,
    pursuits:pur, accounts:acc, contacts:con, campaigns:camp, activity:acts,
    nPursuits:Object.keys(pur).length, nAccounts:Object.keys(acc).length,
    nContacts:Object.keys(con).length, nActivity:acts.length
  };
  _touch[key] = out;
  return out;
}
/* Counts for each mode at once, so a control can say how much each one
   would show before anybody clicks it. */
function touchCounts(id) {
  var out = {};
  TOUCH_MODES.forEach(function (m) { out[m.k] = touchedBy(id, m.k).nPursuits; });
  return out;
}

/* ------------------------------------------------------------------ *
 * Attainment: the three bands a goal is read against                  *
 * ------------------------------------------------------------------ *
 * A month's revenue is one number in the forecast grid, and three
 * different kinds of promise:
 *
 *   actual    invoiced. The month is closed, the figure is Workday's,
 *             and nobody here can argue with it.
 *   backlog   signed and not yet delivered. A won matter's open months.
 *             Near certain, but it has not happened.
 *   pipeline  not won. An open matter's months, at full value or at the
 *             status probability depending on which question is asked.
 *
 * Reading all three as one number is how a practice talks itself into
 * being on target in March on the strength of work it has not sold. The
 * bands come back separately and the caller decides what to add up.
 *
 * Every figure here resolves exactly as monthly() does -- typed first,
 * then the actual in a closed month, then the plan -- so this view and
 * the forecast grid can never disagree about a cell. */
function attainment(list, ccs) {
  var want = null, i;
  if (ccs) { want = {}; (typeof ccs === 'string' ? [ccs] : ccs).forEach(function (c) { want[c] = 1; }); }
  var out = {actual:[], backlog:[], pipeline:[], pipelineW:[]};
  for (i = 0; i < MONTHS.length; i++) {
    out.actual.push(0); out.backlog.push(0); out.pipeline.push(0); out.pipelineW.push(0);
  }
  list.forEach(function (p) {
    var st = statusOf(p.status);
    pursuitSeries(p).lines.forEach(function (L) {
      if (want && !want[L.cc]) return;
      for (i = 0; i < MONTHS.length; i++) {
        var t = typed(p.id, L.cc, i);
        var v = t !== null ? t : (isActual(i) && L.act[i] !== null ? L.act[i] : L.plan[i]);
        if (!v) continue;
        if (st.open) { out.pipeline[i] += v; out.pipelineW[i] += v * st.prob; }
        else if (isActual(i)) out.actual[i] += v;
        else out.backlog[i] += v;
      }
    });
  });
  out.pipelineW = out.pipelineW.map(function (x) { return Math.round(x); });
  return out;
}

/* The periods a goal is read over. December 2026 is deliberately not
   here: it is column 0 of the forecast window and it belongs to the
   2026 goal, which this system does not hold. Putting thirteen months
   of revenue against twelve months of target is the easiest way to make
   a practice look better than it is, and it always errs that way.

   A period is closed only when every month in it is. Q1 is the
   interesting case -- two months invoiced and one still open -- and
   calling that "closed" would be a lie in the direction of comfort. */
var PERIOD_KINDS = [{k:'month', l:'Month'}, {k:'quarter', l:'Quarter'}, {k:'year', l:'Year'}];
function periodsOf(kind) {
  var out = [], i, j;
  if (kind === 'year') {
    out.push({k:'y2027', l:'2027', idx:[1,2,3,4,5,6,7,8,9,10,11,12]});
  } else if (kind === 'quarter') {
    for (j = 0; j < 4; j++) {
      out.push({k:'q' + (j + 1), l:'Q' + (j + 1) + ' 27',
                idx:[1 + j * 3, 2 + j * 3, 3 + j * 3]});
    }
  } else {
    for (i = 1; i < MONTHS.length; i++) out.push({k:'m' + i, l:MONTHS[i].l, idx:[i]});
  }
  out.forEach(function (pd) {
    var c = pd.idx.filter(function (i) { return isActual(i); }).length;
    pd.closed = c === pd.idx.length ? 'all' : c ? 'part' : 'none';
    pd.months = pd.idx.length;
  });
  return out;
}
/* Sum an attainment series over a period, and the goal beside it. */
function overPeriod(att, pd) {
  var f = function (a) {
    return pd.idx.reduce(function (t, i) { return t + a[i]; }, 0);
  };
  return {actual:f(att.actual), backlog:f(att.backlog),
          pipeline:f(att.pipeline), pipelineW:f(att.pipelineW)};
}
function goalOverPeriod(ccs, pd) {
  var list = typeof ccs === 'string' ? [ccs] : ccs;
  return list.reduce(function (t, cc) {
    var g = goalSeries(cc);
    return t + pd.idx.reduce(function (a, i) { return a + (g[i] || 0); }, 0);
  }, 0);
}

/* ------------------------------------------------------------------ *
 * 11. Activity                                                        *
 * ------------------------------------------------------------------ *
 * The feed. Most of it arrives on its own: tracked mail and meetings
 * from Outlook, invoices from Workday, clearances from Intapp, event
 * attendance from HubSpot, filings from the news feed. A handful is
 * typed. who is our side, with is theirs. */

var ACT_KINDS = {
  meeting:{l:'Meeting', ic:'M'}, call:{l:'Call', ic:'C'}, email:{l:'Email', ic:'E'},
  event:{l:'Event', ic:'V'}, invoice:{l:'Invoice', ic:'$'}, compliance:{l:'Compliance', ic:'K'},
  proposal:{l:'Proposal', ic:'P'}, news:{l:'News', ic:'N'}, note:{l:'Note', ic:'·'}
};

var ACTIVITY = [
  /* ---- The group leader's own footprint --------------------------
     R. Whitlock is staffed on nothing, which is correct: a business
     group leader does not bill to matters. It also meant that asking
     the system for "my own work" gave them an empty page, when in fact
     they are in front of clients every week.

     This is the gap the involvement filter exists to show. Staffed on
     nothing, in touch with six accounts -- a different kind of person
     from one who is on four matters and has logged nothing against
     three of them, and a single "their matters" list hides both. */
  {d:'2027-03-09', acc:'meridian', p:'P-20418', k:'meeting', s:'ol', who:['r-whitlock', 'p-novak'],
   with:['dana-whitfield'],
   w:'Quarterly review with the CFO. She raised fee predictability before anything else.'},
  {d:'2027-03-05', acc:'harborline', p:null, k:'meeting', s:'ol', who:['r-whitlock'],
   with:['grant-holloway'],
   w:'Relationship call. No matter attached: he wanted to talk about the firm, not a file.'},
  {d:'2027-02-26', acc:'brightwell', p:'P-20427', k:'call', s:'ol', who:['r-whitlock', 'j-haig'],
   with:['carla-benn'],
   w:'Escalation on the site reports. Handled; she asked for the same team on the next phase.'},
  {d:'2027-02-19', acc:'calder', p:null, k:'meeting', s:'ol', who:['r-whitlock'],
   with:['alan-beck'],
   w:'Lunch with the managing partner. Three matters came up, none of them ours yet.'},
  {d:'2027-02-11', acc:'atlas', p:'P-20415', k:'meeting', s:'ol', who:['r-whitlock', 's-chen'],
   with:['ben-ortiz'],
   w:'Annual review. He is the reason the royalty work keeps renewing and he knows it.'},
  {d:'2027-01-29', acc:'northwind', p:null, k:'call', s:'ol', who:['r-whitlock'],
   with:['ruth-castellan'],
   w:'Introductory call before the pitch. She wanted to know who would actually run it.'},
  {d:'2027-03-06', acc:'meridian', p:'P-20418', k:'email', s:'ol', who:['p-novak'], with:['maya-oyelaran'],
   w:'Amended claim construction sent over. Weekly from here to trial.'},
  {d:'2027-03-06', acc:'harborline', p:'P-20455', k:'email', s:'ol', who:['l-okafor'], with:['marcus-lau'],
   w:'Outstanding data request list asked for. Not sent yet.'},
  {d:'2027-03-05', acc:'meridian', p:'P-20418', k:'call', s:'ol', who:['j-park'], with:['nora-ellis'],
   w:'Weekly status call. Analytics tracking two weeks behind the plan.'},
  {d:'2027-03-05', acc:'harborline', p:'P-20455', k:'meeting', s:'ol', who:['l-okafor'], with:['kenji-mori'],
   w:'Sampling review. Transaction population agreed at 41,200 items.'},
  {d:'2027-03-05', acc:'brightwell', p:'P-20470', k:'meeting', s:'ol', who:['c-moreau'], with:['ivo-petrov'],
   w:'Findings walkthrough ahead of the April compliance committee.'},
  {d:'2027-03-04', acc:'meridian', p:'P-20418', k:'email', s:'ol', who:['p-novak'], with:['dana-whitfield'],
   w:'April scope review confirmed. She wants the analytics change in writing first.'},
  {d:'2027-03-04', acc:'calder', p:null, k:'email', s:'ol', who:['d-alvarez'], with:['jo-adeyemi'],
   w:'Engagement letter and conflicts clearance chased for the second time.'},
  {d:'2027-03-03', acc:'meridian', p:'P-20418', k:'call', s:'ol', who:['p-novak'], with:['hal-brenner'],
   w:'Monthly budget call. Fee estimate for the next quarter signed off.'},
  {d:'2027-03-03', acc:'arden', p:null, k:'meeting', s:'ol', who:['j-haig'], with:['mira-sanchez'],
   w:'Quarterly catch-up. She has two more matters she may send us this year.'},
  {d:'2027-03-02', acc:'northwind', p:'P-20610', k:'call', s:'ol', who:['p-novak'], with:['ruth-castellan'],
   w:'Scope agreed. Engagement letter requested this week.'},
  {d:'2027-03-02', acc:'kestrel', p:'P-20494', k:'email', s:'ol', who:['w-nkemelu'], with:['gordon-flett'],
   w:'Hearing date still not fixed. Everything after June depends on it.'},
  {d:'2027-03-01', acc:'harborline', p:'P-20455', k:'meeting', s:'ol', who:['l-okafor', 'r-iyer'], with:['rosa-delgado'],
   w:'Remediation planning. Weekly from here.'},
  {d:'2027-03-01', acc:'ravenhill', p:'P-20482', k:'meeting', s:'ol', who:['k-osei'], with:['julian-roy'],
   w:'Nine of eleven positions signed off. He asked about a fixed fee for the fee reconstruction.'},
  {d:'2027-03-01', acc:'meridian', p:'P-20418', k:'invoice', s:'wd', who:[], with:[],
   w:'February invoice posted, $118K.'},
  {d:'2027-03-01', acc:'harborline', p:'P-20455', k:'invoice', s:'wd', who:[], with:[],
   w:'February invoice posted, $93K.'},
  {d:'2027-03-01', acc:'atlas', p:'P-20501', k:'invoice', s:'wd', who:[], with:[],
   w:'February invoice posted, $61K.'},
  {d:'2027-02-28', acc:'brightwell', p:'P-20470', k:'meeting', s:'ol', who:['j-haig'], with:['carla-benn'],
   w:'Second-phase scope discussed. She wants a price before the April committee.'},
  {d:'2027-02-27', acc:'meridian', p:'P-20418', k:'meeting', s:'ol', who:['d-alvarez'], with:['dev-rao'],
   w:'Plant cost extract handed over for the damages model.'},
  {d:'2027-02-26', acc:'atlas', p:'P-20501', k:'call', s:'ol', who:['t-reyes'], with:['ben-ortiz'],
   w:'Still no written position on the Westcourt stoppage.'},
  {d:'2027-02-25', acc:'calder', p:'P-20610', k:'meeting', s:'ol', who:['p-novak'], with:['nadia-oakes'],
   w:'Scoping the Northwind antitrust claim. Alan Beck introduced her.'},
  {d:'2027-02-24', acc:'ravenhill', p:'P-20482', k:'email', s:'ol', who:['w-nkemelu'], with:['anita-kaur'],
   w:'Two of the eleven positions have moved since January. Revised list to follow.'},
  {d:'2027-02-21', acc:'kestrel', p:'P-20494', k:'meeting', s:'ol', who:['k-osei'], with:['sunita-rao'],
   w:'Kick-off. She raised a procurement irregularity the regulator has flagged.'},
  {d:'2027-02-20', acc:'harborline', p:'P-20455', k:'meeting', s:'ol', who:['m-ortega'], with:['grant-holloway'],
   w:'Audit committee briefing. No scope change asked for.'},
  {d:'2027-02-18', acc:'haldane', p:'P-20455', k:'compliance', s:'ia', who:[], with:[],
   w:'Conflicts re-cleared after Haldane Price added a healthcare regulatory practice.'},
  {d:'2027-02-16', acc:'cobalt', p:'P-20634', k:'meeting', s:'ol', who:['t-reyes'], with:['lena-fischer'],
   w:'Scope still open. No counsel instructed, which is why this is only qualifying.'},
  {d:'2027-02-14', acc:'harborline', p:'P-20455', k:'meeting', s:'ol', who:['m-ortega'], with:['abby-stern'],
   w:'Report review before counsel sees the draft.'},
  {d:'2027-02-12', acc:'meridian', p:'P-20418', k:'meeting', s:'ol', who:['j-park'], with:['owen-shaw'],
   w:'Second interview on the pricing history.'},
  {d:'2027-02-10', acc:'barrow', p:null, k:'call', s:'ol', who:['s-chen'], with:['victor-mensah'],
   w:'Revised expert fee guidelines for 2027. A rate card review is likely in the second quarter.'},
  {d:'2027-02-08', acc:'calder', p:null, k:'meeting', s:'ol', who:['p-novak'], with:['simon-ward'],
   w:'Coffee with one of the four new partners. No matter yet.'},
  {d:'2027-02-05', acc:'lanstead', p:'P-20636', k:'call', s:'ol', who:['s-chen'], with:['nina-brandt'],
   w:'She wants a sample of the data work before committing to anything.'},
  {d:'2027-02-05', acc:'atlas', p:'P-20501', k:'news', s:'nw', who:[], with:[],
   w:'Trade press reports the Westcourt plant stoppage continues into a fourth month.'},
  {d:'2027-02-04', acc:'brightwell', p:null, k:'event', s:'hs', who:['j-haig'], with:['ivo-petrov'],
   w:'Joint panel at the Pharma Compliance Forum. Twenty-one conversations logged.'},
  {d:'2027-01-29', acc:'calder', p:null, k:'meeting', s:'ol', who:['p-novak'], with:['peter-lund'],
   w:'A possible third patent matter, and a supplier fraud referral at Meridian.'},
  {d:'2027-01-29', acc:'peregrine', p:'P-20634', k:'call', s:'ol', who:['t-reyes'], with:['ines-duarte'],
   w:'Cobalt approach referred. Credited 40 percent, the same share as on Atlas.'},
  {d:'2027-01-22', acc:'meridian', p:null, k:'meeting', s:'ol', who:['p-novak'], with:['theo-kraus'],
   w:'Panel review. Our rates held for two more years.'},
  {d:'2027-01-21', acc:'kestrel', p:null, k:'event', s:'hs', who:['k-osei'], with:['gordon-flett'],
   w:'Attended all three valuation briefings in London.'},
  {d:'2027-01-18', acc:'sable', p:'P-20622', k:'email', s:'ol', who:['m-ortega'], with:['omar-haddad'],
   w:'Scoping note sent. No reply since.'},
  {d:'2027-01-18', acc:'haldane', p:null, k:'meeting', s:'ol', who:['m-ortega'], with:['priya-raman'],
   w:'A third referral discussed. Nothing instructed yet.'},
  {d:'2027-01-14', acc:'meridian', p:null, k:'note', s:'me', who:['p-novak', 'd-alvarez'], with:[],
   w:'Quarterly account review. Eight contacts now active against two a year ago.'},
  {d:'2027-01-09', acc:'glenmoor', p:'P-20652', k:'email', s:'ol', who:['t-reyes'], with:['ed-tolliver'],
   w:'Introductory email after the Energy Disputes Summit. One reply, nothing since.'},
  {d:'2026-12-28', acc:'vantage', p:'P-20641', k:'email', s:'ol', who:['l-okafor'], with:['theo-mbeki'],
   w:'Second follow-up email. No reply to either.'},
  {d:'2026-12-16', acc:'calder', p:null, k:'email', s:'ol', who:['t-reyes'], with:['clara-benitez'],
   w:'Followed up in Houston after the summit. The only contact we have in that office.'},
  {d:'2026-12-03', acc:'meridian', p:null, k:'event', s:'hs', who:['j-park'], with:['hal-brenner'],
   w:'Alumni dinner, New York. Thirty-one attended, nine of them now in-house.'},
  {d:'2026-12-02', acc:'harborline', p:null, k:'email', s:'ol', who:['l-okafor'], with:['liam-foster'],
   w:'Asked for the clinics billing data. No reply in three months.'},
  {d:'2026-11-19', acc:'calder', p:null, k:'meeting', s:'ol', who:['p-novak'], with:['alan-beck'],
   w:'Annual review of the referral relationship. Nine matters since 2017.'},
  {d:'2026-11-12', acc:'cobalt', p:null, k:'event', s:'hs', who:['t-reyes'], with:['lena-fischer'],
   w:'Approached after the keynote panel at the Energy Disputes Summit.'},
  {d:'2026-11-10', acc:'meridian', p:null, k:'call', s:'ol', who:['r-iyer'], with:['ella-finch'],
   w:'Introductory call on the Ohio mill controls review.'},
  {d:'2026-11-06', acc:'vantage', p:null, k:'event', s:'hs', who:[], with:['theo-mbeki'],
   w:'Registered for the eDiscovery webinar and watched the recording.'},
  {d:'2026-10-23', acc:'northwind', p:'P-20610', k:'compliance', s:'ia', who:[], with:[],
   w:'Pursuit opened in Intapp. Conflicts cleared to pitch.'},
  {d:'2026-10-15', acc:'northwind', p:null, k:'event', s:'hs', who:['p-novak'], with:['ruth-castellan', 'alan-beck'],
   w:'Damages roundtable, Chicago. Twenty-four attended; the pursuit opened eight days later.'},
  {d:'2026-09-09', acc:'harborline', p:null, k:'event', s:'hs', who:['r-iyer'], with:['rosa-delgado'],
   w:'Met at the Financial Crime Forum. The pursuit came later.'},
  {d:'2026-09-09', acc:'sable', p:null, k:'event', s:'hs', who:['m-ortega'], with:['omar-haddad'],
   w:'Came to the booth and then to the panel. Two touches at one event.'},

  /* The matters opened later in the year. Without these the attention
     list on a leader's home screen said "nothing has ever been logged"
     against most of the pipeline, which is true of the data and false of
     the firm -- and a list where every row gives the same reason is a
     list nobody reads. */
  {d:'2027-03-09', acc:'brightwell', p:'P-20618', k:'email', s:'ol', who:['j-haig'], with:['ivo-petrov'],
   w:'He has asked twice for a number on oncology. We still have not priced it.'},
  {d:'2027-03-08', acc:'ravenhill', p:'P-20624', k:'call', s:'ol', who:['e-rossi'], with:['julian-roy'],
   w:'He wants a fixed fee across six years of records. We have never quoted one on this kind of work.'},
  {d:'2027-03-07', acc:'meridian', p:'P-20644', k:'meeting', s:'ol', who:['j-haig', 'r-iyer'], with:['dana-whitfield'],
   w:'Scoping the supplier fraud work. T. Kraus is a subject of part of it, which narrows who we may interview.'},
  {d:'2027-03-07', acc:'meridian', p:'P-20507', k:'meeting', s:'ol', who:['d-alvarez'], with:['ella-finch'],
   w:'First three findings walked through before the audit committee pack goes out.'},
  {d:'2027-03-06', acc:'harborline', p:'P-20515', k:'email', s:'ol', who:['l-okafor'], with:['liam-foster'],
   w:'Billing extract chased for the fourth time. Escalating to A. Stern.'},
  {d:'2027-03-04', acc:'kestrel', p:'P-20494', k:'meeting', s:'ol', who:['o-lindgren'], with:['gordon-flett'],
   w:'Methodology walkthrough. No objection to the allocation basis so far.'},
  {d:'2027-03-02', acc:'harborline', p:'P-20648', k:'call', s:'ol', who:['l-okafor'], with:['marcus-lau'],
   w:'He wants the payer audit to follow the FCPA work rather than run beside it. Held to June.'},
  {d:'2027-02-27', acc:'atlas', p:'P-20629', k:'call', s:'ol', who:['i-kovac'], with:['ben-ortiz'],
   w:'Second package cannot be scoped until the stoppage resolves. Review in April.'},
  {d:'2027-02-26', acc:'lanstead', p:'P-20656', k:'email', s:'ol', who:['p-novak'], with:['nina-brandt'],
   w:'Asked whether the insurer has appointed anyone yet. If it has, we may be on the wrong side.'},
  {d:'2027-02-23', acc:'glenmoor', p:'P-20652', k:'call', s:'ol', who:['i-kovac'], with:['ed-tolliver'],
   w:'He thinks it may have to be publicly tendered. Checking before we spend more time on it.'},
  {d:'2027-02-22', acc:'kestrel', p:'P-20640', k:'email', s:'ol', who:['w-nkemelu'], with:['gordon-flett'],
   w:'Asset life review raised. He would rather settle the cost allocation hearing first.'},
  {d:'2027-02-19', acc:'ravenhill', p:'P-20660', k:'meeting', s:'ol', who:['k-osei'], with:['anita-kaur'],
   w:'Succession valuation mentioned informally. Nothing in writing and no budget named.'},
  {d:'2027-02-17', acc:'kestrel', p:'P-20672', k:'call', s:'ol', who:['j-haig'], with:['sunita-rao'],
   w:'Procurement irregularity discussed. Unclear whether they want us or their auditor.'},
  {d:'2027-02-11', acc:'sable', p:'P-20668', k:'email', s:'ol', who:['p-novak'], with:['omar-haddad'],
   w:'Reserving review floated to the same contact who has not answered on claims leakage.'},
  {d:'2027-02-09', acc:'glenmoor', p:'P-20664', k:'email', s:'ol', who:['s-chen'], with:['ed-tolliver'],
   w:'Fare revenue assurance mentioned once. No reply.'},
  {d:'2027-01-30', acc:'northwind', p:'P-20610', k:'proposal', s:'ol', who:['p-novak'], with:['ruth-castellan'],
   w:'Draft proposal sent, $510K over seven months.'},
  {d:'2027-01-26', acc:'brightwell', p:'P-20470', k:'invoice', s:'wd', who:[], with:[],
   w:'January invoice posted, $62K.'},
  {d:'2027-01-26', acc:'ravenhill', p:'P-20482', k:'invoice', s:'wd', who:[], with:[],
   w:'January invoice posted, $71K.'},
  {d:'2027-01-12', acc:'cobalt', p:'P-20634', k:'compliance', s:'ia', who:[], with:[],
   w:'Conflicts has still not been run on Cobalt Mining Group. No proposal may go out until it clears.'},
  {d:'2026-12-20', acc:'brightwell', p:'P-20470', k:'compliance', s:'ia', who:[], with:[],
   w:'Conflicts cleared. Arden Carrow acts for us on the engagement letter.'}
];

var _accActs = null;
function _byAcc() {
  if (_accActs) return _accActs;
  _accActs = {};
  ACTIVITY.forEach(function (a) { (_accActs[a.acc] = _accActs[a.acc] || []).push(a); });
  Object.keys(_accActs).forEach(function (k) {
    _accActs[k].sort(function (a, b) { return Date.parse(b.d) - Date.parse(a.d); });
  });
  return _accActs;
}
var activityForAccount = function (id) { return (_byAcc()[id] || []).slice(); };
var activityForPursuit = function (id) {
  return ACTIVITY.filter(function (a) { return a.p === id; })
    .sort(function (a, b) { return Date.parse(b.d) - Date.parse(a.d); });
};
var activityForContact = function (id) {
  return ACTIVITY.filter(function (a) { return a.with.indexOf(id) > -1; })
    .sort(function (a, b) { return Date.parse(b.d) - Date.parse(a.d); });
};
var activityForStaff = function (id) {
  return ACTIVITY.filter(function (a) { return a.who.indexOf(id) > -1; })
    .sort(function (a, b) { return Date.parse(b.d) - Date.parse(a.d); });
};
var recentActivity = function (n) {
  return ACTIVITY.slice().sort(function (a, b) { return Date.parse(b.d) - Date.parse(a.d); })
    .slice(0, n || 12);
};

/* ------------------------------------------------------------------ *
 * 12. The relationship graph                                          *
 * ------------------------------------------------------------------ *
 * Nodes are accounts, their contacts and our people. Edges are of three
 * kinds, and they are not interchangeable:
 *   owns     one of ours holds the relationship with a contact
 *   party    an account is a party to a matter with another account
 *   employs  a contact works at an account
 * A filter on contact tag hides contact nodes and the edges that reach
 * them; it never hides an account, because an account with no mapped
 * contacts is exactly the thing worth seeing. */
function graph(opt) {
  opt = opt || {};
  var tags = opt.tags || null;          /* array of tag keys, or null for all */
  var accFilter = opt.acc || null;      /* one account id, or null for the whole web */
  /* opt.only is a touchedBy() set: draw one person's corner of the web
     and nothing else. Applied before the account filter, so centring on
     an account while filtered shows that account as that person knows
     it rather than as the firm does. */
  var only = opt.only || null;
  var nodes = [], edges = [], seen = {};
  function add(n) { if (seen[n.id]) return; seen[n.id] = 1; nodes.push(n); }

  var accs = ACCOUNTS.filter(function (a) {
    if (only && !only.accounts[a.id]) return false;
    if (!accFilter) return true;
    if (a.id === accFilter) return true;
    return ACC_TIES.some(function (t) {
      return (t.a === accFilter && t.b === a.id) || (t.b === accFilter && t.a === a.id);
    });
  });
  accs.forEach(function (a) {
    add({id:'a:' + a.id, kind:'account', ref:a.id, nm:a.nm, sub:ACC_KIND[a.kind].l});
  });
  var accIn = {};
  accs.forEach(function (a) { accIn[a.id] = 1; });

  CONTACTS.forEach(function (c) {
    if (!accIn[c.acc]) return;
    if (only && !only.contacts[c.id]) return;
    if (tags && tags.indexOf(c.tag) < 0) return;
    add({id:'c:' + c.id, kind:'contact', ref:c.id, nm:c.nm, sub:c.title,
         tag:c.tag, str:strength(c).v});
    edges.push({a:'c:' + c.id, b:'a:' + c.acc, kind:'employs', l:c.title});
    var o = staff(c.owner);
    if (o) {
      add({id:'s:' + o.id, kind:'staff', ref:o.id, nm:o.nm, sub:o.title});
      edges.push({a:'s:' + o.id, b:'c:' + c.id, kind:'owns', l:'relationship owner',
                  str:strength(c).v});
    }
  });
  ACC_TIES.forEach(function (t) {
    if (!accIn[t.a] || !accIn[t.b]) return;
    edges.push({a:'a:' + t.a, b:'a:' + t.b, kind:'party', l:t.l});
  });
  return {nodes:nodes, edges:edges};
}

/* ------------------------------------------------------------------ *
 * 13. Writing                                                         *
 * ------------------------------------------------------------------ *
 * Everything a user can create in the app comes through here, so a
 * hand-entered record is the same shape as a loaded one and shows up in
 * the graph on the next render without any special case. */

function nextId(prefix, list) {
  var n = 0;
  list.forEach(function (x) {
    var m = /(\d+)$/.exec(x.id);
    if (m && +m[1] > n) n = +m[1];
  });
  return prefix + (n + 1);
}
var CREATED = {acc:[], con:[], pur:[]};

function addAccount(o) {
  var id = (o.nm || 'account').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24);
  if (_accById[id]) id = id + '-' + (ACCOUNTS.length + 1);
  var a = {id:id, nm:o.nm, kind:o.kind || 'prospect', owner:o.owner, ind:o.ind || 'Not stated',
           since:null, hq:o.hq || 'Not stated', emp:o.emp || 'Not stated',
           dom:id, billed12:0, ar:0, arDays:0, note:o.note || null, isNew:true};
  ACCOUNTS.push(a); _accById[id] = a; CREATED.acc.push(id);
  if (o.tieTo && _accById[o.tieTo]) {
    ACC_TIES.push({a:o.tieTo, b:id, l:o.tieLabel || 'Related'});
  }
  clearCache();
  return a;
}
function addContact(o) {
  var id = (o.nm || 'contact').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (_conById[id]) id = id + '-' + (CONTACTS.length + 1);
  var c = {id:id, nm:o.nm, title:o.title || 'Not stated', acc:o.acc, tag:o.tag || 'none',
           owner:o.owner, sig:{mt:0, em:0, ref:0, last:null}, note:o.note || null, isNew:true};
  CONTACTS.push(c); _conById[id] = c; CREATED.con.push(id);
  clearCache();
  return c;
}
function addPursuit(o) {
  var id = 'P-' + (20672 + PURSUITS.length * 4 + 4);
  var split = o.split && o.split.length ? o.split : [{cc:o.cc, p:1}];
  var p = {id:id, nm:o.nm, acc:o.acc, cc:o.cc, liaison:o.liaison,
           status:o.status || 'qualifying', since:TODAY.slice(0, 7),
           start:o.start === undefined ? ACT_N : o.start,
           months:o.months || 6, value:o.value || 0,
           campaign:o.campaign || null, split:split,
           parties:[{role:'End client', acc:o.acc}],
           referral:o.referral || null,
           contacts:o.contacts || [], team:[{id:o.liaison, r:'liaison', cc:o.cc}],
           svc:o.svc || 'Not yet described.',
           next:{w:o.next || 'Decide the next step and put a date on it.',
                 d:TODAY, who:o.liaison, s:'me'},
           isNew:true};
  PURSUITS.push(p); reindexPursuits(); CREATED.pur.push(id);
  clearCache();
  return p;
}
function addActivity(o) {
  var a = {d:o.d || TODAY, acc:o.acc, p:o.p || null, k:o.k || 'note', s:o.s || 'me',
           who:o.who || [], with:o.with || [], w:o.w, isNew:true};
  ACTIVITY.unshift(a); _accActs = null;
  return a;
}
function setTag(contactId, tagKey) {
  var c = contact(contactId);
  if (!c) return false;
  c.tag = tagKey; c.tagSetByHand = true;
  return true;
}
function addTeamMember(pid, staffId, r, cc) {
  var p = pursuit(pid);
  if (!p || onTeam(p, staffId)) return false;
  p.team.push({id:staffId, r:r || 'delivery', cc:cc || (staff(staffId) || {}).cc});
  clearCache();
  return true;
}
function linkContact(pid, contactId) {
  var p = pursuit(pid);
  if (!p || p.contacts.indexOf(contactId) > -1) return false;
  p.contacts.push(contactId);
  return true;
}
function setStatus(pid, k, who) {
  var p = pursuit(pid);
  if (!p) return false;
  var was = p.status;
  p.status = k;
  EDITS.unshift({when:TODAY, who:who, pid:pid, cc:null, m:null,
                 was:statusOf(was).l, now:statusOf(k).l, what:p.nm + ', status'});
  clearCache();
  return true;
}

/* ------------------------------------------------------------------ *
 * 14. The connectors, as the admin screen shows them                   *
 * ------------------------------------------------------------------ */
var CONNECTORS = [
  {k:'wd', nm:'Workday', what:'Workers, cost centres, reporting lines, invoices, recognised revenue, time',
   dir:'in', cadence:'Nightly, 02:10', last:'2027-03-10 02:14', rows:'41,208 time lines, 29 workers', ok:true},
  {k:'ol', nm:'Exchange Online', what:'Tracked mail and calendar for every full user',
   dir:'in', cadence:'Server-side, within 15 minutes', last:'2027-03-10 08:52', rows:'312 items today', ok:true},
  {k:'hs', nm:'HubSpot', what:'Campaign membership, attendance, form fills, email engagement',
   dir:'both', cadence:'Hourly', last:'2027-03-10 08:00', rows:'7 campaigns, 1,186 members', ok:true},
  {k:'ia', nm:'Intapp', what:'Intake, conflicts and screen decisions',
   dir:'both', cadence:'On each status change', last:'2027-03-09 16:31', rows:'3 decisions this week', ok:true},
  {k:'nw', nm:'News and filings feed', what:'Company news matched by identifier, not by name',
   dir:'in', cadence:'Hourly', last:'2027-03-10 08:05', rows:'18 items matched this week', ok:true},
  {k:'bi', nm:'Power BI dataset', what:'The forecast model the reports read',
   dir:'out', cadence:'After each nightly load', last:'2027-03-10 03:02', rows:'Refreshed in 4m 11s', ok:true},
  {k:'cfg', nm:'Cost centre to practice map', what:'Which cost centre belongs to which practice and group',
   dir:'in', cadence:'On change', last:'2027-02-01 09:00', rows:'6 cost centres', ok:false,
   why:'Maintained by hand. Nothing watches it, so a new cost centre appears in the data before it appears in any hierarchy.'}
];

/* ------------------------------------------------------------------ *
 * 15. Export                                                          *
 * ------------------------------------------------------------------ */
root.CRM = {
  /* calendar */
  TODAY:TODAY, TODAY_LABEL:TODAY_LABEL, MONTHS:MONTHS, ACT_N:ACT_N,
  isActual:isActual, monthIdx:monthIdx,
  /* taxonomy */
  STATUS:STATUS, statusOf:statusOf, TAGS:TAGS, TAG_NONE:TAG_NONE, tagOf:tagOf, SRC:SRC,
  ACC_KIND:ACC_KIND, ACT_KINDS:ACT_KINDS,
  /* the firm */
  GROUPS:GROUPS, PRACTICES:PRACTICES, practiceOf:practiceOf, groupOf:groupOf,
  practicesInGroup:practicesInGroup, ccsOfGroup:ccsOfGroup, ccLabel:ccLabel, goalFor:goalFor, goalSeries:goalSeries, committed:committed,
  STAFF:STAFF, CARD:CARD, staff:staff, reportsOf:reportsOf, kids:kids,
  staffInCC:staffInCC, staffInGroup:staffInGroup,
  /* records */
  ACCOUNTS:ACCOUNTS, account:account, ACC_TIES:ACC_TIES,
  CONTACTS:CONTACTS, contact:contact, contactsFor:contactsFor, email:email, strength:strength,
  CAMPAIGNS:CAMPAIGNS, campaign:campaign, campaignsFor:campaignsFor, attendanceOf:attendanceOf,
  PURSUITS:PURSUITS, pursuit:pursuit, pursuitsFor:pursuitsFor, pursuitsForLine:pursuitsForLine,
  isOpen:isOpen, teamIds:teamIds, onTeam:onTeam, roleOnTeam:roleOnTeam,
  /* numbers */
  lineSeries:lineSeries, pursuitSeries:pursuitSeries, book:book,
  monthly:monthly, monthlyByCC:monthlyByCC,
  touchedBy:touchedBy, touchCounts:touchCounts, TOUCH_MODES:TOUCH_MODES,
  attainment:attainment, periodsOf:periodsOf, overPeriod:overPeriod,
  goalOverPeriod:goalOverPeriod, PERIOD_KINDS:PERIOD_KINDS,
  typed:typed, setTyped:setTyped, setTypedRange:setTypedRange,
  resolveLine:resolveLine, matterMonths:matterMonths, TYPED:TYPED, EDITS:EDITS,
  /* activity and graph */
  ACTIVITY:ACTIVITY, activityForAccount:activityForAccount, activityForPursuit:activityForPursuit,
  activityForContact:activityForContact, activityForStaff:activityForStaff,
  recentActivity:recentActivity, graph:graph,
  /* writing */
  addAccount:addAccount, addContact:addContact, addPursuit:addPursuit, addActivity:addActivity,
  setTag:setTag, addTeamMember:addTeamMember, linkContact:linkContact, setStatus:setStatus,
  CREATED:CREATED, clearCache:clearCache,
  /* admin */
  CONNECTORS:CONNECTORS
};
})(typeof window !== 'undefined' ? window : globalThis);
