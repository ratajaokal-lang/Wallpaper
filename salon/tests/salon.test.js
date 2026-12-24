'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Hair = require('../js/hair.js');
const Clients = require('../js/clients.js');
const Styles = require('../js/styles.js');

function freshRnd(seed) {
  let r = seed;
  return () => { r = (r * 1103515245 + 12345) % 2147483648; return r / 2147483648; };
}
// A point that is reliably on the hair: down the left side, clear of the face.
const ON_HAIR = [300, 620];
function stroke(hair, tool, n, opts) {
  for (let i = 0; i < n; i++) Hair.applyTool(hair, tool, ON_HAIR[0], ON_HAIR[1], 152, 0.028, opts);
  return Hair.stats(hair);
}

test('hue distance wraps around the colour wheel', () => {
  assert.strictEqual(Hair.hueDistance(10, 350), 20);
  assert.strictEqual(Hair.hueDistance(350, 10), 20);
  assert.strictEqual(Hair.hueDistance(0, 180), 180);
  assert.ok(Math.abs(Hair.hueLerp(350, 10, 0.5) - 0) < 1e-9);
});

test('every strand stays inside its limits however hard a tool is used', () => {
  const hair = Hair.createHair();
  for (const tool of Hair.toolNames()) {
    stroke(hair, tool, 60, Clients.COLOURS[0]);
  }
  for (const s of hair.strands) {
    assert.ok(s.len >= Hair.MIN_LEN && s.len <= Hair.MAX_LEN, 'length ' + s.len);
    for (const k of ['curl', 'crimp', 'frizz', 'shine', 'damage']) {
      assert.ok(s[k] >= 0 && s[k] <= 1, k + ' = ' + s[k]);
    }
    assert.ok(s.hue >= 0 && s.hue < 360);
  }
});

test('a tool only reaches the hair under the pointer', () => {
  const hair = Hair.createHair();
  assert.strictEqual(Hair.applyTool(hair, 'curl', 20, 60, 152, 0.05), 0, 'empty corner');
  assert.ok(Hair.applyTool(hair, 'curl', ON_HAIR[0], ON_HAIR[1], 152, 0.05) > 0, 'on the hair');
});

test('an unknown tool is refused rather than silently ignored', () => {
  assert.throws(() => Hair.applyTool(Hair.createHair(), 'perm', 300, 620, 100, 0.05), /unknown tool/);
});

test('each tool moves the trait it is for', () => {
  const base = Hair.stats(Hair.createHair());
  assert.ok(stroke(Hair.createHair(), 'curl', 30).curl > base.curl);
  assert.ok(stroke(Hair.createHair(), 'crimp', 30).crimp > base.crimp);
  assert.ok(stroke(Hair.createHair(), 'snip', 30).len < base.len);
  assert.ok(stroke(Hair.createHair(), 'tonic', 30).len > base.len);
  assert.ok(stroke(Hair.createHair(), 'brush', 30).frizz < base.frizz);
  assert.ok(stroke(Hair.createHair(), 'gloss', 30).shine > base.shine);

  const curled = Hair.createHair({ curl: 0.9 });
  assert.ok(stroke(curled, 'iron', 30).curl < 0.9);
});

test('dye pulls the hair towards the colour you picked', () => {
  const hair = Hair.createHair({ hue: 200 });
  const tomato = Clients.COLOURS.find(c => c.key === 'tomato');
  const before = Hair.hueDistance(Hair.stats(hair).hue, tomato.hue);
  const after = Hair.hueDistance(stroke(hair, 'colour', 40, tomato).hue, tomato.hue);
  assert.ok(after < before, 'moved from ' + before + ' to ' + after);
});

test('heat damages the hair, and washing undoes it', () => {
  const hair = Hair.createHair();
  const hot = stroke(hair, 'curl', 60).damage;
  assert.ok(hot > 0.1, 'curling should scorch: ' + hot);
  assert.ok(stroke(hair, 'wash', 60).damage < 0.05, 'washing should cool it down');
});

test('damaged hair cannot be made glossy', () => {
  const hair = Hair.createHair();
  stroke(hair, 'iron', 80);
  const after = stroke(hair, 'gloss', 2);          // a token amount of serum
  const worst = hair.strands.reduce((m, s) => Math.max(m, s.damage), 0);
  assert.ok(worst > 0.2, 'hair should be damaged: ' + worst);
  for (const s of hair.strands) assert.ok(s.shine <= 1 - 0.55 * s.damage + 1e-9);
  assert.ok(after.shine < 1);
});

test('frizz creeps back on damaged hair and leaves healthy hair alone', () => {
  const damaged = Hair.createHair({ frizz: 0 });
  stroke(damaged, 'crimp', 60);
  const before = Hair.stats(damaged).frizz;
  Hair.settle(damaged, 4);
  assert.ok(Hair.stats(damaged).frizz > before, 'damaged hair should frizz up again');

  const healthy = Hair.createHair({ frizz: 0.2 });
  const calm = Hair.stats(healthy).frizz;
  Hair.settle(healthy, 4);
  assert.ok(Math.abs(Hair.stats(healthy).frizz - calm) < 1e-9);
});

test('undo gets back exactly the hair you had', () => {
  const hair = Hair.createHair();
  const copy = Hair.cloneHair(hair);
  stroke(hair, 'snip', 20);
  assert.notDeepStrictEqual(Hair.stats(hair), Hair.stats(copy));
  assert.deepStrictEqual(Hair.stats(copy), Hair.stats(Hair.createHair()));
});

test('a strand is drawn as a run of points that starts at the scalp', () => {
  const hair = Hair.createHair({ len: 300 });
  for (const s of hair.strands) {
    const pts = Hair.strandPath(s, 0, []);
    assert.ok(pts.length >= 8 && pts.length % 2 === 0);
    for (const v of pts) assert.ok(Number.isFinite(v), 'strand point is NaN');
    const endY = pts[pts.length - 1];
    assert.ok(endY > pts[1], 'a strand should hang downwards');
  }
});

test('tighter curls hang shorter than the same length straight', () => {
  const straight = Hair.strandPath(Hair.createHair({ len: 400, curl: 0 }).strands[75], 0, []);
  const ringlets = Hair.strandPath(Hair.createHair({ len: 400, curl: 0.95 }).strands[75], 0, []);
  assert.ok(ringlets[ringlets.length - 1] < straight[straight.length - 1]);
});

test('an order always asks for something the tools can produce', () => {
  const rnd = freshRnd(7);
  for (let day = 1; day <= 30; day++) {
    const c = Clients.newClient(day, rnd);
    assert.ok(c.name && c.aside && c.wants.length >= 4);
    assert.ok(c.target.len > 0 && c.target.len <= 1);
    assert.ok(Clients.COLOURS.indexOf(c.colour) >= 0);
    // Ringlets and crimping are never asked for together.
    assert.ok(!(c.crimped && c.curl.key === 'ringlet'));
  }
});

test('hair built to the order scores full marks; the opposite scores badly', () => {
  const rnd = freshRnd(11);
  for (let i = 0; i < 20; i++) {
    const c = Clients.newClient(5, rnd);
    const t = c.target;
    const perfect = Hair.createHair({
      len: t.len * Hair.MAX_LEN, curl: t.curl, crimp: t.crimp, fringe: t.fringe,
      frizz: t.frizz, shine: t.shine, hue: t.hue, sat: t.sat, lit: t.lit
    });
    const good = Clients.score(Hair.stats(perfect), c);
    assert.ok(good.pct >= 95, c.wants.join('/') + ' scored ' + good.pct);
    assert.strictEqual(good.stars, 3);

    const wrong = Hair.createHair({
      len: (1.02 - t.len) * Hair.MAX_LEN, curl: 1 - t.curl, crimp: 1 - t.crimp,
      fringe: 1 - t.fringe,
      frizz: 0.9, shine: 1 - t.shine, hue: (t.hue + 180) % 360, sat: t.sat, lit: t.lit
    });
    assert.ok(Clients.score(Hair.stats(wrong), c).pct < 35);
  }
});

test('scorching the hair costs you marks', () => {
  const rnd = freshRnd(3);
  const c = Clients.newClient(4, rnd);
  const t = c.target;
  const opts = {
    len: t.len * Hair.MAX_LEN, curl: t.curl, crimp: t.crimp, fringe: t.fringe,
    frizz: t.frizz, shine: t.shine, hue: t.hue, sat: t.sat, lit: t.lit
  };
  const clean = Clients.score(Hair.stats(Hair.createHair(opts)), c);
  const burnt = Hair.createHair(opts);
  burnt.strands.forEach(s => { s.damage = 0.8; });
  const hot = Clients.score(Hair.stats(burnt), c);
  assert.ok(hot.pct < clean.pct);
  assert.ok(hot.penalty > 0);
});

test('a tip is never negative and three stars always beat none', () => {
  const rnd = freshRnd(5);
  const c = Clients.newClient(2, rnd);
  const zero = Clients.score({ len: 0, curl: 0, crimp: 0, frizz: 1, shine: 0, damage: 1, hue: (c.target.hue + 180) % 360 }, c);
  assert.ok(zero.tip >= 0 && zero.pct >= 0);
  // A stat the caller forgot must not turn the whole score into NaN.
  const sparse = Clients.score({ hue: c.target.hue }, c);
  assert.ok(Number.isFinite(sparse.pct) && sparse.pct >= 0 && sparse.pct <= 100);
  assert.strictEqual(Clients.verdict({ stars: 0 }), 'She is putting her hat back on.');
  assert.ok(Clients.verdict({ stars: 3 }).length > 0);
});

test('the hint points at whatever is furthest from the order', () => {
  const rnd = freshRnd(13);
  const c = Clients.newClient(1, rnd);
  const tooShort = { len: 0.02, curl: c.target.curl, crimp: c.target.crimp, frizz: c.target.frizz, shine: c.target.shine, damage: 0, hue: c.target.hue };
  const res = Clients.score(tooShort, c);
  assert.match(Clients.hint(res, tooShort, c), /longer|tonic/i);
});

test('the fringe is cut and scored on its own, not mixed into the length', () => {
  const hair = Hair.createHair({ len: 300, fringe: 0.6 });
  const before = Hair.stats(hair);
  assert.ok(before.fringe > 0.5 && before.fringe < 0.7);

  // Drawn across the forehead with the brush the game actually uses, stopping
  // when the fringe is off — what a player watching the meter would do.
  const sweep = (tool, until) => {
    let passes = 0;
    while (!until(Hair.stats(hair)) && passes++ < 200) {
      for (let k = -2; k <= 2; k++) {
        Hair.applyTool(hair, tool, Hair.HEAD.cx + k * 60, Hair.HEAD.cy - 60, 150, 0.05);
      }
    }
    return passes;
  };

  assert.ok(sweep('snip', st => st.fringe < 0.04) < 200, 'the fringe can be cut off');
  const after = Hair.stats(hair);
  assert.ok(after.fringe < 0.04, 'fringe cut back to ' + after.fringe);
  // The length behind it survives: the fringe is in front and takes the cut.
  assert.ok(after.len > before.len * 0.85, 'the body was shorn too: ' + after.len);

  sweep('tonic', st => st.fringe > 0.4);        // and it grows back
  assert.ok(Hair.stats(hair).fringe > 0.4);
});

test('a fringe strand lies over the forehead, not out around the skull', () => {
  const hair = Hair.createHair({ len: 300, fringe: 0.7 });
  const mid = hair.strands.filter(s => s.fringe && Math.abs(s.fu) < 0.1)[0];
  assert.ok(mid, 'there is a fringe strand at the centre');
  const pts = Hair.strandPath(mid, 0, []);
  const tipY = pts[pts.length - 1], tipX = pts[pts.length - 2];
  assert.ok(tipY > Hair.HEAD.cy, 'it falls past the middle of the head');
  assert.ok(Math.abs(tipX - Hair.HEAD.cx) < Hair.HEAD.rx,
    'it stays over the face rather than sweeping outside the skull');
});

test('every painted style has art and a sane fit', () => {
  const fs = require('fs');
  const path = require('path');
  assert.ok(Styles.STYLES.length >= 3, 'there are styles to choose between');
  const keys = new Set();
  for (const s of Styles.STYLES) {
    assert.ok(!keys.has(s.key), 'style keys are unique: ' + s.key);
    keys.add(s.key);
    assert.ok(fs.existsSync(path.join(__dirname, '..', s.src)), 'art exists: ' + s.src);
    assert.ok(s.len >= 0 && s.len <= 1, s.key + ' length in range');
    assert.ok(s.curl >= 0 && s.curl <= 1, s.key + ' curl in range');
    assert.ok(s.fringe >= 0 && s.fringe <= 1, s.key + ' fringe in range');
    assert.ok(s.scale > 0.2 && s.scale < 1.5, s.key + ' fit scale is plausible');
    // The face opening sits near the middle of the source art in every wig.
    assert.ok(Math.abs(s.cx - Styles.SRC_W / 2) < 60, s.key + ' opening is centred');
  }
});

test('each style is what the hair looks most like when it is that style', () => {
  // Asking for a style's own numbers must return that style, or the catalogue
  // has a hole and the hair will never settle on it.
  for (const s of Styles.STYLES) {
    const got = Styles.pick({ len: s.len, curl: s.curl, fringe: s.fringe });
    assert.strictEqual(got.key, s.key, s.key + ' picked itself, got ' + got.key);
  }
});

test('cutting hair off moves her to a shorter painted style', () => {
  const hair = Hair.createHair({ len: 380, curl: 0.05, frizz: 0.05, fringe: 0.1 });
  const before = Styles.pick(Hair.stats(hair));
  for (let i = 0; i < 200; i++) {
    for (let k = -2; k <= 2; k++) {
      Hair.applyTool(hair, 'snip', Hair.HEAD.cx + k * 120, Hair.HEAD.cy + 240, 150, 0.05);
    }
  }
  const after = Styles.pick(Hair.stats(hair));
  assert.notStrictEqual(after.key, before.key, 'the style changed after a long cut');
  assert.ok(after.len < before.len, 'and it got shorter: ' + before.key + ' -> ' + after.key);
});

test('a missing stat never picks nothing', () => {
  assert.ok(Styles.pick({}).key, 'an empty state still resolves to a style');
  assert.ok(Styles.byKey(Styles.STYLES[0].key));
  assert.strictEqual(Styles.byKey('no-such-style'), null);
});
