/* ICOR kit 1.14.0, copied from icor-for-life-objects/kit by kit/sync.mjs. Do not edit this copy: change kit/ in ICOR Objects, then sync. */
/* Instant creation (kit 1.9.0, ICOR-77): a new note opens at once, no dialog first.
 *
 * Feedback, 5 Dec 2026: "creating new notes or journal entries and probably also other content should never show an upfront
 * panel like those. it blocks quick capture start. it should instantly open an empty note and in the sidebar and below
 * title the properties to fill in if needed". The design: 08 Workbench/2026-12-04 Linear UI study and INKLINER
 * upgrade/design - Instant creation.md.
 *
 * One behaviour for every plugin that makes notes (Objects, Journal, Planner, Canvases), with no plugin calling another:
 *
 *   Pure (tests run them in plain Node):
 *     slugify(title)                 the suite's one slug: whole words, at most six and 60 letters, never ending on "the"
 *     safeName(title)                a file name Obsidian can carry
 *     untitledName(noun, taken)      "Untitled note", "Untitled note 2" (Obsidian's count)
 *     untitledDated(day, taken)      "2026-12-05_untitled", "-2", "-3" the same day
 *     isTemporaryName(basename)      either of the two above
 *     datedName(day, title)          "2026-12-05_call-with-mike-about-the-dock"
 *     hashText(text)                 the fingerprint of the exact text creation wrote
 *     isUntouched(entry, now)        path, ctime, hash and a temporary name all still as created
 *     freshPrune(list, now)          entries older than seven days leave the list (nothing is trashed for them)
 *     takenName(names, name)         a name taken already, compared without case (macOS: one file)
 *     mostUsedTypes(events, …)       the three types made most in 30 days, for the New object picker
 *     quickFieldsOf(spec)            the rows a fresh note shows under its title: `required` and `quick`
 *     closedDefaults(spec)           each closed required field's first value (a project starts as draft)
 *     nudgeOf(type, spec, fm, …)     "Connect it…" or "Which goal does it serve?", never a gate
 *     freshHints(vim, first)         the fresh note's key hints ("esc discard" left out in Vim mode)
 *
 *   With Obsidian (app and plugin passed in; the kit imports nothing):
 *     freshNotes(plugin, { owner })  the per-device list (Obsidian's local storage, never data.json: Sync carries plugin
 *                                    data to other devices) and everything that follows from it: trash an untouched note
 *                                    when its last tab closes or shows another file and at the next start; Esc right after
 *                                    creating undoes it (not in Vim mode); the "name exists" check before Obsidian's own
 *                                    inline-title rename; the hint line; the `rename` listener.
 *     Returns { remember, forget, isFresh, open, sweep, entries }.
 *
 * Only notes made here, by the instant path, ever go on the list; a note a caller holds (made through an API with links
 * or values filled in), a nested canvas, a handwriting note, a folder-shaped type, are never remembered, so never
 * trashed. */
import { docOf, keyHints, kitQuiet } from './settings';

// ------------------------------------------------------------------------------------------------------------------
// Pure

/** Words a file name never ends on: "coffee-with-alex-about" reads cut off (English and German). */
const SMALL_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'nor', 'so', 'to', 'of', 'in', 'on', 'at', 'for', 'with', 'about', 'from', 'by', 'as', 'into', 'onto',
  'over', 'under', 'after', 'before', 'between', 'through', 'without', 'than', 'then', 'if', 'via', 'per', 'vs', 'my', 'your', 'our', 'his',
  'her', 'their', 'its', 'this', 'that', 'these', 'those', 'is', 'are', 'was', 'were', 'be',
  'der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einen', 'einem', 'einer', 'und', 'oder', 'mit', 'im', 'am', 'zu', 'zum', 'zur', 'von',
  'vom', 'für', 'fur', 'auf', 'über', 'uber', 'nach', 'vor', 'bei', 'aus', 'mein', 'meine',
]);

/** The suite's one slug (Journal's rule): lower case, hyphenated, whole words only, at most `maxWords` and `maxLength`
 *  letters (a single word longer than that is cut), never ending on a small word unless that is all there is. */
export function slugify(title: string, maxWords = 6, maxLength = 60): string {
  const words = String(title ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
    .split(/\s+/).filter(Boolean);
  const out: string[] = [];
  for (const w of words) {
    if (out.length >= maxWords) break;
    if (!out.length && w.length > maxLength) { out.push(w.slice(0, maxLength)); break; }
    if (out.length && out.join('-').length + 1 + w.length > maxLength) break;
    out.push(w);
  }
  while (out.length > 1 && SMALL_WORDS.has(out[out.length - 1] as string)) out.pop();
  return out.join('-');
}

/** A note name Obsidian can carry: no [ ] # ^ | \ / : * ? " < >, no dots or spaces at the ends. */
export function safeName(title: string): string {
  return String(title ?? '').replace(/[[\]#^|\\/:*?"<>]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^[.\s]+|[.\s]+$/g, '');
}

/** The temporary name of a fresh note: the type's noun after "Untitled", counted up as Obsidian counts. */
export function untitledName(noun: string, taken: (name: string) => boolean): string {
  const base = `Untitled ${String(noun || 'note').toLowerCase()}`;
  if (!taken(base)) return base;
  for (let n = 2; ; n++) if (!taken(`${base} ${n}`)) return `${base} ${n}`;
}

/** A dated fresh note (a journal entry): `YYYY-MM-DD_untitled`, then `-2`, `-3` the same day. */
export function untitledDated(day: string, taken: (name: string) => boolean): string {
  const base = `${day}_untitled`;
  if (!taken(base)) return base;
  for (let n = 2; ; n++) if (!taken(`${base}-${n}`)) return `${base}-${n}`;
}

const TEMP_PLAIN = /^Untitled [a-z]+(?: [a-z]+)?(?: \d+)?$/;
const TEMP_DATED = /^\d{4}-\d{2}-\d{2}_untitled(?:-\d+)?$/;
/** Whether a file's base name is still a temporary one ("Untitled note 2", "2026-12-05_untitled-3"). */
export const isTemporaryName = (basename: string): boolean => TEMP_PLAIN.test(basename) || TEMP_DATED.test(basename);
/** The noun in a plain temporary name ("Untitled project 2" → "project"), else null. */
export const nounOfTemporary = (basename: string): string | null => (TEMP_PLAIN.test(basename) ? basename.replace(/^Untitled /, '').replace(/ \d+$/, '') : null);

/** A dated note's name from its title: `YYYY-MM-DD_<slug>`; an empty slug keeps "untitled". */
export const datedName = (day: string, title: string): string => `${day}_${slugify(title) || 'untitled'}`;

/** The fingerprint of a text (FNV-1a, 32 bit, with its length): equal only for the same text. No crypto needed: it is
 *  compared with the same text on the same device, never with an attacker's. */
export function hashText(text: string): string {
  let h = 0x811c9dc5;
  const s = String(text ?? '');
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return `${s.length.toString(36)}-${h.toString(36)}`;
}

/** One note on the list of notes made instantly on this device. */
export interface FreshEntry {
  path: string;
  /** the file's ctime when it was made */
  ctime: number;
  /** hashText of the exact text written (after every value creation set) */
  hash: string;
  /** when it was made (ms) */
  at: number;
  /** a tab has shown it (only then can "the last tab closed" mean anything) */
  shown?: boolean;
}

export const FRESH_MAX_AGE = 7 * 24 * 3600 * 1000;

/** The list without entries older than seven days (they are dropped, never trashed) and without doubles. */
export function freshPrune(list: unknown, now: number = Date.now()): FreshEntry[] {
  const out: FreshEntry[] = [];
  for (const e of Array.isArray(list) ? list : []) {
    const x = e as FreshEntry;
    if (!x || typeof x.path !== 'string' || typeof x.hash !== 'string' || typeof x.ctime !== 'number' || typeof x.at !== 'number') continue;
    if (now - x.at > FRESH_MAX_AGE || out.some((y) => y.path === x.path)) continue;
    out.push(x);
  }
  return out;
}

/** Untouched: the same path (so the same temporary name), the same ctime (the same file, not a synced copy or a new
 *  file under the old name), the same text byte for byte. Any change at all is a touch. */
export function isUntouched(entry: FreshEntry | null | undefined, now: { path: string; ctime: number; text: string; basename?: string }): boolean {
  if (!entry || entry.path !== now.path || entry.ctime !== now.ctime) return false;
  const base = now.basename ?? (now.path.split('/').pop() ?? '').replace(/\.[^.]+$/, '');
  return isTemporaryName(base) && hashText(now.text) === entry.hash;
}

/** The existing name `name` collides with (compared without case, as macOS does), or null. `self` is left out. */
export function takenName(names: Iterable<string>, name: string, self?: string): string | null {
  const want = name.trim().toLowerCase();
  if (!want) return null;
  for (const n of names) if (n !== self && n.toLowerCase() === want) return n;
  return null;
}

/** One creation, for "Most used". */
export interface MadeEvent { type: string; t: number }
export const MOST_USED_FALLBACK = ['journal', 'note', 'project'];

/** The `n` types made most in the last 30 days (ties: the most recent first), filled up from `fallback`, only from
 *  `allowed`. A new vault: Journal entry, Note, Project. */
export function mostUsedTypes(events: unknown, allowed: string[], now: number = Date.now(), n = 3, fallback: string[] = MOST_USED_FALLBACK): string[] {
  const count = new Map<string, { c: number; last: number }>();
  for (const e of Array.isArray(events) ? events : []) {
    const x = e as MadeEvent;
    if (!x || typeof x.type !== 'string' || typeof x.t !== 'number' || now - x.t > 30 * 86400000 || !allowed.includes(x.type)) continue;
    const have = count.get(x.type) ?? { c: 0, last: 0 };
    count.set(x.type, { c: have.c + 1, last: Math.max(have.last, x.t) });
  }
  const out = [...count.entries()].sort((a, b) => b[1].c - a[1].c || b[1].last - a[1].last).map(([t]) => t).slice(0, n);
  for (const t of [...fallback, ...allowed]) { if (out.length >= n) break; if (allowed.includes(t) && !out.includes(t)) out.push(t); }
  return out;
}

/** The made-events list kept short: the last 30 days, at most 200. */
export const madeEventsAfter = (events: unknown, type: string, now: number = Date.now()): MadeEvent[] =>
  [...(Array.isArray(events) ? (events as MadeEvent[]) : []).filter((e) => e && typeof e.type === 'string' && now - e.t <= 30 * 86400000), { type, t: now }].slice(-200);

/** What the kit reads of a type in the schema. */
export interface FreshSpec {
  required?: string[];
  quick?: string[];
  fields?: string[];
  values?: Record<string, string[]>;
  links?: Record<string, { to: string; many?: boolean }>;
  optional_when?: Record<string, Record<string, string[]>>;
}

/** Fields a person never types on a fresh note (made by the plugin, or a file). */
const NOT_ASKED = new Set(['type', 'date', 'created', 'name', 'title', 'tags']);

/** The rows a fresh note shows under its title: its `required` fields, then its `quick` ones, in that order, once. */
export function quickFieldsOf(spec: FreshSpec | null | undefined): string[] {
  const out: string[] = [];
  for (const f of [...(spec?.required ?? []), ...(spec?.quick ?? [])]) if (!NOT_ASKED.has(f) && !out.includes(f)) out.push(f);
  return out;
}

/** Each closed required field's first value, as the dialog chose (`vals[0]`): note type Idea, a project draft. */
export function closedDefaults(spec: FreshSpec | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of spec?.required ?? []) { const v = spec?.values?.[f]; if (v && v[0] && !NOT_ASKED.has(f)) out[f] = v[0]; }
  return out;
}

const emptyValue = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && !v.filter((x) => x !== null && String(x).trim()).length);

/** Whether `field` is optional right now, by the schema's `optional_when` (a project's goal while it is a draft). */
export function optionalNow(spec: FreshSpec | null | undefined, field: string, fm: Record<string, unknown>): boolean {
  const when = spec?.optional_when?.[field];
  if (!when) return false;
  return Object.entries(when).some(([k, vals]) => { const v = fm[k]; return vals.includes(typeof v === 'string' ? v.trim() : typeof v === 'number' || typeof v === 'boolean' ? String(v) : ''); });
}

export const CONNECT_FIELDS = ['projects', 'key_elements', 'topics'];
export const MUST_CONNECT = ['note', 'document'];

/** The nudge a note gets, or null: a note or document links to nothing of CONNECT_FIELDS ("Connect it to a project, Key
 *  Element or topic"), or a required field is empty and not optional now ("Which goal does it serve?"). Only once the
 *  note has a title or words (`started`); never a gate. */
export function nudgeOf(type: string, spec: FreshSpec | null | undefined, fm: Record<string, unknown>, started: boolean, label: (field: string, to: string) => string = (_f, to) => to): { field: string; text: string } | null {
  if (!started || !spec) return null;
  if (MUST_CONNECT.includes(type)) {
    const have = CONNECT_FIELDS.filter((f) => spec.links?.[f]);
    if (have.length && have.every((f) => emptyValue(fm[f]))) return { field: have[0] as string, text: 'Connect it to a project, Key Element or topic' };
  }
  for (const f of spec.required ?? []) {
    if (NOT_ASKED.has(f) || !emptyValue(fm[f]) || optionalNow(spec, f, fm)) continue;
    const link = spec.links?.[f];
    if (link) return { field: f, text: `Which ${label(f, link.to).toLowerCase()} does it serve?` };
  }
  return null;
}

/** The fresh note's key hints: ↵, ⇥, esc (no "esc discard" in Vim mode, where Esc changes mode). */
export function freshHints(vim: boolean, first = 'start writing'): [string, string][] {
  return vim ? [['↵', first], ['⇥', 'properties']] : [['↵', first], ['⇥', 'properties'], ['esc', 'discard']];
}

// ------------------------------------------------------------------------------------------------------------------
// With Obsidian

/** What the kit reads of Obsidian's app, files and leaves (the kit imports nothing; a plugin hands its own in). */
interface FFile { path: string; basename: string; extension: string; stat: { ctime: number }; parent?: { path: string; children?: unknown[] } | null }
interface FEditor { getValue(): string; focus(): void; setCursor(p: { line: number; ch: number }): void; lastLine(): number }
interface FScope { register?(mods: string[], key: string, fn: () => boolean | void): unknown; unregister?(h: unknown): void }
interface FView { file?: FFile | null; containerEl?: HTMLElement; editor?: FEditor; getViewType?(): string; scope?: FScope }
interface FLeaf {
  view?: FView; parent?: unknown;
  openFile(f: FFile, o?: Record<string, unknown>): Promise<void>;
  getViewState(): unknown; setViewState(s: unknown): Promise<void>; detach(): void;
}
interface FApp {
  vault: {
    getAbstractFileByPath(p: string): FFile | null; read(f: FFile): Promise<string>;
    process(f: FFile, fn: (text: string) => string): Promise<string>;
    on(name: string, cb: (...a: never[]) => unknown): unknown; offref?(ref: unknown): void; getConfig?(k: string): unknown;
  };
  workspace: {
    on(name: string, cb: (...a: never[]) => unknown): unknown; offref?(ref: unknown): void;
    iterateAllLeaves(cb: (l: FLeaf) => void): void; onLayoutReady(cb: () => unknown): void;
    getMostRecentLeaf?(): FLeaf | null; activeLeaf?: FLeaf | null; getLeaf(how?: boolean | string): FLeaf;
    setActiveLeaf(l: FLeaf, o?: { focus?: boolean }): void;
  };
  fileManager: { trashFile(f: FFile): Promise<void> };
  loadLocalStorage?(k: string): unknown; saveLocalStorage?(k: string, v: unknown): void;
  scope?: FScope;
  internalPlugins?: { getPluginById?(id: string): { enabled?: boolean } | null };
}

export interface FreshHost {
  /** Obsidian's App */
  app: object;
  registerEvent(ref: never): void;
  register(cb: () => unknown): void;
}

export interface FreshOptions {
  /** the plugin's id: each plugin keeps (and sweeps) only its own list */
  owner: string;
  /** after a fresh note was renamed (by Obsidian's inline title, or by the plugin): write `name`, update a view… */
  onRenamed?: (file: never, oldPath: string) => unknown;
  /** after one was trashed untouched (a view may drop its row) */
  onTrashed?: (path: string) => unknown;
}

export interface OpenFresh {
  /** 'auto': the active tab when it is an empty new tab, else a new tab; 'tab': a new tab; 'here': the active tab */
  where?: 'auto' | 'tab' | 'here';
  /** where the cursor goes: Obsidian's inline title (the view header's title when it is off), the plugin's own title
   *  element (a selector inside the view), or nowhere */
  title?: 'inline' | { selector: string } | 'none';
  /** the hint line's first words ("start writing", "write under Original Text") */
  first?: string;
  /** Esc undoes the creation (default true; never in Vim mode) */
  esc?: boolean;
  /** check a typed title against existing notes before Obsidian renames (default true) */
  guardName?: boolean;
  /** the words "A note called … exists" uses */
  noun?: string;
}

export interface FreshHandle {
  /** Puts a file (Obsidian's TFile) on the list with the exact text creation wrote. */
  remember(file: object, text: string): void;
  forget(path: string): void;
  isFresh(path: string): boolean;
  entries(): FreshEntry[];
  /** Opens a fresh file as OpenFresh says; resolves with the leaf (Obsidian's WorkspaceLeaf). */
  open(file: object, o?: OpenFresh): Promise<unknown>;
  /** Trash every fresh note no tab shows that is still untouched. */
  sweep(): Promise<string[]>;
  /** Trash one now if untouched (Esc); resolves true when it went. */
  discard(path: string): Promise<boolean>;
}

const keyOf = (owner: string) => `icor-fresh:${owner}`;

const showsPath = (app: FApp, path: string): boolean => {
  let hit = false;
  app.workspace.iterateAllLeaves((l: FLeaf) => {
    // a tab asleep since the start (deferred) has no view file yet: its saved state names it
    const st = l?.getViewState?.() as { type?: string; state?: { file?: unknown } } | undefined;
    const tab = st?.type === 'markdown' || st?.type === 'canvas';
    if (l?.view?.file?.path === path || (tab && st?.state?.file === path)) hit = true;
  });
  return hit;
};

const vimOn = (app: FApp): boolean => !!app.vault.getConfig?.('vimMode');

/** The per-device fresh list and everything that follows from it, for one plugin. */
export function freshNotes(host: FreshHost, opts: FreshOptions): FreshHandle {
  const app = host.app as FApp;
  const reg = (ref: unknown) => host.registerEvent(ref as never);
  const key = keyOf(opts.owner);
  const load = (): FreshEntry[] => {
    let raw: unknown = null;
    try { raw = app.loadLocalStorage?.(key); } catch { raw = null; }
    if (typeof raw === 'string') { try { raw = JSON.parse(raw); } catch { raw = []; } }
    return freshPrune(raw);
  };
  const save = (list: FreshEntry[]) => { try { app.saveLocalStorage?.(key, list.length ? list : null); } catch (e) { kitQuiet(e); /* local storage full or gone: nothing to keep */ } };
  const get = (path: string) => load().find((e) => e.path === path) ?? null;
  const forget = (path: string) => { const l = load(); const n = l.filter((e) => e.path !== path); if (n.length !== l.length) save(n); };
  /** paths a tab showed in this session (a note forgotten and remembered again keeps it) */
  const seen = new Set<string>();
  /** paths made in this session, and whether the start gate has passed */
  const madeNow = new Set<string>();
  let started = false;
  const mark = (path: string, patch: Partial<FreshEntry>) => { if (patch.shown) seen.add(path); save(load().map((e) => (e.path === path ? { ...e, ...patch } : e))); };

  const fileAt = (path: string): FFile | null => { const f = app.vault.getAbstractFileByPath(path); return f && f.extension ? f : null; };
  const untouched = async (path: string): Promise<boolean> => {
    const e = get(path), f = fileAt(path);
    if (!e || !f) return false;
    const text = await app.vault.read(f);
    return isUntouched(e, { path: f.path, ctime: f.stat.ctime, text, basename: f.basename });
  };
  const trashing = new Set<string>();
  const discard = async (path: string): Promise<boolean> => {
    if (trashing.has(path)) return false;
    trashing.add(path);
    try {
      if (!(await untouched(path))) { forget(path); return false; }
      const f = fileAt(path);
      forget(path);
      if (!f) return false;
      await app.fileManager.trashFile(f);
      opts.onTrashed?.(path);
      return true;
    } finally { trashing.delete(path); }
  };
  const sweep = async (): Promise<string[]> => {
    const gone: string[] = [];
    for (const e of load()) {
      // before the start gate only notes made in this session (left from an earlier one, words may still be on their
      // way from another device through Sync)
      if (!started && !madeNow.has(e.path)) continue;
      if (showsPath(app, e.path)) { if (!e.shown) mark(e.path, { shown: true }); continue; }
      if (!fileAt(e.path)) { forget(e.path); continue; }
      if (e.shown && (await discard(e.path))) gone.push(e.path);
    }
    return gone;
  };

  // a touch anywhere (an edit, a property set in Context, a rename) takes the note off the list
  reg(app.vault.on('modify', (f: FFile) => {
    const e = get(f.path);
    if (!e) return;
    void app.vault.read(f).then((text: string) => { if (hashText(text) !== e.hash) forget(f.path); });
  }));
  reg(app.vault.on('rename', (f: FFile, old: string) => {
    if (!get(old)) return;
    forget(old);
    void opts.onRenamed?.(f as never, old);
  }));
  reg(app.vault.on('delete', (f: FFile) => forget(f.path)));
  // the last tab showing it closed, or shows another file
  let timer: number | null = null;
  const later = () => { if (timer) window.clearTimeout(timer); timer = window.setTimeout(() => { timer = null; void sweep(); }, 250); };
  reg(app.workspace.on('layout-change', later));
  reg(app.workspace.on('file-open', later));
  host.register(() => { if (timer) window.clearTimeout(timer); });
  // the next start: notes left untouched when Obsidian was quit or crashed (every entry counts as shown by then)
  // With Obsidian Sync on, words typed on another device may still be on their way at start: wait a minute (the hash
  // and ctime are checked again then, so a pulled change keeps the note)
  const syncOn = (): boolean => { try { return !!app.internalPlugins?.getPluginById?.('sync')?.enabled; } catch { return true; } };
  app.workspace.onLayoutReady(() => {
    window.setTimeout(() => {
      for (const e of load()) if (!e.shown && Date.now() - e.at > 2000) mark(e.path, { shown: true });
      started = true;
      void sweep();
    }, syncOn() ? 60000 : 1500);
  });

  /** the open fresh views' clean-ups, run when the plugin unloads */
  const live = new Set<() => void>();
  host.register(() => { for (const d of [...live]) d(); });

  const remember = (file: FFile, text: string) => {
    madeNow.add(file.path);
    const all = load();
    const prev = all.find((e) => e.path === file.path);
    const list = all.filter((e) => e.path !== file.path);
    // remembered again (a canvas Obsidian writes back as "{}" on opening): a tab that showed it still counts
    const shown = !!prev?.shown || seen.has(file.path) || showsPath(app, file.path);
    list.push({ path: file.path, ctime: file.stat.ctime, hash: hashText(text), at: prev?.at ?? Date.now(), ...(shown ? { shown } : {}) });
    save(list);
  };

  const open = async (file: FFile, o: OpenFresh = {}): Promise<FLeaf> => {
    const ws = app.workspace;
    const before = ws.getMostRecentLeaf?.() ?? ws.activeLeaf ?? null;
    const prevActive = ws.activeLeaf ?? before;
    const emptyHere = !!before && before.view?.getViewType?.() === 'empty';
    const where = o.where ?? 'auto';
    const leaf = where === 'here' || (where === 'auto' && emptyHere) ? (before ?? ws.getLeaf(false)) : ws.getLeaf('tab');
    const wasEmpty = leaf === before && emptyHere;
    const prevState = leaf === before && !emptyHere ? leaf.getViewState() : null;
    const newTab = leaf !== before;
    await leaf.openFile(file, { active: true, state: { mode: 'source' } });
    ws.setActiveLeaf(leaf, { focus: true });
    mark(file.path, { shown: true });
    const view = leaf.view;
    const root: HTMLElement | undefined = view?.containerEl;
    if (!root) return leaf;
    const doc = docOf(root);
    const win = doc.defaultView ?? window;
    const vim = vimOn(app);
    root.classList.add('ik-fresh');
    const temp = file.basename;
    // Obsidian's TFile changes its path in place on a rename: keep the path it was opened under
    const startPath = file.path;

    // the title: Obsidian's inline title, else the view header's title (it renames in place too), else the plugin's own
    const titleEl = (): HTMLElement | null => {
      if (o.title && typeof o.title === 'object') return root.querySelector<HTMLElement>(o.title.selector);
      if (o.title === 'none') return null;
      const inline = root.querySelector<HTMLElement>('.inline-title');
      if (inline && inline.offsetParent !== null) return inline;
      return root.querySelector<HTMLElement>('.view-header-title');
    };
    const focusTitle = () => {
      const title = titleEl();
      if (!title) return;
      title.focus();
      const sel = doc.getSelection();
      if (sel && title.textContent) { const r = doc.createRange(); r.selectNodeContents(title); sel.removeAllRanges(); sel.addRange(r); }
    };
    focusTitle();
    // Obsidian may hand the focus to the editor a moment after opening (its own eState): take it back while nothing is
    // typed yet, so the first key always lands in the title
    for (const ms of [60, 180, 400]) {
      win.setTimeout(() => {
        const a = doc.activeElement;
        if (a && root.contains(a) && a.closest('.cm-content') && nothingTyped()) focusTitle();
      }, ms);
    }

    // the hint line at the foot of the text column, only while nothing is written
    const sizer = root.querySelector<HTMLElement>('.cm-sizer') ?? root.querySelector<HTMLElement>('.view-content');
    let hints: HTMLElement | null = null;
    if (sizer) {
      const box = doc.createElement('div');
      box.className = 'ik-fresh-hints';
      // right under the text (before the linked mentions), on the text column
      const text = sizer.querySelector(':scope > .cm-contentContainer');
      if (text) text.insertAdjacentElement('afterend', box); else sizer.appendChild(box);
      hints = keyHints(box, { hints: freshHints(vim, o.first) });
    }
    let exists: HTMLElement | null = null;
    let existing: FFile | null = null;
    let scoped: unknown = null;
    const openExisting = () => { if (existing) void ws.getLeaf('tab').openFile(existing); };
    let scopeOf: FScope | null = null;
    const unscope = () => { if (scoped) { scopeOf?.unregister?.(scoped); scoped = null; } };
    const refs: unknown[] = [];
    let over = false;
    const done = () => {
      if (over) return;
      over = true;
      live.delete(done);
      root.classList.remove('ik-fresh');
      hints?.parentElement?.remove(); hints = null;
      exists?.remove(); existing = null;
      root.removeEventListener('keydown', onKey, true);
      root.removeEventListener('blur', onBlur, true);
      root.removeEventListener('input', onInput, true);
      for (const r of refs) { ws.offref?.(r); app.vault.offref?.(r); }
      refs.length = 0;
      unscope();
    };
    const nothingTyped = (): boolean => {
      const e = get(file.path);
      if (!e || leaf.view?.file?.path !== file.path) return false;
      const t = titleEl();
      if (t && t.textContent !== temp && (t.textContent ?? '').trim() !== '') return false;
      const ed = leaf.view?.editor;
      if (ed && typeof ed.getValue === 'function' && hashText(ed.getValue()) !== e.hash) return false;
      return true;
    };
    // the "name exists" check, in the capture phase, before Obsidian's own inline-title handler commits a rename
    const taken = (typed: string): FFile | null => {
      const name = safeName(typed);
      if (!name || name.toLowerCase() === temp.toLowerCase()) return null;
      const folder = file.parent;
      const siblings = ((folder?.children ?? []) as FFile[]).filter((c) => c.extension === file.extension && c.path !== file.path);
      const hit = takenName(siblings.map((s) => s.basename), name);
      return hit ? siblings.find((s) => s.basename === hit) ?? null : null;
    };
    const refuse = (t: HTMLElement, other: FFile, typed: string) => {
      t.textContent = temp;
      // the typed words are never only on screen: they go into the note as its first body line
      void app.vault.process(file, (md: string) => {
        const m = /^---\r?\n[\s\S]*?\r?\n---\r?\n?/.exec(md);
        const head = m ? m[0] : '';
        const body = md.slice(head.length);
        return `${head}${typed.trim()}\n${body}`;
      });
      exists?.remove();
      exists = doc.createElement('div');
      exists.className = 'ik-fresh-exists';
      const what = o.noun ?? 'note';
      exists.textContent = `A ${what} called ${other.basename} exists · `;
      const k = doc.createElement('span'); k.className = 'ik-key ik-key--quiet'; k.textContent = '⌘↵';
      exists.appendChild(k);
      exists.appendChild(doc.createTextNode(' open it'));
      t.insertAdjacentElement('afterend', exists);
      existing = other;
      // a click on the line opens it too; ⌘↵ goes through Obsidian's own key scope (its hotkeys see the key before any
      // element does), only while this note is in front
      exists.setAttribute('role', 'button');
      exists.tabIndex = 0;
      exists.addEventListener('click', openExisting);
      const sc = view?.scope ?? app.scope;
      if (!scoped && sc?.register) { scopeOf = sc; scoped = sc.register(['Mod'], 'Enter', () => { if (!existing) return true; openExisting(); return false; }); }
    };
    const onKey = (ev: KeyboardEvent) => {
      const t = titleEl();
      // Esc discards only from the title or the body (never from a property, a picker or a canvas card), with nothing
      // typed anywhere; a view without an editor (a canvas) only while it has no card at all
      const tgt = ev.target instanceof Element ? ev.target : null;
      const fromTitle = !!t && !!tgt && (tgt === t || t.contains(tgt));
      const fromBody = !!tgt?.closest('.cm-content') && !tgt.closest('.metadata-container') && !!leaf.view?.editor;
      const noCards = !!leaf.view?.editor || !root.querySelector('.canvas-node');
      if (ev.key === 'Escape' && o.esc !== false && !vim && (fromTitle || fromBody) && noCards && nothingTyped()) {
        ev.preventDefault(); ev.stopImmediatePropagation();
        done();
        void (async () => {
          if (wasEmpty || !prevState) { if (newTab || wasEmpty) leaf.detach(); }
          else await leaf.setViewState(prevState);
          await discard(file.path);
          if (prevActive && prevActive !== leaf && prevActive.parent) ws.setActiveLeaf(prevActive, { focus: true });
        })();
        return;
      }
      if (ev.key === 'Enter' && !ev.isComposing && t && ev.target === t && o.guardName !== false) {
        const typed = t.textContent ?? '';
        const other = taken(typed);
        if (other) {
          ev.preventDefault(); ev.stopImmediatePropagation();
          refuse(t, other, typed);
          const ed = leaf.view?.editor;
          if (ed) { ed.focus(); ed.setCursor({ line: ed.lastLine(), ch: 0 }); }
        }
      }
    };
    const onBlur = (ev: FocusEvent) => {
      const t = titleEl();
      if (!t || ev.target !== t || o.guardName === false) return;
      const typed = t.textContent ?? '';
      const other = taken(typed);
      if (other) { ev.stopImmediatePropagation(); refuse(t, other, typed); }
    };
    const onInput = () => { if (hints && !nothingTyped()) { hints.parentElement?.remove(); hints = null; } };
    root.addEventListener('keydown', onKey, true);
    root.addEventListener('blur', onBlur, true);
    root.addEventListener('input', onInput, true);
    // the hints go with the first word (in the body or the title) and never come back on that note
    refs.push(ws.on('editor-change', (_ed: unknown, info: FView | null) => { if (info?.file?.path === file.path && hints) { hints.parentElement?.remove(); hints = null; } }));
    // leaving the note (another file in this tab, the tab closed) ends the fresh state, and every listener with it
    refs.push(ws.on('file-open', (f: FFile | null) => { if (ws.activeLeaf === leaf && f?.path !== file.path) done(); }));
    refs.push(ws.on('layout-change', () => { if (!root.isConnected || leaf.view?.file?.path !== file.path) done(); }));
    refs.push(app.vault.on('rename', (_f: FFile, old: string) => { if (old === startPath) { exists?.remove(); done(); } }));
    live.add(done);
    return leaf;
  };

  return { remember, forget, isFresh: (p) => !!get(p), entries: load, open, sweep, discard };
}
