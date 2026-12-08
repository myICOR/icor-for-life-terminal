/* The settings page as data, on the ICOR kit's page (INKLINER settings review,
 * Terminal): every word a member reads (COPY), which setting sits where
 * (SETTING_ROWS), and the pure helpers the tab and the tests share (the line
 * height choices, the hotkey notation between the kit and the keymap). Pure.
 *
 * Page order: the header; Start here (where new terminals open, the font
 * size, copy on select); Look; Keyboard; Profiles (a list, each edited in a
 * dialog); Advanced, folded and last (the renderer, scrollback, the programs
 * and PATH, and on Windows only the external terminal command). The keys are
 * data.json's: moving a row changes where it shows, never what is stored. */

import { defaultAllowList, splitHotkeyLines } from '../keymap';
import { FONT_SIZE_MAX, FONT_SIZE_MIN, SCROLLBACK_MAX, SCROLLBACK_MIN } from './model';
import type { TerminalSettings } from './model';
import type { SearchRow } from '../icor-kit/settings';

export interface Copy {
  name: string;
  sub?: string;
  info?: string;
  lede?: string;
}

export const PLUGIN_LINKS = [
  { label: 'How it works', href: 'https://myicor.com/obsidian' },
  { label: 'What\'s new', href: 'https://github.com/myICOR/icor-for-life-terminal/releases' },
];

/* Every fixed word of the page. Words that need a value (the Python in use,
   the keys that always stay) are built by the functions below. */
export const COPY = {
  head: { title: 'Terminal', lede: 'A terminal inside your vault.' },
  start: { name: 'Start here' },
  openIn: { name: 'Open new terminals', sub: 'Where a new terminal appears.' },
  fontSize: { name: 'Font size', sub: 'The size of the text in a terminal.' },
  copyOnSelect: { name: 'Copy on select', sub: 'Selecting text copies it, as most terminals do.' },
  look: { name: 'Look' },
  fontFamily: {
    name: 'Font',
    sub: 'Empty uses your theme\'s monospace font.',
    info: 'The name of a font installed on this computer, such as Menlo or JetBrains Mono.',
  },
  lineHeight: { name: 'Line height', sub: 'The space between lines, as a multiple of the font size.' },
  cursorStyle: { name: 'Cursor', sub: 'The shape of the cursor.' },
  cursorBlink: { name: 'Blinking cursor', sub: 'The cursor blinks while the terminal has the focus.' },
  bellFlash: { name: 'Flash on the bell', sub: 'A quiet flash of the pane, never a sound.' },
  keyboard: { name: 'Keyboard' },
  captureKeys: {
    name: 'Capture the keyboard',
    sub: 'Keys go to the terminal while it has the focus.',
    info: 'All but the keys that stay with Obsidian, below. The pane\'s menu releases the keyboard for one terminal.',
  },
  passthrough: {
    name: 'Keys that stay with Obsidian',
    info: 'These keys reach Obsidian even while a terminal has the keyboard, so the command palette and the tab keys keep working.',
  },
  extraKey: { name: 'Also keep', sub: 'A key of your own that stays with Obsidian.' },
  addKey: { name: 'Add a key', sub: 'Click, then press the keys.' },
  profiles: { name: 'Profiles', lede: 'What a new terminal runs. Edit one to change it.' },
  addProfile: 'Add profile',
  advanced: { sub: 'Drawing, programs and PATH' },
  drawing: { name: 'Drawing' },
  renderer: {
    name: 'Renderer',
    sub: 'How the terminal draws its text.',
    info: 'WebGL draws faster where the graphics card allows it; the DOM renderer is the fallback and can be forced here.',
  },
  scrollback: { name: 'Scrollback', sub: 'Lines kept above the screen. Not kept across a reload.' },
  programs: { name: 'Programs' },
  pythonPath: {
    name: 'Python',
    info: 'The pty helper runs on Python 3 in isolated mode (-I). A bare name is looked up on the repaired PATH; a full path is used as is.',
  },
  claudePath: { name: 'Claude Code', sub: 'Empty finds claude on the repaired PATH.' },
  extraPath: { name: 'Extra PATH folders', sub: 'Put in front of PATH for every terminal, one per line.' },
  windows: { name: 'Windows' },
  windowsLauncher: {
    name: 'External terminal command',
    sub: 'Opens your own terminal; {cwd} and {command} are filled in.',
    info: 'Windows has no terminal pane in this version, so this command opens your own terminal app instead.',
  },
  dialog: {
    edit: 'Edit profile',
    add: 'New profile',
    group: 'Profile',
    name: { name: 'Name', sub: 'How the profile shows in menus.' },
    command: { name: 'Command', sub: 'What it runs. Empty runs your login shell.' },
    args: { name: 'Arguments', sub: 'Words after the command, as you would type them.' },
    cwd: { name: 'Working folder', sub: 'Where the terminal starts.' },
    fixedCwd: { name: 'Fixed folder', sub: 'A full path, or one inside the vault. ~ is your home.' },
    advancedSub: 'Environment variables',
    envGroup: 'Variables',
    env: {
      name: 'Environment',
      sub: 'One per line, NAME=value. Saved as plain text: no secrets.',
      info: 'Merged in before the Claude Code variables are removed. Saved in this plugin\'s data.json; keep secrets in your shell profile instead.',
    },
    remove: 'Remove profile',
    removeAsk: 'Remove this profile?',
    done: 'Done',
  },
  menu: { edit: 'Edit', makeDefault: 'Use for new terminals' },
  isDefault: 'Default',
  loginShell: 'Your login shell',
} as const;

export type Section = 'start' | 'look' | 'keyboard' | 'profiles' | 'advanced';
export type Kind = 'toggle' | 'select' | 'number' | 'text' | 'textarea' | 'hotkeys' | 'profiles';

export interface SettingRow {
  key: keyof TerminalSettings;
  section: Section;
  /* the group inside Advanced */
  group?: 'drawing' | 'programs' | 'windows';
  kind: Kind;
  options?: Array<[string, string]>;
  unit?: string;
  min?: number;
  max?: number;
  placeholder?: string;
  /* shown on Windows only (T3: the platform's own section only) */
  windowsOnly?: boolean;
}

export const OPEN_IN_OPTIONS: Array<[string, string]> = [['tab', 'In a new tab'], ['split', 'In a split below'], ['right', 'In the right sidebar']];
export const CURSOR_OPTIONS: Array<[string, string]> = [['block', 'Block'], ['underline', 'Underline'], ['bar', 'Bar']];
export const RENDERER_OPTIONS: Array<[string, string]> = [['auto', 'WebGL (recommended)'], ['dom', 'DOM']];
export const CWD_OPTIONS: Array<[string, string]> = [['vault', 'The vault'], ['active-file', 'The active note\'s folder'], ['fixed', 'A fixed folder'], ['home', 'Your home folder']];

/* Every stored setting, once, in page order. `profiles` and `defaultProfile`
   are the Profiles list (the default is its status and its menu). */
export const SETTING_ROWS: readonly SettingRow[] = [
  { key: 'openIn', section: 'start', kind: 'select', options: OPEN_IN_OPTIONS },
  { key: 'fontSize', section: 'start', kind: 'number', unit: 'px', min: FONT_SIZE_MIN, max: FONT_SIZE_MAX },
  { key: 'copyOnSelect', section: 'start', kind: 'toggle' },
  { key: 'fontFamily', section: 'look', kind: 'text', placeholder: 'Theme font' },
  { key: 'lineHeight', section: 'look', kind: 'select' },
  { key: 'cursorStyle', section: 'look', kind: 'select', options: CURSOR_OPTIONS },
  { key: 'cursorBlink', section: 'look', kind: 'toggle' },
  { key: 'bellFlash', section: 'look', kind: 'toggle' },
  { key: 'captureKeys', section: 'keyboard', kind: 'toggle' },
  { key: 'passthroughKeys', section: 'keyboard', kind: 'hotkeys' },
  { key: 'defaultProfile', section: 'profiles', kind: 'profiles' },
  { key: 'profiles', section: 'profiles', kind: 'profiles' },
  { key: 'renderer', section: 'advanced', group: 'drawing', kind: 'select', options: RENDERER_OPTIONS },
  { key: 'scrollback', section: 'advanced', group: 'drawing', kind: 'number', min: SCROLLBACK_MIN, max: SCROLLBACK_MAX },
  { key: 'pythonPath', section: 'advanced', group: 'programs', kind: 'text', placeholder: 'python3' },
  { key: 'claudePath', section: 'advanced', group: 'programs', kind: 'text', placeholder: '/Users/you/.local/bin/claude' },
  { key: 'extraPath', section: 'advanced', group: 'programs', kind: 'textarea', placeholder: '/opt/homebrew/bin' },
  { key: 'windowsLauncher', section: 'advanced', group: 'windows', kind: 'text', placeholder: 'wt.exe -d "{cwd}" {command}', windowsOnly: true },
];

/* The rows of a section on a platform (process.platform). */
export function rowsIn(section: Section, platform: string): SettingRow[] {
  return SETTING_ROWS.filter((r) => r.section === section && (!r.windowsOnly || platform === 'win32'));
}

/* Every stored key the page shows, for the coverage gate. */
export function settingKeys(): (keyof TerminalSettings)[] {
  return SETTING_ROWS.map((r) => r.key);
}

/* The copy of a row by its key. */
export function copyOf(key: keyof TerminalSettings): Copy {
  return (COPY as unknown as Record<string, Copy>)[key] ?? { name: key };
}

/* Python's subline: which interpreter runs now. */
export function pythonSub(resolved: string): string {
  return `In use now: ${resolved}`;
}

/* The line heights to choose from (T5): the common steps, plus a value
   data.json holds that is none of them, so nothing stored is lost. */
const LINE_HEIGHTS = [1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.8, 2];
export function lineHeightOptions(current: number): Array<[string, string]> {
  const all = LINE_HEIGHTS.includes(current) ? LINE_HEIGHTS : [...LINE_HEIGHTS, current].sort((a, b) => a - b);
  return all.map((n) => [String(n), n === 1.2 ? '1.2 (recommended)' : String(n)]);
}

/* The keys between the kit's hotkey field ("Mod+Shift+Up", what kit.chordOf
   records) and the keymap's notation (Obsidian's, "Mod+Shift+ArrowUp", what
   parseHotkey reads and data.json keeps). The kit records a shifted
   punctuation key by the character it types ("{"); the keymap matches the key
   by its place ("["), so it is written back as the unshifted key. */
const KIT_TO_KEYMAP: Record<string, string> = { Up: 'ArrowUp', Down: 'ArrowDown', Left: 'ArrowLeft', Right: 'ArrowRight' };
const SHIFTED: Record<string, string> = { '{': '[', '}': ']', '<': ',', '>': '.', '?': '/', '|': '\\', '_': '-', '+': '=', ':': ';', '"': '\'', '~': '`' };
const KEYMAP_TO_KIT: Record<string, string> = { arrowup: 'Up', arrowdown: 'Down', arrowleft: 'Left', arrowright: 'Right' };

export function fromKitChord(chord: string): string {
  const parts = chord.split('+');
  const key = parts.pop() ?? '';
  return [...parts, SHIFTED[key] ?? KIT_TO_KEYMAP[key] ?? key].join('+');
}

export function toKitChord(stored: string): string {
  const parts = stored.split('+');
  const key = parts.pop() ?? '';
  return [...parts, KEYMAP_TO_KIT[key.toLowerCase()] ?? key].join('+');
}

/* The keys a member added, one per entry, in data.json's notation. */
export function extraKeys(raw: string): string[] {
  return splitHotkeyLines(raw);
}

/* The keys back into data.json's one string, one per line, no repeats. */
export function joinKeys(keys: (string | null)[]): string {
  const out: string[] = [];
  for (const k of keys) if (k && !out.includes(k)) out.push(k);
  return out.join('\n');
}

/* The subline of "Keys that stay with Obsidian": the keys that always stay
   on this platform, each as the kit draws it (`caps`). */
export function passthroughSub(platform: string, caps: (chord: string) => string): string {
  return `Always: ${defaultAllowList(platform).map((k) => caps(toKitChord(k))).join(', ')}. Add your own below.`;
}

/* Every setting the page shows, as Obsidian 1.13+'s settings search lists it
   (ICOR kit 1.1.4, searchableSettings): the same names and sublines, in the
   page's order, with Obsidian's control on the same key where it has one.
   The key recorders and the profiles list stay on the page: their rows are
   listed by name ("Also keep" once, while there is a key of your own), and
   the profiles by the group's line. The Windows command only on Windows, as
   on the page. `caps` turns a chord into its key cap; `python` is the
   interpreter in use. Pure. */
export function searchRows(s: TerminalSettings, platform: string, caps: (chord: string) => string, python: string): SearchRow[] {
  const out: SearchRow[] = [];
  const range = (min?: number, max?: number) => (v: number): string | undefined => (Number.isFinite(v) && (min === undefined || v >= min) && (max === undefined || v <= max) ? undefined : `Between ${min} and ${max}`);
  for (const row of SETTING_ROWS) {
    if (row.key === 'profiles') continue;
    const copy = copyOf(row.key);
    const base = { name: copy.name, sub: copy.sub ?? '', ...(row.windowsOnly && platform !== 'win32' ? { visible: false } : {}) };
    switch (row.kind) {
      case 'toggle': out.push({ ...base, control: { type: 'toggle', key: row.key } }); break;
      case 'select': {
        const options = row.key === 'lineHeight' ? lineHeightOptions(s.lineHeight) : row.options ?? [];
        out.push({ ...base, control: { type: 'dropdown', key: row.key, options: Object.fromEntries(options) } });
        break;
      }
      case 'number': out.push({ ...base, control: { type: 'number', key: row.key, ...(row.min !== undefined ? { min: row.min } : {}), ...(row.max !== undefined ? { max: row.max } : {}), validate: range(row.min, row.max) } }); break;
      case 'text': out.push({ ...base, ...(row.key === 'pythonPath' ? { sub: pythonSub(python) } : {}), control: { type: 'text', key: row.key, ...(row.placeholder ? { placeholder: row.placeholder } : {}) } }); break;
      case 'textarea': out.push({ ...base, control: { type: 'textarea', key: row.key, ...(row.placeholder ? { placeholder: row.placeholder } : {}) } }); break;
      case 'hotkeys':
        out.push({ name: COPY.passthrough.name, sub: passthroughSub(platform, caps), aliases: ['passthrough keys'] });
        out.push({ ...COPY.extraKey, visible: extraKeys(s.passthroughKeys).length > 0 });
        out.push(COPY.addKey);
        break;
      case 'profiles': out.push({ name: COPY.profiles.name, sub: COPY.profiles.lede, aliases: ['shell', COPY.menu.makeDefault] }); break;
      default: break;
    }
  }
  return out;
}
