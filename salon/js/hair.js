/* hair.js — the strand model.
   Pure maths: no canvas, no DOM. Each strand carries its own length, curl,
   crimp, frizz, shine, heat damage and colour; tools nudge those numbers and
   the geometry falls out of them. Runs in the browser and under node --test. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Hair = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Stage is drawn in a fixed 1000 x 1333 coordinate space, scaled at paint time.
  var STAGE_W = 1000, STAGE_H = 1250;
  var HEAD = { cx: 500, cy: 452, rx: 172, ry: 196 };
  var SEG = 9;                  // length of one strand segment, stage units
  var MAX_LEN = 420, MIN_LEN = 56;
  var STRANDS = 150;
  var motion = 1;            // set to 0 to hold the hair still (reduced motion)

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function clamp01(v) { return clamp(v, 0, 1); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  // Shortest signed distance between two hues, in degrees (-180..180].
  function hueDelta(a, b) {
    var d = ((b - a) % 360 + 540) % 360 - 180;
    return d;
  }
  function hueDistance(a, b) { return Math.abs(hueDelta(a, b)); }
  function hueLerp(a, b, t) { return (a + hueDelta(a, b) * t + 360) % 360; }

  // Deterministic value noise, so frizz does not jitter between frames.
  function hash(i, j) {
    var h = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
    return h - Math.floor(h);
  }

  // Short hair lies flat to the head; long hair carries more body.
  function volume(s) { return 0.58 + 0.42 * Math.min(1, s.len / (MAX_LEN * 0.5)); }

  function createHair(opts) {
    opts = opts || {};
    var n = opts.strands || STRANDS;
    var baseHue = opts.hue == null ? 28 : opts.hue;
    var strands = [];
    for (var i = 0; i < n; i++) {
      var u = n === 1 ? 0.5 : i / (n - 1);
      // Anchors ride an arc from the left temple, over the crown, to the right.
      var a = Math.PI * (0.94 + 1.12 * u);
      var jitter = (hash(i, 7) - 0.5) * 0.035;
      a += jitter;
      strands.push({
        a: a,
        ax: HEAD.cx + HEAD.rx * Math.cos(a),
        ay: HEAD.cy + HEAD.ry * Math.sin(a),
        len: (opts.len == null ? 236 : opts.len) + (hash(i, 3) - 0.5) * 26,
        curl: clamp01((opts.curl == null ? 0.12 : opts.curl) + (hash(i, 11) - 0.5) * 0.06),
        crimp: clamp01(opts.crimp || 0),
        frizz: clamp01((opts.frizz == null ? 0.18 : opts.frizz) + (hash(i, 13) - 0.5) * 0.1),
        shine: clamp01((opts.shine == null ? 0.34 : opts.shine) + (hash(i, 17) - 0.5) * 0.08),
        damage: 0,
        hue: baseHue + (hash(i, 19) - 0.5) * 6,
        sat: opts.sat == null ? 34 : opts.sat,
        lit: (opts.lit == null ? 26 : opts.lit) + (hash(i, 23) - 0.5) * 7,
        phase: hash(i, 29) * Math.PI * 2,
        ox: 0, oy: 0, vx: 0, vy: 0,     // swing: where this strand is relative to rest
        // How far out from the skull this strand sits. Crown hair layers
        // deeper, temple hair frames the face.
        depth: clamp01(hash(i, 41) * 0.75 +
          0.45 * (1 - Math.abs(a - Math.PI * 1.5) / (Math.PI * 0.5))),
        back: false
      });
      strands[i].back = strands[i].depth > 0.52;
    }
    return { strands: strands, time: 0 };
  }

  function cloneHair(hair) {
    return {
      time: hair.time,
      strands: hair.strands.map(function (s) {
        var c = {}; for (var k in s) c[k] = s[k]; return c;
      })
    };
  }

  /* Geometry. A strand leaves its anchor along the skull tangent, bends toward
     gravity, and carries curl, crimp and frizz as offsets across that line.
     Curl also pulls the strand up, so tight ringlets visibly sit shorter. */
  function strandPath(s, time, out) {
    var pts = out || [];
    pts.length = 0;
    var left = s.a < Math.PI * 1.5;
    // Every strand leaves along the skull tangent, so it sweeps over the crown
    // instead of shooting straight out of the scalp.
    var dx = left ? Math.sin(s.a) : -Math.sin(s.a);
    var dy = left ? -Math.cos(s.a) : Math.cos(s.a);
    // Travel spent crossing the skull is not visible length, so it is added on.
    var span = Math.min(Math.abs(s.a - Math.PI), Math.abs(Math.PI * 2 - s.a));
    var scalpRun = span * (HEAD.rx + HEAD.ry) * 0.5;
    // Hair sits on top of the head, not on its outline. Layers sit at
    // different distances out, and that spread is what reads as volume.
    var pad = (10 + s.depth * 74) * volume(s);
    var kx = HEAD.rx + pad, ky = HEAD.ry + pad;
    var ky2 = ky + 150, cy2 = HEAD.cy + 86;   // keeps hair off the face and neck
    var drop = 1 - 0.4 * s.curl;
    var steps = Math.max(3, Math.round((s.len * drop + scalpRun) / SEG));
    var curlAmp = 26 * s.curl, curlFreq = 0.5 + 0.55 * s.curl;
    var crimpAmp = 11 * s.crimp;
    var frizzAmp = 8 * s.frizz;
    var sway = motion * Math.sin(time * 0.9 + s.phase) * 0.9;
    var x = HEAD.cx + kx * Math.cos(s.a), y = HEAD.cy + ky * Math.sin(s.a);
    pts.push(x, y);
    for (var i = 1; i <= steps; i++) {
      var g = i / steps;
      var pull = 0.09 + 0.3 * g;
      dx = lerp(dx, 0, pull); dy = lerp(dy, 1, pull);
      var m = Math.hypot(dx, dy) || 1; dx /= m; dy /= m;
      x += dx * SEG; y += dy * SEG;
      // Push back out whenever the strand tries to cross the head or neck.
      var nx = (x - HEAD.cx) / kx, ny = (y - cy2) / ky2;
      var r = Math.hypot(nx, ny);
      if (r < 1) {
        if (r < 1e-4) { nx = left ? -1 : 1; ny = 0; r = 1e-4; }
        x = HEAD.cx + (nx / r) * kx;
        y = cy2 + (ny / r) * ky2;
      }
      // Curl, crimp and frizz ride perpendicular to the current direction.
      var px = -dy, py = dx;
      var ramp = Math.min(1, i / 3);
      var off = Math.sin(i * curlFreq + s.phase + sway * 0.4) * curlAmp * ramp;
      if (crimpAmp) off += (Math.abs((i * 0.9) % 2 - 1) * 2 - 1) * crimpAmp * ramp;
      if (frizzAmp) off += (hash(s.phase * 100, i) - 0.5) * frizzAmp * 2 * ramp;
      var swing = g * g;              // the tips move, the roots barely do
      pts.push(x + px * off + s.ox * swing, y + py * off + sway * g * 3 + s.oy * swing);
    }
    return pts;
  }

  /* Tools. Every tool is a radial brush: strength falls off from the pointer,
     scaled by frame time so a slow drag and a fast one behave the same. */
  var TOOLS = {
    brush:  function (s, k) { s.frizz -= 1.9 * k; s.curl -= 0.22 * k; s.crimp -= 0.45 * k; s.shine += 0.22 * k; },
    snip:   function (s, k) { s.len -= 300 * k; },
    tonic:  function (s, k) { s.len += 250 * k; s.frizz += 0.1 * k; },
    curl:   function (s, k) { s.curl += 1.05 * k; s.damage += 0.30 * k; s.frizz += 0.12 * k; },
    crimp:  function (s, k) { s.crimp += 1.15 * k; s.damage += 0.34 * k; s.frizz += 0.1 * k; },
    iron:   function (s, k) { s.curl -= 1.3 * k; s.crimp -= 1.5 * k; s.damage += 0.32 * k; s.shine += 0.12 * k; },
    colour: function (s, k, o) {
      var t = Math.min(1, k * 2.4);
      s.hue = hueLerp(s.hue, o.hue, t);
      s.sat = lerp(s.sat, o.sat, t);
      s.lit = lerp(s.lit, o.lit, t);
    },
    gloss:  function (s, k) { s.shine += 1.15 * k; s.frizz -= 0.85 * k; s.damage -= 0.15 * k; },
    wash:   function (s, k) { s.frizz -= 1.3 * k; s.shine -= 0.35 * k; s.damage -= 0.95 * k; s.curl -= 0.12 * k; }
  };

  function toolNames() { return Object.keys(TOOLS); }

  function applyTool(hair, tool, x, y, radius, dt, opts) {
    var fn = TOOLS[tool];
    if (!fn) throw new Error('unknown tool: ' + tool);
    var r2 = radius * radius, pts = [], touched = 0;
    for (var i = 0; i < hair.strands.length; i++) {
      var s = hair.strands[i];
      strandPath(s, hair.time, pts);
      var best = Infinity;
      for (var p = 0; p < pts.length; p += 6) {    // every third point is plenty
        var ddx = pts[p] - x, ddy = pts[p + 1] - y;
        var d2 = ddx * ddx + ddy * ddy;
        if (d2 < best) best = d2;
      }
      if (best > r2) continue;
      var fall = 1 - Math.sqrt(best) / radius;
      var k = Math.pow(fall, 1.5) * dt * 3.4;
      if (k <= 0) continue;
      touched++;
      fn(s, k, opts || {});
      normalise(s);
    }
    return touched;
  }

  function normalise(s) {
    s.len = clamp(s.len, MIN_LEN, MAX_LEN);
    s.curl = clamp01(s.curl);
    s.crimp = clamp01(s.crimp);
    s.damage = clamp01(s.damage);
    s.frizz = clamp01(s.frizz);
    s.shine = clamp(s.shine, 0, 1 - 0.55 * s.damage);   // scorched hair cannot shine
    s.sat = clamp(s.sat, 0, 95);
    s.lit = clamp(s.lit, 8, 82);
    s.hue = (s.hue % 360 + 360) % 360;
  }

  // Hair swings on a spring: shove it and it follows, overshoots and settles.
  var STIFF = 52, DAMP = 6.4, MAX_SWING = 86;

  function settle(hair, dt) {
    hair.time += dt;
    var step = Math.min(dt, 1 / 50);
    for (var i = 0; i < hair.strands.length; i++) {
      var s = hair.strands[i];
      // Heavier hair swings slower and further.
      var w = 0.55 + 0.45 * (s.len / MAX_LEN);
      s.vx += (-s.ox * STIFF / w - s.vx * DAMP) * step;
      s.vy += (-s.oy * STIFF / w - s.vy * DAMP) * step;
      s.ox += s.vx * step;
      s.oy += s.vy * step;
      var m = Math.hypot(s.ox, s.oy);
      if (m > MAX_SWING) { s.ox *= MAX_SWING / m; s.oy *= MAX_SWING / m; }
      if (s.damage > 0.02) { s.frizz += s.damage * 0.055 * dt; normalise(s); }
    }
  }

  // The hand pushes the hair it drags through.
  function push(hair, x, y, dx, dy, radius, force) {
    var r2 = radius * radius, pts = [], moved = 0;
    force = force == null ? 1 : force;
    for (var i = 0; i < hair.strands.length; i++) {
      var s = hair.strands[i];
      strandPath(s, hair.time, pts);
      var best = Infinity, bestAt = 0;
      for (var p = 0; p < pts.length; p += 6) {
        var ddx = pts[p] - x, ddy = pts[p + 1] - y;
        var d2 = ddx * ddx + ddy * ddy;
        if (d2 < best) { best = d2; bestAt = p / (pts.length - 2); }
      }
      if (best > r2) continue;
      var fall = 1 - Math.sqrt(best) / radius;
      // Catch a strand near its tip and it whips; catch it at the root and it hardly moves.
      var k = fall * fall * force * (0.35 + 0.65 * bestAt) * 13;
      s.vx += dx * k; s.vy += dy * k;
      moved++;
    }
    return moved;
  }

  // Adjacent strands averaged into the thick locks the hair is drawn as.
  function locks(hair, count) {
    var n = hair.strands.length, out = [];
    var per = n / count;
    for (var j = 0; j < count; j++) {
      var from = Math.floor(j * per), to = Math.max(from + 1, Math.floor((j + 1) * per));
      var acc = { a: 0, len: 0, curl: 0, crimp: 0, frizz: 0, shine: 0, damage: 0,
        sat: 0, lit: 0, phase: 0, depth: 0, ox: 0, oy: 0 };
      var hx = 0, hy = 0, m = 0;
      for (var i = from; i < to && i < n; i++) {
        var s = hair.strands[i];
        for (var k in acc) acc[k] += s[k];
        hx += Math.cos(s.hue * Math.PI / 180); hy += Math.sin(s.hue * Math.PI / 180);
        m++;
      }
      for (var k2 in acc) acc[k2] /= m;
      acc.hue = (Math.atan2(hy / m, hx / m) * 180 / Math.PI + 360) % 360;
      acc.phase = hair.strands[from].phase;      // keep one strand's wobble, not a mush
      acc.back = acc.depth > 0.52;
      acc.ax = HEAD.cx + HEAD.rx * Math.cos(acc.a);
      acc.ay = HEAD.cy + HEAD.ry * Math.sin(acc.a);
      out.push(acc);
    }
    return out;
  }

  // The averages the client's order is judged against.
  function stats(hair) {
    var n = hair.strands.length, len = 0, curl = 0, crimp = 0, frizz = 0, shine = 0, damage = 0;
    var hx = 0, hy = 0;
    for (var i = 0; i < n; i++) {
      var s = hair.strands[i];
      len += s.len; curl += s.curl; crimp += s.crimp;
      frizz += s.frizz; shine += s.shine; damage += s.damage;
      var rad = s.hue * Math.PI / 180;
      hx += Math.cos(rad); hy += Math.sin(rad);
    }
    return {
      len: len / n / MAX_LEN,
      curl: curl / n,
      crimp: crimp / n,
      frizz: frizz / n,
      shine: shine / n,
      damage: damage / n,
      hue: (Math.atan2(hy / n, hx / n) * 180 / Math.PI + 360) % 360
    };
  }

  return {
    STAGE_W: STAGE_W, STAGE_H: STAGE_H, HEAD: HEAD,
    MAX_LEN: MAX_LEN, MIN_LEN: MIN_LEN, SEG: SEG,
    createHair: createHair, cloneHair: cloneHair, strandPath: strandPath,
    applyTool: applyTool, settle: settle, stats: stats, normalise: normalise,
    push: push, locks: locks, MAX_SWING: MAX_SWING,
    toolNames: toolNames, hash: hash, volume: volume,
    setMotion: function (v) { motion = v ? 1 : 0; },
    hueDelta: hueDelta, hueDistance: hueDistance, hueLerp: hueLerp,
    clamp: clamp, clamp01: clamp01, lerp: lerp
  };
});
