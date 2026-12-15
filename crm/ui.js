/* Drawing primitives. No data decisions here, and no routing -- the two
   screen files call into this and nothing calls back out. */
(function (root) {
'use strict';
var C = root.CRM;

/* ---- text ----------------------------------------------------------- */
function esc(s) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
/* Money is in $ thousands everywhere in the data. It is shown as $1.2M
   past a million because a four-digit figure in thousands is read wrong. */
function money(k) {
  if (k === null || k === undefined) return '--';
  var n = Math.round(k);
  if (Math.abs(n) >= 1000) {
    var m = n / 1000;
    return '$' + (Math.abs(m) >= 10 ? m.toFixed(1) : m.toFixed(2)).replace(/\.0+$/, '') + 'M';
  }
  return '$' + n + 'K';
}
function moneyK(k) { return k === null || k === undefined ? '--' : '$' + Math.round(k) + 'K'; }
function num(n) { return n === null || n === undefined ? '--' : String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
function pct(n, d) { return !d ? '--' : Math.round(n / d * 100) + '%'; }
var MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function day(iso) {
  if (!iso) return 'never';
  var b = iso.split('-');
  return (+b[2]) + ' ' + MN[(+b[1]) - 1] + ' ' + b[0].slice(2);
}
function ago(iso) {
  if (!iso) return 'no contact';
  var d = Math.round((Date.parse(C.TODAY) - Date.parse(iso)) / 86400000);
  if (d <= 0) return 'today';
  if (d === 1) return 'yesterday';
  if (d < 31) return d + ' days ago';
  if (d < 365) return Math.round(d / 30) + ' months ago';
  return Math.round(d / 365) + ' years ago';
}
function initials(nm) {
  var p = String(nm).replace(/[^A-Za-z. ]/g, '').split(/[ .]+/).filter(Boolean);
  if (!p.length) return '?';
  return (p[0][0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
}
var IRREG = {person:'people', matter:'matters', analysis:'analyses'};
function plural(n, one, many) {
  if (n === 1) return n + ' ' + one;
  if (many) return n + ' ' + many;
  if (IRREG[one]) return n + ' ' + IRREG[one];
  /* party -> parties, but day -> days: a consonant before the y. */
  if (/[^aeiou]y$/.test(one)) return n + ' ' + one.slice(0, -1) + 'ies';
  if (/(s|x|z|ch|sh)$/.test(one)) return n + ' ' + one + 'es';
  return n + ' ' + one + 's';
}

/* plural() gets the noun right and then the sentence hardcodes a verb
   to match, which is how "6 matters is run from here" happens. This
   agrees the verb with the same count. */
function vb(n, one, many) { return n === 1 ? one : many; }

/* ---- attainment chart ----------------------------------------------
 * One column per period: invoiced at the bottom, signed-and-undelivered
 * above it, not-yet-won above that, and the goal as a tick across the
 * column.
 *
 * The three bands are one hue in three steps rather than three hues,
 * because they are not three categories -- they are one quantity at
 * three degrees of certainty, and a lightness ladder is what reads as
 * an ordering. Every adjacent pair clears 16.6 OKLab normal, 16.6
 * deuteranopia and 17.0 protanopia against the card, and the top band
 * carries a 45-degree hatch as well, so the least certain money is
 * marked as provisional even in print or forced colours.
 *
 * The goal is a tick, not a fourth band. Stacking a target on top of
 * revenue is how a chart ends up saying the target was met.           */
var BAND = {
  actual:   {col:'#1f7a4d', l:'Invoiced'},
  backlog:  {col:'#4fae81', l:'Signed, not yet delivered'},
  pipeline: {col:'#a6e3c9', l:'Not won yet'}
};
function attainChart(rows, opt) {
  opt = opt || {};
  if (!rows.length) return '';
  var W = 1000, H = 262, padL = 54, padR = 16, padT = 14, padB = 42;
  var innerW = W - padL - padR, innerH = H - padT - padB;
  var max = 0;
  rows.forEach(function (r) {
    max = Math.max(max, r.actual + r.backlog + r.pipeline, r.goal || 0);
  });
  if (max <= 0) max = 1;
  /* a round number above the tallest thing, so the axis reads */
  var step = Math.pow(10, Math.floor(Math.log(max) / Math.LN10));
  if (max / step > 5) step *= 2; else if (max / step < 2) step /= 2;
  var top = Math.ceil(max / step) * step;
  var y = function (v) { return padT + innerH - (v / top) * innerH; };
  var slot = innerW / rows.length;
  var bw = Math.min(64, slot * 0.62);

  var grid = '', t;
  for (t = 0; t <= top + 0.001; t += step) {
    grid += '<line class="gl" x1="' + padL + '" x2="' + (W - padR) + '" y1="' + y(t).toFixed(1) +
      '" y2="' + y(t).toFixed(1) + '"/>' +
      '<text class="ax" x="' + (padL - 8) + '" y="' + (y(t) + 4).toFixed(1) +
      '" text-anchor="end">' + Math.round(t) + '</text>';
  }

  var cols = rows.map(function (r, i) {
    var cx = padL + slot * i + slot / 2, x0 = cx - bw / 2;
    var seg = '', base = 0, g = '';
    [['actual', r.actual], ['backlog', r.backlog], ['pipeline', r.pipeline]].forEach(function (b) {
      if (b[1] <= 0) return;
      var h = (b[1] / top) * innerH;
      var yy = y(base + b[1]);
      /* 2px of surface between fills, so two bands never read as one */
      seg += '<rect x="' + x0.toFixed(1) + '" y="' + yy.toFixed(1) + '" width="' + bw.toFixed(1) +
        '" height="' + Math.max(1, h - 2).toFixed(1) + '" rx="2" fill="' + BAND[b[0]].col + '"/>';
      if (b[0] === 'pipeline') {
        seg += '<rect x="' + x0.toFixed(1) + '" y="' + yy.toFixed(1) + '" width="' + bw.toFixed(1) +
          '" height="' + Math.max(1, h - 2).toFixed(1) + '" rx="2" fill="url(#hatch)"/>';
      }
      base += b[1];
    });
    if (r.goal) {
      g = '<line class="goaltick" x1="' + (x0 - 5).toFixed(1) + '" x2="' + (x0 + bw + 5).toFixed(1) +
        '" y1="' + y(r.goal).toFixed(1) + '" y2="' + y(r.goal).toFixed(1) + '"/>';
    }
    var tot = r.actual + r.backlog + r.pipeline;
    var ttl = r.l + ' · ' + Math.round(tot) + 'K' +
      (r.goal ? ' of a ' + Math.round(r.goal) + 'K goal' : ', no goal set');
    return '<g class="acol"><title>' + esc(ttl) + '</title>' +
      '<rect class="hit" x="' + (padL + slot * i).toFixed(1) + '" y="' + padT +
        '" width="' + slot.toFixed(1) + '" height="' + innerH + '"/>' +
      seg + g +
      '<text class="ax" x="' + cx.toFixed(1) + '" y="' + (H - padB + 18) +
        '" text-anchor="middle">' + esc(r.l) + '</text>' +
      (r.closed === 'all' ? '<text class="axd" x="' + cx.toFixed(1) + '" y="' + (H - padB + 32) +
        '" text-anchor="middle">closed</text>' :
       r.closed === 'part' ? '<text class="axd" x="' + cx.toFixed(1) + '" y="' + (H - padB + 32) +
        '" text-anchor="middle">part closed</text>' : '') +
      '</g>';
  }).join('');

  return '<div class="card pad0"><svg class="achart" viewBox="0 0 ' + W + ' ' + H +
    '" role="img" aria-label="' + esc(opt.alt || 'Revenue against goal by period') + '">' +
    '<defs><pattern id="hatch" width="7" height="7" patternTransform="rotate(45)" ' +
    'patternUnits="userSpaceOnUse">' +
    '<line x1="0" y1="0" x2="0" y2="7" stroke="#14171c" stroke-opacity="0.45" stroke-width="3"/>' +
    '</pattern></defs>' + grid + cols + '</svg></div>';
}
function bandLegend(basis, hasGoals) {
  /* background-color, not background: the shorthand would wipe out the
     hatch the stylesheet puts on background-image, and the swatch for
     the one band that is not banked yet would come out plain. */
  return '<div class="slgd band" style="margin-top:10px">' +
    '<span><i style="background-color:' + BAND.actual.col + '"></i>Invoiced</span>' +
    '<span><i style="background-color:' + BAND.backlog.col +
      '"></i>Signed, not yet delivered</span>' +
    '<span><i class="hatched" style="background-color:' + BAND.pipeline.col +
      '"></i>Not won yet' +
      (basis === 'w' ? ', at its status probability' : ', at full value') + '</span>' +
    /* no legend entry for a mark that is not on the chart: a person has
       no goal, so there is no tick to explain */
    (hasGoals === false ? '' : '<span><i class="gtick"></i>Goal</span>') + '</div>';
}

/* ---- chips ---------------------------------------------------------- */
function statusPill(k) {
  var s = C.statusOf(k);
  return '<span class="pill"><i style="background:' + s.col + '"></i>' + esc(s.l) + '</span>';
}
function tagPill(k) {
  var t = C.tagOf(k);
  if (k === 'none' || !k) {
    return '<span class="pill dim"><i style="background:none;box-shadow:inset 0 0 0 2px ' +
      t.col + '"></i>' + esc(t.l) + '</span>';
  }
  return '<span class="pill sq"><i style="background:' + t.col + '"></i>' + esc(t.l) + '</span>';
}
function srcChip(k) {
  var s = C.SRC[k];
  return s ? '<span class="src" title="' + esc(s.l) + '">' + esc(s.l) + '</span>' : '';
}
function meter(v) {
  var b = '';
  for (var i = 1; i <= 5; i++) b += '<i' + (i <= v ? ' class="on"' : '') + '></i>';
  return '<span class="meter" aria-hidden="true">' + b + '</span> <span class="mono">' +
    v + '/5</span>';
}

/* ---- the status bar ------------------------------------------------- *
 * The thing on every screen. One segment per status, widths by the
 * measure asked for, and a legend underneath carrying the same numbers
 * in words -- so the colour is never the only way to read it. A segment
 * with nothing in it is dropped rather than drawn one pixel wide. */
function statusBar(bk, measure, opt) {
  opt = opt || {};
  var key = measure || 'value';
  var rows = bk.by.filter(function (b) { return b[key] > 0; });
  var tot = rows.reduce(function (a, b) { return a + b[key]; }, 0);
  if (!tot) {
    return '<div class="empty" style="padding:8px 0">Nothing in the book yet.</div>';
  }
  var bar = rows.map(function (b) {
    return '<i style="background:' + b.col + ';flex:' + b[key] +
      '" title="' + esc(b.l + ': ' + money(b[key]) + ' across ' + plural(b.count, 'matter')) + '"></i>';
  }).join('');
  var lgd = rows.map(function (b) {
    return '<span><i style="background:' + b.col + '"></i>' + esc(b.l) +
      ' <b>' + money(b[key]) + '</b> <span style="color:var(--dim2)">(' + b.count + ')</span></span>';
  }).join('');
  return '<div class="sbar' + (opt.tall ? ' tall' : '') + '" role="img" aria-label="' +
    esc(rows.map(function (b) { return b.l + ' ' + money(b[key]); }).join(', ')) + '">' +
    bar + '</div>' + (opt.nolegend ? '' : '<div class="slgd">' + lgd + '</div>');
}

/* ---- the month bars ------------------------------------------------- *
 * Closed months are a different fill from open ones. Mixing an actual and
 * an estimate in one series without saying which is which is the whole
 * reason anybody distrusts a forecast chart. */
function monthBars(series, opt) {
  opt = opt || {};
  var max = Math.max.apply(null, series.val.concat([1]));
  var bars = series.val.map(function (v, i) {
    var cl = C.isActual(i) ? ' class="a"' : '';
    return '<i' + cl + ' style="height:' + Math.max(2, Math.round(v / max * 100)) + '%" title="' +
      esc(C.MONTHS[i].l + ': ' + moneyK(v) + (C.isActual(i) ? ' actual' : ' estimate')) + '"></i>';
  }).join('');
  var labs = C.MONTHS.map(function (m, i) {
    return '<span>' + esc(opt.terse ? m.l.slice(0, 1) : m.l.split(' ')[0]) + '</span>';
  }).join('');
  return '<div class="mbar">' + bars + '</div><div class="mlab">' + labs + '</div>' +
    '<div class="slgd" style="margin-top:8px"><span><i style="background:#4a6b86"></i>Actual, ' +
    C.ACT_N + ' closed months</span><span><i style="background:var(--accent)"></i>Estimate</span></div>';
}

/* ---- goal progress -------------------------------------------------- */
function goalBar(got, goal) {
  if (!goal) return '';
  var p = got / goal;
  var cls = p >= 1 ? 'over' : p >= 0.9 ? '' : 'under';
  return '<div class="pbar"><i class="' + cls + '" style="width:' +
    Math.min(100, Math.round(p * 100)) + '%"></i></div>';
}

/* ---- tiles ---------------------------------------------------------- */
function tile(k, v, d, cls) {
  return '<div class="card tile">' +
    '<div class="k">' + esc(k) + '</div>' +
    '<div class="v' + (cls ? ' ' + cls : '') + '">' + v + '</div>' +
    (d ? '<div class="d">' + d + '</div>' : '') + '</div>';
}

/* ---- tables --------------------------------------------------------- */
/* A row that navigates must contain a real link, not only a click
   handler. A clickable <tr> cannot be reached by keyboard, cannot be
   opened in a new tab, and tells a screen reader nothing -- and it is
   the easiest thing in the world to ship, because it looks identical.
   So the first cell of a navigating row is wrapped in an anchor to the
   same place, and data-go stays only so that clicking anywhere in the
   row does what a mouse user expects. */
function table(cols, rows, opt) {
  opt = opt || {};
  if (!rows.length) {
    return '<div class="card"><div class="empty">' + esc(opt.empty || 'Nothing here.') + '</div></div>';
  }
  var head = cols.map(function (c) {
    return '<th' + (c.n ? ' class="n"' : '') + (c.w ? ' style="width:' + c.w + '"' : '') + '>' +
      esc(c.h) + '</th>';
  }).join('');
  var body = rows.map(function (r) {
    var attrs = r.go ? ' class="clk" data-go="' + esc(r.go) + '"' : '';
    return '<tr' + attrs + '>' + r.cells.map(function (cell, i) {
      var c = cols[i] || {};
      var inner = cell;
      if (i === 0 && r.go && String(cell).indexOf('<a ') < 0) {
        inner = '<a class="rowlink" href="#/' + esc(r.go) + '">' + cell + '</a>';
      }
      return '<td class="' + (c.n ? 'n' : '') + (c.nm ? ' nm' : '') + '">' + inner + '</td>';
    }).join('') + '</tr>';
  }).join('');
  return '<div class="card pad0"><div class="scrollx"><table class="t"><thead><tr>' +
    head + '</tr></thead><tbody>' + body + '</tbody></table></div></div>';
}

function sectionHead(title, n, right) {
  return '<div class="sect-h"><h2>' + esc(title) + '</h2>' +
    (n ? '<span class="n">' + esc(n) + '</span>' : '') +
    (right ? '<span class="rt">' + right + '</span>' : '') + '</div>';
}

/* ---- the activity feed ---------------------------------------------- */
function feed(list, opt) {
  opt = opt || {};
  if (!list.length) return '<div class="card"><div class="empty">' +
    esc(opt.empty || 'No activity recorded.') + '</div></div>';
  var items = list.slice(0, opt.limit || 40).map(function (a) {
    var kind = C.ACT_KINDS[a.k] || {l:'Note', ic:'·'};
    var who = a.who.map(function (i) {
      var s = C.staff(i);
      return s ? '<a href="#/person/' + i + '">' + esc(s.nm) + '</a>' : '';
    }).filter(Boolean).join(', ');
    var wth = a.with.map(function (i) {
      var c = C.contact(i);
      return c ? '<a href="#/contact/' + i + '">' + esc(c.nm) + '</a>' : '';
    }).filter(Boolean).join(', ');
    var acc = C.account(a.acc);
    var meta = ['<b>' + esc(day(a.d)) + '</b>', esc(kind.l)];
    if (!opt.hideAcc && acc) meta.push('<a href="#/account/' + a.acc + '">' + esc(acc.nm) + '</a>');
    if (a.p && !opt.hidePursuit) {
      var p = C.pursuit(a.p);
      if (p) meta.push('<a href="#/pursuit/' + a.p + '">' + esc(p.id) + '</a>');
    }
    if (who) meta.push(who);
    if (wth) meta.push('with ' + wth);
    meta.push(srcChip(a.s));
    return '<li><div class="ic">' + esc(kind.ic) + '</div><div class="bd">' +
      '<div class="w">' + esc(a.w) + '</div>' +
      '<div class="m">' + meta.join('<span style="color:var(--line2)">&middot;</span>') + '</div>' +
      '</div></li>';
  }).join('');
  return '<div class="card"><ul class="feed">' + items + '</ul></div>';
}

/* ---- the relationship map ------------------------------------------- *
 * Laid out, not simulated: accounts on a ring, their contacts on a wider
 * ring beside the account they work for, our people outside that. A force
 * simulation would be prettier and would move every node every time a
 * filter changed, which makes a map impossible to learn. */
function nodeShape(n, x, y, r) {
  var tag = n.kind === 'contact' ? C.tagOf(n.tag) : null;
  var fill = n.kind === 'account' ? '#2c333d' : n.kind === 'staff' ? '#1d4a48' :
             (n.tag === 'none' ? 'none' : tag.col);
  var stroke = n.kind === 'account' ? '#4a5563' : n.kind === 'staff' ? 'var(--accent)' :
               (n.tag === 'none' ? C.TAG_NONE.col : tag.col);
  var sh = n.kind === 'contact' ? tag.shape : (n.kind === 'account' ? 'square' : 'circle');
  var o = {fill:fill, stroke:stroke, 'stroke-width':n.tag === 'none' ? 2 : 1.5};
  var at = Object.keys(o).map(function (k) { return k + '="' + o[k] + '"'; }).join(' ');
  if (sh === 'square') return '<rect x="' + (x - r) + '" y="' + (y - r) + '" width="' + (r * 2) +
    '" height="' + (r * 2) + '" rx="3" ' + at + '/>';
  if (sh === 'diamond') return '<rect x="' + (x - r * 0.8) + '" y="' + (y - r * 0.8) + '" width="' +
    (r * 1.6) + '" height="' + (r * 1.6) + '" rx="1" transform="rotate(45 ' + x + ' ' + y + ')" ' + at + '/>';
  if (sh === 'triangle') return '<path d="M' + x + ' ' + (y - r * 1.15) + 'L' + (x + r) + ' ' +
    (y + r * 0.8) + 'L' + (x - r) + ' ' + (y + r * 0.8) + 'Z" ' + at + '/>';
  if (sh === 'hex') {
    var pts = [];
    for (var i = 0; i < 6; i++) {
      var a = Math.PI / 6 + i * Math.PI / 3;
      pts.push((x + r * 1.08 * Math.cos(a)).toFixed(1) + ',' + (y + r * 1.08 * Math.sin(a)).toFixed(1));
    }
    return '<polygon points="' + pts.join(' ') + '" ' + at + '/>';
  }
  return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" ' + at + '/>';
}

/* Two layouts, because one does not work at both sizes.

   DETAIL, centred on an account: that account in the middle, its people
   on a ring around it, the organisations connected to it on a ring
   outside that, their people outside that, and ours on the rim. Every
   ring spreads evenly over the full circle, so two nodes in a ring can
   never land on each other, and the rings are far enough apart that two
   rings cannot either.

   OVERVIEW, the whole web: the same rings, but contacts are drawn small
   and unlabelled in a short arc beside the organisation they work for.
   Labelling three dozen people on one canvas produces a picture nobody
   can read -- which the first version of this did. The tag filter still
   works on them, because watching the dots thin out is the point of it.

   Neither layout is a force simulation. A simulation is prettier and
   moves every node whenever a filter changes, which makes a map
   impossible to learn. */
function ringPos(cx, cy, r, i, n, offset) {
  var a = -Math.PI / 2 + (offset || 0) + (n ? i / n * Math.PI * 2 : 0);
  return {x:cx + r * Math.cos(a), y:cy + r * Math.sin(a), a:a};
}
function labelFor(n, p, r, cx) {
  var lab = n.nm.length > 26 ? n.nm.slice(0, 24) + '…' : n.nm;
  var c = Math.cos(p.a), anchor, x, y;
  if (c < -0.34)      { anchor = 'end';    x = p.x - r - 7; y = p.y + 4; }
  else if (c > 0.34)  { anchor = 'start';  x = p.x + r + 7; y = p.y + 4; }
  else                { anchor = 'middle'; x = p.x; y = p.y + (p.y < cx ? -r - 8 : r + 15); }
  return '<text x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" text-anchor="' + anchor + '">' +
    esc(lab) + '</text>';
}

function relMap(g, opt) {
  opt = opt || {};
  var focus = opt.focus || null;
  var W = 1200, H = opt.height || 820, cx = W / 2, cy = H / 2;
  var accs = g.nodes.filter(function (n) { return n.kind === 'account'; });
  var cons = g.nodes.filter(function (n) { return n.kind === 'contact'; });
  var stf  = g.nodes.filter(function (n) { return n.kind === 'staff'; });
  if (!accs.length) {
    return '<div class="empty" style="padding:48px;text-align:center">' +
      'Nothing matches that filter.</div>';
  }
  /* a stable order, so the map does not rearrange when a filter changes */
  var byRef = function (a, b) { return a.ref < b.ref ? -1 : 1; };
  accs.sort(byRef); cons.sort(byRef); stf.sort(byRef);

  var pos = {}, small = {}, R;
  var conOf = {};
  cons.forEach(function (n) {
    var c = C.contact(n.ref);
    (conOf[c.acc] = conOf[c.acc] || []).push(n);
  });

  if (focus) {
    /* ONE ring, not four. Four rings spread evenly look right on a busy
       account and fall apart on a quiet one: a ring holding two nodes
       puts them at opposite poles and the picture becomes a cross with
       an acre of empty canvas in it. A single ring, ordered so that an
       organisation is followed by its own people, holds its shape at
       five nodes and at forty.

       Order round the circle: the focus account's own people first, then
       each connected organisation followed immediately by its people,
       then ours. That ordering is what makes the ring readable -- the
       neighbours are grouped, so an edge rarely has to cross the middle. */
    var order = [];
    (conOf[focus] || []).forEach(function (n) { order.push(n); });
    accs.filter(function (n) { return n.ref !== focus; }).forEach(function (n) {
      order.push(n);
      (conOf[n.ref] || []).forEach(function (c) { order.push(c); });
    });
    stf.forEach(function (n) { order.push(n); });
    var r = Math.max(175, Math.min(360, 140 + order.length * 15));
    pos['a:' + focus] = {x:cx, y:cy, a:-Math.PI / 2};
    order.forEach(function (n, i) { pos[n.id] = ringPos(cx, cy, r, i, order.length); });
  } else {
    R = {a:248, s:398};
    accs.forEach(function (n, i) { pos[n.id] = ringPos(cx, cy, R.a, i, accs.length); });
    /* contacts hug their own organisation, unlabelled */
    accs.forEach(function (n) {
      var list = conOf[n.ref] || [], home = pos[n.id];
      list.forEach(function (c, j) {
        var spread = (list.length - 1) / 2;
        var a = home.a + (j - spread) * 0.085;
        var rr = R.a + 42 + (j % 2) * 22;
        pos[c.id] = {x:cx + rr * Math.cos(a), y:cy + rr * Math.sin(a), a:a};
        small[c.id] = 1;
      });
    });
    stf.forEach(function (n, i) { pos[n.id] = ringPos(cx, cy, R.s, i, stf.length); });
  }

  var EK = {owns:{c:'var(--accent)', d:''}, employs:{c:'#39414c', d:''},
            party:{c:'#55626f', d:'6 5'}};
  var lines = g.edges.map(function (e) {
    var A = pos[e.a], B = pos[e.b];
    if (!A || !B) return '';
    var k = EK[e.kind] || EK.employs;
    var w = e.kind === 'owns' ? Math.max(1, (e.str || 1) * 0.55) : 1.1;
    return '<line x1="' + A.x.toFixed(1) + '" y1="' + A.y.toFixed(1) + '" x2="' + B.x.toFixed(1) +
      '" y2="' + B.y.toFixed(1) + '" stroke="' + k.c + '" stroke-width="' + w.toFixed(1) +
      '" stroke-dasharray="' + k.d + '" opacity="' + (e.kind === 'owns' ? 0.7 : 0.4) +
      '"><title>' + esc(e.l || e.kind) + '</title></line>';
  }).join('');

  var marks = g.nodes.map(function (n) {
    var p = pos[n.id];
    if (!p) return '';
    var isSmall = small[n.id];
    var isFocus = focus && n.id === 'a:' + focus;
    var r = isSmall ? 5 : isFocus ? 13 : n.kind === 'account' ? 9 : n.kind === 'staff' ? 6 : 7.5;
    var href = n.kind === 'account' ? '#/account/' + n.ref :
               n.kind === 'contact' ? '#/contact/' + n.ref : '#/person/' + n.ref;
    var sub = n.kind === 'contact' ? (n.nm + ' \u00b7 ' + n.sub + ' \u00b7 ' + C.tagOf(n.tag).l)
                                   : (n.nm + ' \u00b7 ' + n.sub);
    var lab = isSmall ? '' :
      (isFocus ? '<text x="' + cx + '" y="' + (cy + r + 20) + '" text-anchor="middle">' +
        esc(n.nm) + '</text>' : labelFor(n, p, r, cy));
    return '<a class="gnode ' + n.kind.slice(0, 3) + (isFocus ? ' foc' : '') +
      '" href="' + href + '" data-node="' + esc(n.id) + '">' +
      nodeShape(n, p.x, p.y, r) + lab + '<title>' + esc(sub) + '</title></a>';
  }).join('');

  /* Crop to what was actually drawn. The rings are sized for a busy map;
     on a quiet one they leave a band of empty canvas top and bottom,
     which at this aspect ratio squeezes the picture into a strip. The
     box is padded for the labels, which stick out further than the
     nodes do -- sideways most of all. */
  var xs = [], ys = [];
  Object.keys(pos).forEach(function (k) { xs.push(pos[k].x); ys.push(pos[k].y); });
  var padX = focus ? 150 : 130, padY = 34;
  var x0 = Math.min.apply(null, xs) - padX, x1 = Math.max.apply(null, xs) + padX;
  var y0 = Math.min.apply(null, ys) - padY, y1 = Math.max.apply(null, ys) + padY;
  var vb = x0.toFixed(0) + ' ' + y0.toFixed(0) + ' ' + (x1 - x0).toFixed(0) + ' ' +
           (y1 - y0).toFixed(0);
  return '<svg viewBox="' + vb + '" role="img" aria-label="Relationship map, ' +
    g.nodes.length + ' nodes' + (focus ? ', centred on ' + esc((C.account(focus) || {}).nm || '') : '') +
    '">' + '<g>' + lines + '</g><g>' + marks + '</g></svg>';
}

/* The legend for the map. Shapes as well as colours, so a reader who
   cannot separate two of the hues still has the shape and the label. */
function tagLegend(active, opt) {
  opt = opt || {};
  var all = C.TAGS.concat([C.TAG_NONE]);
  return all.map(function (t) {
    var on = !active || active.indexOf(t.k) > -1;
    return '<button class="chip' + (on ? ' on' : '') + '" data-tag="' + t.k +
      '" aria-pressed="' + on + '" title="' + esc(t.note) + '" style="' +
      (on ? 'color:' + t.col : '') + '"><i class="' + t.shape + '" style="background:' +
      (t.k === 'none' ? 'none' : t.col) + '"></i>' + esc(t.l) + '</button>';
  }).join('');
}

root.UI = {
  esc:esc, money:money, moneyK:moneyK, num:num, pct:pct, day:day, ago:ago,
  initials:initials, plural:plural, vb:vb,
  statusPill:statusPill, tagPill:tagPill, srcChip:srcChip, meter:meter,
  attainChart:attainChart, bandLegend:bandLegend, BAND:BAND,
  statusBar:statusBar, monthBars:monthBars, goalBar:goalBar, tile:tile, table:table,
  sectionHead:sectionHead, feed:feed, relMap:relMap, tagLegend:tagLegend
};
})(typeof window !== 'undefined' ? window : globalThis);
