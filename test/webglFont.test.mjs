/* The WebGL glyph atlas font (0.3.3, Tom 2026-11-28).
 *
 * @xterm/addon-webgl 0.19.0 builds the atlas font as `${italic} ${weight} ...`,
 * so an upright glyph's font string starts with a space. Chromium 150
 * (Obsidian 1.15.1) rejects a canvas font with leading whitespace and keeps
 * 10px sans-serif: every glyph tiny in a full cell, which reads as letters
 * spaced far apart. tools/webgl-font.mjs trims the string as esbuild loads the addon;
 * these tests hold the patch to exactly one site and prove main.js ships it.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { patchWebglFont } from '../tools/webgl-font.mjs';

const ADDON = readFileSync('node_modules/@xterm/addon-webgl/lib/addon-webgl.mjs', 'utf8');
const SHIPPED = readFileSync('main.js', 'utf8');
const UNTRIMMED = /\.font=`\$\{\w+\} \$\{\w+\} \$\{this\._config\.fontSize\*this\._config\.devicePixelRatio\}px \$\{this\._config\.fontFamily\}`(?!\.trim\(\))/;

test('the addon as shipped upstream still builds the font with a leading space (else drop the patch)', () => {
  assert.match(ADDON, UNTRIMMED, 'upstream no longer has the untrimmed font string: check whether it trims it now');
});

test('main.js trims the glyph-atlas font string, and no untrimmed one is left', () => {
  assert.ok(SHIPPED.includes('px ${this._config.fontFamily}`.trim()'), 'main.js does not trim the atlas font');
  assert.doesNotMatch(SHIPPED, UNTRIMMED, 'main.js still sets an untrimmed atlas font');
});

test('the patch trims exactly one site, and stops the build when it finds none', () => {
  const out = patchWebglFont(ADDON);
  assert.equal((out.match(/fontFamily\}`\.trim\(\)/g) || []).length, 1);
  assert.throws(() => patchWebglFont('const x = 1;'), /expected exactly one/);
});
