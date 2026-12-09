/* capture.js — the intake parsers.
 *
 * These are REAL parsers, not a script that reveals a pre-written answer. Paste
 * a different vCard or a different signature block and the pages that use this
 * file will read yours instead. That matters because the whole claim of the
 * intake flow is "most of this arrives rather than being typed", and a demo
 * that fakes the arriving part is arguing for something it hasn't shown.
 *
 * Every extracted field carries where it came from — which source, which line,
 * and how it was obtained (stated outright, read off position, or inferred).
 * That is the same contract as the forecast workbench: a value you cannot
 * question is a value you should not trust.
 *
 * Loaded by intake/index.html and mobile/index.html. One copy, so the phone and
 * the desktop cannot disagree about what a vCard says.
 */
(function (root) {
  'use strict';

  /* ---- confidence ---------------------------------------------------------
   * stated   the source labelled it: a vCard TITLE line, an <meta> tag
   * read     positional heuristic: "line 2 of a signature is usually the title"
   * inferred derived from something else: company from an email domain
   * Anything below "stated" needs a human glance, and the UI says so. */
  var STATED = 'stated', READ = 'read', INFERRED = 'inferred';

  function field(key, value, src, where, conf, note) {
    return { key: key, value: String(value).trim(), src: src,
             where: where, conf: conf, note: note || '' };
  }

  var RE = {
    email: /[\w.!#$%&'*+/=?^`{|}~-]+@[\w](?:[\w-]{0,61}[\w])?(?:\.[\w](?:[\w-]{0,61}[\w])?)+/g,
    url: /\b(?:https?:\/\/|www\.)[^\s<>"')]+/gi,
    /* Deliberately conservative. A loose phone regex eats reference numbers,
     * dates and invoice totals, and a wrong phone number is worse than none. */
    phone: /(?:\+\d{1,3}[\s-]?)?(?:\(?\d{2,5}\)?[\s-]?){2,4}\d{2,4}/g,
    company: /\b(?:LLP|Ltd|Limited|PLC|plc|Inc\.?|LLC|GmbH|S\.A\.|Pty|Chambers|Partners|Associates|&\s*Co\.?)\b/,
    postcodeUK: /\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/,
    titleWord: /\b(?:Partner|Director|Head|Chief|Officer|Manager|Associate|Counsel|Clerk|Solicitor|Barrister|Analyst|Consultant|Principal|Lead|Senior|Junior|Vice|President|Chair|Secretary|Advocate|Paralegal|Advisor|Adviser)\b/i,
    caseName: /\b([A-Z][\w''’-]{2,})\s+(?:v\.?|vs\.?|versus)\s+([A-Z][\w''’-]{2,})\b/,
    hours: /\b(\d{2,4})\s*(?:hours|hrs)\b/i,
    money: /(?:[£$€])\s?\d[\d,]*(?:\.\d+)?\s?(?:k|m|bn|million|billion)?/i,
    months: /\b(?:early |mid[- ]|late )?(January|February|March|April|May|June|July|August|September|October|November|December)\b/gi
  };

  var JUNK = /^(?:--+|__+|\*+|sent from|get outlook|this e?mail|confidential|please consider|disclaimer|p\.?s\.?\b)/i;

  function lines(text) {
    return String(text).replace(/\r\n?/g, '\n').split('\n');
  }
  function firstMatch(s, re) {
    re.lastIndex = 0;
    var m = String(s).match(re);
    return m ? m[0] : null;
  }

  /* ======================= vCard ==========================================
   * RFC 6350 enough to be useful: unfolds continuation lines, splits PARAM
   * lists, understands the structured N and ADR component orders, and keeps
   * TYPE=CELL apart from TYPE=WORK so a mobile does not overwrite a switchboard. */
  function parseVCard(text) {
    var raw = lines(text), unfolded = [], warn = [];
    raw.forEach(function (l) {
      if (/^[ \t]/.test(l) && unfolded.length) unfolded[unfolded.length - 1].v += l.slice(1);
      else unfolded.push({ v: l, n: unfolded.length + 1 });
    });

    if (!/BEGIN:VCARD/i.test(text)) warn.push('No BEGIN:VCARD line — this may not be a vCard.');

    var out = [], seenTel = {};
    unfolded.forEach(function (row) {
      var line = row.v;
      var c = line.indexOf(':');
      if (c < 0) return;
      var left = line.slice(0, c), val = line.slice(c + 1).trim();
      if (!val) return;
      var bits = left.split(';');
      var name = bits.shift().toUpperCase().replace(/^ITEM\d+\./, '');
      var params = {};
      bits.forEach(function (b) {
        var kv = b.split('=');
        if (kv.length === 2) params[kv[0].toUpperCase()] = kv[1].toUpperCase();
        else params.TYPE = (params.TYPE ? params.TYPE + ',' : '') + kv[0].toUpperCase();
      });
      var types = (params.TYPE || '').split(',');
      var at = 'line ' + row.n;
      /* vCard escapes , ; and \ inside values */
      var un = function (s) { return s.replace(/\\([,;\\n])/g, function (_, ch) { return ch === 'n' ? '\n' : ch; }); };

      switch (name) {
        case 'FN':
          out.push(field('fullName', un(val), 'vCard', 'FN, ' + at, STATED)); break;
        case 'N': {
          var p = val.split(';').map(un);
          if (p[1]) out.push(field('firstName', p[1], 'vCard', 'N component 2, ' + at, STATED));
          if (p[0]) out.push(field('lastName', p[0], 'vCard', 'N component 1, ' + at, STATED));
          break;
        }
        case 'ORG': {
          var o = val.split(';').map(un);
          if (o[0]) out.push(field('org', o[0], 'vCard', 'ORG, ' + at, STATED));
          if (o[1]) out.push(field('department', o[1], 'vCard', 'ORG component 2, ' + at, STATED));
          break;
        }
        case 'TITLE': case 'ROLE':
          out.push(field('jobTitle', un(val), 'vCard', name + ', ' + at, STATED)); break;
        case 'EMAIL':
          out.push(field('email', un(val).toLowerCase(), 'vCard', 'EMAIL, ' + at, STATED)); break;
        case 'TEL': {
          var isCell = types.indexOf('CELL') > -1 || types.indexOf('MOBILE') > -1;
          var k = isCell ? 'mobile' : 'phone';
          if (seenTel[k]) break;             /* keep the first of each kind */
          seenTel[k] = 1;
          out.push(field(k, un(val), 'vCard',
            'TEL' + (params.TYPE ? ';TYPE=' + params.TYPE : '') + ', ' + at, STATED));
          break;
        }
        case 'ADR': {
          var a = val.split(';').map(un);
          /* po;ext;street;locality;region;postcode;country */
          if (a[2]) out.push(field('street', a[2], 'vCard', 'ADR component 3, ' + at, STATED));
          if (a[3]) out.push(field('city', a[3], 'vCard', 'ADR component 4, ' + at, STATED));
          if (a[5]) out.push(field('postcode', a[5], 'vCard', 'ADR component 6, ' + at, STATED));
          if (a[6]) out.push(field('country', a[6], 'vCard', 'ADR component 7, ' + at, STATED));
          break;
        }
        case 'URL':
          out.push(field('website', un(val), 'vCard', 'URL, ' + at, STATED)); break;
        case 'NOTE':
          out.push(field('note', un(val), 'vCard', 'NOTE, ' + at, STATED)); break;
      }
    });

    if (!out.length) warn.push('Nothing readable found. Check this is a .vcf file and not a contact export in another format.');
    return { fields: out, warnings: warn, source: 'vCard' };
  }

  /* ======================= email signature =================================
   * Positional heuristics, and they are honestly labelled as such. Most of what
   * this gets right it gets right because signature blocks are conventional,
   * not because the parse is clever — and when the convention breaks, the
   * fields come back "read" rather than "stated" so a human looks. */
  function parseSignature(text) {
    var all = lines(text), out = [], warn = [];

    /* Headers of a forwarded mail, if present. */
    var hdr = {};
    all.slice(0, 12).forEach(function (l, i) {
      var m = /^(From|To|Sent|Date|Subject|Cc)\s*:\s*(.+)$/i.exec(l);
      if (m) hdr[m[1].toLowerCase()] = { v: m[2].trim(), n: i + 1 };
    });
    if (hdr.from) {
      var fn = /^\s*"?([^"<]+?)"?\s*<([^>]+)>/.exec(hdr.from.v);
      if (fn) {
        out.push(field('fullName', fn[1], 'email', 'From header, line ' + hdr.from.n, STATED));
        out.push(field('email', fn[2].toLowerCase(), 'email', 'From header, line ' + hdr.from.n, STATED));
      } else {
        var e0 = firstMatch(hdr.from.v, RE.email);
        if (e0) out.push(field('email', e0.toLowerCase(), 'email', 'From header, line ' + hdr.from.n, STATED));
      }
    }
    if (hdr.subject) out.push(field('subject', hdr.subject.v, 'email', 'Subject header, line ' + hdr.subject.n, STATED));
    if (hdr.sent || hdr.date) {
      var dh = hdr.sent || hdr.date;
      out.push(field('sourceDate', dh.v, 'email', 'Sent header, line ' + dh.n, STATED));
    }

    /* The signature block: after the last delimiter, else the final few lines. */
    var cut = -1;
    all.forEach(function (l, i) { if (/^\s*(--+|__+)\s*$/.test(l)) cut = i; });
    var block = cut > -1 ? all.slice(cut + 1) : all.slice(Math.max(0, all.length - 8));
    var offset = cut > -1 ? cut + 2 : Math.max(0, all.length - 8) + 1;
    var kept = [];
    block.forEach(function (l, i) {
      var t = l.trim();
      if (t && !JUNK.test(t)) kept.push({ t: t, n: offset + i });
    });
    if (cut === -1 && kept.length) warn.push('No "--" delimiter, so the signature block was guessed from the last few lines.');

    var used = {};
    kept.forEach(function (row) {
      var e = firstMatch(row.t, RE.email);
      if (e && !used.email) { out.push(field('email', e.toLowerCase(), 'email', 'line ' + row.n, STATED)); used.email = 1; }
      var u = firstMatch(row.t, RE.url);
      if (u && !used.website) { out.push(field('website', u, 'email', 'line ' + row.n, STATED)); used.website = 1; }
      /* Phones: a line labelled DD/M/T, or a bare number-ish line. */
      if (/\b(?:DD|D|T|Tel|Telephone|Office|Direct|M|Mob|Mobile|Cell)\b\s*[:.]?\s*(?:\+|\()?\d/i.test(row.t) ||
          (/\d{6,}/.test(row.t.replace(/[\s()+-]/g, '')) && !e)) {
        var parts = row.t.split(/\s{2,}|\s*[|/]\s*/);
        parts.forEach(function (p) {
          var ph = firstMatch(p, RE.phone);
          if (!ph || ph.replace(/\D/g, '').length < 7) return;
          var mob = /\b(?:M|Mob|Mobile|Cell)\b/i.test(p) || /^\+?\d{0,3}\s?7\d/.test(ph.trim());
          var k = mob ? 'mobile' : 'phone';
          if (used[k]) return;
          used[k] = 1;
          out.push(field(k, ph.trim(), 'email', 'line ' + row.n, mob || /\b(?:DD|Direct|Tel|T)\b/i.test(p) ? STATED : READ,
            mob ? '' : 'Labelled a direct line.'));
        });
      }
    });

    /* Name / title / company by position among the plain text lines. */
    var plain = kept.filter(function (r) {
      return !RE.email.test(r.t) && !/^\s*(?:https?:|www\.)/i.test(r.t) &&
             !/^\s*(?:DD|D|T|M|Mob|Tel|Telephone|Mobile|Cell|Office|Direct|F|Fax)\b/i.test(r.t) &&
             r.t.replace(/\D/g, '').length < 7;
    });
    RE.email.lastIndex = 0;

    var namedAlready = out.some(function (f) { return f.key === 'fullName'; });
    if (plain.length) {
      var w = plain[0].t.split(/\s+/);
      if (!namedAlready && w.length >= 2 && w.length <= 4 && /^[A-Z]/.test(plain[0].t)) {
        out.push(field('fullName', plain[0].t, 'email', 'line ' + plain[0].n, READ,
          'First line of the signature block.'));
      }
      plain.slice(namedAlready ? 0 : 1).forEach(function (r) {
        if (RE.titleWord.test(r.t) && !out.some(function (f) { return f.key === 'jobTitle'; })) {
          out.push(field('jobTitle', r.t, 'email', 'line ' + r.n, READ,
            'Contains a job-title word.'));
        } else if (RE.company.test(r.t) && !out.some(function (f) { return f.key === 'org'; })) {
          out.push(field('org', r.t, 'email', 'line ' + r.n, READ,
            'Contains a company suffix.'));
        } else if (RE.postcodeUK.test(r.t) && !out.some(function (f) { return f.key === 'street'; })) {
          out.push(field('street', r.t, 'email', 'line ' + r.n, READ, 'Contains a postcode.'));
          var pc = firstMatch(r.t, RE.postcodeUK);
          if (pc) out.push(field('postcode', pc, 'email', 'line ' + r.n, READ));
        }
      });
    }

    /* The weakest and most useful guess: company from the email domain. */
    var em = out.filter(function (f) { return f.key === 'email'; })[0];
    if (em) {
      var dom = em.value.split('@')[1] || '';
      var bare = dom.replace(/\.(example|com|co\.uk|org|net|io|law|uk)$/i, '');
      if (bare && !/^(?:gmail|outlook|hotmail|yahoo|icloud|proton|me)$/i.test(bare)) {
        out.push(field('orgFromDomain', bare, 'email', 'domain of ' + em.value, INFERRED,
          'Derived from the address, not stated anywhere. Often right, and wrong in exactly the cases that matter: secondees, group domains, and anyone who has changed firm.'));
      } else if (bare) {
        warn.push('That is a personal email domain, so nothing about the organisation can be inferred from it.');
      }
    }
    return { fields: out, warnings: warn, source: 'email' };
  }

  /* ======================= website ========================================= */
  function parseWebsite(text) {
    var out = [], warn = [], t = String(text);
    var meta = function (prop) {
      var re = new RegExp('<meta[^>]+(?:name|property)=["\']' + prop + '["\'][^>]*content=["\']([^"\']+)', 'i');
      var m = re.exec(t);
      if (!m) {
        re = new RegExp('<meta[^>]+content=["\']([^"\']+)["\'][^>]*(?:name|property)=["\']' + prop + '["\']', 'i');
        m = re.exec(t);
      }
      return m ? m[1] : null;
    };
    var ti = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(t);
    var og = meta('og:site_name');
    if (og) out.push(field('org', og, 'website', '<meta og:site_name>', STATED));
    else if (ti) out.push(field('org', ti[1].replace(/\s*[|–—-]\s*.*$/, '').trim(),
      'website', '<title>', READ, 'Taken from the page title, trimmed at the first separator.'));
    var d = meta('description');
    if (d) out.push(field('description', d, 'website', '<meta description>', STATED));
    var txt = t.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ');
    var cn = /\b(?:company (?:number|no\.?|registration)|registered (?:number|no\.?))\s*[:#]?\s*([A-Z]{0,2}\d{6,8})\b/i.exec(txt);
    if (cn) out.push(field('companyNumber', cn[1], 'website', 'company-number text on the page', STATED,
      'Worth having: it is the key that joins cleanly to a registry, where a name never does.'));
    var e = firstMatch(txt, RE.email);
    if (e) out.push(field('orgEmail', e.toLowerCase(), 'website', 'first address on the page', READ,
      'Keyed as the organisation inbox, not the person. Filing a general enquiries address as somebody\'s email is how a partner ends up receiving another firm\'s switchboard mail.'));
    var pc = firstMatch(txt, RE.postcodeUK);
    if (pc) out.push(field('postcode', pc, 'website', 'postcode on the page', READ));
    if (!out.length) warn.push('Nothing readable. A site that renders entirely in JavaScript returns almost no HTML to a fetch — which is most law-firm sites built after about 2020.');
    return { fields: out, warnings: warn, source: 'website' };
  }

  /* ======================= pursuit hints ===================================
   * Suggestions only. These are never written without a human confirming: a
   * guessed case name on a real matter is the kind of error that survives for
   * years because nobody notices it is a guess. */
  function parsePursuit(text) {
    var out = [], t = String(text), ls = lines(t);
    var at = function (re) {
      for (var i = 0; i < ls.length; i++) if (re.test(ls[i])) return 'line ' + (i + 1);
      return 'body';
    };
    var cn = RE.caseName.exec(t);
    if (cn) out.push(field('matter', cn[0], 'email', at(RE.caseName), READ,
      'Matches the "X v Y" shape. It is a strong signal and still a guess — it could be a case being cited, not the one being instructed.'));
    var sub = /^Subject\s*:\s*(?:RE|FW|FWD)?\s*:?\s*(.+)$/im.exec(t);
    if (sub) out.push(field('name', sub[1].trim(), 'email', 'Subject header', STATED,
      'Reply and forward prefixes stripped.'));
    var h = RE.hours.exec(t);
    if (h) out.push(field('hoursAsked', h[1], 'email', at(RE.hours), READ,
      'A number of hours asked for is not a fee estimate, and should not become one by being stored in that field.'));
    var mo = firstMatch(t, RE.money);
    if (mo) out.push(field('valueMentioned', mo, 'email', at(RE.money), READ,
      'An amount appearing in a thread is not the pursuit value.'));
    RE.months.lastIndex = 0;
    var ms = t.match(RE.months) || [];
    if (ms.length) out.push(field('datesMentioned', ms.slice(0, 4).join(', '), 'email', at(RE.months), READ,
      'Dates in prose, unresolved to a year. A hearing date and a report deadline are different things and this cannot tell them apart.'));
    var svc = /\b(quantum|delay|forensic accounting|valuation|damages|loss of profit|business interruption|expert (?:witness|instruction)|disclosure|e-?discovery)\b/i.exec(t);
    if (svc) out.push(field('service', svc[1], 'email', at(/\b(quantum|delay|forensic|valuation|damages|expert)\b/i), READ,
      'Matched a service keyword.'));
    return { fields: out, warnings: [], source: 'email' };
  }

  /* ======================= merge ===========================================
   * Where the honesty lives. Two sources that disagree produce a conflict the
   * interface must make somebody resolve, rather than a last-writer-wins
   * silently picking one. */
  var RANK = {}; RANK[STATED] = 3; RANK[READ] = 2; RANK[INFERRED] = 1;

  /* Two values are "the same answer" if one is contained in the other once
   * punctuation, URL scheme and company suffixes are set aside. This matters
   * more than it sounds: without it every merge flags http://x.example against
   * www.x.example, and "14 Lowndes Yard" against "14 Lowndes Yard, London",
   * and a conflict list that is mostly noise is one nobody reads — which is
   * precisely how the single real conflict gets waved through. */
  function norm(s) {
    return String(s).toLowerCase()
      .replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/+$/, '')
      .replace(/\b(?:llp|ltd|limited|plc|inc|llc)\b/g, '')
      .replace(/[^a-z0-9]/g, '');
  }
  function samey(a, b) {
    var x = norm(a), y = norm(b);
    if (!x || !y) return false;
    return x === y || x.indexOf(y) === 0 || y.indexOf(x) === 0 ||
           x.indexOf(y) > -1 || y.indexOf(x) > -1;
  }

  function merge(results) {
    var by = {};
    results.forEach(function (r) {
      (r.fields || []).forEach(function (f) {
        var k = f.key === 'orgFromDomain' ? 'org' : f.key;
        (by[k] = by[k] || []).push(f);
      });
    });
    var merged = {};
    Object.keys(by).forEach(function (k) {
      /* Strongest first, and among equals the longer value, so the structured
       * "14 Lowndes Yard" + separate city beats a run-together address line. */
      var cands = by[k].slice().sort(function (a, b) {
        return (RANK[b.conf] - RANK[a.conf]) || (b.value.length - a.value.length);
      });
      var distinct = [], agrees = [];
      cands.forEach(function (c) {
        var same = distinct.filter(function (d) { return samey(d.value, c.value); })[0];
        if (same) agrees.push(c);         /* corroboration, not disagreement */
        else distinct.push(c);
      });
      merged[k] = {
        key: k,
        value: distinct[0].value,
        chosen: distinct[0],
        candidates: distinct,
        agrees: agrees,
        conflict: distinct.length > 1,
        edited: false
      };
    });
    return merged;
  }

  /* ======================= matching ========================================
   * Dedupe before create. The expensive failure in every CRM is not a missing
   * record, it is the same account three times with the forecast split across
   * all of them. */
  function matchExisting(merged, records) {
    var email = (merged.email && merged.email.value) || '';
    var dom = email.split('@')[1] || '';
    var org = ((merged.org && merged.org.value) || '').toLowerCase();
    var name = ((merged.fullName && merged.fullName.value) || '').toLowerCase();
    var cn = (merged.companyNumber && merged.companyNumber.value) || '';

    var tok = function (s) {
      return s.toLowerCase().replace(/\b(llp|ltd|limited|plc|inc|llc|the|and|&|co)\b/g, ' ')
              .split(/[^a-z0-9]+/).filter(function (x) { return x.length > 2; });
    };
    var ot = tok(org);

    return (records || []).map(function (r) {
      var score = 0, why = [];
      if (cn && r.companyNumber && cn === r.companyNumber) {
        score += 100; why.push('Company number is identical — this is the same legal entity, whatever the name says.');
      }
      if (dom && r.domain && dom.toLowerCase() === r.domain.toLowerCase()) {
        score += 55; why.push('Email domain matches ' + r.domain + '.');
      }
      if (email && r.email && email.toLowerCase() === r.email.toLowerCase()) {
        score += 70; why.push('Exact email match.');
      }
      if (ot.length && r.name) {
        var rt = tok(r.name), hit = ot.filter(function (x) { return rt.indexOf(x) > -1; });
        if (hit.length) {
          score += 20 * hit.length;
          why.push('Name words in common: ' + hit.join(', ') + '.');
        }
      }
      if (name && r.contactNames) {
        r.contactNames.forEach(function (c) {
          var a = name.split(/\s+/), b = c.toLowerCase().split(/\s+/);
          if (a[a.length - 1] === b[b.length - 1]) {
            score += 15;
            why.push('Shares a surname with ' + c + ' here.');
          }
        });
      }
      return { record: r, score: score, why: why };
    }).filter(function (m) { return m.score > 0; })
      .sort(function (a, b) { return b.score - a.score; });
  }

  root.Capture = {
    STATED: STATED, READ: READ, INFERRED: INFERRED,
    parseVCard: parseVCard, parseSignature: parseSignature,
    parseWebsite: parseWebsite, parsePursuit: parsePursuit,
    merge: merge, matchExisting: matchExisting, RE: RE
  };
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));

if (typeof module !== 'undefined' && module.exports) module.exports = (typeof window !== 'undefined' ? window : globalThis).Capture;
