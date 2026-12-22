/* draw.js — paints the salon.
   Everything is drawn in a 1000-wide stage; the view may be taller or shorter
   than the figure, so the room fills whatever rectangle it is handed. Hair is
   drawn as thick tapered locks, each one the average of six strands, which
   reads as hair in a way that a hundred thin lines never does. */
(function (root, factory) {
  var api = factory(typeof require === 'function' ? require('./hair.js') : root.Hair);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Draw = api;
})(typeof self !== 'undefined' ? self : this, function (Hair) {
  'use strict';

  var H = Hair.HEAD;
  var LOCKS = 34;
  var FLOOR = 1010;

  var THEMES = {
    light: {
      wallTop: '#F0E4CC', wallLow: '#E3D4B6', floor: '#D8C4A2', floorEdge: '#C4AC86',
      mirror: '#DFE7D5', mirrorEdge: '#C3CEB6', frame: '#B98E52',
      ink: '#2C3B30', inkSoft: 'rgba(44,59,48,.42)',
      sage: '#7D9471', sageDark: '#5C7554', cream: '#FFF8EA',
      tomato: '#C9503C', mustard: '#E0A526', pink: '#DB9A94',
      skin: '#F6DFC6', skinShade: '#E2C09D', lip: '#C4705F',
      shelf: '#C2A87F', glow: 'rgba(224,165,38,.30)', vignette: 'rgba(60,45,25,.22)'
    },
    dark: {
      wallTop: '#334236', wallLow: '#242F28', floor: '#1C261F', floorEdge: '#121A15',
      mirror: '#3A4C3F', mirrorEdge: '#52685A', frame: '#A07C48',
      ink: '#0C120E', inkSoft: 'rgba(12,18,14,.5)',
      sage: '#6E8663', sageDark: '#4C6347', cream: '#F2E9D7',
      tomato: '#CC5B46', mustard: '#E6B646', pink: '#C2857F',
      skin: '#EBD2B6', skinShade: '#CBA883', lip: '#B26354',
      shelf: '#554A33', glow: 'rgba(230,182,70,.26)', vignette: 'rgba(0,0,0,.42)'
    }
  };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function hsl(h, s, l, a) {
    return 'hsl(' + h.toFixed(1) + ' ' + clamp(s, 0, 100).toFixed(0) + '% ' +
      clamp(l, 0, 100).toFixed(0) + '%' + (a == null ? '' : ' / ' + a) + ')';
  }

  /* ---------------- the room ---------------- */

  function room(ctx, c, t, view) {
    var y0 = view.y0, y1 = view.y1;
    var x0 = view.x0 == null ? 0 : view.x0, x1 = view.x1 == null ? 1000 : view.x1;
    var w = x1 - x0;
    var g = ctx.createLinearGradient(0, y0, 0, FLOOR);
    g.addColorStop(0, c.wallTop); g.addColorStop(1, c.wallLow);
    ctx.fillStyle = g;
    ctx.fillRect(x0 - 20, y0 - 20, w + 40, FLOOR - y0 + 20);

    ctx.fillStyle = c.floor;
    ctx.fillRect(x0 - 20, FLOOR, w + 40, y1 - FLOOR + 40);
    ctx.fillStyle = c.floorEdge;
    ctx.fillRect(x0 - 20, FLOOR, w + 40, 7);

    // Mirror: a tall arch in a brass frame, lit down both sides.
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(228, FLOOR); ctx.lineTo(228, 404);
    ctx.arc(500, 404, 272, Math.PI, 0);
    ctx.lineTo(772, FLOOR); ctx.closePath();
    var mg = ctx.createLinearGradient(0, 160, 0, FLOOR);
    mg.addColorStop(0, c.mirror); mg.addColorStop(1, c.mirrorEdge);
    ctx.fillStyle = mg; ctx.fill();
    ctx.strokeStyle = c.frame; ctx.lineWidth = 13; ctx.stroke();
    ctx.strokeStyle = c.ink; ctx.lineWidth = 4; ctx.stroke();
    ctx.restore();

    for (var i = 0; i < 7; i++) {
      var a = Math.PI + (Math.PI * 0.5) * (i / 6);
      bulb(ctx, c, 500 + 316 * Math.cos(a), 404 + 316 * Math.sin(a), t, i);
      bulb(ctx, c, 500 - 316 * Math.cos(a), 404 + 316 * Math.sin(a), t, i + 7);
    }

    shelf(ctx, c);
    plant(ctx, c, 884, FLOOR - 6, t);

    // Warm light pooling on the chair, and a soft edge all round.
    var pool = ctx.createRadialGradient(500, 430, 60, 500, 560, 620);
    pool.addColorStop(0, c.glow); pool.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = pool; ctx.fillRect(x0 - 20, y0 - 20, w + 40, y1 - y0 + 40);

    var reach = Math.max(w, y1 - y0) * 0.62;
    var vg = ctx.createRadialGradient(500, (y0 + y1) / 2, reach * 0.42, 500, (y0 + y1) / 2, reach);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, c.vignette);
    ctx.fillStyle = vg; ctx.fillRect(x0 - 20, y0 - 20, w + 40, y1 - y0 + 40);
  }

  function bulb(ctx, c, x, y, t, i) {
    var glow = 0.74 + 0.26 * Math.sin(t * 1.5 + i * 0.8);
    var halo = ctx.createRadialGradient(x, y, 4, x, y, 52);
    halo.addColorStop(0, 'rgba(255,214,120,' + (0.5 * glow).toFixed(3) + ')');
    halo.addColorStop(1, 'rgba(255,214,120,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(x, y, 52, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y, 17, 0, Math.PI * 2);
    ctx.fillStyle = c.mustard; ctx.globalAlpha = glow; ctx.fill(); ctx.globalAlpha = 1;
    ctx.strokeStyle = c.ink; ctx.lineWidth = 4.5; ctx.stroke();
  }

  function shelf(ctx, c) {
    ctx.fillStyle = c.shelf; ctx.fillRect(34, 712, 176, 13);
    ctx.strokeStyle = c.ink; ctx.lineWidth = 4.5; ctx.strokeRect(34, 712, 176, 13);
    bottle(ctx, c, 66, 712, c.tomato, 58);
    bottle(ctx, c, 116, 712, c.mustard, 78);
    bottle(ctx, c, 166, 712, c.pink, 50);
  }

  function bottle(ctx, c, x, y, fill, h) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x - 15, y - h, 30, h, 9);
    else ctx.rect(x - 15, y - h, 30, h);
    ctx.fillStyle = fill; ctx.fill();
    ctx.strokeStyle = c.ink; ctx.lineWidth = 4.5; ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 6, y - h); ctx.lineTo(x - 6, y - h - 15);
    ctx.lineTo(x + 6, y - h - 15); ctx.lineTo(x + 6, y - h);
    ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 7, y - h * 0.62); ctx.lineTo(x - 7, y - h * 0.26);
    ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 5; ctx.stroke();
  }

  function plant(ctx, c, x, y, t) {
    ctx.strokeStyle = c.ink; ctx.lineWidth = 4.5;
    for (var i = -2; i <= 2; i++) {
      var drift = Math.sin(t * 0.6 + i) * 4;
      var tx = x + i * 48 + drift, ty = y - 168 + Math.abs(i) * 18;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + i * 28, y - 90, tx, ty + 28);
      ctx.stroke();
      ctx.save();
      ctx.translate(tx, ty); ctx.rotate(i * 0.3 + drift * 0.01);
      ctx.beginPath(); ctx.ellipse(0, 0, 24, 37, 0, 0, Math.PI * 2);
      ctx.fillStyle = c.sage; ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 33); ctx.lineTo(0, -29);
      ctx.moveTo(0, 5); ctx.lineTo(15, -7);
      ctx.moveTo(0, 15); ctx.lineTo(-15, 5);
      ctx.lineWidth = 3.4; ctx.strokeStyle = c.sageDark; ctx.stroke();
      ctx.lineWidth = 4.5; ctx.strokeStyle = c.ink;
      ctx.restore();
    }
    ctx.beginPath();
    ctx.moveTo(x - 48, y - 4); ctx.lineTo(x + 48, y - 4);
    ctx.lineTo(x + 34, y + 80); ctx.lineTo(x - 34, y + 80); ctx.closePath();
    ctx.fillStyle = c.tomato; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 50, y + 16); ctx.lineTo(x + 50, y + 16);
    ctx.stroke();
  }

  /* ---------------- the client ---------------- */

  function cape(ctx, c, breath) {
    ctx.save();
    ctx.translate(0, breath * 0.5);
    ctx.beginPath();
    ctx.moveTo(110, 1420);
    ctx.quadraticCurveTo(206, 890, 418, 824);
    ctx.lineTo(582, 824);
    ctx.quadraticCurveTo(794, 890, 890, 1420);
    ctx.closePath();
    var g = ctx.createLinearGradient(0, 810, 0, 1240);
    g.addColorStop(0, c.sage); g.addColorStop(1, c.sageDark);
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = c.ink; ctx.lineWidth = 6.5; ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(424, 832); ctx.quadraticCurveTo(500, 906, 576, 832);
    ctx.lineWidth = 5.5; ctx.stroke();
    // Folds.
    ctx.strokeStyle = c.inkSoft; ctx.lineWidth = 4;
    [[330, 905], [500, 930], [670, 905]].forEach(function (p) {
      ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0] - 14, 1250); ctx.stroke();
    });
    ctx.restore();
  }

  function neck(ctx, c, bob) {
    ctx.save(); ctx.translate(0, bob);
    ctx.beginPath();
    ctx.moveTo(449, 678); ctx.lineTo(443, 846);
    ctx.quadraticCurveTo(500, 872, 557, 846);
    ctx.lineTo(551, 678); ctx.closePath();
    ctx.fillStyle = c.skinShade; ctx.fill();
    ctx.strokeStyle = c.ink; ctx.lineWidth = 6.5; ctx.stroke();
    ctx.restore();
  }

  // mood: { joy 0..1, hot 0..1, look {x,y} in stage coords, blink 0..1 }
  function face(ctx, c, t, mood) {
    ctx.beginPath();
    ctx.ellipse(H.cx, H.cy, H.rx, H.ry, 0, 0, Math.PI * 2);
    var fg = ctx.createLinearGradient(H.cx - H.rx, H.cy - H.ry, H.cx + H.rx, H.cy + H.ry);
    fg.addColorStop(0, c.skin); fg.addColorStop(1, c.skinShade);
    ctx.fillStyle = fg; ctx.fill();
    ctx.strokeStyle = c.ink; ctx.lineWidth = 6.5; ctx.stroke();

    for (var side = -1; side <= 1; side += 2) {
      ctx.beginPath();
      ctx.ellipse(H.cx + side * H.rx * 0.97, H.cy + 30, 23, 33, 0, 0, Math.PI * 2);
      ctx.fillStyle = c.skin; ctx.fill(); ctx.stroke();
    }

    // Where she is looking: towards the hand, but only so far.
    var lx = clamp((mood.look.x - H.cx) / 420, -1, 1);
    var ly = clamp((mood.look.y - H.cy - 30) / 480, -1, 1);
    var open = 1 - mood.blink;

    for (var s = -1; s <= 1; s += 2) {
      var ex = H.cx + s * 60, ey = H.cy + 24;
      eye(ctx, c, ex, ey, lx, ly, open);
      brow(ctx, c, ex, ey, s, mood);
    }

    for (var b = -1; b <= 1; b += 2) {
      var bl = ctx.createRadialGradient(H.cx + b * 100, H.cy + 76, 2, H.cx + b * 100, H.cy + 76, 34);
      bl.addColorStop(0, c.pink); bl.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = bl; ctx.globalAlpha = 0.6 + 0.25 * mood.hot;
      ctx.beginPath(); ctx.ellipse(H.cx + b * 100, H.cy + 76, 34, 22, 0, 0, Math.PI * 2);
      ctx.fill(); ctx.globalAlpha = 1;
    }
    for (var f = 0; f < 10; f++) {
      var side = f % 2 ? 1 : -1;
      var fx = H.cx + side * (30 + Hair.hash(f, 2) * 44);
      var fy = H.cy + 56 + (Hair.hash(f, 5) - 0.5) * 24;
      ctx.beginPath(); ctx.arc(fx, fy, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = c.ink; ctx.globalAlpha = 0.3; ctx.fill(); ctx.globalAlpha = 1;
    }

    ctx.beginPath();
    ctx.moveTo(H.cx - 2, H.cy + 56);
    ctx.quadraticCurveTo(H.cx + 11, H.cy + 74, H.cx - 4, H.cy + 76);
    ctx.strokeStyle = c.ink; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.stroke();

    mouth(ctx, c, mood);
  }

  function eye(ctx, c, ex, ey, lx, ly, open) {
    var rx = 26, ry = 21.5 * open;
    if (open < 0.12) {
      ctx.beginPath();
      ctx.moveTo(ex - rx, ey); ctx.quadraticCurveTo(ex, ey + 12, ex + rx, ey);
      ctx.strokeStyle = c.ink; ctx.lineWidth = 6; ctx.stroke();
      return;
    }
    ctx.save();
    ctx.beginPath(); ctx.ellipse(ex, ey, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFDF6'; ctx.fill();
    ctx.clip();
    var ix = ex + lx * 9, iy = ey + ly * 7;
    ctx.beginPath(); ctx.arc(ix, iy, 15.5, 0, Math.PI * 2);
    ctx.fillStyle = '#4A6350'; ctx.fill();
    ctx.beginPath(); ctx.arc(ix, iy, 7.6, 0, Math.PI * 2);
    ctx.fillStyle = '#20302A'; ctx.fill();
    ctx.beginPath(); ctx.arc(ix - 5, iy - 5, 4.4, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF'; ctx.fill();
    ctx.restore();

    ctx.beginPath(); ctx.ellipse(ex, ey, rx, ry, 0, 0, Math.PI * 2);
    ctx.strokeStyle = c.ink; ctx.lineWidth = 5.5; ctx.stroke();
    // Lashes on the outer corner only — more flattering than a full fringe.
    ctx.beginPath();
    ctx.moveTo(ex + rx * 0.72, ey - ry * 0.62); ctx.lineTo(ex + rx * 1.1, ey - ry * 1.0);
    ctx.lineWidth = 4.6; ctx.stroke();
  }

  function brow(ctx, c, ex, ey, s, mood) {
    var lift = 10 * mood.joy - 4 * mood.hot;
    var tilt = (0.1 - 0.34 * mood.hot) * s;
    ctx.save();
    ctx.translate(ex, ey - 44 - lift);
    ctx.rotate(tilt);
    ctx.beginPath();
    ctx.moveTo(-24, 4); ctx.quadraticCurveTo(0, -7, 24, 2);
    ctx.strokeStyle = c.ink; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.stroke();
    ctx.restore();
  }

  function mouth(ctx, c, mood) {
    var mx = H.cx, my = H.cy + 104;
    var curve = lerp(5, 32, mood.joy) - 15 * mood.hot;
    var w = lerp(22, 34, mood.joy);
    ctx.beginPath();
    ctx.moveTo(mx - w, my);
    ctx.quadraticCurveTo(mx, my + curve, mx + w, my);
    ctx.strokeStyle = c.ink; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.stroke();
    if (mood.joy > 0.62) {           // a proper grin opens up
      ctx.beginPath();
      ctx.moveTo(mx - w, my);
      ctx.quadraticCurveTo(mx, my + curve, mx + w, my);
      ctx.quadraticCurveTo(mx, my + curve * 0.3, mx - w, my);
      ctx.fillStyle = c.lip; ctx.fill();
    }
  }

  /* ---------------- hair ---------------- */

  // A dome under the locks, so no parting ever shows the wall through it.
  function cap(ctx, hair) {
    var n = 0, hx = 0, hy = 0, sat = 0, lit = 0, vol = 0, curl = 0;
    for (var i = 0; i < hair.strands.length; i++) {
      var s = hair.strands[i];
      hx += Math.cos(s.hue * Math.PI / 180); hy += Math.sin(s.hue * Math.PI / 180);
      sat += s.sat; lit += s.lit; curl += s.curl; vol += Hair.volume(s); n++;
    }
    if (!n) return;
    var hue = (Math.atan2(hy / n, hx / n) * 180 / Math.PI + 360) % 360;
    var ex = 66 * (vol / n) + 30 * (curl / n) + 26;
    // The inner edge sits low on the forehead: that curve is the hairline, and
    // without it she reads as balding rather than as having her hair back.
    ctx.beginPath();
    ctx.ellipse(H.cx, H.cy, H.rx + ex * 0.86, H.ry + ex, 0, Math.PI * 0.84, Math.PI * 2.16);
    ctx.ellipse(H.cx, H.cy + 62, H.rx * 0.99, H.ry * 0.94, 0, Math.PI * 2.16, Math.PI * 0.84, true);
    ctx.closePath();
    ctx.fillStyle = hsl(hue, sat / n, (lit / n) * 0.78);
    ctx.fill();
    // A soft shadow where the hair meets the face.
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(H.cx, H.cy, H.rx - 3, H.ry - 3, 0, 0, Math.PI * 2);
    ctx.clip();
    var sh = ctx.createLinearGradient(0, H.cy - H.ry * 0.5, 0, H.cy + 10);
    sh.addColorStop(0, 'rgba(70,46,24,.34)'); sh.addColorStop(1, 'rgba(70,46,24,0)');
    ctx.fillStyle = sh;
    ctx.fillRect(H.cx - H.rx, H.cy - H.ry, H.rx * 2, H.ry);
    ctx.restore();
  }

  // One lock: a tapered ribbon, filled, outlined, with a highlight down its back.
  function lock(ctx, L, hair, c, w0) {
    w0 *= (1 - 0.34 * L.curl) * (0.82 + 0.3 * Hair.volume(L));
    var pts = Hair.strandPath(L, hair.time, []);
    var n = pts.length / 2;
    if (n < 3) return;
    var left = [], right = [];
    for (var i = 0; i < n; i++) {
      var x = pts[i * 2], y = pts[i * 2 + 1];
      var j = Math.min(n - 1, i + 1), k = Math.max(0, i - 1);
      var dx = pts[j * 2] - pts[k * 2], dy = pts[j * 2 + 1] - pts[k * 2 + 1];
      var m = Math.hypot(dx, dy) || 1;
      var px = -dy / m, py = dx / m;
      var u = i / (n - 1);
      // Narrow at the root, full through the body, drawn to a point at the tip.
      var w = w0 * Math.min(1, 0.45 + u * 5) * Math.pow(1 - u, 0.55);
      left.push(x + px * w, y + py * w);
      right.push(x - px * w, y - py * w);
    }
    ctx.beginPath();
    ctx.moveTo(left[0], left[1]);
    for (var a = 2; a < left.length; a += 2) ctx.lineTo(left[a], left[a + 1]);
    for (var b = right.length - 2; b >= 0; b -= 2) ctx.lineTo(right[b], right[b + 1]);
    ctx.closePath();

    var dim = L.back ? 0.78 : 1;
    var g = ctx.createLinearGradient(pts[0], pts[1], pts[pts.length - 2], pts[pts.length - 1]);
    g.addColorStop(0, hsl(L.hue, L.sat, L.lit * dim * 0.9));
    g.addColorStop(0.45, hsl(L.hue, L.sat, L.lit * dim * 1.14));
    g.addColorStop(1, hsl(L.hue, L.sat * 0.9, L.lit * dim * 0.82));
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = c.inkSoft; ctx.lineWidth = 2.6; ctx.stroke();

    // Gloss: a band of light down the upper half, strongest on well-glossed hair.
    if (L.shine > 0.1) {
      var cut = Math.max(3, Math.floor(n * 0.55));
      ctx.beginPath();
      for (var s2 = 0; s2 < cut; s2++) {
        var xx = pts[s2 * 2] * 0.62 + left[s2 * 2] * 0.38;
        var yy = pts[s2 * 2 + 1] * 0.62 + left[s2 * 2 + 1] * 0.38;
        if (s2 === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
      }
      ctx.strokeStyle = hsl(L.hue, Math.min(95, L.sat + 10), Math.min(93, L.lit * dim + 28));
      ctx.lineWidth = w0 * 0.42;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.2 + L.shine * 0.5;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Flyaways: the visible price of frizz.
    if (L.frizz > 0.26) {
      ctx.strokeStyle = hsl(L.hue, L.sat, L.lit * dim + 12, 0.75);
      ctx.lineWidth = 2.2;
      var fly = Math.round(L.frizz * 5);
      for (var f = 0; f < fly; f++) {
        var at = Math.floor((0.25 + 0.6 * Hair.hash(L.phase * 90, f)) * (n - 1));
        var sx = pts[at * 2], sy = pts[at * 2 + 1];
        var ang = Hair.hash(L.phase * 50, f + 9) * Math.PI * 2;
        var len = 14 + L.frizz * 26;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(sx + Math.cos(ang) * len * 0.6, sy + Math.sin(ang) * len * 0.6 - 6,
          sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
        ctx.stroke();
      }
    }
  }

  function hairLayer(ctx, hair, locks, back, c, w0) {
    for (var i = 0; i < locks.length; i++) {
      if (!!locks[i].back !== back) continue;
      lock(ctx, locks[i], hair, c, w0);
    }
  }

  /* ---------------- particles & the tool in hand ---------------- */

  function particles(ctx, list) {
    for (var i = 0; i < list.length; i++) {
      var p = list[i], a = Math.max(0, p.life / p.max);
      ctx.globalAlpha = a;
      if (p.kind === 'spark') {
        ctx.save();
        ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.beginPath();
        for (var k = 0; k < 8; k++) {
          var ang = -Math.PI / 2 + k * Math.PI / 4;
          var rr = k % 2 ? p.r * 0.32 : p.r;
          var xx = Math.cos(ang) * rr, yy = Math.sin(ang) * rr;
          if (k === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
        }
        ctx.closePath(); ctx.fillStyle = p.col; ctx.fill();
        ctx.restore();
      } else if (p.kind === 'puff') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * (1.8 - a), 0, Math.PI * 2);
        ctx.fillStyle = p.col; ctx.globalAlpha = a * 0.5; ctx.fill();
      } else if (p.kind === 'snip') {
        ctx.save();
        ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.beginPath();
        ctx.moveTo(-p.r * 2.4, 0);
        ctx.quadraticCurveTo(0, -p.r * 1.3, p.r * 2.4, 0);
        ctx.strokeStyle = p.col; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, p.r * 0.72, p.r, 0, 0, Math.PI * 2);
        ctx.fillStyle = p.col; ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  // The tool follows the hand, tipped the way it is travelling.
  function toolCursor(ctx, tool, x, y, angle, c, press) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle + Math.PI * 0.18);
    ctx.scale(1 + press * 0.12, 1 + press * 0.12);
    ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = c.ink;
    var body = { brush: c.pink, snip: '#C9CFD4', tonic: c.sage, curl: c.tomato,
      crimp: c.tomato, iron: c.tomato, colour: c.mustard, gloss: c.cream, wash: '#9FC3D8' }[tool] || c.cream;
    ctx.shadowColor = 'rgba(0,0,0,.28)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 7;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-16, -8, 86, 30, 14); else ctx.rect(-16, -8, 86, 30);
    ctx.fillStyle = body; ctx.fill(); ctx.shadowColor = 'transparent'; ctx.stroke();
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(54, -16, 54, 46, 14); else ctx.rect(54, -16, 54, 46);
    ctx.fillStyle = c.cream; ctx.fill(); ctx.stroke();
    if (tool === 'snip') {
      ctx.beginPath(); ctx.moveTo(60, -8); ctx.lineTo(104, 22);
      ctx.moveTo(60, 22); ctx.lineTo(104, -8); ctx.stroke();
    } else if (tool === 'crimp' || tool === 'iron') {
      ctx.beginPath(); ctx.moveTo(58, 7); ctx.lineTo(104, 7); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(81, 7, 13, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }

  /* ---------------- the whole picture ---------------- */

  function scene(ctx, hair, t, opts) {
    opts = opts || {};
    var c = THEMES[opts.theme === 'dark' ? 'dark' : 'light'];
    var view = opts.view || { y0: 0, y1: 1250 };
    var mood = opts.mood || { joy: 0.5, hot: 0, look: { x: H.cx, y: H.cy }, blink: 0 };
    var breath = Math.sin(t * 1.15) * 5;
    var bob = breath * 1.5 + Math.sin(t * 0.47) * 3;
    var locks = Hair.locks(hair, LOCKS);
    var w0 = 23;

    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    room(ctx, c, t, view);

    ctx.save(); ctx.translate(Math.sin(t * 0.47) * 2, bob);
    hairLayer(ctx, hair, locks, true, c, w0 * 1.3);
    ctx.restore();

    cape(ctx, c, breath);
    neck(ctx, c, bob);

    ctx.save(); ctx.translate(Math.sin(t * 0.47) * 2, bob);
    face(ctx, c, t, mood);
    cap(ctx, hair);
    hairLayer(ctx, hair, locks, false, c, w0);
    ctx.restore();

    if (opts.particles) particles(ctx, opts.particles);
    if (opts.pointer) {
      toolCursor(ctx, opts.tool, opts.pointer.x, opts.pointer.y,
        opts.pointer.angle || 0, c, opts.pointer.press || 0);
    }
    ctx.restore();
  }

  return {
    scene: scene, THEMES: THEMES, particles: particles, toolCursor: toolCursor,
    LOCKS: LOCKS, FLOOR: FLOOR
  };
});
