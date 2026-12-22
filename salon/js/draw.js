/* draw.js — paints the salon. Everything is drawn in the 1000x1333 stage space
   and scaled at the end, so the same code makes the canvas and the photo. */
(function (root, factory) {
  var api = factory(typeof require === 'function' ? require('./hair.js') : root.Hair);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Draw = api;
})(typeof self !== 'undefined' ? self : this, function (Hair) {
  'use strict';

  var H = Hair.HEAD;

  var THEMES = {
    light: {
      paper: '#F6EFE2', wall: '#E7DCC6', panel: '#DCE3D2',
      ink: '#2B3A2F', sage: '#7D9471', forest: '#3A5543',
      tomato: '#C9503C', mustard: '#E0A526', pink: '#D4918C',
      skin: '#F3DCC2', skinShade: '#E6C8A8', shelf: '#C9B693'
    },
    dark: {
      paper: '#1D2721', wall: '#243029', panel: '#2C3A31',
      ink: '#EFE6D4', sage: '#8BA37D', forest: '#9FBA90',
      tomato: '#D9634E', mustard: '#E6B646', pink: '#C98E8A',
      skin: '#E7CDB0', skinShade: '#CFAE8C', shelf: '#4A5B46'
    }
  };

  // A path stroked twice with a small fixed wobble, so edges look drawn by hand.
  function rough(ctx, pts, colour, width, seed) {
    for (var pass = 0; pass < 2; pass++) {
      ctx.beginPath();
      for (var i = 0; i < pts.length; i += 2) {
        var w = (Hair.hash(seed + pass * 13, i) - 0.5) * 2.6;
        var x = pts[i] + w, y = pts[i + 1] + (Hair.hash(seed + pass * 7, i + 1) - 0.5) * 2.6;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = colour;
      ctx.lineWidth = width * (pass ? 0.72 : 1);
      ctx.globalAlpha = pass ? 0.5 : 1;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function ellipsePts(cx, cy, rx, ry, from, to, steps) {
    var pts = [];
    for (var i = 0; i <= steps; i++) {
      var a = from + (to - from) * (i / steps);
      pts.push(cx + rx * Math.cos(a), cy + ry * Math.sin(a));
    }
    return pts;
  }

  function background(ctx, c, t) {
    ctx.fillStyle = c.paper;
    ctx.fillRect(0, 0, Hair.STAGE_W, Hair.STAGE_H);

    // Wall panel behind the chair.
    ctx.fillStyle = c.wall;
    ctx.fillRect(0, 0, Hair.STAGE_W, 960);

    // The mirror: a rounded arch with warm bulbs down each side.
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(250, 960); ctx.lineTo(250, 400);
    ctx.arc(500, 400, 250, Math.PI, 0);
    ctx.lineTo(750, 960); ctx.closePath();
    ctx.fillStyle = c.panel; ctx.fill();
    ctx.strokeStyle = c.ink; ctx.lineWidth = 7; ctx.stroke();
    ctx.restore();

    for (var i = 0; i < 7; i++) {
      var a = Math.PI + (Math.PI * 0.5) * (i / 6);
      var bx = 500 + 288 * Math.cos(a), by = 400 + 288 * Math.sin(a);
      bulb(ctx, c, bx, by, t, i);
      bulb(ctx, c, 1000 - bx, by, t, i + 7);
    }

    // Shelf with three bottles, because every salon has one.
    ctx.fillStyle = c.shelf; ctx.fillRect(40, 700, 170, 14);
    ctx.strokeStyle = c.ink; ctx.lineWidth = 5; ctx.strokeRect(40, 700, 170, 14);
    bottle(ctx, c, 70, 700, c.tomato, 56);
    bottle(ctx, c, 118, 700, c.mustard, 74);
    bottle(ctx, c, 166, 700, c.pink, 48);

    // Potted monstera on the other side.
    plant(ctx, c, 880, 740);
  }

  function bulb(ctx, c, x, y, t, i) {
    var glow = 0.75 + 0.25 * Math.sin(t * 1.6 + i * 0.9);
    ctx.beginPath(); ctx.arc(x, y, 19, 0, Math.PI * 2);
    ctx.fillStyle = c.mustard; ctx.globalAlpha = glow; ctx.fill(); ctx.globalAlpha = 1;
    ctx.strokeStyle = c.ink; ctx.lineWidth = 5; ctx.stroke();
  }

  function bottle(ctx, c, x, y, fill, h) {
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(x - 15, y - h, 30, h, 8) : ctx.rect(x - 15, y - h, 30, h);
    ctx.fillStyle = fill; ctx.fill();
    ctx.strokeStyle = c.ink; ctx.lineWidth = 5; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 6, y - h); ctx.lineTo(x - 6, y - h - 14);
    ctx.lineTo(x + 6, y - h - 14); ctx.lineTo(x + 6, y - h);
    ctx.stroke();
  }

  function plant(ctx, c, x, y) {
    ctx.strokeStyle = c.ink; ctx.lineWidth = 5;
    for (var i = -2; i <= 2; i++) {
      var tipx = x + i * 50, tipy = y - 150 + Math.abs(i) * 16;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + i * 30, y - 80, tipx, tipy + 26);
      ctx.stroke();
      // A split monstera leaf: long, tilted, with a midrib and two notches.
      ctx.save();
      ctx.translate(tipx, tipy); ctx.rotate(i * 0.3);
      ctx.beginPath(); ctx.ellipse(0, 0, 25, 38, 0, 0, Math.PI * 2);
      ctx.fillStyle = c.sage; ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 34); ctx.lineTo(0, -30);
      ctx.moveTo(0, 6); ctx.lineTo(16, -6);
      ctx.moveTo(0, 16); ctx.lineTo(-16, 6);
      ctx.lineWidth = 4; ctx.stroke(); ctx.lineWidth = 5;
      ctx.restore();
    }
    ctx.beginPath();
    ctx.moveTo(x - 46, y); ctx.lineTo(x + 46, y);
    ctx.lineTo(x + 34, y + 76); ctx.lineTo(x - 34, y + 76); ctx.closePath();
    ctx.fillStyle = c.tomato; ctx.fill(); ctx.stroke();
  }

  function body(ctx, c) {
    // Shoulders and cardigan.
    ctx.beginPath();
    ctx.moveTo(210, Hair.STAGE_H);
    ctx.quadraticCurveTo(250, 880, 420, 822);
    ctx.lineTo(580, 822);
    ctx.quadraticCurveTo(750, 880, 790, Hair.STAGE_H);
    ctx.closePath();
    ctx.fillStyle = c.sage; ctx.fill();
    ctx.strokeStyle = c.ink; ctx.lineWidth = 7; ctx.stroke();
    // Collar.
    ctx.beginPath();
    ctx.moveTo(430, 828); ctx.quadraticCurveTo(500, 900, 570, 828);
    ctx.strokeStyle = c.ink; ctx.lineWidth = 6; ctx.stroke();
    // Neck.
    ctx.beginPath();
    ctx.moveTo(445, 700); ctx.lineTo(445, 836);
    ctx.lineTo(555, 836); ctx.lineTo(555, 700); ctx.closePath();
    ctx.fillStyle = c.skinShade; ctx.fill(); ctx.stroke();
  }

  function face(ctx, c, t) {
    ctx.beginPath();
    ctx.ellipse(H.cx, H.cy, H.rx, H.ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = c.skin; ctx.fill();
    ctx.strokeStyle = c.ink; ctx.lineWidth = 7; ctx.stroke();

    // Ears.
    for (var side = -1; side <= 1; side += 2) {
      ctx.beginPath();
      ctx.ellipse(H.cx + side * H.rx * 0.98, H.cy + 24, 22, 32, 0, 0, Math.PI * 2);
      ctx.fillStyle = c.skin; ctx.fill(); ctx.stroke();
    }

    // Eyes — closed and content, with lashes. They blink open now and then.
    var open = (Math.sin(t * 0.5) > 0.985) ? 0 : 1;
    ctx.lineCap = 'round';
    for (var s = -1; s <= 1; s += 2) {
      var ex = H.cx + s * 58, ey = H.cy + 26;
      ctx.beginPath();
      if (open) ctx.arc(ex, ey, 22, Math.PI * 0.08, Math.PI * 0.92);
      else ctx.arc(ex, ey + 6, 20, Math.PI * 1.1, Math.PI * 1.9);
      ctx.strokeStyle = c.ink; ctx.lineWidth = 7; ctx.stroke();
      for (var l = -1; l <= 1; l++) {
        ctx.beginPath();
        ctx.moveTo(ex + s * 20 + l * 8, ey + 4);
        ctx.lineTo(ex + s * 30 + l * 10, ey + (l === 0 ? 14 : 10));
        ctx.lineWidth = 4.5; ctx.stroke();
      }
    }

    // Blush.
    for (var b = -1; b <= 1; b += 2) {
      ctx.beginPath();
      ctx.ellipse(H.cx + b * 96, H.cy + 70, 30, 18, 0, 0, Math.PI * 2);
      ctx.fillStyle = c.pink; ctx.globalAlpha = 0.65; ctx.fill(); ctx.globalAlpha = 1;
    }
    // Freckles.
    for (var f = 0; f < 8; f++) {
      var fx = H.cx + (Hair.hash(f, 2) - 0.5) * 150;
      var fy = H.cy + 62 + (Hair.hash(f, 5) - 0.5) * 24;
      ctx.beginPath(); ctx.arc(fx, fy, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = c.ink; ctx.globalAlpha = 0.45; ctx.fill(); ctx.globalAlpha = 1;
    }
    // Nose and mouth.
    ctx.beginPath();
    ctx.moveTo(H.cx - 6, H.cy + 58); ctx.quadraticCurveTo(H.cx + 4, H.cy + 70, H.cx - 6, H.cy + 76);
    ctx.strokeStyle = c.ink; ctx.lineWidth = 5; ctx.stroke();
    ctx.beginPath();
    ctx.arc(H.cx, H.cy + 96, 26, Math.PI * 0.15, Math.PI * 0.85);
    ctx.lineWidth = 6; ctx.stroke();
  }

  // A filled shell over the skull, so no gap between strands shows the wall.
  function cap(ctx, hair, c) {
    var n = 0, hx = 0, hy = 0, sat = 0, lit = 0, vol = 0, curl = 0;
    for (var i = 0; i < hair.strands.length; i++) {
      var s = hair.strands[i];
      var rad = s.hue * Math.PI / 180;
      hx += Math.cos(rad); hy += Math.sin(rad);
      sat += s.sat; lit += s.lit; curl += s.curl; vol += Hair.volume(s);
      n++;
    }
    if (!n) return;
    var hue = (Math.atan2(hy / n, hx / n) * 180 / Math.PI + 360) % 360;
    // Reach just past the outermost strand, including the lift that curl adds,
    // so no parting ever shows the wall through the gap.
    var ex = 58 * (vol / n) + 30 * (curl / n) + 22;
    var from = Math.PI * 0.88, to = Math.PI * 2.12;
    ctx.beginPath();
    ctx.ellipse(H.cx, H.cy, H.rx + ex * 0.85, H.ry + ex, 0, from, to);
    ctx.ellipse(H.cx, H.cy, H.rx - 5, H.ry - 5, 0, to, from, true);
    ctx.closePath();
    ctx.fillStyle = 'hsl(' + hue.toFixed(1) + ' ' + (sat / n).toFixed(0) + '% ' + ((lit / n) * 0.82).toFixed(0) + '%)';
    ctx.fill();
  }

  function strands(ctx, hair, back, c) {
    var pts = [];
    for (var i = 0; i < hair.strands.length; i++) {
      var s = hair.strands[i];
      if (!!s.back !== back) continue;
      Hair.strandPath(s, hair.time, pts);
      var lit = back ? s.lit * 0.78 : s.lit;
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      for (var p = 0; p < pts.length; p += 2) {
        if (p === 0) ctx.moveTo(pts[p], pts[p + 1]); else ctx.lineTo(pts[p], pts[p + 1]);
      }
      ctx.strokeStyle = 'hsl(' + s.hue.toFixed(1) + ' ' + s.sat.toFixed(0) + '% ' + lit.toFixed(0) + '%)';
      ctx.lineWidth = back ? 14 : 9.5;
      ctx.stroke();
      // Highlight along the top third, strongest on well-glossed hair.
      if (s.shine > 0.12) {
        var cut = Math.max(4, Math.floor(pts.length * 0.3 / 2) * 2);
        ctx.beginPath();
        for (var q = 0; q < cut; q += 2) {
          if (q === 0) ctx.moveTo(pts[q], pts[q + 1]); else ctx.lineTo(pts[q], pts[q + 1]);
        }
        ctx.strokeStyle = 'hsl(' + s.hue.toFixed(1) + ' ' + Math.min(95, s.sat + 8).toFixed(0) + '% ' + Math.min(92, lit + 26).toFixed(0) + '%)';
        ctx.lineWidth = (back ? 5 : 3.6) * (0.5 + s.shine);
        ctx.globalAlpha = 0.16 + s.shine * 0.46;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
  }

  function scene(ctx, hair, t, opts) {
    opts = opts || {};
    var c = THEMES[opts.theme === 'dark' ? 'dark' : 'light'];
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    background(ctx, c, t);
    strands(ctx, hair, true, c);
    body(ctx, c);
    face(ctx, c, t);
    cap(ctx, hair, c);
    strands(ctx, hair, false, c);
    if (opts.pointer) {
      ctx.beginPath();
      ctx.arc(opts.pointer.x, opts.pointer.y, opts.pointer.r, 0, Math.PI * 2);
      ctx.strokeStyle = c.tomato; ctx.lineWidth = 5;
      ctx.setLineDash([14, 12]); ctx.globalAlpha = 0.85;
      ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  return { scene: scene, THEMES: THEMES, rough: rough, ellipsePts: ellipsePts };
});
