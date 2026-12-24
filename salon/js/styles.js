/* styles.js — the painted hairstyles.

   The hair the player sculpts is still a continuous model (hair.js): lengths,
   curl, frizz and colour all move smoothly under the tools. What gets DRAWN
   is a painted illustration — the style from this catalogue closest to the
   state the player has worked the hair into, tinted to its colour.

   That split is deliberate. Procedural hair drawn as ribbons never matched the
   painted client it sat on, and no amount of texture work closed the gap. This
   way the tools keep their continuous feel and the hair looks hand-drawn.

   Each entry carries where it sits on her head. `scale` is in stage units per
   pixel of the 1536px source art; the renderer rescales for whatever size the
   art was exported at, so re-exporting at another resolution changes nothing
   here. `cx` is the centre of the face opening in that same source space, and
   `dy` is where the top of the image lands on the stage.

   Adding a style: generate the wig art to match the set (front view, no head,
   open transparent face hole, pale neutral colour so it tints), drop it in
   art/hair/, and add a row. The closer the catalogue covers the len/curl/
   fringe space, the less the hair jumps between styles as it is cut. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Styles = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SRC_W = 1536;          // the size the art and these fits were measured at

  var STYLES = [
    { key: 'pixie', label: 'a pixie crop', src: 'art/hair/pixie.webp',
      len: 0.17, curl: 0.06, fringe: 0.0,
      scale: 0.47, cx: 766, dy: 160 },
    { key: 'bob', label: 'a chin bob with a blunt fringe', src: 'art/hair/bob.webp',
      len: 0.37, curl: 0.05, fringe: 0.45,
      scale: 0.50, cx: 771, dy: 150 },
    { key: 'wavy', label: 'long waves with curtain bangs', src: 'art/hair/long-wavy.webp',
      len: 0.80, curl: 0.45, fringe: 0.34,
      scale: 0.623, cx: 767, dy: 166 },
    { key: 'ringlets', label: 'long ringlets', src: 'art/hair/ringlets.webp',
      len: 0.92, curl: 0.92, fringe: 0.0,
      scale: 0.70, cx: 769, dy: 150 }
  ];

  /* Which painted style the hair currently looks most like. Length leads,
     because it is the thing a player is most deliberately aiming at; the
     fringe counts least, since two styles can differ only there. */
  function pick(stats) {
    var best = null, bestD = Infinity;
    for (var i = 0; i < STYLES.length; i++) {
      var s = STYLES[i];
      var d = 2.4 * Math.abs((stats.len || 0) - s.len) +
              1.5 * Math.abs((stats.curl || 0) - s.curl) +
              0.8 * Math.abs((stats.fringe || 0) - s.fringe);
      if (d < bestD) { bestD = d; best = s; }
    }
    return best;
  }

  function byKey(key) {
    for (var i = 0; i < STYLES.length; i++) if (STYLES[i].key === key) return STYLES[i];
    return null;
  }

  return { STYLES: STYLES, SRC_W: SRC_W, pick: pick, byKey: byKey };
});
