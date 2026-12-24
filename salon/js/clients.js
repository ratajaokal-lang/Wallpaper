/* clients.js — who walks in, what they ask for, and how closely you got it.
   Pure logic; the ticket wording lives here so the scoring and the handwriting
   can never drift apart. */
(function (root, factory) {
  var api = factory(typeof require === 'function' ? require('./hair.js') : root.Hair);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Clients = api;
})(typeof self !== 'undefined' ? self : this, function (Hair) {
  'use strict';

  var LENGTHS = [
    { key: 'crop',     label: 'a pixie crop',       len: 0.17 },
    { key: 'bob',      label: 'a chin bob',         len: 0.37 },
    { key: 'shoulder', label: 'shoulder length',    len: 0.58 },
    { key: 'long',     label: 'long, past the ribs', len: 0.78 },
    { key: 'waist',    label: 'down to the waist',  len: 0.96 }
  ];
  var CURLS = [
    { key: 'straight', label: 'poker straight',  curl: 0.04 },
    { key: 'wave',     label: 'soft waves',      curl: 0.42 },
    { key: 'ringlet',  label: 'tight ringlets',  curl: 0.88 }
  ];
  var FRINGES = [
    { key: 'none',    label: 'no fringe',          fringe: 0.0 },
    { key: 'blunt',   label: 'a blunt fringe',     fringe: 0.3 },
    { key: 'curtain', label: 'long curtain bangs', fringe: 0.44 }
  ];
  var FINISH = [
    { key: 'natural', label: 'natural finish', shine: 0.32 },
    { key: 'glossy',  label: 'glass-gloss',    shine: 0.88 }
  ];
  // Hues chosen to sit inside the shop's own palette.
  var COLOURS = [
    { key: 'chestnut', label: 'chestnut',     hue: 26,  sat: 38, lit: 24 },
    { key: 'tomato',   label: 'tomato red',   hue: 10,  sat: 64, lit: 44 },
    { key: 'mustard',  label: 'mustard gold', hue: 40,  sat: 68, lit: 50 },
    { key: 'sage',     label: 'sage green',   hue: 108, sat: 24, lit: 38 },
    { key: 'forest',   label: 'forest ink',   hue: 148, sat: 22, lit: 22 },
    { key: 'pink',     label: 'dusty pink',   hue: 356, sat: 34, lit: 56 },
    { key: 'cream',    label: 'cream blonde', hue: 44,  sat: 44, lit: 68 }
  ];

  var NAMES = ['Marigold', 'Juniper', 'Pepita', 'Wren', 'Clementine', 'Rosemary',
    'Hazel', 'Olive', 'Bramble', 'Poppy', 'Fennel', 'Saffron', 'Mabel', 'Thistle',
    'Linnea', 'Plum', 'Apricot', 'Dill'];
  var ASIDES = ['back in an hour, I trust you', 'it is for a wedding!!',
    'nothing too dramatic', 'my sister dared me', 'photos tomorrow, be kind',
    'last one did it wrong', 'something cosy', 'I want to feel like a film star'];

  function pick(list, rnd) { return list[Math.floor(rnd() * list.length)]; }

  function newClient(day, rnd) {
    rnd = rnd || Math.random;
    var length = pick(LENGTHS, rnd);
    var curl = pick(CURLS, rnd);
    var colour = pick(COLOURS, rnd);
    var finish = pick(FINISH, rnd);
    var fringe = pick(FRINGES, rnd);
    // Crimping is a rarer, louder ask; it never pairs with ringlets.
    var crimped = curl.key !== 'ringlet' && rnd() < Math.min(0.42, 0.1 + day * 0.05);
    var wants = [length.label, fringe.label, curl.label];
    if (crimped) wants.push('crimped');
    wants.push(colour.label, finish.label);
    return {
    FRINGES: FRINGES,
      name: pick(NAMES, rnd),
      aside: pick(ASIDES, rnd),
      wants: wants,
      length: length, curl: curl, colour: colour, finish: finish, crimped: crimped,
      fringe: fringe,
      target: {
        len: length.len,
        fringe: fringe.fringe,
        curl: curl.curl,
        crimp: crimped ? 0.8 : 0.03,
        shine: finish.shine,
        frizz: 0.06,
        hue: colour.hue, sat: colour.sat, lit: colour.lit
      }
    };
  }

  // What each trait is worth, and how far off you may be before it scores zero.
  var TRAITS = [
    { key: 'len',   label: 'Length',   weight: 1.3, tol: 0.26 },
    { key: 'curl',  label: 'Curl',     weight: 1.3, tol: 0.36 },
    { key: 'fringe', label: 'Fringe',  weight: 1.0, tol: 0.3 },
    { key: 'hue',   label: 'Colour',   weight: 1.2, tol: 62, hue: true },
    { key: 'frizz', label: 'Smoothness', weight: 0.9, tol: 0.34 },
    { key: 'crimp', label: 'Crimp',    weight: 0.7, tol: 0.42 },
    { key: 'shine', label: 'Shine',    weight: 0.7, tol: 0.42 }
  ];

  function score(stats, client) {
    var total = 0, sum = 0, parts = [];
    for (var i = 0; i < TRAITS.length; i++) {
      var t = TRAITS[i];
      // A stat the caller did not supply counts as zero rather than poisoning
      // the whole score with a NaN that reaches the meters silently.
      var diff = t.hue
        ? Hair.hueDistance(stats.hue || 0, client.target.hue)
        : Math.abs((stats[t.key] || 0) - client.target[t.key]);
      var got = Math.max(0, 1 - diff / t.tol);
      parts.push({ key: t.key, label: t.label, got: got, weight: t.weight });
      sum += got * t.weight;
      total += t.weight;
    }
    var pct = Math.round((sum / total) * 100);
    // Scorched hair costs you, however well the shape came out.
    var penalty = Math.round((stats.damage || 0) * 22);
    pct = Hair.clamp(pct - penalty, 0, 100);
    var stars = pct >= 86 ? 3 : pct >= 66 ? 2 : pct >= 42 ? 1 : 0;
    return {
      pct: pct, stars: stars, parts: parts, penalty: penalty,
      tip: Math.round(pct / 8) + stars * 4
    };
  }

  function verdict(result) {
    if (result.stars === 3) return 'Exactly the brief. She is thrilled.';
    if (result.stars === 2) return 'Close enough that she is smiling.';
    if (result.stars === 1) return 'Not what she asked for, but she is polite.';
    return 'She is putting her hat back on.';
  }

  // The weakest trait, phrased as advice rather than a telling-off.
  function hint(result, stats, client) {
    var worst = null;
    for (var i = 0; i < result.parts.length; i++) {
      if (!worst || result.parts[i].got < worst.got) worst = result.parts[i];
    }
    if (!worst || worst.got > 0.86) return 'Nothing to fix. Lovely work.';
    var t = client.target, k = worst.key;
    if (k === 'len') return stats.len > t.len ? 'Shorter next time — the scissors.' : 'She wanted it longer — more tonic.';
    if (k === 'curl') return stats.curl > t.curl ? 'Too much curl. Iron some of it out.' : 'Needs more wand work.';
    if (k === 'fringe') {
      if (stats.fringe > t.fringe) {
        return client.fringe.key === 'none'
          ? 'Snip the fringe off — she did not want one.'
          : 'The fringe wants taking up, above the brows.';
      }
      return 'She wanted a fringe. Tonic at the parting, then cut it level.';
    }
    if (k === 'hue') return 'The colour is off. Hold the dye on longer.';
    if (k === 'frizz') return 'Frizzy. Brush it through, or a little gloss.';
    if (k === 'crimp') return client.crimped ? 'She asked for crimping.' : 'Crimp it out — she did not want it.';
    return client.target.shine > 0.5 ? 'More gloss for that glassy finish.' : 'Too shiny for what she asked.';
  }

  return {
    LENGTHS: LENGTHS, CURLS: CURLS, COLOURS: COLOURS, FINISH: FINISH, TRAITS: TRAITS,
    newClient: newClient, score: score, verdict: verdict, hint: hint
  };
});
