/* The WebGL glyph atlas sets its font as `${italic} ${weight} ${size}px ${family}`
 * (@xterm/addon-webgl 0.19.0), so every upright glyph's font string starts with
 * a space. Chromium 150 (Obsidian 1.15.1, Electron 43) rejects a canvas font
 * string with leading whitespace and keeps its default, 10px sans-serif: every
 * glyph was drawn tiny in a full-size cell, which reads as letters spaced far
 * apart (feedback, 2026-11-28, Claude Code in the terminal). Italic glyphs, whose
 * string starts with "italic", were fine, and so was the DOM renderer.
 *
 * The fix trims that one string. It is applied here, to the addon's source as
 * esbuild loads it, rather than by hand in main.js, so an upgrade re-applies
 * it, and the build STOPS if the pattern is gone: an upgrade then either
 * carries upstream's own fix (delete this) or a new shape to patch. Never a
 * silent no-op. test/webglFont.test.mjs proves the shipped main.js carries it. */
const WEBGL_FONT = /\.font=`(\$\{\w+\} \$\{\w+\} \$\{this\._config\.fontSize\*this\._config\.devicePixelRatio\}px \$\{this\._config\.fontFamily\})`/g;

export function patchWebglFont(src) {
  const hits = src.match(WEBGL_FONT) || [];
  if (hits.length !== 1) {
    throw new Error(`@xterm/addon-webgl: expected exactly one glyph-atlas font string to trim, found ${hits.length}. `
      + 'Check whether upstream now trims it (then remove patchWebglFont) or the shape changed.');
  }
  return src.replace(WEBGL_FONT, '.font=`$1`.trim()');
}
