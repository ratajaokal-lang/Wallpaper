#!/usr/bin/env node
/* Flattens the salon into one HTML file for publishing as a Claude Artifact.
   Artifacts supply their own <!doctype>, <head> and <body>, so this strips the
   document skeleton and inlines the stylesheet, the scripts and the art.

   Usage: node tools/build-artifact.js [out.html] */
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const out = process.argv[2] || path.join(root, 'dist', 'sage-and-shears.html');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

const html = read('index.html');
const head = html.slice(html.indexOf('<head>') + 6, html.indexOf('</head>'));
const body = html.slice(html.indexOf('<body>') + 6, html.indexOf('</body>'));

// Keep the title, the descriptions and the web font; drop what the skeleton owns
// and the home-screen icon, which only means something on the standalone page.
const keep = head.split('\n').filter(line => {
  const l = line.trim();
  if (!l) return false;
  if (l.startsWith('<meta charset')) return false;
  if (l.startsWith('<meta name="viewport"')) return false;
  if (l.startsWith('<meta name="theme-color"')) return false;
  if (/^<meta name="(mobile|apple-mobile)/.test(l)) return false;
  if (l.startsWith('<link rel="preconnect"')) return false;
  if (/^<link rel="(apple-touch-icon|icon|manifest)"/.test(l)) return false;
  if (l.includes('href="css/')) return false;
  return true;
}).join('\n');

const css = read('css/salon.css');
const scripts = Array.from(body.matchAll(/<script src="([^"]+)"><\/script>/g), m => m[1]);
let markup = body.replace(/\s*<script src="[^"]+"><\/script>/g, '');

// The standalone file has no folder beside it, so every picture is inlined.
// Matches art/client.webp and art/hair/bob.webp alike.
const inlineArt = src => read(src).trim().replace(/'(art\/[\w-]+(?:\/[\w-]+)?\.webp)'/g, (_, rel) =>
  "'data:image/webp;base64," + fs.readFileSync(path.join(root, rel)).toString('base64') + "'");

const parts = [
  keep,
  '<style>\n' + css.trim() + '\n</style>',
  markup.trim(),
  ...scripts.map(src => '<script>\n' + inlineArt(src) + '\n</script>')
];

fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, parts.join('\n\n') + '\n');
const kb = (fs.statSync(out).size / 1024).toFixed(1);
console.log('wrote ' + out + ' (' + kb + ' KB, ' + scripts.length + ' scripts inlined)');
