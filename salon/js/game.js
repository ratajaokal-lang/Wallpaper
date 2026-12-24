/* game.js — the shop floor: tools, the render loop, scoring and the lookbook. */
(function () {
  'use strict';

  var Hair = window.Hair, Clients = window.Clients, Draw = window.Draw;
  var $ = function (id) { return document.getElementById(id); };

  var app = $('app'), canvas = $('canvas'), ctx = canvas.getContext('2d');
  var SAVE_KEY = 'sage-and-shears/v1';
  var BRUSH_R = 150;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var state = {
    day: 1, coins: 0, best: 0,
    tool: 'brush', colour: Clients.COLOURS[1],
    client: null, hair: null, undo: [], shots: [],
    dragging: false, pointer: null, last: null, aim: 0, press: 0,
    parts: [], shake: 0, joy: 0.5, hot: 0, blink: 0, nextBlink: 2.5,
    look: { x: Hair.HEAD.cx, y: Hair.HEAD.cy + 40 }, view: { y0: 0, y1: 1250 }
  };

  /* ---------- saving ---------- */
  function load() {
    try {
      var d = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
      if (d && typeof d.day === 'number') {
        state.day = d.day; state.coins = d.coins || 0; state.best = d.best || 0;
      }
    } catch (e) { /* private window, blocked storage — play on without it */ }
  }
  function save() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ day: state.day, coins: state.coins, best: state.best }));
    } catch (e) { /* the game does not depend on it */ }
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
        frizz: 0.22 + Math.random() * 0.3,
        shine: 0.18 + Math.random() * 0.22,
        hue: pal.hue, sat: pal.sat, lit: pal.lit
      });
      var pct = Clients.score(Hair.stats(h), client).pct;
      if (pct < bestScore) { bestScore = pct; best = h; }
      if (pct < 42) break;
    }
    return best;
  }

  function nextClient() {
    state.client = Clients.newClient(state.day, Math.random);
    state.hair = startHair(state.client);
    state.undo.length = 0;
    state.parts.length = 0;
    renderTicket();
    updateMeters(true);
    // A new client arrives with the hair she walked in with, not a cross-fade
    // out of whatever the last one left the chair with.
    if (Draw.resetHairFade) Draw.resetHairFade();
    // She arrives with her hair swinging.
    Hair.push(state.hair, Hair.HEAD.cx, Hair.HEAD.cy + 260, 11, 0, 900, 1);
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
    $('ticket').classList.remove('arrive');
    void $('ticket').offsetWidth;
    $('ticket').classList.add('arrive');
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
      var on = b.dataset.tool === name;
      b.setAttribute('aria-pressed', String(on));
      if (on) { b.classList.remove('ping'); void b.offsetWidth; b.classList.add('ping'); }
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

  /* ---------- particles ---------- */
  var SPRAY = {
    snip:   { kind: 'snip',  n: 3, col: null,       up: -40, spread: 90, r: 5,  life: 1.1, grav: 620 },
    tonic:  { kind: 'drop',  n: 2, col: '#9BBE86',  up: -210, spread: 80, r: 6, life: 0.8, grav: 760 },
    curl:   { kind: 'puff',  n: 1, col: '#FFF3DF',  up: -150, spread: 60, r: 20, life: 0.9, grav: -40 },
    crimp:  { kind: 'puff',  n: 1, col: '#FFF3DF',  up: -150, spread: 60, r: 20, life: 0.9, grav: -40 },
    iron:   { kind: 'puff',  n: 1, col: '#FFF3DF',  up: -170, spread: 70, r: 22, life: 0.9, grav: -40 },
    colour: { kind: 'drop',  n: 2, col: null,       up: -120, spread: 90, r: 7, life: 0.7, grav: 800 },
    gloss:  { kind: 'spark', n: 2, col: '#F4D37A',  up: -90,  spread: 110, r: 11, life: 0.8, grav: 180 },
    wash:   { kind: 'drop',  n: 3, col: '#A9CDE2',  up: -190, spread: 100, r: 6, life: 0.8, grav: 900 }
  };

  function spray(tool, x, y) {
    var def = SPRAY[tool];
    if (!def || reduced) return;
    var col = def.col;
    if (!col) {
      col = tool === 'colour'
        ? 'hsl(' + state.colour.hue + ' ' + state.colour.sat + '% ' + state.colour.lit + '%)'
        : hairColourAt();
    }
    for (var i = 0; i < def.n; i++) {
      state.parts.push({
        kind: def.kind, col: col,
        x: x + (Math.random() - 0.5) * 70, y: y + (Math.random() - 0.5) * 70,
        vx: (Math.random() - 0.5) * def.spread * 2,
        vy: def.up * (0.5 + Math.random()),
        grav: def.grav, rot: Math.random() * Math.PI, spin: (Math.random() - 0.5) * 7,
        r: def.r * (0.7 + Math.random() * 0.6),
        life: def.life, max: def.life
      });
    }
    if (state.parts.length > 160) state.parts.splice(0, state.parts.length - 160);
  }

  function hairColourAt() {
    var s = Hair.stats(state.hair);
    return 'hsl(' + s.hue.toFixed(0) + ' 40% 34%)';
  }

  function stepParticles(dt) {
    for (var i = state.parts.length - 1; i >= 0; i--) {
      var p = state.parts[i];
      p.life -= dt;
      if (p.life <= 0) { state.parts.splice(i, 1); continue; }
      p.vy += p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += p.spin * dt;
    }
  }

  /* ---------- dragging ---------- */
  // The figure is drawn as large as the gap between the two bars allows, and
  // the room is cropped to suit — a small head in a wide room reads as a
  // picture of a game rather than a game.
  /* The painted hair is much bigger than the head it sits on — the long
     styles run nearly the full width and height of the stage — so the camera
     frames the hair, not the face, and never crops it sideways. */
  var FIGURE_TOP = 150, FIGURE_BOTTOM = 1150;
  function fit() {
    var dpr = canvas.width / Math.max(1, canvas.clientWidth);
    var top = $('hud-top').offsetHeight * dpr;
    var bot = $('hud-bottom').offsetHeight * dpr;
    var gap = Math.max(120, canvas.height - top - bot);
    var wide = canvas.width / Hair.STAGE_W;
    var s = Math.min(wide, gap / (FIGURE_BOTTOM - FIGURE_TOP));
    var mid = (top + (canvas.height - bot)) / 2;
    return {
      s: s,
      ox: (canvas.width - Hair.STAGE_W * s) / 2,
      oy: mid - (FIGURE_TOP + FIGURE_BOTTOM) / 2 * s
    };
  }
  function toStage(e) {
    var r = canvas.getBoundingClientRect();
    var f = fit();
    var dpr = canvas.width / r.width;
    return {
      x: ((e.clientX - r.left) * dpr - f.ox) / f.s,
      y: ((e.clientY - r.top) * dpr - f.oy) / f.s
    };
  }
  function pushUndo() {
    state.undo.push(Hair.cloneHair(state.hair));
    if (state.undo.length > 14) state.undo.shift();
  }

  function strokeAt(p, dt) {
    var touched = Hair.applyTool(state.hair, state.tool, p.x, p.y, BRUSH_R, dt, state.colour);
    if (touched) spray(state.tool, p.x, p.y);
    if (state.tool === 'snip' && touched) state.shake = Math.min(1, state.shake + 0.35);
    return touched;
  }

  canvas.addEventListener('pointerdown', function (e) {
    if (!state.hair) return;
    canvas.setPointerCapture(e.pointerId);
    state.dragging = true;
    state.press = 1;
    pushUndo();
    state.pointer = state.last = toStage(e);
    strokeAt(state.pointer, 0.05);
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!state.hair) return;
    var p = toStage(e);
    if (state.last) {
      var dx = p.x - state.last.x, dy = p.y - state.last.y;
      if (dx || dy) state.aim = Math.atan2(dy, dx);
      if (state.dragging) {
        strokeAt(p, 0.028);
        // The hair gets dragged along with the hand.
        Hair.push(state.hair, p.x, p.y, dx, dy, BRUSH_R * 1.25, 1);
      }
    }
    state.pointer = state.last = p;
    state.look.x = p.x; state.look.y = p.y;
  });
  ['pointerup', 'pointercancel'].forEach(function (ev) {
    canvas.addEventListener(ev, function () {
      state.dragging = false; state.pointer = null; state.last = null;
      updateMeters();
    });
  });
  canvas.addEventListener('pointerleave', function () {
    if (!state.dragging) { state.pointer = null; state.last = null; }
  });

  function undo() {
    var prev = state.undo.pop();
    if (prev) {
      prev.strands.forEach(function (s, i) {          // keep the swing, roll back the style
        s.ox = state.hair.strands[i].ox; s.oy = state.hair.strands[i].oy;
        s.vx = state.hair.strands[i].vx; s.vy = state.hair.strands[i].vy;
      });
      state.hair = prev;
      updateMeters();
    }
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
    if (e.key === 'Enter') { e.preventDefault(); finish(); }
  });

  /* ---------- meters ---------- */
  function updateMeters(snap) {
    if (!state.hair || !state.client) return;
    var st = Hair.stats(state.hair);
    var res = Clients.score(st, state.client);
    $('bar-match').style.width = res.pct + '%';
    $('val-match').textContent = res.pct + '%';
    var heat = Math.round(st.damage * 100);
    $('bar-heat').style.width = heat + '%';
    $('val-heat').textContent = heat + '%';
    $('hud-top').classList.toggle('scorching', heat >= 45);
    state.hotTarget = st.damage;
    if (snap) state.hot = st.damage;
    var target = res.pct / 100;
    state.joy = snap ? target : state.joy;
    state.joyTarget = target;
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
      out += '<svg class="star' + (i < n ? ' on' : ' off') + '" style="--d:' + (i * 0.14 + 0.1) +
        's" viewBox="0 0 24 24" aria-hidden="true"><path d="' + STAR_PATH + '"/></svg>';
    }
    return out;
  }

  function showResult(res, st) {
    var card = $('sheet-card');
    var rows = res.parts.map(function (p, i) {
      return '<li><span class="name">' + p.label + '</span>' +
        '<span class="bar"><i style="width:' + Math.round(p.got * 100) + '%;--d:' + (0.3 + i * 0.06) + 's"></i></span></li>';
    }).join('');
    card.innerHTML =
      '<p class="stars" aria-hidden="true">' + starRow(res.stars) + '</p>' +
      '<h2 id="sheet-title">' + res.pct + '% match</h2>' +
      '<p class="verdict">' + Clients.verdict(res) + '</p>' +
      '<ul class="breakdown">' + rows + '</ul>' +
      (res.penalty ? '<p class="burnt">\u2212' + res.penalty + ' for heat damage</p>' : '') +
      '<p class="tipline">she leaves you <b>' + res.tip + '</b> in tips</p>' +
      '<p class="verdict">' + Clients.hint(res, st, state.client) + '</p>' +
      '<div class="actions"><button class="btn primary" type="button" id="next">Next client</button></div>';
    openSheet('result');
    focusLater('next');
    if (res.stars === 3) confetti();
    $('next').addEventListener('click', function () {
      closeSheet();
      state.day += 1;
      save();
      nextClient();
    });
  }

  function confetti() {
    if (reduced) return;
    var box = $('sheet'), cols = ['#C9503C', '#E0A526', '#7D9471', '#D4918C', '#FFF8EA'];
    for (var i = 0; i < 34; i++) {
      var b = document.createElement('i');
      b.className = 'confetti';
      b.style.left = (8 + Math.random() * 84) + '%';
      b.style.background = cols[i % cols.length];
      b.style.animationDelay = (Math.random() * 0.4) + 's';
      b.style.setProperty('--sx', ((Math.random() - 0.5) * 160).toFixed(0) + 'px');
      box.appendChild(b);
      setTimeout(function (el) { return function () { el.remove(); }; }(b), 2600);
    }
  }

  function focusLater(id) {
    requestAnimationFrame(function () { var el = $(id); if (el) el.focus(); });
  }
  function openSheet(mode) { var s = $('sheet'); s.dataset.mode = mode; s.hidden = false; }
  function closeSheet() { $('sheet').hidden = true; }
  $('sheet').addEventListener('click', function (e) {
    if (e.target === $('sheet') && $('sheet').dataset.mode === 'photo') closeSheet();
  });

  /* ---------- photos ---------- */
  function polaroid() {
    var W = 720, pad = 26, imgW = W - pad * 2, imgH = Math.round(imgW * 5 / 4), cap = 86;
    var c = document.createElement('canvas');
    c.width = W; c.height = imgH + pad * 2 + cap;
    var g = c.getContext('2d');
    var theme = currentTheme();
    g.fillStyle = theme === 'dark' ? '#26322A' : '#FFFBF2';
    g.fillRect(0, 0, c.width, c.height);

    var shot = document.createElement('canvas');
    shot.width = imgW; shot.height = imgH;
    var sg = shot.getContext('2d');
    var s = imgW / Hair.STAGE_W;
    sg.setTransform(s, 0, 0, s, 0, -120 * s);
    Draw.scene(sg, state.hair, state.hair.time, {
      theme: theme, view: { y0: 120, y1: 120 + imgH / s },
      mood: { joy: 0.92, hot: state.hot, look: { x: Hair.HEAD.cx, y: Hair.HEAD.cy + 30 }, blink: 0 }
    });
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
    $('sheet-card').innerHTML =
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
    box.innerHTML = '';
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
    var r = canvas.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(r.width * dpr));
    canvas.height = Math.max(1, Math.round(r.height * dpr));
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', resize);

  var last = 0, meterTick = 0;
  function frame(now) {
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
    last = now;
    if (!state.hair) { requestAnimationFrame(frame); return; }

    Hair.settle(state.hair, dt);
    stepParticles(dt);
    state.press += (0 - state.press) * Math.min(1, dt * 7);
    state.shake *= Math.exp(-dt * 9);
    state.joy += ((state.joyTarget == null ? 0.5 : state.joyTarget) - state.joy) * Math.min(1, dt * 2.6);
    state.hot += ((state.hotTarget || 0) - state.hot) * Math.min(1, dt * 2.2);

    // Blinks, and eyes that drift back to the mirror when the hand is still.
    state.nextBlink -= dt;
    if (state.nextBlink <= 0) { state.blink = 1; state.nextBlink = 2 + Math.random() * 4; }
    state.blink = Math.max(0, state.blink - dt * 7);
    if (!state.pointer) {
      state.look.x += (Hair.HEAD.cx - state.look.x) * Math.min(1, dt * 1.4);
      state.look.y += (Hair.HEAD.cy + 40 - state.look.y) * Math.min(1, dt * 1.4);
    }

    var f = fit();
    var sx = reduced ? 0 : (Math.random() - 0.5) * state.shake * 22;
    var sy = reduced ? 0 : (Math.random() - 0.5) * state.shake * 22;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(f.s, 0, 0, f.s, f.ox + sx, f.oy + sy);
    state.view.y0 = -f.oy / f.s;
    state.view.y1 = (canvas.height - f.oy) / f.s;
    state.view.x0 = -f.ox / f.s;
    state.view.x1 = (canvas.width - f.ox) / f.s;

    Draw.scene(ctx, state.hair, state.hair.time, {
      theme: currentTheme(),
      view: state.view,
      dt: dt,
      mood: { joy: state.joy, hot: state.hot, look: state.look, blink: state.blink },
      particles: state.parts,
      tool: state.tool,
      // Only show the tool once the hand is over the chair, not parked in a corner.
      pointer: state.pointer && state.pointer.y > 120 && state.pointer.y < 1040 &&
        state.pointer.x > 40 && state.pointer.x < 960
        ? { x: state.pointer.x, y: state.pointer.y, angle: state.aim, press: state.press }
        : null
    });

    if (state.dragging && ++meterTick % 8 === 0) updateMeters();
    requestAnimationFrame(frame);
  }

  /* ---------- boot ---------- */
  function start(restored) {
    Hair.setMotion(!reduced);
    Draw.loadArt();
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
      updateMeters(true);
    } else {
      nextClient();
    }
    requestAnimationFrame(frame);
  }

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
