/* Interactive figures inside lessons. No libraries: everything is drawn here as inline SVG / HTML.

   ```diagram                      a block diagram, laid out automatically
   title: One web request          optional caption
   flow: right                     right (default) or down
   Browser [user]: The page in your tab.          a box, its kind and what it does (shown on click)
   Browser -> CDN: static files                   an arrow with a label
   CDN -> App server: API call | The CDN forwards what it cannot answer from its cache.   label | details
   App server --> Queue: later                    dashed arrow (asynchronous)
   App server <-> Cache                           arrow both ways
   ```
   Kinds: [user] [db] [queue] [ext] (outside your system) [hot] (the part the lesson is about).
   Clicking a box explains it; "Walk through" steps along the arrows in the order they are written.

   ```cards                        flip cards to check yourself
   Q: What does an index cost?
   A: Slower writes and extra storage.
   ```

   ```steps                        a guided walkthrough, one step at a time (app.js renders the Markdown inside)
   ### First step
   ...
   ### Second step
   ```
*/
(function () {
  'use strict';
  var uid = 0;
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  var measureCtx = null;
  function textW(s, size, weight) {
    if (!measureCtx) { try { measureCtx = document.createElement('canvas').getContext('2d'); } catch (e) { measureCtx = null; } }
    if (!measureCtx) return s.length * size * 0.56;
    measureCtx.font = (weight || 600) + ' ' + size + 'px "Segoe UI", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif';
    return measureCtx.measureText(s).width;
  }

  /* ---------- diagram: parse ---------- */
  var ARROW = /^(.+?)\s*(<->|-->|->)\s*(.+?)(?:\s*:\s*(.*))?$/;
  function parseDiagram(src) {
    var d = { title: '', flow: 'right', nodes: [], byName: {}, edges: [] };
    function node(name) {
      name = name.trim();
      var m = /^(.*?)\s*\[(\w+)\]$/.exec(name), kind = '';
      if (m) { name = m[1].trim(); kind = m[2].toLowerCase(); }
      var n = d.byName[name];
      if (!n) { n = { name: name, kind: '', detail: '', i: d.nodes.length }; d.byName[name] = n; d.nodes.push(n); }
      if (kind) n.kind = kind;
      return n;
    }
    src.split('\n').forEach(function (raw) {
      var line = raw.trim(), m;
      if (!line || line.charAt(0) === '#') return;
      if ((m = /^title\s*:\s*(.*)$/i.exec(line))) { d.title = m[1]; return; }
      if ((m = /^flow\s*:\s*(right|down)\s*$/i.exec(line))) { d.flow = m[1].toLowerCase(); d.flowSet = true; return; }
      if ((m = ARROW.exec(line))) {
        var lab = (m[4] || '').split('|');
        d.edges.push({ from: node(m[1]), to: node(m[3]), both: m[2] === '<->', dashed: m[2] === '-->',
          label: (lab[0] || '').trim(), detail: lab.slice(1).join('|').trim(), i: d.edges.length });
        return;
      }
      var c = line.indexOf(':');
      var n = node(c < 0 ? line : line.slice(0, c));
      if (c >= 0) n.detail = line.slice(c + 1).trim();
    });
    return d;
  }

  /* ---------- diagram: layout (layered, like a flow chart) ---------- */
  function layout(d) {
    var N = d.nodes, horiz = d.flow === 'right';
    var out = N.map(function () { return []; }), back = {};
    // drop the arrows that close a cycle, so the rest can be put in layers
    var state = N.map(function () { return 0; });
    function dfs(v) {
      state[v] = 1;
      d.edges.forEach(function (e) {
        if (e.from.i !== v || e.from === e.to) return;
        var w = e.to.i;
        if (state[w] === 1) back[e.i] = true;
        else if (state[w] === 0) dfs(w);
      });
      state[v] = 2;
    }
    N.forEach(function (n) { if (!state[n.i]) dfs(n.i); });
    d.edges.forEach(function (e) { if (!back[e.i] && e.from !== e.to) out[e.from.i].push(e.to.i); });
    var layer = N.map(function () { return 0; }), changed = true, guard = 0;
    while (changed && guard++ < N.length + 2) {
      changed = false;
      N.forEach(function (n) { out[n.i].forEach(function (w) { if (layer[w] < layer[n.i] + 1) { layer[w] = layer[n.i] + 1; changed = true; } }); });
    }
    var nL = Math.max.apply(null, layer.concat([0])) + 1, layers = [];
    for (var k = 0; k < nL; k++) layers.push([]);
    N.forEach(function (n) { n.layer = layer[n.i]; n.back = false; layers[n.layer].push(n); });
    d.edges.forEach(function (e) { e.back = !!back[e.i]; });
    // order inside each layer: start from depth-first order (keeps trees in their natural left-to-right order),
    // then try sweeps that move each box towards the average position of its neighbours; keep the best result
    var seen = {}, rank = {}, r = 0;
    function visit(n) { if (seen[n.i]) return; seen[n.i] = 1; rank[n.i] = r++; d.edges.forEach(function (e) { if (e.from === n && !e.back) visit(e.to); }); }
    N.forEach(function (n) { if (!d.edges.some(function (e) { return e.to === n && !e.back && e.from !== n; })) visit(n); });
    N.forEach(visit);
    layers.forEach(function (l) { l.sort(function (a, b) { return rank[a.i] - rank[b.i]; }); });
    function pos(list) { var p = {}; list.forEach(function (n, j) { p[n.i] = j; }); return p; }
    function crossings() {
      var c = 0;
      for (var L = 0; L < nL - 1; L++) {
        var pa = pos(layers[L]), pb = pos(layers[L + 1]), es = [];
        d.edges.forEach(function (e) {
          if (e.from.i in pa && e.to.i in pb) es.push([pa[e.from.i], pb[e.to.i]]);
          else if (e.to.i in pa && e.from.i in pb) es.push([pa[e.to.i], pb[e.from.i]]);
        });
        for (var x = 0; x < es.length; x++) for (var y = x + 1; y < es.length; y++)
          if ((es[x][0] - es[y][0]) * (es[x][1] - es[y][1]) < 0) c++;
      }
      return c;
    }
    var best = layers.map(function (l) { return l.slice(); }), bestC = crossings();
    for (var sweep = 0; sweep < 6 && bestC > 0; sweep++) {
      for (var L = 1; L < nL; L++) {
        var fromSide = sweep % 2 === 0, ref = layers[fromSide ? L - 1 : nL - L], cur = layers[fromSide ? L : nL - L - 1], rp = pos(ref);
        cur.forEach(function (n, j) {
          var s = 0, c = 0;
          d.edges.forEach(function (e) {
            if (e.from === n && e.to.i in rp) { s += rp[e.to.i]; c++; }
            if (e.to === n && e.from.i in rp) { s += rp[e.from.i]; c++; }
          });
          n.bary = c ? s / c : j;
        });
        cur.sort(function (a, b) { return a.bary - b.bary || rank[a.i] - rank[b.i]; });
      }
      var c = crossings();
      if (c < bestC) { bestC = c; best = layers.map(function (l) { return l.slice(); }); }
    }
    layers = best;
    // sizes
    N.forEach(function (n) {
      n.w = Math.max(horiz ? 92 : 104, Math.ceil(textW(n.name, 13.5, 600)) + (n.kind === 'db' ? 30 : n.kind === 'queue' ? 40 : 30));
      n.h = n.kind === 'db' ? 52 : 42;
    });
    var GAP_CROSS = horiz ? 22 : 28;
    var gapMain = [];
    for (k = 0; k < nL - 1; k++) {
      var g = horiz ? 64 : 56;
      d.edges.forEach(function (e) {
        if (!e.back && e.label && e.from.layer === k && e.to.layer === k + 1)
          g = Math.max(g, (horiz ? textW(e.label, 11.5, 500) + 34 : 46));
      });
      gapMain.push(Math.min(g, 220));
    }
    var mainSize = layers.map(function (l) { return Math.max.apply(null, l.map(function (n) { return horiz ? n.w : n.h; }).concat([0])); });
    var crossSize = layers.map(function (l) { return l.reduce(function (s, n) { return s + (horiz ? n.h : n.w); }, 0) + GAP_CROSS * Math.max(0, l.length - 1); });
    var maxCross = Math.max.apply(null, crossSize.concat([0]));
    var PAD = 16, at = PAD, hasBack = d.edges.some(function (e) { return e.back || e.from.layer === e.to.layer; });
    var extra = hasBack ? 34 : 0;
    layers.forEach(function (l, k) {
      var c = PAD + (maxCross - crossSize[k]) / 2;
      l.forEach(function (n) {
        if (horiz) { n.x = at + (mainSize[k] - n.w) / 2; n.y = c; c += n.h + GAP_CROSS; }
        else { n.y = at + (mainSize[k] - n.h) / 2; n.x = c; c += n.w + GAP_CROSS; }
      });
      at += mainSize[k] + (gapMain[k] || 0);
    });
    var W = horiz ? at - (gapMain[nL - 1] || 0) + PAD : maxCross + 2 * PAD;
    var H = horiz ? maxCross + 2 * PAD : at + PAD;
    if (horiz) H += extra; else W += extra;
    // arrows that skip a layer go round the boxes in between: above them (or to their right when the flow goes down)
    var shift = 0;
    d.edges.forEach(function (e) {
      e.lane = null;
      if (e.back || e.from === e.to || e.to.layer - e.from.layer < 2) return;
      var lo = Infinity, hi = -Infinity;   // the band the boxes in between occupy, across the flow
      for (var q = e.from.layer + 1; q < e.to.layer; q++) layers[q].forEach(function (n) {
        lo = Math.min(lo, horiz ? n.y : n.x); hi = Math.max(hi, horiz ? n.y + n.h : n.x + n.w);
      });
      var mid = horiz ? (e.from.y + e.from.h / 2 + e.to.y + e.to.h / 2) / 2 : (e.from.x + e.from.w / 2 + e.to.x + e.to.w / 2) / 2;
      var lane = (mid - lo < hi - mid) ? lo - 18 : hi + 18;   // go round the nearer side
      e.lane = lane;
      shift = Math.max(shift, 16 - lane);
      if (horiz) H = Math.max(H, lane + 24); else W = Math.max(W, lane + 24);
    });
    if (shift > 0) {
      N.forEach(function (n) { if (horiz) n.y += shift; else n.x += shift; });
      d.edges.forEach(function (e) { if (e.lane !== null) e.lane += shift; });
      if (horiz) H += shift; else W += shift;
    }
    d.edges.forEach(function (e) { if (e.lane !== null) e.lane = Math.round(e.lane); });
    return { W: Math.ceil(W), H: Math.ceil(H), horiz: horiz };
  }

  function edgePath(e, horiz, H, W) {
    var a = e.from, b = e.to, sx, sy, tx, ty, c1x, c1y, c2x, c2y;
    if (a === b) {   // to itself: a small loop
      var x = a.x + a.w - 14, y = a.y;
      return { d: 'M' + x + ',' + y + ' c 26,-34 46,0 14,' + (a.h / 2 - 4), lx: x + 22, ly: y - 20 };
    }
    if (e.lane !== null && e.lane !== undefined) {   // over the boxes in between
      var r = 18;
      if (horiz) {
        sx = a.x + a.w; sy = a.y + a.h / 2; tx = b.x; ty = b.y + b.h / 2;
        var x1 = sx + 30, x2 = tx - 30, L = e.lane;
        return { d: 'M' + sx + ',' + sy + ' C' + (sx + r) + ',' + sy + ' ' + x1 + ',' + L + ' ' + (x1 + r) + ',' + L + ' L' + (x2 - r) + ',' + L + ' C' + x2 + ',' + L + ' ' + (tx - r) + ',' + ty + ' ' + tx + ',' + ty, lx: (x1 + x2) / 2, ly: L };
      }
      sx = a.x + a.w / 2; sy = a.y + a.h; tx = b.x + b.w / 2; ty = b.y;
      var y1 = sy + 26, y2 = ty - 26, Lx = e.lane;
      return { d: 'M' + sx + ',' + sy + ' C' + sx + ',' + (sy + r) + ' ' + Lx + ',' + y1 + ' ' + Lx + ',' + (y1 + r) + ' L' + Lx + ',' + (y2 - r) + ' C' + Lx + ',' + y2 + ' ' + tx + ',' + (ty - r) + ' ' + tx + ',' + ty, lx: Lx, ly: (y1 + y2) / 2 };
    }
    if (!e.back && b.layer > a.layer) {
      var off = e.bend || 0;   // several arrows between the same two boxes bow apart
      if (horiz) { sx = a.x + a.w; sy = a.y + a.h / 2; tx = b.x; ty = b.y + b.h / 2; var dx = (tx - sx) / 2; c1x = sx + dx; c1y = sy + off; c2x = tx - dx; c2y = ty + off; }
      else { sx = a.x + a.w / 2; sy = a.y + a.h; tx = b.x + b.w / 2; ty = b.y; var dy = (ty - sy) / 2; c1x = sx + off; c1y = sy + dy; c2x = tx + off; c2y = ty - dy; }
    } else {   // backwards or inside one layer: go round underneath (or to the right when the flow goes down)
      if (horiz) { sx = a.x + a.w / 2; sy = a.y + a.h; tx = b.x + b.w / 2; ty = b.y + b.h; var low = H - 10; c1x = sx; c1y = low; c2x = tx; c2y = low; }
      else { sx = a.x + a.w; sy = a.y + a.h / 2; tx = b.x + b.w; ty = b.y + b.h / 2; var right = W - 10; c1x = right; c1y = sy; c2x = right; c2y = ty; }
    }
    var t = 0.5, mt = 0.5;
    var lx = mt * mt * mt * sx + 3 * mt * mt * t * c1x + 3 * mt * t * t * c2x + t * t * t * tx;
    var ly = mt * mt * mt * sy + 3 * mt * mt * t * c1y + 3 * mt * t * t * c2y + t * t * t * ty;
    return { d: 'M' + sx + ',' + sy + ' C' + c1x + ',' + c1y + ' ' + c2x + ',' + c2y + ' ' + tx + ',' + ty, lx: lx, ly: ly };
  }

  function shape(n) {
    var x = n.x, y = n.y, w = n.w, h = n.h;
    if (n.kind === 'db') {
      var ry = 7;
      return '<path class="fig-shape" d="M' + x + ',' + (y + ry) + ' a' + w / 2 + ',' + ry + ' 0 0,1 ' + w + ',0 v' + (h - 2 * ry) + ' a' + w / 2 + ',' + ry + ' 0 0,1 ' + (-w) + ',0 z"/>' +
        '<path class="fig-rim" d="M' + x + ',' + (y + ry) + ' a' + w / 2 + ',' + ry + ' 0 0,0 ' + w + ',0"/>';
    }
    var r = n.kind === 'user' ? h / 2 : 10;
    var s = '<rect class="fig-shape" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + r + '"/>';
    if (n.kind === 'queue') for (var k = 1; k <= 3; k++) s += '<line class="fig-rim" x1="' + (x + w - 8 * k) + '" y1="' + (y + 9) + '" x2="' + (x + w - 8 * k) + '" y2="' + (y + h - 9) + '"/>';
    return s;
  }

  function mountDiagram(box) {
    var d = parseDiagram(box.getAttribute('data-src') || '');
    if (!d.nodes.length) { box.textContent = 'Empty diagram.'; return; }
    var avail = Math.max(280, (box.clientWidth || 700) - 34), L = layout(d), id = 'fg' + (uid++);
    if ((!d.flowSet && L.W > avail * 1.08) || (d.flow === 'right' && L.W > avail * 1.3)) {   // too wide for the column: try top-to-bottom and keep whichever needs less shrinking
      d.flow = 'down';
      var Ld = layout(d);
      if (Ld.W <= avail * 1.08 || Ld.W < L.W * 0.8) L = Ld; else { d.flow = 'right'; L = layout(d); }
    }
    var svg = '<svg class="fig-svg" viewBox="0 0 ' + L.W + ' ' + L.H + '" width="' + L.W + '" height="' + L.H + '" role="group" aria-label="' + esc(d.title || 'Diagram') + '">' +
      '<defs><marker id="' + id + 'a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="fig-head" d="M0,0 L10,5 L0,10 z"/></marker>' +
      '<marker id="' + id + 'b" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="fig-head on" d="M0,0 L10,5 L0,10 z"/></marker></defs>';
    var labels = '', placed = d.nodes.map(function (n) { return { x: n.x - 3, y: n.y - 3, w: n.w + 6, h: n.h + 6 }; });
    function hit(r) { for (var q = 0; q < placed.length; q++) { var o = placed[q]; if (r.x < o.x + o.w && o.x < r.x + r.w && r.y < o.y + o.h && o.y < r.y + r.h) return o; } return null; }
    var groups = {};
    d.edges.forEach(function (e) { if (e.from !== e.to && !e.back && (e.lane === null || e.lane === undefined)) { var k = e.from.name + '\u0000' + e.to.name; (groups[k] = groups[k] || []).push(e); } });
    Object.keys(groups).forEach(function (k) { var g = groups[k]; g.forEach(function (e, i) { e.bend = (i - (g.length - 1) / 2) * 44; }); });
    d.edges.forEach(function (e) {
      var p = edgePath(e, L.horiz, L.H, L.W);
      e.p = p;
      if (e.label) {   // move a label sideways until it no longer covers a box or another label
        var lw = textW(e.label, 11.5, 500) + 12, r = { x: p.lx - lw / 2, y: p.ly - 10, w: lw, h: 20 }, o, tries = 0;
        while ((o = hit(r)) && tries++ < 12) {
          if (L.horiz) r.y = (r.y + r.h / 2 < o.y + o.h / 2) ? o.y - r.h - 2 : o.y + o.h + 2;
          else r.x = (r.x + r.w / 2 < o.x + o.w / 2) ? o.x - r.w - 2 : o.x + o.w + 2;
        }
        var cx = Math.max(2, Math.min(r.x, L.W - r.w - 2)), cy = Math.max(2, Math.min(r.y, L.H - r.h - 2));
        if (cx !== r.x || cy !== r.y) {   // pushed back inside the drawing: slide along the other axis until it is clear again
          r.x = cx; r.y = cy; tries = 0;
          while ((o = hit(r)) && tries++ < 12) {
            if (L.horiz) r.x = (r.x + r.w / 2 < o.x + o.w / 2) ? o.x - r.w - 2 : o.x + o.w + 2;
            else r.y = (r.y + r.h / 2 < o.y + o.h / 2) ? o.y - r.h - 2 : o.y + o.h + 2;
          }
        }
        placed.push(r); p.lx = r.x + r.w / 2; p.ly = r.y + 10;
      }
      svg += '<path class="fig-edge' + (e.dashed ? ' dashed' : '') + '" data-e="' + e.i + '" d="' + p.d + '" marker-end="url(#' + id + 'a)"' + (e.both ? ' marker-start="url(#' + id + 'a)"' : '') + '/>';
      if (e.label) {
        var tw = textW(e.label, 11.5, 500) + 12;
        labels += '<g class="fig-elabel" data-e="' + e.i + '"><rect x="' + (p.lx - tw / 2) + '" y="' + (p.ly - 10) + '" width="' + tw + '" height="20" rx="10"/><text x="' + p.lx + '" y="' + (p.ly + 4) + '">' + esc(e.label) + '</text></g>';
      }
    });
    svg += labels;
    d.nodes.forEach(function (n) {
      svg += '<g class="fig-node' + (n.kind ? ' k-' + esc(n.kind) : '') + '" data-n="' + n.i + '" tabindex="0" role="button" aria-label="' + esc(n.name + (n.detail ? ': ' + n.detail : '')) + '">' +
        shape(n) + '<text x="' + (n.x + n.w / 2 - (n.kind === 'queue' ? 10 : 0)) + '" y="' + (n.y + n.h / 2 + (n.kind === 'db' ? 7 : 5)) + '">' + esc(n.name) + '</text></g>';
    });
    svg += '</svg>';
    var walk = d.edges.length > 1;
    box.innerHTML = (d.title ? '<div class="fig-cap"><span class="fig-tag">Diagram</span>' + esc(d.title) + '</div>' : '') +
      '<div class="fig-scroll">' + svg + '</div>' +
      '<div class="fig-bar">' + (walk ? '<button type="button" class="btn sm" data-f="prev" disabled aria-label="Previous step">&#8592;</button><button type="button" class="btn sm primary" data-f="next">Walk through</button>' : '') +
      '<span class="fig-count"></span><span class="grow"></span><button type="button" class="btn sm ghost" data-f="reset" hidden>Reset</button></div>' +
      '<div class="fig-panel" aria-live="polite"><p class="muted">' + (walk ? 'Tap a box to see what it does, or walk through the flow one arrow at a time.' : 'Tap a box to see what it does.') + '</p></div>';
    var root = box.querySelector('svg');
    if (L.W > avail) root.style.width = Math.max(avail, Math.round(L.W * 0.8)) + 'px';   // shrink a little, then scroll sideways
    root.style.maxWidth = 'none';
    if (L.W <= avail) root.style.width = L.W + 'px';
    var panel = box.querySelector('.fig-panel'), count = box.querySelector('.fig-count');
    var reset = box.querySelector('[data-f=reset]'), prev = box.querySelector('[data-f=prev]'), next = box.querySelector('[data-f=next]');
    var step = -1;
    function mark(nodes, edges) {
      Array.prototype.forEach.call(root.querySelectorAll('.fig-node'), function (g) { g.classList.toggle('on', nodes.indexOf(+g.getAttribute('data-n')) >= 0); g.classList.toggle('dim', nodes.length > 0 && nodes.indexOf(+g.getAttribute('data-n')) < 0); });
      Array.prototype.forEach.call(root.querySelectorAll('[data-e]'), function (g) {
        var on = edges.indexOf(+g.getAttribute('data-e')) >= 0;
        g.classList.toggle('on', on); g.classList.toggle('dim', (nodes.length > 0 || edges.length > 0) && !on);
        if (g.tagName.toLowerCase() === 'path') {
          var e = d.edges[+g.getAttribute('data-e')];
          g.setAttribute('marker-end', 'url(#' + id + (on ? 'b' : 'a') + ')');
          if (e.both) g.setAttribute('marker-start', 'url(#' + id + (on ? 'b' : 'a') + ')');
        }
      });
      reset.hidden = !(nodes.length || edges.length);
    }
    function list(edges, dir) {
      return edges.map(function (e) { var o = dir === 'out' ? e.to : e.from; return '<b>' + esc(o.name) + '</b>' + (e.label ? ' <span class="muted">(' + esc(e.label) + ')</span>' : ''); }).join(', ');
    }
    function showNode(i) {
      var n = d.nodes[i], outs = d.edges.filter(function (e) { return e.from === n; }), ins = d.edges.filter(function (e) { return e.to === n; });
      step = -1; updateWalk();
      mark([i].concat(outs.map(function (e) { return e.to.i; }), ins.map(function (e) { return e.from.i; })), outs.concat(ins).map(function (e) { return e.i; }));
      panel.innerHTML = '<p class="fig-ptitle">' + esc(n.name) + '</p>' + (n.detail ? '<p>' + esc(n.detail) + '</p>' : '') +
        (outs.length ? '<p class="fig-rel"><span>Sends to</span> ' + list(outs, 'out') + '</p>' : '') +
        (ins.length ? '<p class="fig-rel"><span>Gets from</span> ' + list(ins, 'in') + '</p>' : '');
    }
    function updateWalk() {
      if (!next) return;
      next.textContent = step < 0 ? 'Walk through' : step >= d.edges.length - 1 ? 'Start again' : 'Next';
      prev.disabled = step <= 0;
      count.textContent = step >= 0 ? 'Step ' + (step + 1) + ' of ' + d.edges.length : '';
    }
    function showStep(k) {
      step = k; updateWalk();
      var e = d.edges[k];
      mark([e.from.i, e.to.i], [e.i]);
      panel.innerHTML = '<p class="fig-ptitle">' + esc(e.from.name) + (e.both ? ' &#8596; ' : ' &#8594; ') + esc(e.to.name) + (e.dashed ? ' <span class="badge">async</span>' : '') + '</p>' +
        (e.label ? '<p>' + esc(e.label.charAt(0).toUpperCase() + e.label.slice(1)) + '.</p>' : '') + (e.detail ? '<p>' + esc(e.detail) + '</p>' : '') +
        (!e.label && !e.detail && e.to.detail ? '<p>' + esc(e.to.detail) + '</p>' : '');
    }
    function clear() {
      step = -1; updateWalk(); mark([], []);
      panel.innerHTML = '<p class="muted">Tap a box to see what it does' + (walk ? ', or walk through the flow one arrow at a time.' : '.') + '</p>';
    }
    root.addEventListener('click', function (ev) {
      var g = ev.target.closest('.fig-node');
      if (g) showNode(+g.getAttribute('data-n'));
    });
    root.addEventListener('keydown', function (ev) {
      var g = ev.target.closest && ev.target.closest('.fig-node');
      if (g && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); showNode(+g.getAttribute('data-n')); }
    });
    if (next) {
      next.addEventListener('click', function () { showStep(step >= d.edges.length - 1 ? 0 : step + 1); });
      prev.addEventListener('click', function () { if (step > 0) showStep(step - 1); });
    }
    reset.addEventListener('click', clear);
  }

  /* ---------- flip cards ---------- */
  function mountCards(box) {
    var cards = [], cur = null;
    (box.getAttribute('data-src') || '').split('\n').forEach(function (line) {
      var m = /^\s*(Q|A)\s*:\s*(.*)$/.exec(line);
      if (m && m[1] === 'Q') { cur = { q: m[2], a: '' }; cards.push(cur); }
      else if (m && cur) cur.a = m[2];
      else if (cur && line.trim()) { if (cur.a) cur.a += ' ' + line.trim(); else cur.q += ' ' + line.trim(); }
    });
    var inline = window.FIGURES.inline || esc;
    box.innerHTML = '<div class="fig-cap"><span class="fig-tag">Check yourself</span>Think of the answer first, then tap the card.<span class="grow"></span><span class="cards-count"></span></div>' +
      '<div class="cards-grid">' + cards.map(function (c, k) {
        return '<button type="button" class="flip" aria-pressed="false" data-k="' + k + '"><span class="front"><span class="qn">' + (k + 1) + '</span>' + inline(c.q) + '</span><span class="back">' + inline(c.a) + '</span></button>';
      }).join('') + '</div>';
    var seen = {};
    function upd() { box.querySelector('.cards-count').textContent = Object.keys(seen).length + ' of ' + cards.length + ' revealed'; }
    box.addEventListener('click', function (e) {
      var b = e.target.closest('.flip');
      if (!b) return;
      var on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', String(on));
      if (on) seen[b.getAttribute('data-k')] = 1;
      upd();
    });
    upd();
  }

  /* ---------- steps ---------- */
  function mountSteps(box) {
    var steps = Array.prototype.slice.call(box.querySelectorAll(':scope > .steps-body > .step'));
    if (!steps.length) return;
    var titles = steps.map(function (s) { return s.getAttribute('data-title'); }), k = 0;
    var nav = document.createElement('div');
    nav.className = 'steps-nav';
    nav.innerHTML = '<ol class="steps-dots">' + titles.map(function (t, i) { return '<li><button type="button" data-s="' + i + '"><span class="n">' + (i + 1) + '</span><span class="t">' + esc(t) + '</span></button></li>'; }).join('') + '</ol>';
    var bar = document.createElement('div');
    bar.className = 'steps-bar';
    bar.innerHTML = '<button type="button" class="btn sm" data-s="prev">Back</button><span class="steps-count"></span><span class="grow"></span><button type="button" class="btn sm primary" data-s="next">Next</button>';
    box.insertBefore(nav, box.querySelector('.steps-body'));
    box.appendChild(bar);
    function show(i) {
      k = Math.max(0, Math.min(steps.length - 1, i));
      steps.forEach(function (s, j) { s.hidden = j !== k; });
      Array.prototype.forEach.call(nav.querySelectorAll('button'), function (b, j) { b.classList.toggle('on', j === k); b.classList.toggle('past', j < k); b.setAttribute('aria-current', j === k ? 'step' : 'false'); });
      bar.querySelector('[data-s=prev]').disabled = k === 0;
      bar.querySelector('[data-s=next]').textContent = k === steps.length - 1 ? 'Back to step 1' : 'Next: ' + titles[k + 1];
      bar.querySelector('.steps-count').textContent = 'Step ' + (k + 1) + ' of ' + steps.length;
    }
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-s]');
      if (!b) return;
      var s = b.getAttribute('data-s');
      if (s === 'prev') show(k - 1); else if (s === 'next') show(k === steps.length - 1 ? 0 : k + 1); else show(+s);
    });
    show(0);
  }

  window.FIGURES = {
    parse: parseDiagram,
    mount: function (root) {
      Array.prototype.forEach.call(root.querySelectorAll('.fig-diagram'), function (b) { try { mountDiagram(b); } catch (e) { b.textContent = 'This diagram could not be drawn.'; } });
      Array.prototype.forEach.call(root.querySelectorAll('.fig-cards'), function (b) { try { mountCards(b); } catch (e) { b.textContent = 'These cards could not be shown.'; } });
      Array.prototype.forEach.call(root.querySelectorAll('.fig-steps'), function (b) { try { mountSteps(b); } catch (e) { /* steps stay readable as plain text */ } });
    }
  };
})();
