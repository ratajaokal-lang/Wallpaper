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
  var LOCKS = 46, FRINGE_LOCKS = 16;
  /* How the hair is drawn, as opposed to what shape it is.
       texture — strand lines, lock seams, crown scribble (what shipped)
       ink     — flat colour inside one bold outline, like the character's art
       soft    — painted gradient, no lines, broad soft light */
  var LOOK = 'texture';
  function setLook(n) { LOOK = n; }
  var FLOOR = 1010;

  /* The client is a painted sprite rather than canvas ovals: a face assembled
     from ellipses always lands in the uncanny valley. Her skull is fitted to
     Hair.HEAD so the procedural hair still roots in the right place, and the
     drawn face below stays as the fallback until the art loads. */
  var SPRITE = { x: 288.9, y: 252.4, w: 423, h: 581.5 };
  // Three paintings of the same face, cropped onto the same landmarks so she
  // does not jump between them. The build script rewrites these paths when it
  // inlines the art for the single-file export.
  var ART_FILES = { base: 'art/client.webp', happy: 'art/happy.webp', wince: 'art/wince.webp' };
  var art = { base: null, happy: null, wince: null };
  var wigs = {};                       // style key -> painted hair image
  function loadArt() {
    if (typeof Image === 'undefined') return null;
    Object.keys(ART_FILES).forEach(function (key) {
      var i = new Image();
      i.decoding = 'async';
      i.onload = function () { art[key] = i; };
      i.src = ART_FILES[key];
    });
    if (typeof Styles !== 'undefined') {
      Styles.STYLES.forEach(function (st) {
        var i = new Image();
        i.decoding = 'async';
        i.onload = function () { wigs[st.key] = i; };
        i.src = st.src;
      });
    }
    return art;
  }

  /* The art is painted in a pale neutral so it can be dyed. Multiplying a
     colour through it keeps every brush stroke and shadow the illustrator put
     there and only moves the hue — far better than flooding it flat. The
     result is cached, because doing this to a 768px image every frame is not
     affordable; it is redone only when the colour has actually moved. */
  var tintCache = {};
  var tintOrder = [];
  function tinted(key, img, hue, sat, lit, damage) {
    var h = Math.round(hue / 4) * 4, sa = Math.round(sat / 5) * 5;
    var li = Math.round(lit / 3) * 3, dm = Math.round(damage * 4);
    var id = key + '|' + h + '|' + sa + '|' + li + '|' + dm;
    var hit = tintCache[id];
    if (hit) return hit;
    var c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    var q = c.getContext('2d');
    q.drawImage(img, 0, 0);
    q.globalCompositeOperation = 'multiply';
    // scorched hair goes dull and a little darker, whatever colour it is
    q.fillStyle = hsl(h, sa * (1 - 0.3 * damage), li * (1 - 0.18 * damage));
    q.fillRect(0, 0, c.width, c.height);
    q.globalCompositeOperation = 'destination-in';
    q.drawImage(img, 0, 0);
    tintCache[id] = c;
    tintOrder.push(id);
    while (tintOrder.length > 10) delete tintCache[tintOrder.shift()];
    return c;
  }

  /* Where a style sits on her head, in stage units. */
  function place(st, img) {
    var s = st.scale * (Styles.SRC_W / img.width);
    return { x: H.cx - st.cx * st.scale, y: st.dy, w: img.width * s, h: img.height * s };
  }

  var shown = null, fading = null, mix = 1;
  function paintedHair(ctx, hair, stats, dt) {
    if (typeof Styles === 'undefined') return false;
    var want = Styles.pick(stats);
    if (!wigs[want.key]) return false;
    if (!shown) { shown = want; mix = 1; }
    if (want.key !== shown.key) { fading = shown; shown = want; mix = 0; }
    mix = Math.min(1, mix + (dt || 1 / 60) * 4);     // ~a quarter second to swap

    function lay(st, alpha) {
      var img = wigs[st.key];
      if (!img || alpha <= 0.004) return;
      var p = place(st, img);
      var t = tinted(st.key, img, stats.hue, stats.sat == null ? 40 : stats.sat,
        stats.lit == null ? 32 : stats.lit, stats.damage || 0);
      ctx.globalAlpha = alpha;
      // Frizz shows as a soft halo of stray hair around the silhouette.
      if (stats.frizz > 0.3) {
        var g2 = (stats.frizz - 0.3) * 0.5;
        ctx.globalAlpha = alpha * g2 * 0.5;
        ctx.drawImage(t, p.x - p.w * 0.012, p.y - p.h * 0.012, p.w * 1.024, p.h * 1.024);
        ctx.globalAlpha = alpha;
      }
      ctx.drawImage(t, p.x, p.y, p.w, p.h);
      // Gloss: a soft band of light across the crown.
      if (stats.shine > 0.3) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = alpha * (stats.shine - 0.3) * 0.5;
        var sheen = ctx.createLinearGradient(0, p.y + p.h * 0.1, 0, p.y + p.h * 0.42);
        sheen.addColorStop(0, 'rgba(255,255,255,0)');
        sheen.addColorStop(0.5, 'rgba(255,250,235,1)');
        sheen.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = sheen;
        ctx.globalCompositeOperation = 'source-atop';
        ctx.fillRect(p.x, p.y + p.h * 0.1, p.w, p.h * 0.32);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }

    if (fading && mix < 1) lay(fading, 1 - mix);
    lay(shown, mix);
    if (mix >= 1) fading = null;
    return true;
  }
  function resetHairFade() { shown = null; fading = null; mix = 1; }

  /* She is painted, so she cannot be posed; instead the three paintings are
     cross-faded. Heat wins over a good match: a scorched client is not
     pleased about the colour. */
  function client(ctx, mood) {
    ctx.drawImage(art.base, SPRITE.x, SPRITE.y, SPRITE.w, SPRITE.h);
    var hurt = clamp((mood.hot - 0.3) / 0.26, 0, 1);
    var glad = clamp((mood.joy - 0.58) / 0.24, 0, 1) * (1 - hurt);
    if (art.wince && hurt > 0.01) {
      ctx.globalAlpha = hurt;
      ctx.drawImage(art.wince, SPRITE.x, SPRITE.y, SPRITE.w, SPRITE.h);
    }
    if (art.happy && glad > 0.01) {
      ctx.globalAlpha = glad;
      ctx.drawImage(art.happy, SPRITE.x, SPRITE.y, SPRITE.w, SPRITE.h);
    }
    ctx.globalAlpha = 1;
  }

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
  /* Memoised, and quantised to whole degrees and percents. Building and
     parsing one of these strings per strand per frame was costing more than
     all the geometry in the renderer together. */
  var colours = {};
  function hsl(h, s, l, a) {
    var hi = Math.round(h), si = Math.round(clamp(s, 0, 100)), li = Math.round(clamp(l, 0, 100));
    var key = a == null ? hi + '|' + si + '|' + li : hi + '|' + si + '|' + li + '|' + a;
    var hit = colours[key];
    if (hit) return hit;
    return (colours[key] = 'hsl(' + hi + ' ' + si + '% ' + li + '%' +
      (a == null ? '' : ' / ' + a) + ')');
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
    ctx.quadraticCurveTo(200, 866, 416, 792);
    ctx.lineTo(584, 792);
    ctx.quadraticCurveTo(800, 866, 890, 1420);
    ctx.closePath();
    var g = ctx.createLinearGradient(0, 810, 0, 1240);
    g.addColorStop(0, c.sage); g.addColorStop(1, c.sageDark);
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = c.ink; ctx.lineWidth = 6.5; ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(422, 800); ctx.quadraticCurveTo(500, 876, 578, 800);
    ctx.lineWidth = 5.5; ctx.stroke();
    // Folds.
    ctx.strokeStyle = c.inkSoft; ctx.lineWidth = 4;
    [[330, 880], [500, 906], [670, 880]].forEach(function (p) {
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

  // Average colour of the locks on one side of the head.
  function tone(sel) {
    var n = 0, hx = 0, hy = 0, sat = 0, lit = 0, shine = 0, frizz = 0;
    for (var i = 0; i < sel.length; i++) {
      var L = sel[i];
      hx += Math.cos(L.hue * Math.PI / 180); hy += Math.sin(L.hue * Math.PI / 180);
      sat += L.sat; lit += L.lit; shine += L.shine; frizz += L.frizz; n++;
    }
    if (!n) return null;
    return {
      hue: (Math.atan2(hy / n, hx / n) * 180 / Math.PI + 360) % 360,
      sat: sat / n, lit: lit / n, shine: shine / n, frizz: frizz / n
    };
  }

  // One lock as a tapered ribbon, appended to whatever path is open.
  function ribbon(ctx, L, hair, w0, pts) {
    if (!pts) pts = Hair.strandPath(L, hair.time, []);
    var n = pts.length / 2;
    if (n < 3) return null;
    var w = w0 * (1 - 0.26 * L.curl) * (0.8 + 0.32 * Hair.volume(L));
    var lx = [], ly = [], rx = [], ry = [];
    for (var i = 0; i < n; i++) {
      var x = pts[i * 2], y = pts[i * 2 + 1];
      var j = Math.min(n - 1, i + 1), k = Math.max(0, i - 1);
      var dx = pts[j * 2] - pts[k * 2], dy = pts[j * 2 + 1] - pts[k * 2 + 1];
      var m = Math.hypot(dx, dy) || 1, px = -dy / m, py = dx / m;
      var u = i / (n - 1);
      var t = w * Math.min(1, 0.5 + u * 5) * Math.pow(1 - u, 0.85);
      lx.push(x + px * t); ly.push(y + py * t);
      rx.push(x - px * t); ry.push(y - py * t);
    }
    ctx.moveTo(lx[0], ly[0]);
    for (var a = 1; a < n; a++) ctx.lineTo(lx[a], ly[a]);
    for (var b = n - 1; b >= 0; b--) ctx.lineTo(rx[b], ry[b]);
    ctx.closePath();
    return pts;
  }

  // The scalp dome, so no parting ever shows the wall through it. Its inner
  // edge is the hairline, low on the forehead.
  function capPath(ctx, hair) {
    var n = 0, vol = 0, curl = 0;
    for (var i = 0; i < hair.strands.length; i++) {
      vol += Hair.volume(hair.strands[i]); curl += hair.strands[i].curl; n++;
    }
    var ex = 18 + 30 * (vol / n) + 20 * (curl / n);
    var rx = H.rx + ex * 0.86, ry = H.ry + ex;
    // Not a clean ellipse: a perfectly smooth crown is the single thing that
    // makes this read as a swimming cap. The wobble is fixed, not animated.
    var from = Math.PI * 0.84, to = Math.PI * 2.16, steps = 60;
    for (var k = 0; k <= steps; k++) {
      var a = from + (to - from) * (k / steps);
      var r = 1 + 0.052 * Math.sin(a * 3 + 1.1) + 0.03 * Math.sin(a * 6.3 + 2.4) +
        0.018 * Math.sin(a * 11.4 + 0.4);
      var x = H.cx + rx * r * Math.cos(a), y = H.cy + ry * r * Math.sin(a);
      if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.ellipse(H.cx, H.cy + 62, H.rx * 0.99, H.ry * 0.94, 0, Math.PI * 2.16, Math.PI * 0.84, true);
    ctx.closePath();
    return { rx: rx, ry: ry, ex: ex };
  }

  /* Hair is drawn as ONE mass per layer, not as a stack of separate ribbons:
     overlapping outlines read as scribble, a single silhouette reads as hair.
     The path is stroked first and filled second, so only the outer half of the
     stroke survives and the seams between locks never show. */
  var SHADES = 7, BUCKETS = SHADES * 12;
  var bucket = [];
  for (var bq = 0; bq < BUCKETS; bq++) bucket.push({ n: 0, idx: [] });
  var buf = [];
  function hairMass(ctx, hair, locks, part, c, w0) {
    var back = part === 'back', fringe = part === 'fringe';
    var sel = [], i;
    for (i = 0; i < locks.length; i++) {
      if (fringe || !!locks[i].back === back) sel.push(locks[i]);
    }
    var T = tone(sel);
    if (!T) return;
    var dim = back ? 0.76 : 1;
    var dark = hsl(T.hue, Math.min(96, T.sat + 8), T.lit * dim * 0.42);

    /* Each lock's geometry is laid out once a frame and reused for the
       silhouette, the clip and the seams; recomputing it per pass cost more
       than everything else in the renderer put together. */
    var paths = [];
    for (i = 0; i < sel.length; i++) paths.push(Hair.strandPath(sel[i], hair.time, []));

    var dome = null;
    ctx.beginPath();
    for (i = 0; i < sel.length; i++) ribbon(ctx, sel[i], hair, w0, paths[i]);
    if (part === 'front') dome = capPath(ctx, hair);

    ctx.strokeStyle = LOOK === 'soft' ? hsl(T.hue, T.sat * 0.7, T.lit * dim * 0.6) : dark;
    ctx.lineWidth = LOOK === 'ink' ? 13 : LOOK === 'soft' ? 4 : 8;
    ctx.lineJoin = 'round'; ctx.stroke();

    var top = H.cy - H.ry - 110, bottom = H.cy + 420;
    var g = ctx.createLinearGradient(0, top, 0, bottom);
    g.addColorStop(0, hsl(T.hue, T.sat * 0.92, T.lit * dim * 1.22));
    g.addColorStop(0.34, hsl(T.hue, T.sat, T.lit * dim));
    g.addColorStop(1, hsl(T.hue, T.sat * 0.88, T.lit * dim * 0.68));
    ctx.fillStyle = g; ctx.fill();

    ctx.save();
    ctx.clip();          // the path from the fill is still current

    /* The fill above is one averaged colour across the whole layer, which made
       dyeing one side recolour the entire head. Each lock is now laid down in
       its own colour inside the silhouette, and the shading goes over the top
       as light rather than as hue, so a half-finished dye reads as half done. */
    for (i = 0; i < sel.length; i++) {
      ctx.beginPath();
      ribbon(ctx, sel[i], hair, w0 * 1.08, paths[i]);
      ctx.fillStyle = hsl(sel[i].hue, sel[i].sat, sel[i].lit * dim);
      ctx.fill();
    }
    var shade = ctx.createLinearGradient(0, top, 0, bottom);
    shade.addColorStop(0, 'rgba(255,248,232,.26)');
    shade.addColorStop(0.36, 'rgba(255,248,232,0)');
    shade.addColorStop(1, 'rgba(26,16,8,.3)');
    ctx.fillStyle = shade;
    ctx.fillRect(H.cx - 520, top, 1040, bottom - top);

    function trace(p) {
      ctx.beginPath(); ctx.moveTo(p[0], p[1]);
      for (var q = 2; q < p.length; q += 2) ctx.lineTo(p[q], p[q + 1]);
      ctx.stroke();
    }

    // Where the locks meet, drawn from inside so the silhouette stays whole.
    if (LOOK === 'texture') {
      ctx.strokeStyle = hsl(T.hue, T.sat, T.lit * dim * 0.58);
      ctx.globalAlpha = 0.3; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      for (i = 0; i < sel.length; i++) trace(paths[i]);
    }

    /* Every strand of the front layer, drawn fine and faint over the mass.
       The mass alone is a flat shape; hair is made of hairs, and this puts
       them back without returning to a scribble of outlined ribbons. The back
       layer is skipped: it sits behind her head, where none of this shows. */
    /* Every strand of this layer, drawn fine and faint over the mass: the mass
       alone is a flat shape, and hair is made of hairs. Setting a stroke style
       costs ~18x what the stroke itself does, so strands are bucketed by the
       style they want and each bucket is laid down as one path, one stroke —
       a few style changes a frame instead of two hundred. */
    var all = LOOK === 'ink' ? [] : hair.strands;
    for (var b2 = 0; b2 < BUCKETS; b2++) { bucket[b2].n = 0; }
    for (i = 0; i < all.length; i++) {
      if (!!all[i].fringe !== fringe) continue;
      if (!fringe && (all[i].depth > 0.52) !== back) continue;
      var v2 = Hair.hash(all[i].phase * 37, i);
      // bucketed by shade AND by hue, so a dyed patch keeps its own colour
      var bi = (((all[i].hue / 30) | 0) % 12) * SHADES + Math.min(SHADES - 1, (v2 * SHADES) | 0);
      bucket[bi].idx[bucket[bi].n++] = i;
    }
    for (b2 = 0; b2 < BUCKETS; b2++) {
      var B = bucket[b2];
      if (!B.n) continue;
      var vary = ((b2 % SHADES) + 0.5) / SHADES;
      ctx.beginPath();
      var hs = 0, hc = 0, ss = 0, ls = 0;
      for (var m = 0; m < B.n; m++) {
        var S = all[B.idx[m]];
        hc += Math.cos(S.hue * Math.PI / 180); hs += Math.sin(S.hue * Math.PI / 180);
        ss += S.sat; ls += S.lit;
        var sp = Hair.strandPath(S, hair.time, buf);
        ctx.moveTo(sp[0], sp[1]);
        for (var r2 = 2; r2 < sp.length; r2 += 2) ctx.lineTo(sp[r2], sp[r2 + 1]);
      }
      ctx.strokeStyle = hsl((Math.atan2(hs / B.n, hc / B.n) * 180 / Math.PI + 360) % 360,
        (ss / B.n) * (0.84 + 0.3 * vary), (ls / B.n) * dim * (0.58 + 0.78 * vary));
      ctx.lineWidth = (0.75 + 1.6 * vary) * (LOOK === 'soft' ? 1.5 : 1);
      ctx.globalAlpha = (0.18 + 0.38 * vary) * (LOOK === 'soft' ? 0.3 : 1);
      ctx.stroke();
    }

    // Texture across the crown. The lock seams above only exist where a lock
    // hangs, so without these the top of the head is a bare gradient.
    if (!back && dome && LOOK === 'texture') {
      ctx.strokeStyle = hsl(T.hue, T.sat, T.lit * 0.5);
      ctx.lineCap = 'round';
      for (var band = 0; band < 4; band++) {       // batched, same reason
        ctx.beginPath();
        for (var z = band; z < 80; z += 4) {
          var za = Math.PI * 0.86 + Math.PI * 1.28 * Hair.hash(z, 13);
          var zr = 0.26 + 0.78 * Hair.hash(z, 17);
          var zl = Math.PI * (0.05 + 0.2 * Hair.hash(z, 23));
          ctx.moveTo(H.cx + dome.rx * zr * Math.cos(za), H.cy + dome.ry * zr * Math.sin(za));
          ctx.ellipse(H.cx, H.cy, dome.rx * zr, dome.ry * zr, 0, za, za + zl);
        }
        ctx.globalAlpha = 0.05 + 0.04 * band;
        ctx.lineWidth = 1.4 + 1.1 * band;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    if (!back && dome) {
      // The band of light hair actually has: broken into strokes that follow
      // the locks. One unbroken arc reads as wet plastic.
      ctx.globalAlpha = (0.07 + T.shine * 0.17) * (LOOK === 'soft' ? 0.75 : 1);
      ctx.strokeStyle = hsl(T.hue, Math.min(90, T.sat + 4), Math.min(93, T.lit + 24));
      ctx.lineCap = 'round';
      var segs = [[1.12, 1.30], [1.34, 1.49], [1.55, 1.63], [1.70, 1.80]];
      for (var v = 0; v < segs.length; v++) {
        ctx.lineWidth = (10 + T.shine * 9) * (1 - v * 0.17) *
          (LOOK === 'ink' ? 1.5 : LOOK === 'soft' ? 3.2 : 1);
        ctx.beginPath();
        ctx.ellipse(H.cx, H.cy - 14, dome.rx * 0.76, dome.ry * 0.8, 0,
          Math.PI * segs[v][0], Math.PI * segs[v][1]);
        ctx.stroke();
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;

    if (back) return;

    // Frizz escapes the silhouette: the only strands drawn as strands.
    if (T.frizz > 0.22) {
      ctx.strokeStyle = hsl(T.hue, T.sat, T.lit * dim + 10);
      ctx.globalAlpha = 0.6; ctx.lineWidth = 1.9; ctx.lineCap = 'round';
      for (i = 0; i < sel.length; i++) {
        var L = sel[i];
        if (L.frizz < 0.22) continue;
        var pp = paths[i];
        var nn = pp.length / 2;
        var fly = Math.round(L.frizz * 4);
        for (var f = 0; f < fly; f++) {
          var at = Math.floor((0.3 + 0.6 * Hair.hash(L.phase * 90, f)) * (nn - 1));
          var sx = pp[at * 2], sy = pp[at * 2 + 1];
          var ang = Hair.hash(L.phase * 50, f + 9) * Math.PI * 2;
          var len = 12 + L.frizz * 24;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.quadraticCurveTo(sx + Math.cos(ang) * len * 0.6, sy + Math.sin(ang) * len * 0.6 - 5,
            sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    }

    // A few fine hairs over the hairline, so it is not a drawn-on arc.
    ctx.save();
    ctx.strokeStyle = hsl(T.hue, T.sat * 0.9, T.lit * 0.6);
    ctx.lineCap = 'round';
    for (var w = 0; LOOK === 'texture' && w < 22; w++) {
      var a2 = Math.PI * 1.1 + (Math.PI * 0.8) * (w / 21);
      var hx2 = H.cx + H.rx * 0.985 * Math.cos(a2);
      var hy2 = H.cy + 62 + H.ry * 0.93 * Math.sin(a2);
      var len2 = 4 + Hair.hash(w, 3) * 9;
      var drift = (Hair.hash(w, 7) - 0.5) * 14;
      ctx.lineWidth = 1.2 + Hair.hash(w, 11) * 1.4;
      ctx.globalAlpha = 0.14 + Hair.hash(w, 5) * 0.22;
      ctx.beginPath();
      ctx.moveTo(hx2, hy2 - 5);
      ctx.quadraticCurveTo(hx2 + drift * 0.4, hy2 + len2 * 0.6, hx2 + drift, hy2 + len2);
      ctx.stroke();
    }
    ctx.restore();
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
    var bangs = Hair.locks(hair, FRINGE_LOCKS, 'fringe');
    if (!Hair.stats) throw new Error('hair.js must load before draw.js');
    var w0 = 26;

    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    room(ctx, c, t, view);

    var stats = opts.stats || Hair.stats(hair);
    var painted = typeof Styles !== 'undefined' && Styles.pick(stats) &&
      wigs[Styles.pick(stats).key];

    ctx.save(); ctx.translate(Math.sin(t * 0.47) * 2, bob);
    if (!painted) hairMass(ctx, hair, locks, 'back', c, w0 * 1.35);
    ctx.restore();

    if (!art.base) neck(ctx, c, bob);
    cape(ctx, c, breath);

    ctx.save(); ctx.translate(Math.sin(t * 0.47) * 2, bob);
    if (art.base) client(ctx, mood); else face(ctx, c, t, mood);
    if (painted) {
      paintedHair(ctx, hair, stats, opts.dt);
    } else {
      hairMass(ctx, hair, locks, 'front', c, w0);
      // The fringe is the frontmost layer: it lies on the forehead, over her.
      if (bangs.length) hairMass(ctx, hair, bangs, 'fringe', c, w0 * 0.74);
    }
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
    loadArt: loadArt, SPRITE: SPRITE, LOCKS: LOCKS, FLOOR: FLOOR,
    setLook: setLook, resetHairFade: resetHairFade
  };
});
