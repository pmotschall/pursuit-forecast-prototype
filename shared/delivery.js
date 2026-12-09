/* Who works for whom, who billed what, and at what rate.
   ------------------------------------------------------------------
   Loaded by app/index.html (the leader's filter) and delivery/index.html
   (the revenue layer), so the two cannot disagree about a number.

   Shapes mirror enterprise/functions/src/domain/orgscope.ts and revenue.ts,
   which hold the tested versions of every calculation below (37 tests). If
   these two ever drift, the TypeScript is right.

   TWO POPULATIONS, KEPT APART ON PURPOSE:
     pursuitTeam  an SMD liaison and an SMD or MD alongside. Accountable,
                  own the forecast, bill a few oversight hours.
     delivery     managers, associates, analysts. Bill the bulk of the hours,
                  never open a forecasting app, need no licence for one.

   Every figure here is invented. */
(function (root) {
  'use strict';

  var MONTHS = ['Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

  /* --- people, with a real reporting line --------------------------------- */
  var PEOPLE = [
    {id:'gl',   nm:'R. Whitlock', gr:'SMD',       cc:'400', mgr:null, active:true,
     title:'Business group leader, Disputes and Investigations'},
    {id:'smd',  nm:'M. Ortega',   gr:'SMD',       cc:'410', mgr:'gl', active:true,
     title:'Senior managing director, Forensic'},
    {id:'md',   nm:'J. Park',     gr:'MD',        cc:'420', mgr:'gl', active:true,
     title:'Managing director, Data analytics'},
    {id:'md2',  nm:'T. Reyes',    gr:'MD',        cc:'510', mgr:'gl', active:true,
     title:'Managing director, Construction advisory'},
    {id:'dir',  nm:'H. Lindqvist',gr:'Director',  cc:'410', mgr:'smd', active:true,
     title:'Director, Forensic'},
    {id:'mgr',  nm:'D. Alvarez',  gr:'Manager',   cc:'410', mgr:'smd', active:true,
     title:'Manager, Forensic'},
    {id:'as',   nm:'R. Iqbal',    gr:'Associate', cc:'410', mgr:'dir', active:true,
     title:'Associate, Forensic'},
    {id:'an',   nm:'T. Oyelaran', gr:'Analyst',   cc:'420', mgr:'md',  active:true,
     title:'Analyst, Data analytics'},
    {id:'an2',  nm:'S. Brandt',   gr:'Analyst',   cc:'510', mgr:'md2', active:true,
     title:'Analyst, Construction advisory'},
    {id:'mgr2', nm:'E. Fairhurst',gr:'Manager',   cc:'410', mgr:'smd', active:false,
     title:'Manager, Forensic. Left in October, still owns history.'},
    /* outside the group entirely, so the scope has something real to exclude */
    {id:'out',  nm:'P. Novak',    gr:'SMD',       cc:'430', mgr:null, active:true,
     title:'Senior managing director, Economic damages'},
    {id:'oan',  nm:'P. Achebe',   gr:'Analyst',   cc:'430', mgr:'out', active:true,
     title:'Analyst, Economic damages'}
  ];

  function byId(id){ for(var i=0;i<PEOPLE.length;i++){ if(PEOPLE[i].id===id) return PEOPLE[i]; } return null; }

  /* Everyone below somebody in the line. Cycle-safe, leavers included by
     default because they own history and excluding them makes last quarter
     irreproducible. */
  /* MEMOISED. At 250 people a tree walk per render is invisible; at a couple of
     thousand, with a render on every keystroke in the person filter, it is not.
     The cache key includes the options because directOnly and includeInactive
     give genuinely different answers.

     In the tenant this is worse than a performance note. Dataverse hierarchy
     security evaluates ancestry per row and degrades badly on deep hierarchies,
     so the real pattern is a materialised "who can see whom" table refreshed
     nightly from Workday -- not a recursive query at read time. Flagged in
     orgscope.ts and in security-roles.json. */
  var _repCache = {}, _kids = null;
  /* Children by manager, built once. Scanning PEOPLE for each person's children
     is O(n squared): at 1,600 people that measured 122ms, which is a visible
     stutter on first render. Indexed it is 4ms. */
  function _children(){
    if(!_kids){
      _kids = {};
      PEOPLE.forEach(function(p){
        if(p.mgr) (_kids[p.mgr] = _kids[p.mgr] || []).push(p);
      });
    }
    return _kids;
  }
  function reportsOf(leaderId, opts){
    opts = opts || {};
    var ck = leaderId + '|' + (opts.directOnly?1:0) + '|' + (opts.includeInactive===false?0:1);
    if(_repCache[ck]) return _repCache[ck];
    var kids = _children();
    var seen = {}, out = [], queue = [];
    seen[leaderId] = 1;
    (kids[leaderId] || []).forEach(function(p){ queue.push(p); });
    while(queue.length){
      var p = queue.shift();
      if(seen[p.id]) continue;
      seen[p.id] = 1;
      if(opts.includeInactive !== false || p.active) out.push(p);
      if(!opts.directOnly) (kids[p.id] || []).forEach(function(c){ queue.push(c); });
    }
    out.sort(function(a,b){ return a.nm.localeCompare(b.nm); });
    _repCache[ck] = out;
    return out;
  }
  /* Call after any change to PEOPLE, or the cache outlives the org chart. */
  function clearScopeCache(){ _repCache = {}; _kids = null; _invByProject = null; }

  /* An index from project id to involvements, built once. The linear scan over
     INV was fine for 19 rows and is not for a firm's worth of them. */
  var _invByProject = null;
  function invFor(pid){
    if(!_invByProject){
      _invByProject = {};
      INV.forEach(function(v){ (_invByProject[v.p] = _invByProject[v.p] || []).push(v); });
    }
    return _invByProject[pid] || [];
  }

  /* --- how people are attached to pursuits -------------------------------
     kind: 'liaison' | 'pursuitTeam' | 'delivery'
     cc:   the stream the involvement is against, NOT where the person sits.
           A secondee answers for the stream they are lent to. */
  var INV = [
    /* P-20418 Meridian Steel -- home room 430, P. Novak's pursuit. ANOTHER
       group owns it and our people are doing the work. This is the case the
       first cut of the filter could not show at all. */
    {p:'P-20418', id:'out',  k:'liaison',     cc:'430'},
    {p:'P-20418', id:'smd',  k:'pursuitTeam', cc:'410'},
    {p:'P-20418', id:'mgr',  k:'delivery',    cc:'410'},
    {p:'P-20418', id:'as',   k:'delivery',    cc:'410'},
    {p:'P-20418', id:'an',   k:'delivery',    cc:'420'},

    /* P-20455 Harborline Health -- home room 410, ours outright */
    {p:'P-20455', id:'smd',  k:'liaison',     cc:'410'},
    {p:'P-20455', id:'md',   k:'pursuitTeam', cc:'420'},
    {p:'P-20455', id:'dir',  k:'delivery',    cc:'410'},
    {p:'P-20455', id:'mgr',  k:'delivery',    cc:'410'},
    {p:'P-20455', id:'an',   k:'delivery',    cc:'420'},
    {p:'P-20455', id:'mgr2', k:'delivery',    cc:'410'},

    /* P-20501 Atlas Energy -- home room 510, T. Reyes runs it. Ramping hard,
       which is why a flat spread of the remaining estimate would mislead. */
    {p:'P-20501', id:'md2',  k:'liaison',     cc:'510'},
    {p:'P-20501', id:'smd',  k:'pursuitTeam', cc:'410'},
    {p:'P-20501', id:'an2',  k:'delivery',    cc:'510'},
    {p:'P-20501', id:'as',   k:'delivery',    cc:'410'},

    /* P-20610 Northwind -- home room 430 and none of our people on it.
       Must not appear in the leader's view. */
    {p:'P-20610', id:'out',  k:'liaison',     cc:'430'},
    {p:'P-20610', id:'oan',  k:'delivery',    cc:'430'},

    /* P-20622 Sable Insurance -- home room 410, SCREENED. Worth looking at
       twice: this is the leader's OWN cost centre, run by their OWN report,
       and they still cannot see it. That is what an ethical screen means. */
    {p:'P-20622', id:'smd',  k:'liaison',     cc:'410'},
    {p:'P-20622', id:'as',   k:'delivery',    cc:'410'}
  ];

  /* Ethical screens. This is a disputes and forensics firm: a conflict, an
     internal investigation or a matter adverse to another client is screened,
     and seniority grants nothing. A group leader is an outsider unless named
     inside, even when their own report is inside it. */
  var SCREENS = [
    {p:'P-20622', insiders:['smd','as'], reason:'Conflict screen, cleared by Legal'}
  ];
  /* 'hide'  outsiders see nothing at all -- acknowledging the matter would
              itself breach the screen. The default, and the strict reading.
     'count' outsiders are told a number is withheld, with no detail. Use where
              totals would otherwise silently fail to reconcile. */
  var SCREEN_POLICY = 'count';

  function screenOf(pid){ for(var i=0;i<SCREENS.length;i++){ if(SCREENS[i].p===pid) return SCREENS[i]; } return null; }
  function maySee(pid, viewerId){
    var sc = screenOf(pid);
    return !sc || sc.insiders.indexOf(viewerId) > -1;
  }

  /* Which pursuits a set of people are on, screens applied. */
  function projectsForPeople(ids, viewerId){
    var want = {}, projects = {}, withheld = {};
    ids.forEach(function(i){ want[i]=1; });
    INV.forEach(function(v){
      if(!want[v.id]) return;
      if(!maySee(v.p, viewerId)){ withheld[v.p] = screenOf(v.p).reason; return; }
      (projects[v.p] = projects[v.p] || []).push(v);
    });
    var reasons = SCREEN_POLICY === 'count' ? Object.keys(withheld).map(function(k){ return withheld[k]; }) : [];
    return {projects:projects, withheldCount:reasons.length, withheldReasons:reasons};
  }

  /* --- billed time -------------------------------------------------------
     amount is in GBP, already at the charge rate actually billed. */
  var TIME = [];
  function book(pid, id, cc, spread, rate){
    spread.forEach(function(hrs, m){
      if(!hrs) return;
      TIME.push({p:pid, id:id, cc:cc, m:m, hrs:hrs, amt:Math.round(hrs*rate)});
    });
  }
  /* P-20418: our crew carrying another group's matter */
  book('P-20418','out','430',[2,3,2,0,0,0,0],620);
  book('P-20418','smd','410',[4,5,4,3,0,0,0],600);
  book('P-20418','mgr','410',[48,62,58,40,0,0,0],300);   /* under a 350 card */
  book('P-20418','as', '410',[70,88,96,60,0,0,0],200);
  book('P-20418','an', '420',[80,96,104,72,0,0,0],150);
  /* P-20455: ours, steady */
  book('P-20455','smd','410',[5,4,5,4,0,0,0],600);
  book('P-20455','md', '420',[3,4,3,0,0,0,0],520);
  book('P-20455','dir','410',[20,24,26,22,0,0,0],420);
  book('P-20455','mgr','410',[30,34,38,30,0,0,0],330);
  book('P-20455','an', '420',[40,46,52,44,0,0,0],150);
  book('P-20455','mgr2','410',[26,22,0,0,0,0,0],350);    /* left in October */
  /* P-20501: ramping */
  book('P-20501','md2','510',[2,3,4,4,0,0,0],540);
  book('P-20501','smd','410',[0,2,3,4,0,0,0],600);
  book('P-20501','an2','510',[10,38,66,88,0,0,0],145);
  book('P-20501','as', '410',[0,12,30,52,0,0,0],200);
  /* outside the group, so the filter has something to exclude */
  book('P-20610','out','430',[4,4,4,0,0,0,0],620);
  book('P-20610','oan','430',[60,70,80,0,0,0,0],145);
  /* screened */
  book('P-20622','smd','410',[3,4,0,0,0,0,0],600);
  book('P-20622','as', '410',[8,14,0,0,0,0,0],200);

  /* Standard charge rates. T. Oyelaran is deliberately absent: a secondee whose
     rate never reached the card. The code must keep them with nulls rather than
     drop them, or the totals on a page stop adding up. */
  var CARD = {gl:700, smd:600, md:520, md2:540, dir:420, mgr:350, as:200, mgr2:350, out:620, an2:145, oan:145};
  /* T. Oyelaran ('an') is deliberately absent above. */

  /* Available hours: contracted less approved leave. DELIBERATELY INCOMPLETE.
     R. Iqbal has no capacity recorded for September and T. Oyelaran has none at
     all, so utilisation for them is unstatable rather than guessed. That is the
     honest behaviour and the page shows it as a gap. */
  var CAP = {
    smd:[120,120,100,120,0,0,0], md:[130,130,110,130,0,0,0], md2:[130,130,120,130,0,0,0],
    dir:[150,150,120,150,0,0,0], mgr:[150,150,130,150,0,0,0],
    as:[160,160,140,null,0,0,0],
    an:[null,null,null,null,0,0,0],
    an2:[150,150,130,150,0,0,0], mgr2:[150,150,0,0,0,0,0], out:[120,120,100,120,0,0,0],
    oan:[150,150,130,150,0,0,0]
  };

  /* --- the sums, mirroring revenue.ts ------------------------------------ */
  var r1 = function(n){ return Math.round(n*10)/10; };
  var r2 = function(n){ return Math.round(n*100)/100; };

  function timeFor(pid, ids){
    return TIME.filter(function(e){
      return (!pid || e.p===pid) && (!ids || ids.indexOf(e.id)>-1);
    });
  }
  function totals(entries){
    var hrs = entries.reduce(function(a,e){ return a+e.hrs; },0);
    var amt = entries.reduce(function(a,e){ return a+e.amt; },0);
    return {hrs:r1(hrs), amt:r1(amt), rate:hrs>0 ? r2(amt/hrs) : null};
  }
  function revenueBy(entries, dim){
    var total = entries.reduce(function(a,e){ return a+e.amt; },0), acc = {};
    entries.forEach(function(e){
      var key = dim==='cc' ? e.cc : dim==='person' ? e.id : (byId(e.id)||{}).gr;
      var lab = dim==='cc' ? e.cc : dim==='person' ? (byId(e.id)||{}).nm : (byId(e.id)||{}).gr;
      var row = acc[key] = acc[key] || {label:lab, hrs:0, amt:0};
      row.hrs += e.hrs; row.amt += e.amt;
    });
    return Object.keys(acc).map(function(k){
      var v = acc[k];
      return {key:k, label:v.label, hrs:r1(v.hrs), amt:r1(v.amt),
              rate:v.hrs>0 ? r2(v.amt/v.hrs) : null,
              share:total>0 ? r2(v.amt/total) : 0};
    }).sort(function(a,b){ return b.amt - a.amt || String(a.label).localeCompare(String(b.label)); });
  }
  function revenueByMonth(entries){
    var out = MONTHS.map(function(){ return 0; });
    entries.forEach(function(e){ out[e.m] += e.amt; });
    return out.map(r1);
  }
  /* Standard and realised kept APART, and the gap reported as a gap. A matter
     can be fully billed at a discount or partly written off at full rate; those
     are different conversations, and netting them destroys the distinction. */
  function rateGaps(entries){
    var acc = {};
    entries.forEach(function(e){
      var row = acc[e.id] = acc[e.id] || {hrs:0, amt:0};
      row.hrs += e.hrs; row.amt += e.amt;
    });
    return Object.keys(acc).map(function(id){
      var v = acc[id], p = byId(id) || {nm:id, gr:'?'};
      var std = CARD.hasOwnProperty(id) ? CARD[id] : null;
      var real = v.hrs>0 ? r2(v.amt/v.hrs) : null;
      var gap = (std!==null && real!==null) ? r2(std-real) : null;
      return {id:id, nm:p.nm, gr:p.gr, hrs:r1(v.hrs), std:std, real:real,
              gap:gap, gapPct:(gap!==null && std) ? r2(gap/std) : null,
              forgone:gap!==null ? r1(gap*v.hrs) : null};
    }).sort(function(a,b){ return (b.forgone===null?-1:b.forgone) - (a.forgone===null?-1:a.forgone); });
  }
  /* Never invents a denominator. If capacity is missing for any month the person
     billed in, pct is null and the months are named. A partial denominator
     overstates utilisation, which is the direction that gets somebody praised
     for being overworked. */
  function utilisation(entries){
    var acc = {};
    entries.forEach(function(e){
      var row = acc[e.id] = acc[e.id] || {hrs:0, months:{}};
      row.hrs += e.hrs; row.months[e.m] = 1;
    });
    return Object.keys(acc).map(function(id){
      var v = acc[id], p = byId(id) || {nm:id};
      var ms = Object.keys(v.months).map(Number).sort(function(a,b){ return a-b; });
      var cap = CAP[id], missing = [], avail = 0;
      ms.forEach(function(m){
        var h = cap ? cap[m] : null;
        if(h === null || h === undefined) missing.push(MONTHS[m]);
        else avail += h;
      });
      var known = missing.length === 0;
      return {id:id, nm:p.nm, gr:p.gr, hrs:r1(v.hrs),
              avail: known ? r1(avail) : null,
              pct: (known && avail>0) ? r2(v.hrs/avail) : null,
              missing: missing,
              note: known
                ? (avail>0 ? 'Capacity known for every month billed.'
                           : 'Capacity recorded as zero, so utilisation cannot be stated.')
                : 'No capacity on record for ' + missing.join(', ') +
                  '. Left blank rather than computed on an assumed month, which would overstate it.'};
    }).sort(function(a,b){ return (b.pct===null?-1:b.pct) - (a.pct===null?-1:a.pct)
                                  || String(a.nm).localeCompare(String(b.nm)); });
  }

  /* The two populations on one pursuit, separately. */
  function populations(pid){
    var on = INV.filter(function(v){ return v.p===pid; });
    var team = on.filter(function(v){ return v.k==='liaison' || v.k==='pursuitTeam'; })
      .map(function(v){ return {p:byId(v.id), k:v.k, cc:v.cc}; })
      .filter(function(x){ return x.p; })
      .sort(function(a,b){ return a.k==='liaison' ? -1 : b.k==='liaison' ? 1 : a.p.nm.localeCompare(b.p.nm); });
    var crew = on.filter(function(v){ return v.k==='delivery'; })
      .map(function(v){ return {p:byId(v.id), cc:v.cc}; })
      .filter(function(x){ return x.p; })
      .sort(function(a,b){ return a.p.nm.localeCompare(b.p.nm); });
    return {team:team, crew:crew};
  }

  /* --- the access tier, which is what each person costs -------------------
     The firm states 1,000 full users and 1,000 people who are in the system so
     hours and billing attribute to them but who never sign in.

     The COUNT is the firm's. The grade line below is MY inference to reach it:
     1,000 of 2,000 can only be met by taking the cut below Manager, since SMD
     through Director is about a quarter of a services pyramid. If the real cut
     is somewhere else the count moves, which is the question the cost page puts
     next to the money.

     The demo cast is deliberately senior-heavy -- it exists to exercise liaison
     and team rules -- so the ratio here is not the firm's ratio. */
  var FULL_GRADES = {SMD:1, MD:1, Director:1, Manager:1};
  function tierOf(id){
    var p = byId(id);
    if(!p) return null;
    return FULL_GRADES[p.gr] ? 'full' : 'record';
  }
  function tierLabel(t){
    return t === 'full' ? 'Full user' : t === 'record' ? 'Record only' : 'unknown';
  }
  /* Whether this person costs a Power Apps Premium seat. Phrased as a question
     about the tier rather than the grade, because the tier is the thing that
     gets reconciled against the licence count. */
  function needsSeat(id){ return tierOf(id) === 'full'; }
  function tierCounts(){
    var out = {full:0, record:0};
    PEOPLE.forEach(function(p){ var t = tierOf(p.id); if(t) out[t]++; });
    return out;
  }

  /* --- one person, across every matter they billed to ---------------------
     The admin view that makes the record-only tier work: a leader sees these
     hours, rates and utilisation without the person ever signing in to show
     them. For most of the firm this page is the only place their work appears.

     SCREENS ARE APPLIED HERE, and they must be. A person total is an
     arithmetic leak: sum somebody's hours across every matter and a screened
     one shows up as the difference, which reveals both that it exists and that
     this person is on it. */
  function personCard(personId, viewerId){
    var p = byId(personId);
    if(!p) return null;
    var kept = [], withheld = {};
    TIME.forEach(function(e){
      if(e.id !== personId) return;
      if(!maySee(e.p, viewerId)){ withheld[e.p] = screenOf(e.p).reason; return; }
      kept.push(e);
    });
    var wr = SCREEN_POLICY === 'count'
      ? Object.keys(withheld).map(function(k){ return withheld[k]; }) : [];
    var anyWithheld = Object.keys(withheld).length > 0;

    var byP = {};
    kept.forEach(function(e){ (byP[e.p] = byP[e.p] || []).push(e); });
    var matters = Object.keys(byP).map(function(pid){
      var t = totals(byP[pid]), ccs = {};
      byP[pid].forEach(function(e){ ccs[e.cc] = 1; });
      return {pid:pid, hrs:t.hrs, amt:t.amt, rate:t.rate,
              ccs:Object.keys(ccs).sort(),
              kinds:invFor(pid).filter(function(v){ return v.id === personId; })
                               .map(function(v){ return v.k; }),
              months:revenueByMonth(byP[pid])};
    }).sort(function(a,b){ return b.amt - a.amt; });

    var tot = totals(kept);
    var card = CARD[personId];
    /* Utilisation is DELIBERATELY NOT STATED when a matter is withheld. The
       screen removes hours from the numerator and leaves capacity whole in the
       denominator, so the figure would be understated -- and understated
       utilisation on a junior is the kind of wrong number that reaches a
       performance conversation. Same rule as a missing capacity month: say it
       cannot be stated rather than state it wrongly. */
    var u = anyWithheld ? null : (utilisation(kept)[0] || null);
    return {
      id:personId, nm:p.nm, gr:p.gr, title:p.title, cc:p.cc,
      active:p.active, mgr:p.mgr,
      mgrNm: p.mgr ? ((byId(p.mgr) || {}).nm || null) : null,
      tier:tierOf(personId), tierLabel:tierLabel(tierOf(personId)),
      needsSeat:needsSeat(personId),
      hrs:tot.hrs, amt:tot.amt, realised:tot.rate,
      card: card === undefined ? null : card,
      gap: (card === undefined || tot.rate === null) ? null : r2(tot.rate - card),
      months:revenueByMonth(kept),
      matters:matters,
      util:u,
      utilBlockedByScreen:anyWithheld,
      withheldCount:wr.length, withheldReasons:wr
    };
  }

  root.DELIVERY = {
    MONTHS:MONTHS, PEOPLE:PEOPLE, INV:INV, TIME:TIME, CARD:CARD, CAP:CAP,
    SCREENS:SCREENS, SCREEN_POLICY:SCREEN_POLICY,
    byId:byId, reportsOf:reportsOf, maySee:maySee, projectsForPeople:projectsForPeople,
    clearScopeCache:clearScopeCache, invFor:invFor,
    timeFor:timeFor, totals:totals, revenueBy:revenueBy, revenueByMonth:revenueByMonth,
    rateGaps:rateGaps, utilisation:utilisation, populations:populations,
    tierOf:tierOf, tierLabel:tierLabel, needsSeat:needsSeat,
    tierCounts:tierCounts, personCard:personCard
  };
})(typeof window !== 'undefined' ? window : globalThis);
