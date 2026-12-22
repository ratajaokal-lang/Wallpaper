/* game.js — the shop floor: tools, the render loop, scoring and the lookbook. */
(function () {
  'use strict';

  var Hair = window.Hair, Clients = window.Clients, Draw = window.Draw;
  var $ = function (id) { return document.getElementById(id); };

  var stage = $('stage'), canvas = $('canvas'), ctx = canvas.getContext('2d');
  var SAVE_KEY = 'sage-and-shears/v1';
  var BRUSH_R = 152;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var state = {
    day: 1, coins: 0, best: 0,
    tool: 'brush', colour: Clients.COLOURS[1],
    client: null, hair: null, undo: [], shots: [],
    dragging: false, pointer: null, settled: true
  };

  if (location.hash === '#debug') window.__salon = state;

  /* ---------- saving ---------- */
  function load() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      var d = JSON.parse(raw);
      if (d && typeof d.day === 'number') {
        state.day = d.day; state.coins = d.coins || 0; state.best = d.best || 0;
      }
    } catch (e) { /* private window, blocked storage — play on without it */ }
  }
  function save() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ day: state.day, coins: state.coins, best: state.best }));
    } catch (e) { /* nothing to do; the game does not depend on it */ }
  }

  /* ---------- a new client, and hair that does not already match ---------- */
  function startHair(client) {
    var best = null, bestScore = 101;
    for (var i = 0; i < 14; i++) {
      var pal = Clients.COLOURS[Math.floor(Math.random() * Clients.COLOURS.length)];
      var h = Hair.createHair({
        len: (0.2 + Math.random() * 0.72) * Hair.MAX_LEN,
        curl: Math.random() * 0.8,
        crimp: Math.random() < 0.2 ? 0.5 + Math.random() * 0.4 : 0,
        frizz: 0.2 + Math.random() * 0.3,
        shine: 0.18 + Math.random() * 0.22,
        hue: pal.hue, sat: pal.sat, lit: pal.lit
      });
      var pct = Clients.score(Hair.stats(h), client).pct;
      if (pct < bestScore) { bestScore = pct; best = h; }
      if (pct < 42) break;              // far enough from the brief to be work
    }
    return best;
  }

  function nextClient() {
    state.client = Clients.newClient(state.day, Math.random);
    state.hair = startHair(state.client);
    state.undo.length = 0;
    renderTicket();
    updateMeters();
  }

  function renderTicket() {
    var c = state.client;
    $('client-name').textContent = c.name;
    $('client-aside').textContent = '\u201c' + c.aside + '\u201d';
    var ul = $('client-wants');
    ul.textContent = '';
    c.wants.forEach(function (w) {
      var li = document.createElement('li');
      if (w === c.colour.label) {
        var dot = document.createElement('span');
        dot.className = 'swatch-dot';
        dot.style.background = swatchCss(c.colour);
        li.appendChild(dot);
      }
      li.appendChild(document.createTextNode(w));
      ul.appendChild(li);
    });
    $('day').textContent = state.day;
    $('coins').textContent = state.coins;
  }

  function swatchCss(col) {
    return 'hsl(' + col.hue + ' ' + col.sat + '% ' + Math.min(72, col.lit + 8) + '%)';
  }

  /* ---------- tools ---------- */
  var rail = $('rail');
  var toolButtons = Array.prototype.slice.call(rail.querySelectorAll('.tool'));

  function selectTool(name) {
    state.tool = name;
    toolButtons.forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.tool === name));
    });
    $('swatches').hidden = name !== 'colour';
  }
  rail.addEventListener('click', function (e) {
    var btn = e.target.closest('.tool');
    if (btn) selectTool(btn.dataset.tool);
  });

  var swatches = $('swatches');
  Clients.COLOURS.forEach(function (col) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch';
    b.style.background = swatchCss(col);
    b.title = col.label;
    b.setAttribute('aria-label', col.label);
    b.setAttribute('aria-pressed', String(col === state.colour));
    b.addEventListener('click', function () {
      state.colour = col;
      Array.prototype.forEach.call(swatches.children, function (el) {
        el.setAttribute('aria-pressed', String(el === b));
      });
    });
    swatches.appendChild(b);
  });

  /* ---------- dragging ---------- */
  // The scene keeps its 3:4 shape inside whatever box the layout gives it.
  function fit(w, h) {
    var s = Math.min(w / Hair.STAGE_W, h / Hair.STAGE_H);
    return { s: s, ox: (w - Hair.STAGE_W * s) / 2, oy: (h - Hair.STAGE_H * s) / 2 };
  }
  function toStage(e) {
    var r = stage.getBoundingClientRect();
    var f = fit(r.width, r.height);
    return { x: (e.clientX - r.left - f.ox) / f.s, y: (e.clientY - r.top - f.oy) / f.s };
  }
  function pushUndo() {
    state.undo.push(Hair.cloneHair(state.hair));
    if (state.undo.length > 14) state.undo.shift();
  }
  function strokeAt(p, dt) {
    Hair.applyTool(state.hair, state.tool, p.x, p.y, BRUSH_R, dt, state.colour);
  }

  stage.addEventListener('pointerdown', function (e) {
    if (!state.hair) return;
    stage.setPointerCapture(e.pointerId);
    state.dragging = true;
    pushUndo();
    state.pointer = toStage(e);
    strokeAt(state.pointer, 0.05);
    e.preventDefault();
  });
  stage.addEventListener('pointermove', function (e) {
    if (!state.hair) return;
    var p = toStage(e);
    state.pointer = p;
    if (state.dragging) strokeAt(p, 0.028);
  });
  stage.addEventListener('pointerleave', function () { if (!state.dragging) state.pointer = null; });
  ['pointerup', 'pointercancel'].forEach(function (ev) {
    stage.addEventListener(ev, function () {
      state.dragging = false; state.pointer = null; updateMeters();
    });
  });

  function undo() {
    var prev = state.undo.pop();
    if (prev) { state.hair = prev; updateMeters(); }
  }
  $('undo').addEventListener('click', undo);

  document.addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea') return;
    if (!$('sheet').hidden) {
      if (e.key === 'Escape' && $('sheet').dataset.mode === 'photo') closeSheet();
      return;
    }
    var n = parseInt(e.key, 10);
    if (n >= 1 && n <= toolButtons.length) {
      e.preventDefault(); selectTool(toolButtons[n - 1].dataset.tool); return;
    }
    if (e.key === 'z' || e.key === 'Z') { e.preventDefault(); undo(); return; }
    // Enter must not carry on into the button this is about to put on screen.
    if (e.key === 'Enter') { e.preventDefault(); finish(); }
  });

  /* ---------- meters ---------- */
  function updateMeters() {
    if (!state.hair || !state.client) return;
    var st = Hair.stats(state.hair);
    var res = Clients.score(st, state.client);
    $('bar-match').style.width = res.pct + '%';
    $('val-match').textContent = res.pct + '%';
    var heat = Math.round(st.damage * 100);
    $('bar-heat').style.width = heat + '%';
    $('val-heat').textContent = heat + '%';
    $('heat-warn').hidden = heat < 45;
  }

  /* ---------- finishing a client ---------- */
  function finish() {
    if (!state.hair) return;
    var st = Hair.stats(state.hair);
    var res = Clients.score(st, state.client);
    state.coins += res.tip;
    if (res.pct > state.best) state.best = res.pct;
    save();
    showResult(res, st);
  }
  $('done').addEventListener('click', finish);

  var STAR_PATH = 'M12 2.6l2.9 6.1 6.6.9-4.8 4.7 1.2 6.6-5.9-3.2-5.9 3.2 1.2-6.6L2.5 9.6l6.6-.9z';
  function starRow(n) {
    var out = '';
    for (var i = 0; i < 3; i++) {
      out += '<svg class="star' + (i < n ? '' : ' off') + '" viewBox="0 0 24 24" aria-hidden="true">' +
        '<path d="' + STAR_PATH + '"/></svg>';
    }
    return out;
  }

  function showResult(res, st) {
    var card = $('sheet-card');
    var rows = res.parts.map(function (p) {
      return '<li><span class="name">' + p.label + '</span>' +
        '<span class="bar"><i style="width:' + Math.round(p.got * 100) + '%"></i></span></li>';
    }).join('');
    card.innerHTML =
      '<p class="stars" aria-hidden="true">' + starRow(res.stars) + '</p>' +
      '<h2 id="sheet-title">' + res.pct + '% match</h2>' +
      '<p class="verdict">' + Clients.verdict(res) + '</p>' +
      '<ul class="breakdown">' + rows + '</ul>' +
      (res.penalty ? '<p class="verdict" style="color:var(--tomato)">\u2212' + res.penalty + ' for heat damage</p>' : '') +
      '<p class="tipline">she leaves you <b>' + res.tip + '</b> in tips</p>' +
      '<p class="verdict">' + Clients.hint(res, st, state.client) + '</p>' +
      '<div class="actions"><button class="btn primary" type="button" id="next">Next client</button></div>';
    openSheet('result');
    focusLater('next');
    $('next').addEventListener('click', function () {
      closeSheet();
      state.day += 1;
      save();
      nextClient();
    });
  }

  // Focus on the next frame, so the keystroke that opened the sheet is not
  // still travelling when the new button arrives.
  function focusLater(id) {
    requestAnimationFrame(function () { var el = $(id); if (el) el.focus(); });
  }

  function openSheet(mode) {
    var sheet = $('sheet');
    sheet.dataset.mode = mode;
    sheet.hidden = false;
  }
  function closeSheet() { $('sheet').hidden = true; }
  // Tapping the dark surround backs out of a photo, but not out of a result:
  // the result is how you move on to the next client.
  $('sheet').addEventListener('click', function (e) {
    if (e.target === $('sheet') && $('sheet').dataset.mode === 'photo') closeSheet();
  });

  /* ---------- photos ---------- */
  function polaroid() {
    var W = 720, pad = 26, imgW = W - pad * 2, imgH = Math.round(imgW * 4 / 3);
    var cap = 86;
    var c = document.createElement('canvas');
    c.width = W; c.height = imgH + pad * 2 + cap;
    var g = c.getContext('2d');
    var theme = currentTheme();
    g.fillStyle = theme === 'dark' ? '#26322A' : '#FFFBF2';
    g.fillRect(0, 0, c.width, c.height);

    var shot = document.createElement('canvas');
    shot.width = imgW; shot.height = imgH;
    var sg = shot.getContext('2d');
    sg.scale(imgW / Hair.STAGE_W, imgH / Hair.STAGE_H);
    Draw.scene(sg, state.hair, state.hair.time, { theme: theme });
    g.drawImage(shot, pad, pad);
    g.strokeStyle = theme === 'dark' ? '#0C120E' : '#2B3A2F';
    g.lineWidth = 4;
    g.strokeRect(pad, pad, imgW, imgH);

    var res = Clients.score(Hair.stats(state.hair), state.client);
    var ink = theme === 'dark' ? '#F0E7D5' : '#2B3A2F';
    g.fillStyle = ink;
    g.font = '40px Caveat, cursive';
    g.textAlign = 'center';
    var caption = state.client.name + ' \u00b7 day ' + state.day +
      (res.stars ? '' : ' \u00b7 a work in progress');
    var baseline = imgH + pad + 56;
    g.fillText(caption, W / 2 - (res.stars ? res.stars * 16 : 0), baseline);
    if (res.stars) {
      var w = g.measureText(caption).width;
      for (var i = 0; i < res.stars; i++) {
        drawStar(g, W / 2 - res.stars * 16 + w / 2 + 22 + i * 32, baseline - 12, 13, ink);
      }
    }
    return c.toDataURL('image/png');
  }

  function drawStar(g, cx, cy, r, ink) {
    g.beginPath();
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + i * Math.PI / 5;
      var rr = i % 2 ? r * 0.44 : r;
      var x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath();
    g.fillStyle = '#E0A526'; g.fill();
    g.strokeStyle = ink; g.lineWidth = 3; g.lineJoin = 'round'; g.stroke();
  }

  $('photo').addEventListener('click', function () {
    var url = polaroid();
    state.shots.unshift({ url: url, name: state.client.name, day: state.day });
    state.shots = state.shots.slice(0, 8);
    renderLookbook();
    showPhoto(url);
  });

  function showPhoto(url) {
    var card = $('sheet-card');
    card.innerHTML =
      '<h2 id="sheet-title" class="sr-only">Photo</h2>' +
      '<figure class="polaroid"><img alt="Your client\u2019s finished hair" src="' + url + '">' +
      '<figcaption>for the lookbook</figcaption></figure>' +
      '<p class="save-hint">Touch and hold the photo to save it.</p>' +
      '<div class="actions"><button class="btn primary" type="button" id="shut">Back to the chair</button></div>';
    openSheet('photo');
    focusLater('shut');
    $('shut').addEventListener('click', closeSheet);
  }

  function renderLookbook() {
    var box = $('lookbook');
    box.hidden = state.shots.length === 0;
    box.innerHTML = '<p>lookbook &rarr;</p>';
    state.shots.forEach(function (s) {
      var img = new Image();
      img.src = s.url;
      img.alt = s.name + ', day ' + s.day;
      img.title = img.alt;
      img.addEventListener('click', function () { showPhoto(s.url); });
      box.appendChild(img);
    });
  }

  /* ---------- the loop ---------- */
  function currentTheme() {
    var attr = document.documentElement.getAttribute('data-theme');
    if (attr === 'dark' || attr === 'light') return attr;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function resize() {
    var r = stage.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(r.width * dpr));
    canvas.height = Math.max(1, Math.round(r.height * dpr));
  }
  window.addEventListener('resize', resize);

  var last = 0, meterTick = 0;
  function frame(now) {
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
    last = now;
    if (state.hair) {
      Hair.settle(state.hair, dt);
      var f = fit(canvas.width, canvas.height);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = Draw.THEMES[currentTheme()].paper;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(f.s, 0, 0, f.s, f.ox, f.oy);
      Draw.scene(ctx, state.hair, state.hair.time, {
        theme: currentTheme(),
        pointer: state.pointer && !document.hidden ? { x: state.pointer.x, y: state.pointer.y, r: BRUSH_R } : null
      });
      if (state.dragging && ++meterTick % 8 === 0) updateMeters();
    }
    requestAnimationFrame(frame);
  }

  /* ---------- boot ---------- */
  function start(restored) {
    Hair.setMotion(!reduced);
    load();
    if (restored && restored.day) {
      state.day = restored.day; state.coins = restored.coins || 0; state.best = restored.best || 0;
    }
    resize();
    selectTool('brush');
    if (restored && restored.client && restored.strands) {
      state.client = restored.client;
      state.hair = { time: 0, strands: restored.strands };
      renderTicket();
      updateMeters();
    } else {
      nextClient();
    }
    requestAnimationFrame(frame);
  }

  // Keep the chair occupied across a republish.
  if (window.claude && window.claude.hot) {
    window.claude.hot.snapshot(function () {
      return state.hair ? {
        day: state.day, coins: state.coins, best: state.best,
        client: state.client, strands: state.hair.strands
      } : {};
    });
  }
  if (window.claude && window.claude.hot && window.claude.hot.ready) {
    window.claude.hot.ready(start);
  } else {
    start((window.claude && window.claude.hot && window.claude.hot.data) || null);
  }
})();
