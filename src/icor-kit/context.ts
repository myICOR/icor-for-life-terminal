/* ICOR kit 1.15.0, copied from icor-for-life-objects/kit by kit/sync.mjs. Do not edit this copy: change kit/ in ICOR Objects, then sync. */
/* Context (kit 1.7.0): the right sidebar's tab that follows the tab you work in. Spec: "design - Agenda and Context
 * sidebar" (5 Dec 2026, Linear ICOR-59 / ICOR-71).
 *
 * No plugin depends on another. What they share is a registry on the main window and a DOM contract, never an import:
 *
 *   window.icorContext = { api, kit, owner, parts: Map, part(spec), candidates: Map, day: Map }
 *     part(spec) → { refresh(), show({ open?, title?, noPage? }), dispose() }   any copy adds its own parts
 *   window.icorContextQueue = [spec, …]   parts pushed by a copy that came before any registry (drained on creation)
 *
 *   section.icor-context[data-kit-version][data-mode="sidebar|drawer"]       in the Context leaf's contentEl
 *     div.icor-context__bar[role=tablist]   the segments (two parts or more) or a quiet label, the pin at the right end
 *     div.icor-context__body
 *       section[data-icor-context-part="<id>"][data-owner][role=tabpanel]
 *         div.icor-context__tree[role=tree]                 what the part draws (kit rows are treeitems)
 *     div.icor-context__foot                 the key hints, only while focus is in the view
 *     div.icor-context__live[aria-live=polite]
 *
 *   window events: icor-context:refresh { part?, section? }, icor-context:show { part, open, title, noPage },
 *   icor-context:enter, icor-context:release. Row keys reach a row's owner as the bubbling `icor-daily:key` (the kit
 *   rows' contract).
 *
 *   A refresh is a request, not a draw (kit 1.12.2): the host gathers what is asked for until the next animation frame
 *   and draws each thing once: everything, a part, or one section of the Day part ({ part: 'day', section: '<id>' }:
 *   only that section's render runs, and only its element is replaced). Nothing is drawn while Context is hidden: the
 *   view is marked dirty and drawn when it shows.
 *
 * ONE copy registers the view type `icor-context` (Obsidian's registerView throws on a second registration, and a
 * plugin cannot unregister a view without unloading): ICOR Objects, at once in its onload. Any other ICOR plugin only
 * when no copy holds it, decided after the layout is ready in the order Planner, Focus, Journal, ICOR Agents, and again
 * when the holder unloads (it fires icor-context:release once Obsidian has unregistered its type).
 *
 * The pure parts (claimWinner, partsFor, frontPart, openDecision, barFor, emptyWords, viewKindOf, subjectName,
 * segmentStep, stepIndex, hintsFor, contextApiOk) take plain data, for the tests. Nothing is imported from Obsidian: ItemView, Scope, Platform
 * and setIcon come in through useObsidian. */
import { docOf, newEl, drawIcon, kitObsidian, kitQuiet, winOf } from './settings';
import { segmentedControl } from './controls';

/* ─── the pure parts ─────────────────────────────────────────────────────────────────────────────────────────────── */

export const CONTEXT_VIEW_TYPE = 'icor-context';
/** The contract's version: a part that needs a newer one is not drawn by an older host. */
export const CONTEXT_API = 1;
/** Who registers the host: Objects first (at once); the others only when no copy holds it, in this order. */
export const CONTEXT_CLAIM_ORDER = ['icor-for-life-objects', 'icor-for-life-planner', 'icor-for-life-focus', 'icor-for-life-journal', 'icor-for-life-chat'];
export const CONTEXT_ICON = 'scan-text';
/** The shared setting (per device, one value for every ICOR plugin): open the sidebar on a selecting click. */
export const AUTO_OPEN_KEY = 'icor-context:auto-open';

const rankOf = (owner: string) => { const i = CONTEXT_CLAIM_ORDER.indexOf(owner); return i < 0 ? CONTEXT_CLAIM_ORDER.length : i; };

/** Which candidate registers the host now: none while one holds it; else the first in the claim order. Pure. */
export function claimWinner(owner: string | null | undefined, candidates: Iterable<string>): string | null {
  if (owner) return null;
  let best: string | null = null;
  for (const c of candidates) if (best === null || rankOf(c) < rankOf(best)) best = c;
  return best;
}

export interface ContextCtx {
  leaf: unknown; view: unknown; viewType: string;
  file: { path: string; basename: string; extension?: string } | null;
  isDaily: boolean;
  /** The daily note's day (YYYY-MM-DD) when it is one, else today. */
  date: string;
  mode: 'sidebar' | 'drawer';
  width: number;
  now: Date;
  kept: boolean;
}

export interface ContextPartSpec {
  /** Unique and stable: 'planner-leftover', 'objects-connections', 'focus-selected' … */
  id: string;
  /** The plugin's manifest id. */
  owner: string;
  /** The segment's name. */
  label: string;
  /** The view types it serves ('markdown', 'icor-focus-view' …); '*' for every view. */
  views: string[] | '*';
  applies?(ctx: ContextCtx): boolean;
  /** Its place among the parts of a view. */
  order: number;
  /** Draws into `el` (emptied first; a role=tree). May be async. */
  render(el: HTMLElement, ctx: ContextCtx): void | Promise<void>;
  /** The quiet label when it is the only part ("Selected in Focus"). */
  label2?(ctx: ContextCtx): string;
  /** The contract version it needs (default 1). */
  api?: number;
  /** Old sidebar view types this part replaces: their leaves in the right sidebar close once it is registered. */
  replaces?: string[];
  /** Keys while focus is in this part but on no row that takes them ('k', 'j' …). */
  keys?: Record<string, () => unknown>;
  /** The title the live region says on an auto-open ("Context: Replace the ERP"). */
  title?(ctx: ContextCtx): string;
}
export interface ContextPartHandle { refresh(): void; show(o?: { open?: boolean; title?: string; noPage?: boolean }): void; dispose(): void }

/** Whether a spec has the contract's shape and speaks a version this host speaks. Pure. */
export function contextApiOk(spec: unknown, api = CONTEXT_API): spec is ContextPartSpec {
  if (!spec || typeof spec !== 'object') return false;
  const s = spec as Record<string, unknown>;
  const views = s.views;
  return typeof s.id === 'string' && !!s.id && typeof s.owner === 'string' && typeof s.label === 'string' && typeof s.render === 'function'
    && (views === '*' || (Array.isArray(views) && views.every((v) => typeof v === 'string')))
    && (s.api === undefined || (typeof s.api === 'number' && s.api <= api));
}

/** The parts that apply to a view, in their order (a part whose test throws does not apply). Pure. */
export function partsFor<T extends Pick<ContextPartSpec, 'views' | 'order' | 'applies' | 'id' | 'api'>>(parts: Iterable<T>, viewType: string, ctx: ContextCtx | null, api = CONTEXT_API): T[] {
  const out: T[] = [];
  for (const p of parts) {
    if ((p.api ?? 1) > api) continue;
    if (p.views !== '*' && !p.views.includes(viewType)) continue;
    let ok = true;
    if (p.applies && ctx) { try { ok = !!p.applies(ctx); } catch { ok = false; } }
    if (ok) out.push(p);
  }
  return out.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}

/** The part in front: a selection's part just shown, else the one picked last for this view type, else the first. Pure. */
export function frontPart(ids: string[], remembered?: string | null, forced?: string | null): string | null {
  if (forced && ids.includes(forced)) return forced;
  if (remembered && ids.includes(remembered)) return remembered;
  return ids[0] ?? null;
}

/** The bar over the parts: segments for two or more, a quiet label for one, nothing for none. Pure. */
export function barFor(n: number): 'segments' | 'label' | 'none' {
  return n >= 2 ? 'segments' : n === 1 ? 'label' : 'none';
}

/** The longest a press inside Context holds its draws (kit 1.11.1): a lost pointerup never keeps it stale. */
export const PRESS_HOLD_MS = 1500;
export type OpenTrigger = 'click' | 'key' | 'arrow' | 'refresh';
/** What a selection does to the sidebar (decision 5). A click, a tap or ↵/Space opens it (expands a folded sidebar,
 *  brings Context to the front) while the setting is on; arrows and refreshes never open it. On a phone only an item
 *  with no page of its own opens the drawer (a tap opens the item's page). Pure. */
export function openDecision(o: { trigger: OpenTrigger; autoOpen: boolean; mobile: boolean; collapsed: boolean; inFront: boolean; noPage?: boolean }): { expand: boolean; reveal: boolean; announce: boolean } {
  const selecting = o.trigger === 'click' || o.trigger === 'key';
  if (!selecting) return { expand: false, reveal: false, announce: false };
  if (o.mobile) { const go = !!o.noPage; return { expand: go && o.collapsed, reveal: go, announce: go }; }
  if (!o.autoOpen) return { expand: false, reveal: false, announce: false };
  return { expand: o.collapsed, reveal: !o.inFront || o.collapsed, announce: true };
}

/** The words for the thing in front when nothing applies (a view's display text is its file's name, not its kind).
 *  Kit 1.13.0: the suite's own views too, so Context says what is in front ("Nothing to show for a Planner task"),
 *  never "No note open" for a page that is not a note. A view may name itself with `icorContextKind` (a string, or a
 *  function that returns one); that wins. */
export const EMPTY_WORDS: Readonly<Record<string, string>> = {
  canvas: 'a canvas', graph: 'the graph', localgraph: 'the graph', pdf: 'a PDF', image: 'a picture', audio: 'a recording',
  video: 'a video', empty: 'an empty tab', 'release-notes': 'the release notes', search: 'the search', webviewer: 'a web page',
  'file-explorer': 'the files', bookmarks: 'the bookmarks', 'all-properties': 'the properties', tag: 'the tags',
  markdown: 'this note', bases: 'a base',
  'icor-for-life-planner-board': 'the Planner', 'icor-for-life-planner-task': 'a Planner task',
  'icor-for-life-planner-projects': 'Projects', 'icor-for-life-planner-week': 'the week', 'icor-for-life-planner-tray': 'the Agenda',
  'icor-focus-view': 'Focus', 'icor-focus-inbox': 'the Focus inbox',
  'icor-for-life-journal': 'the Journal', 'icor-for-life-journal-past': 'the Journal',
  'icor-for-life-ink': 'Handwriting', 'icor-pdf-highlights': 'the highlights', 'icor-canvases': 'the canvases',
  'icor-sqlite-viewer-browser': 'a database', 'icor-sqlite-viewer-dashboards': 'the dashboards', 'icor-sqlite-viewer-json': 'a JSON file',
  'icor-chat-view': 'a chat', 'icor-chat-group-view': 'a group chat', 'icor-chat-bots-view': 'the bots',
  'icor-chat-bot-details-view': 'a bot', 'icor-chat-subagent-view': 'a helper\'s work', 'icor-for-life-terminal': 'the terminal',
  'icor-folder-place': 'a folder', 'icor-html-view': 'a page', 'myicor-dashboard': 'myICOR', 'micor-room-dash': 'a room',
};
export function emptyWords(viewType: string | null | undefined, kind?: string | null): string {
  if (kind && kind.trim()) return kind.trim();
  return (viewType && EMPTY_WORDS[viewType]) || 'this tab';
}
/** What a view calls itself for Context (kit 1.13.0): its `icorContextKind`, a string or a function; '' when it has none
 *  or it throws. Pure. */
export function viewKindOf(view: unknown): string {
  const k = view && typeof view === 'object' ? (view as { icorContextKind?: unknown }).icorContextKind : undefined;
  try {
    const v = typeof k === 'function' ? (k as () => unknown).call(view) : k;
    return typeof v === 'string' ? v.trim() : '';
  } catch (e) { kitQuiet(e); return ''; }
}
/** The subject's name the bar shows when no part claims the tab in front (kit 1.13.0): the tab's own name, as its tab
 *  header says it ("Focus", "send the invoice to Priya Raman"), never a part's name. '' for an empty tab. Pure. */
export function subjectName(viewType: string | null | undefined, displayText: string | null | undefined): string {
  if (!viewType || viewType === 'empty') return '';
  return String(displayText ?? '').replace(/\s+/g, ' ').trim();
}

/** The next segment for [ and ]: stops at the ends. Pure. */
export function segmentStep(i: number, n: number, key: string): number {
  if (n <= 0) return -1;
  if (key === '[') return Math.max(0, i - 1);
  if (key === ']') return Math.min(n - 1, i + 1);
  return i;
}

/** The next item for a key in a list of `n` items: ArrowUp, ArrowDown, Home, End. Stops at the ends. Pure. */
export function stepIndex(i: number, n: number, key: string): number {
  if (n <= 0) return -1;
  if (key === 'Home') return 0;
  if (key === 'End') return n - 1;
  if (key === 'ArrowDown') return Math.min(n - 1, i + 1);
  if (key === 'ArrowUp') return Math.max(0, i - 1);
  return i;
}

/** The hints the foot shows for a focused row, from its data-hints ("↵:open;X:nothing to do"), else the defaults for a
 *  task row or a head. At most three (the kit's rule). Pure. */
export function hintsFor(dataHints: string | null | undefined, head: boolean, mac: boolean, max = 3): Array<[string, string]> {
  if (dataHints) return dataHints.split(';').map((h) => h.split(':')).filter((p) => p.length === 2).map(([k = '', v = '']): [string, string] => [k, v]).slice(0, max);
  void mac;
  if (head) return [['↑↓', 'move'], ['←→', 'fold'], ['esc', 'back']];
  return [['↑↓', 'move'], ['.', 'menu'], ['esc', 'back']];
}

/** The shared setting read from what Obsidian's local storage gave (a word: false is dropped by saveLocalStorage). */
export const autoOpenFrom = (v: unknown): boolean => !(v === false || v === 'false');

/* ─── the registry (one, on the main window) ─────────────────────────────────────────────────────────────────────── */

export interface DaySectionEntry { id: string; part: string; order: number; owner: string; render(el: HTMLElement, ctx: ContextCtx): void | Promise<void> }
export interface ContextRegistry {
  api: number; kit: string;
  owner: string | null;
  parts: Map<string, ContextPartSpec>;
  candidates: Map<string, () => void>;
  /** The daily sections the shim gathers into the Day part (kit/daily.ts). */
  day: Map<string, DaySectionEntry>;
  part(spec: ContextPartSpec): ContextPartHandle;
}
type CtxWin = Window & { icorContext?: ContextRegistry; icorContextQueue?: ContextPartSpec[] };
/** Obsidian's main window: plugins' code runs in it, even for a pop-out's view, and there it is the global object. null
 *  where there is none (Node, in tests: a test that needs one sets `globalThis.window = globalThis`). Since kit 1.12.3 the
 *  kit names `window`, never `globalThis`, as the community directory's scanner asks. */
export const mainWin = <T = Window>(): T | null => (typeof window === 'undefined' ? null : (window as unknown as T));
const STAND_IN: Record<string, unknown> = {};
/** Where what the kit's copies share lives (Context's registry, the update guard's queue, the daily undo): the main
 *  window, else (no window: tests) one object of this copy that stands in for it. */
export const kitHome = <T>(): T => mainWin<T>() ?? (STAND_IN as T);
/** Plugins' code runs in the main window, even for a pop-out's view: `window` is the main window. */
const home = (): CtxWin => kitHome<CtxWin>();
const fire = (name: string, detail: Record<string, unknown> = {}) => { try { home().dispatchEvent(new CustomEvent(name, { detail })); } catch (e) { kitQuiet(e); /* no window (tests) */ } };

/** The registry, made by the first copy that needs it (the same object for every plugin). */
export function contextRegistry(version: string): ContextRegistry {
  const w = home();
  if (w.icorContext && typeof w.icorContext.part === 'function') return w.icorContext;
  const reg: ContextRegistry = {
    api: CONTEXT_API, kit: version, owner: null, parts: new Map(), candidates: new Map(), day: new Map(),
    part(spec) {
      if (!contextApiOk(spec, reg.api)) {
        console.warn(`ICOR kit: a Context part (${String((spec as { id?: unknown })?.id)}) does not have the contract's shape or needs a newer contract; not drawn`);
        return { refresh() {}, show() {}, dispose() {} };
      }
      reg.parts.set(spec.id, spec);
      fire('icor-context:refresh', { parts: true });
      return {
        refresh: () => fire('icor-context:refresh', { part: spec.id }),
        show: (o = {}) => fire('icor-context:show', { part: spec.id, open: o.open !== false, title: o.title ?? '', noPage: !!o.noPage }),
        dispose: () => { if (reg.parts.get(spec.id) === spec) { reg.parts.delete(spec.id); fire('icor-context:refresh', { parts: true }); } },
      };
    },
  };
  w.icorContext = reg;
  const q = w.icorContextQueue;
  if (Array.isArray(q)) { for (const s of q.splice(0)) reg.part(s); }
  return reg;
}

interface PluginLike {
  manifest: { id: string };
  app: object;
  register(cb: () => unknown): void;
  registerEvent(ref: unknown): void;
  registerView?(type: string, make: (leaf: unknown) => unknown): void;
  addCommand(c: { id: string; name: string; icon?: string; callback?: () => unknown; checkCallback?: (checking: boolean) => boolean | void }): unknown;
}

/** One plugin's part, kept for as long as the plugin is loaded (it leaves the registry on unload). */
export function contextPartWith(plugin: PluginLike, version: string, spec: Omit<ContextPartSpec, 'owner'> & { owner?: string }): ContextPartHandle {
  const full: ContextPartSpec = { ...spec, owner: spec.owner ?? plugin.manifest.id };
  const h = contextRegistry(version).part(full);
  plugin.register(() => h.dispose());
  return h;
}

/** The shared setting: open the sidebar when something is selected (on by default). */
export function contextAutoOpen(app: object): boolean {
  return autoOpenFrom((app as { loadLocalStorage?(k: string): unknown }).loadLocalStorage?.(AUTO_OPEN_KEY));
}
export function setContextAutoOpen(app: object, on: boolean): void {
  (app as { saveLocalStorage?(k: string, v: unknown): void }).saveLocalStorage?.(AUTO_OPEN_KEY, on ? 'true' : 'false');
  fire('icor-context:setting', { autoOpen: on });
}

/* ─── the host (run by one copy) ─────────────────────────────────────────────────────────────────────────────────── */

interface Leafish {
  view?: Viewish; parent?: { selectTab?(l: Leafish): void; children?: Leafish[] } | null; getRoot?(): unknown; detach?(): void;
  setViewState?(s: { type: string; active?: boolean; state?: unknown }): Promise<void>; isDeferred?: boolean; loadIfDeferred?(): Promise<void>;
  getViewState?(): { type: string; state?: unknown };
}
interface Viewish {
  file?: { path: string; basename: string; extension?: string } | null; contentEl?: HTMLElement; containerEl?: HTMLElement; leaf?: Leafish;
  getViewType?(): string; getDisplayText?(): string;
  editor?: { focus(): void; getCursor(): unknown; setCursor(p: unknown): void };
}
interface Splitish { collapsed?: boolean; expand?(): void; children?: Array<{ children?: Leafish[] }> }
interface Appish {
  workspace: {
    on(name: string, cb: (...a: unknown[]) => unknown): unknown;
    getLeavesOfType(t: string): Leafish[]; onLayoutReady(cb: () => unknown): void;
    getMostRecentLeaf?(root?: unknown): Leafish | null; activeLeaf?: Leafish | null;
    setActiveLeaf?(leaf: Leafish, o?: { focus?: boolean }): void;
    revealLeaf?(leaf: Leafish): unknown; getRightLeaf?(split: boolean): Leafish | null;
    createLeafInParent?(parent: unknown, index: number): Leafish;
    rootSplit?: unknown; leftSplit?: Splitish; rightSplit?: Splitish; floatingSplit?: unknown;
    layoutReady?: boolean; requestSaveLayout?(): void;
  };
  commands?: { executeCommandById?(id: string): boolean; removeCommand?(id: string): void };
  loadLocalStorage?(k: string): unknown; saveLocalStorage?(k: string, v: unknown): void;
  keymap?: { pushScope(s: unknown): void; popScope(s: unknown): void };
  scope?: unknown;
  plugins?: { enabledPlugins?: Set<string> };
}
export interface ContextVault { version: string; dateOf(path: string): string | null; todayKey(now?: Date): string }

function mk<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = newEl(parent, tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  parent.appendChild(e);
  return e;
}
const shown = (el: Element) => (el as HTMLElement).getClientRects().length > 0;
const isMacNow = () => kitObsidian()?.Platform?.isMacOS ?? /Mac/.test(mainWin()?.navigator?.platform ?? '');
const isMobileNow = () => !!kitObsidian()?.Platform?.isMobile || mainWin<{ icorContextForceMobile?: boolean }>()?.icorContextForceMobile === true;

const FRONT_KEY = 'icor-context:front';
const MIGRATED_KEY = 'icor-context:migrated';
const TRAY = 'icor-for-life-planner-tray';
const OLD_CONNECTIONS = 'icor-for-life-connections';

/** Takes part in hosting Context: Objects registers it at once; any other copy only when none holds it. Call in onload
 *  (after useObsidian with ItemView and Scope). index.ts's contextHost(plugin) passes the vault. */
/** Does Context follow the same thing as before (the same tab, the same file in it, the same kind of view)? Then a
 *  leaf change (a press inside Context itself, a sidebar tab) draws nothing (kit 1.10.2). */
export function sameFollow<L>(a: { leaf: L | null; path: string; kind: string } | null, b: { leaf: L | null; path: string; kind: string }): boolean {
  return !!a && a.leaf === b.leaf && a.path === b.path && a.kind === b.kind;
}

/** What Context last drew for (kit 1.10.3): every full draw records it, wherever the followed tab changed (followed,
 *  kept, let go, a part shown, Context entered); a leaf change draws again only when it differs from that. */
export class FollowGate<L> {
  private last: { leaf: L | null; path: string; kind: string } | null = null;
  drew(now: { leaf: L | null; path: string; kind: string }): void { this.last = now; }
  shouldDraw(now: { leaf: L | null; path: string; kind: string }): boolean { return !sameFollow(this.last, now); }
}

/** A press inside Context holds its draws until the click is through (kit 1.11.1): `press` starts the hold, `owe` keeps
 *  a draw asked for meanwhile (a whole draw, one part's, or one section of a part: kit 1.12.2) and says whether it was
 *  held, `letGo` ends it and gives what is owed: everything, the parts asked for, the sections of parts not owed whole
 *  (`sections`, only when there are any), or nothing. */
export class PressHold<V> {
  private held = new Map<V, { all: boolean; parts: Set<string>; sections: Map<string, Set<string>> }>();
  press(v: V): boolean { if (this.held.has(v)) return false; this.held.set(v, { all: false, parts: new Set(), sections: new Map() }); return true; }
  holding(v: V): boolean { return this.held.has(v); }
  owe(v: V, only?: string, section?: string): boolean {
    const h = this.held.get(v);
    if (!h) return false;
    if (only && section) { let s = h.sections.get(only); if (!s) h.sections.set(only, (s = new Set())); s.add(section); }
    else if (only) h.parts.add(only);
    else h.all = true;
    return true;
  }
  letGo(v: V): { all: boolean; parts: string[]; sections?: Array<[string, string[]]> } | null {
    const h = this.held.get(v);
    if (!h) return null;
    this.held.delete(v);
    const sections = h.all ? [] : [...h.sections].filter(([part]) => !h.parts.has(part)).map(([part, ids]) => [part, [...ids]] as [string, string[]]);
    return { all: h.all, parts: h.all ? [] : [...h.parts], ...(sections.length ? { sections } : {}) };
  }
}

/** The part whose sections draw one by one (kit 1.12.2): the Day part (kit/daily.ts gathers the plugins' daily sections
 *  in it, each a `div[data-icor-section]` of its tree). */
export const CONTEXT_DAY_PART = 'day';

/** What was asked to draw again, gathered until the next animation frame (kit 1.12.2): `add` takes a request (nothing:
 *  everything; a part; a section of a part) and says whether it is the first since the last `take` (the caller asks
 *  for one frame then); `take` gives each thing once: a whole draw covers every part, a part's draw its sections. Pure. */
export class RefreshQueue {
  private all = false;
  private parts = new Set<string>();
  private sections = new Map<string, Set<string>>();
  get empty(): boolean { return !this.all && !this.parts.size && !this.sections.size; }
  add(req: { part?: string | null; section?: string | null } = {}): boolean {
    const first = this.empty;
    if (!req.part) this.all = true;
    else if (!req.section) this.parts.add(req.part);
    else { let s = this.sections.get(req.part); if (!s) this.sections.set(req.part, (s = new Set())); s.add(req.section); }
    return first;
  }
  take(): { all: boolean; parts: string[]; sections: Array<[string, string[]]> } {
    const out = {
      all: this.all,
      parts: this.all ? [] : [...this.parts],
      sections: this.all ? [] : [...this.sections].filter(([part]) => !this.parts.has(part)).map(([part, ids]) => [part, [...ids]] as [string, string[]]),
    };
    this.all = false;
    this.parts = new Set();
    this.sections = new Map();
    return out;
  }
}

/** What a press inside Context was aimed at (kit 1.11.2): its row's id, the control's tag and lasting classes, its words.
 *  A press on a tree that a draw already under way is about to replace keeps this, and its click lands on the control
 *  that matches it in the new tree, not on the old one (whose note may be the one before: a new meeting, a rename). */
export interface ClickKey { row: string | null; cls: string; text: string }
export const CLICKABLE = '[data-row-id], button, [role="button"], [role="treeitem"], [role="tab"], [role="checkbox"], a, summary';
/** A control's key, from what it is rather than which element it is: state classes (is-, mod-, has-) left out. */
export function clickKeyOf(el: { closest?: (s: string) => unknown } | null | undefined): ClickKey | null {
  const t = el && typeof el.closest === 'function' ? (el.closest(CLICKABLE) as ElementLikeKey | null) : null;
  if (!t) return null;
  const rowEl = t.closest('[data-row-id]') as ElementLikeKey | null;
  const cls = [String(t.tagName || '').toLowerCase(), ...(typeof t.className === 'string' ? t.className : '').split(/\s+/).filter((c) => c && !/^(is-|mod-|has-)/.test(c)).sort()].join('.');
  return { row: rowEl ? rowEl.getAttribute('data-row-id') : null, cls, text: String(t.textContent || '').replace(/\s+/g, ' ').trim() };
}
interface ElementLikeKey { tagName?: string; className?: unknown; textContent?: string | null; closest(s: string): unknown; getAttribute(n: string): string | null }
/** The control in the new tree a press aimed at: the same row, kind and words; else the same row and kind; else the same
 *  kind and words; else the only control of that kind. Nothing when it is not there any more (a row of the note before). */
export function matchClickKey<E>(cands: Array<{ key: ClickKey; el: E }>, key: ClickKey): E | null {
  const exact = cands.find((c) => c.key.row === key.row && c.key.cls === key.cls && c.key.text === key.text);
  if (exact) return exact.el;
  if (key.row !== null) {
    const sameRow = cands.filter((c) => c.key.row === key.row && c.key.cls === key.cls);
    return sameRow.length === 1 ? sameRow[0]?.el ?? null : null;
  }
  const loose = cands.filter((c) => c.key.row === null && c.key.cls === key.cls);
  const worded = loose.filter((c) => c.key.text === key.text);
  if (worded.length) return worded[0]?.el ?? null;
  return loose.length === 1 ? loose[0]?.el ?? null : null;
}
/** How long after a press its click may still be carried to the new tree (kit 1.11.2). */
export const CLICK_CARRY_MS = 3000;

export function contextHostWith(plugin: PluginLike, vault: ContextVault): void {
  const app = plugin.app as Appish;
  const owner = plugin.manifest.id;
  const reg = contextRegistry(vault.version);
  const w = home();
  const tryClaim = () => {
    if (claimWinner(reg.owner, reg.candidates.keys()) !== owner) return;
    claim();
  };
  reg.candidates.set(owner, tryClaim);
  const onRelease = () => w.setTimeout(tryClaim, 0);
  w.addEventListener('icor-context:release', onRelease);
  let host: { release(): void } | null = null;
  const claim = () => {
    const ItemView = (kitObsidian() as unknown as { ItemView?: new (leaf: unknown) => object })?.ItemView;
    if (!ItemView || typeof plugin.registerView !== 'function') return;
    try { host = startHost(plugin, vault, reg, ItemView); } catch (e) { console.error('ICOR kit: Context could not start', e); host = null; }
  };
  if (owner === CONTEXT_CLAIM_ORDER[0]) tryClaim();
  else app.workspace.onLayoutReady(() => w.setTimeout(tryClaim, 0));
  plugin.register(() => {
    w.removeEventListener('icor-context:release', onRelease);
    if (reg.candidates.get(owner) === tryClaim) reg.candidates.delete(owner);
    if (host) { host.release(); host = null; }
  });
}

function startHost(plugin: PluginLike, vault: ContextVault, reg: ContextRegistry, ItemView: new (leaf: unknown) => object): { release(): void } {
  const app = plugin.app as Appish;
  const ws = app.workspace;
  const owner = plugin.manifest.id;
  const w = home();
  const ac = new AbortController();
  const views = new Set<ContextViewLike>();
  let target: Leafish | null = null;
  let kept = false;
  let forced: { viewType: string; part: string } | null = null;
  let back: { leaf: Leafish; el: HTMLElement | null; cursor: unknown } | null = null;
  let scope: unknown = null;
  let released = false;

  const fronts = (): Record<string, string> => { const v = app.loadLocalStorage?.(FRONT_KEY); return v && typeof v === 'object' ? (v as Record<string, string>) : {}; };
  const remember = (viewType: string, part: string) => { const f = fronts(); f[viewType] = part; app.saveLocalStorage?.(FRONT_KEY, f); };

  const isMain = (leaf: Leafish | null | undefined): boolean => {
    if (!leaf?.view) return false;
    const root = leaf.getRoot?.();
    return !!root && root !== ws.leftSplit && root !== ws.rightSplit;
  };
  const alive = (leaf: Leafish | null): boolean => !!leaf && !!leaf.view && !!leaf.getRoot?.() && (leaf.view.containerEl?.isConnected ?? true);
  const mainLeaf = (): Leafish | null => {
    if (target && alive(target)) return target;
    const a = ws.activeLeaf;
    if (isMain(a)) return a as Leafish;
    return ws.getMostRecentLeaf?.(ws.rootSplit) ?? null;
  };

  const ctxOf = (view: ContextViewLike): ContextCtx => {
    const leaf = mainLeaf();
    const v = leaf?.view ?? null;
    const file = v?.file ?? null;
    const fake = (w as unknown as { icorDailyNow?: () => Date }).icorDailyNow;
    const now = typeof fake === 'function' ? fake() : new Date();
    const day = file && file.extension !== 'canvas' ? vault.dateOf(file.path) : null;
    return {
      leaf, view: v, viewType: v?.getViewType?.() ?? '', file: file ? { path: file.path, basename: file.basename, extension: file.extension } : null,
      isDaily: !!day, date: day ?? vault.todayKey(now), mode: isMobileNow() ? 'drawer' : 'sidebar',
      width: view.contentEl.clientWidth || 340, now, kept,
    };
  };

  /* ── drawing ── */
  interface ContextViewLike { contentEl: HTMLElement; containerEl: HTMLElement; root?: HTMLElement; dirty?: boolean; leaf: Leafish }

  const build = (view: ContextViewLike): HTMLElement => {
    const c = view.contentEl;
    c.textContent = '';
    c.classList.add('icor-context-host');
    const root = mk(c, 'section', 'icor-context');
    root.setAttribute('aria-label', 'Context');
    root.dataset.kitVersion = vault.version;
    root.dataset.host = owner;
    root.setAttribute('data-ink-plugin', '');
    const bar = mk(root, 'div', 'icor-context__bar');
    mk(bar, 'div', 'icor-context__segs');
    const pin = mk(bar, 'button', 'clickable-icon icor-context__pin');
    pin.type = 'button';
    pin.setAttribute('aria-pressed', 'false');
    pin.setAttribute('aria-label', 'Keep this context');
    kitObsidian()?.setTooltip?.(pin, 'Keep this context (P)');
    drawIcon(pin, 'pin');
    pin.addEventListener('click', () => setKept(!kept));
    mk(root, 'div', 'icor-context__body');
    const foot = mk(root, 'div', 'ik-hints ik-hints--bar icor-context__foot');
    foot.hidden = true;
    const live = mk(root, 'div', 'icor-context__live');
    live.setAttribute('aria-live', 'polite');
    live.setAttribute('role', 'status');
    wire(view, root);
    view.root = root;
    return root;
  };

  const visible = (view: ContextViewLike) => shown(view.containerEl) || isMobileNow();
  // kit 1.10.3: what Context last drew for, recorded wherever it draws everything (a tab followed, kept or let go, a
  // part shown, Context entered), so follow() compares with what is really on screen and never skips a needed draw
  const followed = new FollowGate<Leafish>();
  const followingNow = () => ({ leaf: target, path: target?.view?.file?.path ?? '', kind: target?.view?.getViewType?.() ?? '' });
  // kit 1.12.2: a refresh is a request. What is asked for until the next animation frame is drawn once: everything, a
  // part, or one section of the Day part. Several sections refreshing after one save no longer draw the whole part
  // once each, and a hidden Context draws nothing (draw marks it dirty; it draws when it shows).
  const asked = new RefreshQueue();
  let frames: Array<{ W: Window; id: number }> = [];
  const dropFrames = () => { for (const f of frames) f.W.cancelAnimationFrame?.(f.id); frames = []; };
  const drawAll = (only?: string) => {
    // a whole draw covers everything asked for before it
    if (!only) { followed.drew(followingNow()); asked.take(); dropFrames(); }
    for (const v of views) draw(v, only);
  };
  const flush = () => {
    dropFrames();
    const q = asked.take();
    if (released) return;
    if (q.all) { drawAll(); return; }
    for (const part of q.parts) drawAll(part);
    for (const [part, ids] of q.sections) for (const id of ids) for (const v of views) drawSection(v, part, id);
  };
  const ask = (req: { part?: string; section?: string } = {}) => {
    asked.add(req);
    // one frame, asked of each window Context shows in (a pop-out has its own); no view at all: nothing to wait for
    const wins = new Set<Window>();
    for (const v of views) if (v.root?.isConnected) wins.add(winOf(v.root));
    // a frame asked of a window that has closed since, or that Context no longer shows in, never comes: asked again
    if (frames.length && frames.every((f) => !(f.W as Window & { closed?: boolean }).closed && wins.has(f.W))) return;
    dropFrames();
    if (!wins.size || ![...wins].every((W) => typeof W.requestAnimationFrame === 'function')) { flush(); return; }
    for (const W of wins) frames.push({ W, id: W.requestAnimationFrame(() => flush()) });
  };

  // kit 1.11.1: a press inside Context holds its draws until the click is through. A draw that lands between the press
  // and the release (a refresh from the writes right after a new object: its properties, People, the marks) replaced
  // the row under the pointer, so the browser sent no click and "+ N empty fields" needed a second one. What was asked
  // for meanwhile is drawn right after the click (or at once on pointercancel; at most PRESS_HOLD_MS after the press).
  const hold = new PressHold<ContextViewLike>();
  // per held view: its safety timer (with the window that set it) and the press it belongs to (a second press before
  // the first one's release keeps the hold for itself)
  const holdTimers = new Map<ContextViewLike, { W: Window; id: number; press: number }>();
  let presses = 0;
  const press = (view: ContextViewLike, W: Window) => {
    const n = ++presses;
    const had = holdTimers.get(view);
    if (had) had.W.clearTimeout(had.id);
    hold.press(view);
    holdTimers.set(view, { W, id: W.setTimeout(() => letGo(view), PRESS_HOLD_MS), press: n });
  };
  const letGo = (view: ContextViewLike, ofPress?: number, drawOwed = true) => {
    const t = holdTimers.get(view);
    if (t && ofPress !== undefined && t.press !== ofPress) return;
    if (t) t.W.clearTimeout(t.id);
    holdTimers.delete(view);
    const owed = hold.letGo(view);
    if (carry?.view === view && !carry.armed) carry = null;
    if (!owed || !drawOwed || !views.has(view)) return;
    if (owed.all) draw(view);
    else {
      for (const part of owed.parts) draw(view, part);
      for (const [part, ids] of owed.sections ?? []) for (const id of ids) drawSection(view, part, id);
    }
  };
  // the release, once per document (a pop-out window has its own): after the click event, never before it
  const wiredDocs = new WeakSet<Document>();
  const listenFor = (doc: Document) => {
    if (wiredDocs.has(doc)) return;
    wiredDocs.add(doc);
    const opt = { signal: ac.signal, capture: true };
    doc.addEventListener('pointerup', () => {
      for (const [view, t] of holdTimers) t.W.setTimeout(() => letGo(view, t.press), 0);
    }, opt);
    doc.addEventListener('pointercancel', () => { for (const view of [...holdTimers.keys()]) letGo(view); }, opt);
  };
  const owe = (view: ContextViewLike, only?: string, section?: string) => hold.owe(view, only, section);
  // kit 1.11.2: a draw already under way when the press comes (it started before the pointer got there: a metadata write
  // that finished as it arrived, a new note opened). The tree under the pointer is the one before; its click is kept
  // from it and given, after the new tree is painted, to the control there that matches what was pressed (ClickKey).
  const inflight = new Set<ContextViewLike>();
  let carry: { view: ContextViewLike; key: ClickKey; stale: Element | null; armed: boolean; until: number; mods?: MouseEventInit } | null = null;
  // a carried click keeps its keys (⌘ or Ctrl for a new tab, Shift, Alt)
  const clickWith = (el: HTMLElement, mods?: MouseEventInit) => {
    const W = el.ownerDocument.defaultView as (Window & { MouseEvent: typeof MouseEvent }) | null;
    if (!W || !mods) { el.click(); return; }
    el.dispatchEvent(new W.MouseEvent('click', { bubbles: true, cancelable: true, view: W, button: 0, detail: 1, ...mods }));
  };
  const carryTo = (view: ContextViewLike, root: HTMLElement, tree: HTMLElement) => {
    const c = carry;
    if (!c || c.view !== view) return;
    carry = null;
    if (!c.armed || Date.now() > c.until) return;
    const cands = [...tree.querySelectorAll<HTMLElement>(CLICKABLE)].map((el) => ({ el, key: clickKeyOf(el) as ClickKey }));
    const to = matchClickKey(cands, c.key);
    if (to && root.contains(to)) clickWith(to, c.mods);
  };

  const draw = (view: ContextViewLike, only?: string) => {
    if (released) return;
    if (owe(view, only)) return;
    const root = view.root?.isConnected ? view.root : build(view);
    if (!visible(view)) { view.dirty = true; return; }
    view.dirty = false;
    const ctx = ctxOf(view);
    root.dataset.mode = ctx.mode;
    root.classList.toggle('is-kept', kept);
    const list = partsFor(reg.parts.values(), ctx.viewType, ctx, reg.api);
    const ids = list.map((p) => p.id);
    // a selection's part stays in front only while its view type does; back later, the part picked last
    if (forced && forced.viewType !== ctx.viewType) forced = null;
    const f = forced ? forced.part : null;
    const frontId = frontPart(ids, fronts()[ctx.viewType], f);
    const front = list.find((p) => p.id === frontId) ?? null;
    if (only && only !== frontId && root.dataset.front === frontId && root.dataset.view === ctx.viewType) return;
    // kit 1.12.2: this draw renders every section anew; a section's own draw that started before it gives way to it
    wholeDraws.set(view, (wholeDraws.get(view) ?? 0) + 1);
    sectionsAfter.delete(view);
    drawBar(root, list, front, ctx);
    const body = root.querySelector<HTMLElement>('.icor-context__body') as HTMLElement;
    const doc = docOf(root);
    const focused = root.contains(doc.activeElement) ? (doc.activeElement as HTMLElement) : null;
    const focusId = focused?.closest<HTMLElement>('[data-row-id]')?.dataset.rowId;
    const focusInBody = !!focused && body.contains(focused);
    root.dataset.front = frontId ?? '';
    root.dataset.view = ctx.viewType;
    if (!front) { inflight.delete(view); drawEmpty(body, ctx); return; }
    let sec = body.querySelector<HTMLElement>(':scope > section[data-icor-context-part]');
    const samePart = sec?.dataset.icorContextPart === front.id;
    if (!sec || !samePart) {
      body.textContent = '';
      sec = mk(body, 'section', 'icor-context__part');
      sec.dataset.icorContextPart = front.id;
      sec.dataset.owner = front.owner;
      sec.setAttribute('role', 'tabpanel');
      sec.id = `icor-context-panel-${front.id}`;
      sec.setAttribute('aria-label', front.label);
    }
    const tree = newEl(doc, 'div');
    tree.className = 'icor-context__tree';
    tree.setAttribute('role', 'tree');
    tree.setAttribute('aria-label', front.label);
    const paint = () => {
      if (!sec?.isConnected) return;
      // a draw that started before the press and finished during it: drawn again after the click instead
      if (owe(view)) return;
      const old = sec.querySelector(':scope > .icor-context__tree');
      if (old) old.replaceWith(tree); else sec.appendChild(tree);
      inflight.delete(view);
      roving(root);
      if (focusInBody) {
        const rows = items(root);
        const at = (focusId && rows.find((r) => r.dataset.rowId === focusId)) || rows[0];
        if (at) focusItem(root, at); else root.querySelector<HTMLElement>('.icor-context__seg[aria-selected="true"], .icor-context__pin')?.focus();
      }
      hintsUpdate(root);
      carryTo(view, root, tree);
      // sections asked for while this draw was under way: its render of them may be from before what they asked for
      const again = sectionsAfter.get(view);
      if (again?.size) { sectionsAfter.delete(view); for (const id of again) drawSection(view, front.id, id); }
    };
    let done: void | Promise<void>;
    try { done = front.render(tree, ctx); } catch (e) { console.error(`ICOR kit: the Context part ${front.id} failed to draw`, e); done = undefined; }
    if (done && typeof done.then === 'function') {
      const token = `${front.id}:${Date.now()}:${Math.random()}`;
      sec.dataset.token = token;
      inflight.add(view);
      if (!samePart || (!sec.querySelector(':scope > .icor-context__tree') && !sec.querySelector(':scope > .icor-context__skel'))) skeleton(sec);
      // a draw that never ends is no longer under way for a press (never held, swallowed and replayed for good)
      const timer = winOf(root).setTimeout(() => { if (sec?.isConnected && sec.dataset.token === token) { inflight.delete(view); if (sec.querySelector('.icor-context__skel')) failed(sec, view); } }, 10000);
      void done.then(() => { winOf(root).clearTimeout(timer); if (sec?.dataset.token === token) { if (owe(view)) return; for (const k of sec.querySelectorAll(':scope > .icor-context__skel')) k.remove(); paint(); } },
        (e) => { winOf(root).clearTimeout(timer); console.error(`ICOR kit: the Context part ${front.id} failed to draw`, e); if (sec?.isConnected && sec.dataset.token === token) { inflight.delete(view); if (carry?.view === view && !carry.armed) carry = null; failed(sec, view); } });
    } else paint();
  };

  /* ── one section of the Day part (kit 1.12.2) ──
   * A daily section that asks to be drawn again gets only its own render, into a new element that replaces its old one
   * once it is done; the other sections, their focus and the scroll position stay as they are. A press holds it as it
   * holds every draw (drawn right after the click); anything that makes its place uncertain (no Day tree on screen,
   * another day, a new section) draws the whole part instead; a whole draw under way is followed by the section's own. */
  const wholeDraws = new WeakMap<ContextViewLike, number>();
  const sectionsAfter = new WeakMap<ContextViewLike, Set<string>>();
  const sectionDraws = new WeakMap<ContextViewLike, Map<string, number>>();
  let sectionSeq = 0;
  const dayTree = (root: HTMLElement): HTMLElement | null => {
    const sec = [...(root.querySelector<HTMLElement>('.icor-context__body')?.children ?? [])].find((c) => (c as HTMLElement).dataset.icorContextPart === CONTEXT_DAY_PART) as HTMLElement | undefined;
    return (sec ? ([...sec.children].find((c) => c.classList.contains('icor-context__tree')) as HTMLElement | undefined) : undefined) ?? null;
  };
  const sectionIn = (tree: HTMLElement, id: string): HTMLElement | null => ([...tree.children].find((c) => (c as HTMLElement).dataset.icorSection === id) as HTMLElement | undefined) ?? null;
  const drawSection = (view: ContextViewLike, part: string, id: string): void => {
    if (released) return;
    if (part !== CONTEXT_DAY_PART) { draw(view, part); return; }
    if (owe(view, part, id)) return;
    const root = view.root;
    if (!root?.isConnected) { draw(view, part); return; }
    if (!visible(view)) { view.dirty = true; return; }
    if (view.dirty) { draw(view); return; }
    // another part in front: the Day part is drawn whole when it comes to the front
    if (root.dataset.front !== part) return;
    // a whole draw under way renders this section too, perhaps from before what it asks for: its own draw follows it
    if (inflight.has(view)) { let s = sectionsAfter.get(view); if (!s) sectionsAfter.set(view, (s = new Set())); s.add(id); return; }
    const entry = reg.day.get(id);
    const tree = dayTree(root);
    const old = tree ? sectionIn(tree, id) : null;
    const ctx = ctxOf(view);
    if (!entry || !tree || !old || !ctx.isDaily || old.dataset.date !== ctx.date || root.dataset.view !== ctx.viewType) { draw(view, part); return; }
    const doc = docOf(root);
    const sec = newEl(doc, 'div');
    sec.className = 'ids-section';
    sec.dataset.icorSection = entry.id;
    sec.dataset.owner = entry.owner;
    sec.dataset.part = entry.part;
    sec.dataset.date = ctx.date;
    const whole = wholeDraws.get(view) ?? 0;
    const token = ++sectionSeq;
    let tokens = sectionDraws.get(view);
    if (!tokens) sectionDraws.set(view, (tokens = new Map<string, number>()));
    tokens.set(id, token);
    const swap = () => {
      // a newer draw of this section, or a whole draw since, has what is newest; a press holds it until after the click
      if (released || !views.has(view) || tokens?.get(id) !== token || (wholeDraws.get(view) ?? 0) !== whole) return;
      if (owe(view, part, id)) return;
      const treeNow = view.root?.isConnected ? dayTree(view.root) : null;
      const cur = treeNow ? sectionIn(treeNow, id) : null;
      if (!treeNow || !cur || !view.root) return;
      const r = view.root;
      const focused = cur.contains(doc.activeElement) ? (doc.activeElement as HTMLElement) : null;
      const focusId = focused?.closest<HTMLElement>('[data-row-id]')?.dataset.rowId;
      sec.hidden = !sec.childElementCount;
      cur.replaceWith(sec);
      // "Nothing for this day yet." stands only while no section shows anything
      const kids = [...treeNow.children] as HTMLElement[];
      const any = kids.some((c) => c.dataset.icorSection !== undefined && !c.hidden);
      const note = kids.find((c) => c.dataset.icorSection === undefined && c.classList.contains('ids-note'));
      if (any) note?.remove();
      else if (!note) mk(treeNow, 'div', 'ids-note', 'Nothing for this day yet.');
      roving(r);
      if (focused) {
        const rows = items(r);
        const at = (focusId && rows.find((x) => x.dataset.rowId === focusId)) || rows.find((x) => sec.contains(x)) || rows[0];
        if (at) focusItem(r, at); else r.querySelector<HTMLElement>('.icor-context__seg[aria-selected="true"], .icor-context__pin')?.focus();
      }
      hintsUpdate(r);
    };
    let done: void | Promise<void>;
    // a section that fails to draw keeps what it showed
    try { done = entry.render(sec, ctx); } catch (e) { console.error(`ICOR kit: the daily section ${id} failed to draw`, e); return; }
    if (done && typeof done.then === 'function') void done.then(swap, (e) => { console.error(`ICOR kit: the daily section ${id} failed to draw`, e); });
    else swap();
  };

  const skeleton = (sec: HTMLElement) => {
    sec.querySelector(':scope > .icor-context__tree')?.remove();
    // one skeleton at a time: a second draw that starts before the first is done never stacks another
    for (const old of sec.querySelectorAll(':scope > .icor-context__skel')) old.remove();
    const s = mk(sec, 'div', 'ids-skel icor-context__skel');
    s.setAttribute('aria-busy', 'true');
    for (let i = 0; i < 4; i++) {
      const r = mk(s, 'div', 'ids-skel__row');
      mk(r, 'span', 'ik-skel ids-skel__c');
      mk(r, 'span', 'ik-skel ids-skel__l').style.width = `${[72, 56, 64, 48][i % 4]}%`;
    }
  };
  const failed = (sec: HTMLElement, view: ContextViewLike) => {
    sec.textContent = '';
    const n = mk(sec, 'div', 'icor-context__failed');
    mk(n, 'span', '', 'Couldn\'t load this');
    mk(n, 'span', 'ids-sep', '·');
    const b = mk(n, 'button', 'ids-link', 'Try again');
    b.type = 'button';
    b.addEventListener('click', () => draw(view));
  };

  const drawBar = (root: HTMLElement, list: ContextPartSpec[], front: ContextPartSpec | null, ctx: ContextCtx) => {
    const segs = root.querySelector<HTMLElement>('.icor-context__segs') as HTMLElement;
    const pin = root.querySelector<HTMLElement>('.icor-context__pin') as HTMLElement;
    segs.textContent = '';
    const mode = barFor(list.length);
    segs.dataset.mode = mode;
    segs.removeAttribute('role');
    pin.hidden = mode === 'none';
    pin.setAttribute('aria-pressed', String(kept));
    pin.classList.toggle('is-active', kept);
    pin.setAttribute('aria-label', kept ? 'Follow the tab in front again' : 'Keep this context');
    if (kept) {
      const title = front?.title?.(ctx) || front?.label2?.(ctx) || ctx.file?.basename || front?.label || '';
      mk(segs, 'span', 'icor-context__label', `Kept · ${title}`);
      return;
    }
    if (mode === 'label' && front) {
      let l = front.label;
      try { l = front.label2?.(ctx) || front.label; } catch (e) { kitQuiet(e); /* the label */ }
      mk(segs, 'span', 'icor-context__label', l);
      return;
    }
    if (mode === 'none') {
      // kit 1.13.0: nothing claims the tab in front: the bar names it (its own name), as the empty state says what it is
      const v = ctx.view as { getDisplayText?(): string } | null;
      let name = '';
      try { name = subjectName(ctx.viewType, v?.getDisplayText?.()); } catch (e) { kitQuiet(e); /* no name */ }
      if (name) mk(segs, 'span', 'icor-context__label', name);
      return;
    }
    if (mode !== 'segments') return;
    // kit 1.8.0: the kit's one segmented control (controls.ts), small, in the bar
    segmentedControl(segs, {
      id: 'icor-context-parts', label: 'Context parts', size: 'sm', value: front?.id ?? null, controls: 'icor-context-panel',
      options: list.map((p) => ({ value: p.id, label: p.label, cls: 'icor-context__seg' })),
      onChange: (id) => pick(ctx.viewType, id),
    });
  };

  const pick = (viewType: string, part: string, focus = false) => {
    forced = null;
    remember(viewType, part);
    drawAll();
    if (focus) for (const v of views) if (v.root) winOf(v.root).requestAnimationFrame(() => { const r = items(v.root as HTMLElement)[0]; if (r) focusItem(v.root as HTMLElement, r); });
  };

  const drawEmpty = (body: HTMLElement, ctx: ContextCtx) => {
    body.textContent = '';
    const e = mk(body, 'div', 'icor-context__empty');
    const ic = mk(e, 'span', 'icor-context__empty-icon');
    ic.setAttribute('aria-hidden', 'true');
    drawIcon(ic, CONTEXT_ICON);
    mk(e, 'div', 'icor-context__empty-t', ctx.viewType ? `Nothing to show for ${emptyWords(ctx.viewType, viewKindOf(ctx.view))}` : 'Nothing to show yet');
    mk(e, 'div', 'icor-context__empty-l', 'Context follows the tab you work in. Open a note, Focus, the Planner, Journal or a chat, and what belongs to it shows here.');
    const b = mk(e, 'button', 'ik-btn ik-btn--ghost ik-btn--sm icor-context__empty-b', 'Open today\'s note');
    b.type = 'button';
    b.addEventListener('click', () => { app.commands?.executeCommandById?.('daily-notes'); });
  };

  /* ── keys and focus: one tree per view, a Scope while focus is in it ── */
  const items = (root: HTMLElement): HTMLElement[] => [...root.querySelectorAll<HTMLElement>('.icor-context__body [role="treeitem"]')].filter(shown);
  const roving = (root: HTMLElement) => {
    const list = items(root);
    if (!list.length) return;
    if (!list.some((i) => i.tabIndex === 0)) { for (const i of list) i.tabIndex = -1; const first = list[0]; if (first) first.tabIndex = 0; }
  };
  const focusItem = (root: HTMLElement, el: HTMLElement | undefined | null, quiet = false) => {
    if (!el) return;
    for (const i of root.querySelectorAll<HTMLElement>('[role="treeitem"][tabindex="0"]')) if (i !== el) i.tabIndex = -1;
    el.tabIndex = 0;
    const how: FocusOptions & { focusVisible?: boolean } = { preventScroll: true, focusVisible: !quiet };
    el.focus(how);
    el.scrollIntoView?.({ block: 'nearest' });
  };
  const landing = (root: HTMLElement): HTMLElement | null => {
    const list = items(root);
    return list.find((r) => r.dataset.decision === 'true') ?? list.find((r) => r.dataset.landing === 'true') ?? list.find((r) => !r.dataset.head) ?? list[0] ?? null;
  };
  const rowKey = (row: HTMLElement, key: string): boolean => {
    const ev = new CustomEvent('icor-daily:key', { detail: { key }, bubbles: true, cancelable: true });
    row.dispatchEvent(ev);
    return ev.defaultPrevented;
  };
  const partKey = (root: HTMLElement, key: string): boolean => {
    const id = root.dataset.front;
    const spec = id ? reg.parts.get(id) : undefined;
    const fn = spec?.keys?.[key];
    if (fn) { void fn(); return true; }
    return false;
  };

  const onKey = (root: HTMLElement, ev: KeyboardEvent): boolean => {
    const doc = docOf(root);
    const cur = doc.activeElement as HTMLElement | null;
    if (!cur || !root.contains(cur) || cur.closest('.ids-menu')) return false;
    if (cur.matches('input, textarea, select, [contenteditable="true"]')) { if (ev.key === 'Escape') { cur.blur(); root.querySelector<HTMLElement>('[role="treeitem"][tabindex="0"]')?.focus(); return true; } return false; }
    const list = items(root);
    const row = cur.closest<HTMLElement>('[role="treeitem"]');
    const at = row ? list.indexOf(row) : -1;
    const mod = isMacNow() ? ev.metaKey : ev.ctrlKey;
    const key = ev.key;
    const isHead = row?.dataset.head === 'part' || row?.dataset.head === 'group';
    if (mod && key === 'Enter') return row ? rowKey(row, 'mod+enter') : false;
    if (ev.altKey || ev.metaKey || ev.ctrlKey) return false;
    if (key === 'Escape') { goBack(); return true; }
    if (key === 'ArrowDown' || key === 'ArrowUp' || key === 'Home' || key === 'End') {
      if (!row) { const r = key === 'ArrowUp' || key === 'End' ? list[list.length - 1] : list[0]; focusItem(root, r); return true; }
      focusItem(root, list[stepIndex(at, list.length, key)]); return true;
    }
    if (key === '[' || key === ']') {
      const segs = [...root.querySelectorAll<HTMLElement>('.icor-context__seg')];
      const i = segs.findIndex((s) => s.getAttribute('aria-selected') === 'true');
      const n = segmentStep(i, segs.length, key);
      if (n >= 0 && n !== i) segs[n]?.click();
      if (segs.length) winOf(root).requestAnimationFrame(() => { const r = landing(root); if (r) focusItem(root, r); });
      return true;
    }
    if (key === 'p' || key === 'P') { if (!row || !rowKey(row, 'p')) setKept(!kept); return true; }
    if (key === 'ContextMenu' || (key === 'F10' && ev.shiftKey) || key === '.') return row ? rowKey(row, 'menu') : false;
    if (ev.shiftKey && key !== '?') { if (/^[A-Z]$/.test(key) && row && rowKey(row, key.toLowerCase())) return true; return false; }
    // ← → on a segment are the kit's segmented control's own (kit 1.8.0)
    if (!row) return false;
    if (isHead) {
      const expanded = row.getAttribute('aria-expanded') === 'true';
      const toggle = (open: boolean) => { row.dispatchEvent(new CustomEvent('icor-daily:fold', { detail: { open }, cancelable: true })); winOf(root).requestAnimationFrame(() => focusItem(root, row)); };
      if (key === 'ArrowLeft') { if (expanded) toggle(false); else focusItem(root, row.parentElement?.closest('.ids-group, .ids-part')?.querySelector<HTMLElement>(':scope > [data-head]')); return true; }
      if (key === 'ArrowRight') { if (!expanded) toggle(true); else focusItem(root, list[at + 1]); return true; }
      if (key === 'Enter' || key === ' ') { if (!rowKey(row, 'enter')) toggle(!expanded); return true; }
    }
    if (key === 'ArrowLeft') { focusItem(root, row.closest('.ids-group')?.querySelector<HTMLElement>(':scope > .ids-group__head')); return true; }
    if (key === 'ArrowRight') return true;
    if (key === 'Enter' || key === ' ') return rowKey(row, 'enter');
    if (/^[a-z]$/i.test(key)) return rowKey(row, key.toLowerCase()) || partKey(root, key.toLowerCase());
    return false;
  };

  const KEYS: Array<[string[], string]> = [
    [[], 'ArrowUp'], [[], 'ArrowDown'], [[], 'ArrowLeft'], [[], 'ArrowRight'], [[], 'Home'], [[], 'End'], [[], 'Enter'], [[], ' '],
    [[], 'Escape'], [[], '.'], [[], '['], [[], ']'], [[], 'ContextMenu'], [['Shift'], 'F10'], [['Mod'], 'Enter'],
    ...'abcdefghijklmnopqrstuvwxyz'.split('').map((k) => [[], k] as [string[], string]),
  ];
  const pushScope = (root: HTMLElement) => {
    const S = kitObsidian()?.Scope;
    if (!S || !app.keymap || scope) return;
    const s = new S(app.scope);
    for (const [mods, key] of KEYS) s.register(mods, key, (ev: KeyboardEvent) => (onKey(root, ev) ? false : true));
    app.keymap.pushScope(s);
    scope = s;
  };
  const popScope = () => { if (scope && app.keymap) app.keymap.popScope(scope); scope = null; };

  const hintsUpdate = (root: HTMLElement) => {
    const h = root.querySelector<HTMLElement>('.icor-context__foot');
    if (!h) return;
    const cur = docOf(root).activeElement as HTMLElement | null;
    const inside = !!cur && root.contains(cur) && (!isMobileNow() || root.dataset.keys === '1');
    root.classList.toggle('has-focus', inside);
    h.hidden = !inside;
    if (!inside || !cur) return;
    const row = cur.closest<HTMLElement>('[role="treeitem"]');
    // the sidebar's foot is its own bar: four hints, as the spec draws it ("↑↓ move · . menu · A today · esc back")
    const pairs = row ? hintsFor(row.dataset.hints, row.dataset.head === 'part' || row.dataset.head === 'group', isMacNow(), 4) : [['↓', 'rows'], ['[ ]', 'parts'], ['esc', 'back']] as Array<[string, string]>;
    h.textContent = '';
    for (const [k, l] of pairs.slice(0, 4)) {
      const s = mk(h, 'span', 'ik-hint');
      mk(s, 'kbd', 'ik-key ik-key--quiet', k);
      mk(s, 'span', 'ik-hint__label', l);
    }
  };

  const wire = (view: ContextViewLike, root: HTMLElement) => {
    const sig = { signal: ac.signal } as AddEventListenerOptions;
    const W = winOf(root);
    root.addEventListener('focusin', (ev) => {
      const item = (ev.target as HTMLElement).closest<HTMLElement>('[role="treeitem"]');
      if (item && root.contains(item)) { for (const i of root.querySelectorAll<HTMLElement>('[role="treeitem"][tabindex="0"]')) if (i !== item) i.tabIndex = -1; item.tabIndex = 0; }
      pushScope(root);
      hintsUpdate(root);
    }, sig);
    root.addEventListener('focusout', () => W.setTimeout(() => { if (!root.contains(docOf(root).activeElement)) popScope(); hintsUpdate(root); }, 0), sig);
    root.addEventListener('pointerdown', () => { if (root.dataset.keys) { delete root.dataset.keys; hintsUpdate(root); } }, sig);
    // kit 1.11.1: hold draws from the press to just after the click (the click comes after pointerup, in the same task)
    root.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0 && ev.pointerType === 'mouse') return;
      const doc = docOf(root);
      listenFor(doc);
      press(view, winOf(root));
      // kit 1.11.2: a draw under way when the press came: what was pressed, to be clicked in the tree that replaces it
      const key = inflight.has(view) ? clickKeyOf(ev.target as Element) : null;
      carry = key ? { view, key, stale: root.querySelector('.icor-context__body .icor-context__tree'), armed: false, until: Date.now() + CLICK_CARRY_MS } : null;
    }, sig);
    root.addEventListener('click', (ev) => {
      const c = carry;
      if (!c || c.view !== view || !inflight.has(view) || !c.stale?.contains(ev.target as Node)) return;
      // the old tree's control never acts (it may be the note before's); the new tree's does, once it is painted
      ev.preventDefault();
      ev.stopImmediatePropagation();
      c.armed = true;
      c.mods = { metaKey: ev.metaKey, ctrlKey: ev.ctrlKey, shiftKey: ev.shiftKey, altKey: ev.altKey, clientX: ev.clientX, clientY: ev.clientY };
      // never lost: a new tree that has not come within a moment gives the click back to the control that was pressed
      const target = ev.target as HTMLElement;
      W.setTimeout(() => { if (carry === c) { carry = null; if (target.isConnected) clickWith(target, c.mods); } }, PRESS_HOLD_MS);
    }, { signal: ac.signal, capture: true });
    root.addEventListener('keydown', (ev) => {
      if (root.dataset.keys !== '1') { root.dataset.keys = '1'; hintsUpdate(root); }
      if (ev.defaultPrevented || scope) return;
      if (onKey(root, ev)) { ev.preventDefault(); ev.stopPropagation(); }
    }, sig);
    // a group folded or opened by the pointer: the tree's items change
    root.addEventListener('icor-daily:changed', () => roving(root), sig);
    void view;
  };

  /* ── the leaf: find it, make it, show it without taking the focus ── */
  const contextLeaf = (): Leafish | null => ws.getLeavesOfType(CONTEXT_VIEW_TYPE)[0] ?? null;
  const ensureLeaf = async (): Promise<Leafish | null> => {
    let leaf = contextLeaf();
    if (leaf) return leaf;
    leaf = placeLeaf();
    if (!leaf) return null;
    await leaf.setViewState?.({ type: CONTEXT_VIEW_TYPE, active: false });
    return leaf;
  };
  /** A new leaf in the right sidebar, after the Agenda when it is there. */
  const placeLeaf = (): Leafish | null => {
    const tray = ws.getLeavesOfType(TRAY).find((l) => l.getRoot?.() === ws.rightSplit);
    const parent = tray?.parent as unknown as { children?: Leafish[] } | undefined;
    if (tray && parent?.children && typeof ws.createLeafInParent === 'function') {
      try { return ws.createLeafInParent(parent, parent.children.indexOf(tray) + 1); } catch (e) { kitQuiet(e); /* the plain way */ }
    }
    return ws.getRightLeaf?.(false) ?? null;
  };
  const isInFront = (leaf: Leafish | null): boolean => !!leaf?.view?.containerEl && shown(leaf.view.containerEl) && !ws.rightSplit?.collapsed;
  const reveal = async (o: { expand: boolean }) => {
    const leaf = await ensureLeaf();
    if (!leaf) return;
    const doc = mainWin()?.document;
    const active = doc?.activeElement as HTMLElement | null;
    if (o.expand && ws.rightSplit?.collapsed) ws.rightSplit.expand?.();
    if (leaf.isDeferred) await leaf.loadIfDeferred?.();
    if (leaf.parent?.selectTab) leaf.parent.selectTab(leaf);
    else void ws.revealLeaf?.(leaf);
    // the focus stays in the main view: the next arrow or key acts there
    if (active && active.isConnected && docOf(active).activeElement !== active) active.focus({ preventScroll: true });
  };

  const announce = (text: string) => {
    for (const v of views) {
      const live = v.root?.querySelector<HTMLElement>('.icor-context__live');
      if (!live) continue;
      live.textContent = '';
      winOf(live).setTimeout(() => { live.textContent = text; }, 30);
    }
  };

  const setKept = (on: boolean) => {
    kept = on;
    if (!on) { const a = ws.activeLeaf; if (isMain(a)) target = a as Leafish; }
    drawAll();
  };

  /* ── go to Context and back ── */
  const enter = async () => {
    const root = [...views].map((v) => v.root).find((r) => r && shown(r));
    const doc = mainWin()?.document;
    if (root && doc && root.contains(doc.activeElement)) { goBack(); return; }
    const leaf = mainLeaf();
    if (leaf) {
      const el = (doc?.activeElement ?? null) as HTMLElement | null;
      const inLeaf = !!el && !!leaf.view?.containerEl?.contains(el);
      back = { leaf, el: inLeaf ? el : null, cursor: leaf.view?.editor?.getCursor?.() };
    }
    await reveal({ expand: true });
    const r = [...views].map((v) => v.root).find((x): x is HTMLElement => !!x && shown(x));
    if (!r) return;
    for (const v of views) if (v.dirty) draw(v);
    winOf(r).requestAnimationFrame(() => {
      const at = landing(r);
      if (at) focusItem(r, at);
      else r.querySelector<HTMLElement>('.icor-context__seg[aria-selected="true"], .icor-context__empty-b, .icor-context__pin')?.focus();
    });
  };
  const goBack = () => {
    const leaf = back?.leaf && alive(back.leaf) ? back.leaf : mainLeaf();
    if (!leaf) return;
    ws.setActiveLeaf?.(leaf, { focus: true });
    const v = leaf.view;
    if (back?.el?.isConnected) back.el.focus({ preventScroll: true });
    else if (v?.editor) { v.editor.focus(); if (back?.cursor) v.editor.setCursor(back.cursor); }
    else {
      // a view with no editor: its selected item, else its first focusable row, else the view itself
      const c = v?.contentEl;
      const doc = c ? docOf(c) : null;
      if (c && doc && !c.contains(doc.activeElement)) {
        const at = c.querySelector<HTMLElement>('[aria-current="true"], [aria-selected="true"], .is-selected[tabindex], [tabindex="0"]');
        if (at) at.focus({ preventScroll: true });
        else { if (!c.hasAttribute('tabindex')) c.tabIndex = -1; c.focus({ preventScroll: true }); }
      }
    }
    back = null;
  };

  /* ── the view ── */
  const host = { draw, views, letGo };
  class ContextView extends (ItemView as unknown as new (leaf: unknown) => { contentEl: HTMLElement; containerEl: HTMLElement; leaf: Leafish; navigation?: boolean; icon?: string }) {
    root?: HTMLElement;
    dirty?: boolean;
    constructor(leaf: unknown) { super(leaf); this.navigation = false; this.icon = CONTEXT_ICON; }
    getViewType() { return CONTEXT_VIEW_TYPE; }
    getDisplayText() { return 'Context'; }
    getIcon() { return CONTEXT_ICON; }
    async onOpen() { host.views.add(this); this.root = build(this); host.draw(this); }
    async onClose() { host.views.delete(this); host.letGo(this, undefined, false); popScope(); this.contentEl.textContent = ''; }
    onResize() { if (this.dirty) host.draw(this); }
  }
  (plugin.registerView as NonNullable<PluginLike['registerView']>)(CONTEXT_VIEW_TYPE, (leaf) => new ContextView(leaf));
  reg.owner = owner;

  /* ── follow the tab in front ── */
  // kit 1.10.2: only a change of what Context follows (another tab, another file in it, another kind of view) draws it
  // again. A press inside Context makes Context the active leaf; drawing then replaced the row under the mouse, so the
  // first click on "+ 4 empty fields" (or any control) was lost and only a second one worked.
  const follow = (leaf?: unknown) => {
    if (kept) { if (target && !alive(target)) { kept = false; target = null; } else return; }
    const l = (leaf as Leafish | null | undefined) ?? ws.activeLeaf;
    if (isMain(l)) target = l as Leafish;
    else if (!target || !alive(target)) target = ws.getMostRecentLeaf?.(ws.rootSplit) ?? null;
    if (!followed.shouldDraw(followingNow())) return;
    drawAll();
  };
  plugin.registerEvent(ws.on('active-leaf-change', (l) => follow(l)));
  plugin.registerEvent(ws.on('file-open', () => follow()));
  plugin.registerEvent(ws.on('layout-change', () => {
    if (kept && target && !alive(target)) kept = false;
    if (target && !alive(target)) target = null;
    for (const v of views) if (v.dirty && visible(v)) draw(v);
    sweepReplaced();
  }));
  plugin.registerEvent(ws.on('css-change', () => drawAll()));
  // a tab brought to the front by hand: Obsidian resizes it; one that missed a draw while hidden draws now
  plugin.registerEvent(ws.on('resize', () => { for (const v of views) if (v.dirty && visible(v)) draw(v); }));
  const onWin = (name: string, fn: (d: Record<string, unknown>) => unknown) => w.addEventListener(name, (ev) => { void fn(((ev as CustomEvent).detail ?? {}) as Record<string, unknown>); }, { signal: ac.signal });
  onWin('icor-context:refresh', (d) => {
    if (d.parts) { sweepReplaced(); ask(); }
    else if (typeof d.part === 'string') ask({ part: d.part, section: typeof d.section === 'string' && d.section ? d.section : undefined });
    else ask();
  });
  onWin('icor-context:show', async (d) => {
    const part = typeof d.part === 'string' ? d.part : '';
    const spec = reg.parts.get(part);
    const leaf = mainLeaf();
    const vt = leaf?.view?.getViewType?.() ?? '';
    if (spec) forced = { viewType: vt, part };
    // a selecting click on something new ends "Keep this context"; an arrow or a refresh never does
    // (only in the view type it holds: "open the same view type again" follows again; another view leaves it kept)
    const act = ws.activeLeaf;
    if (kept && d.open && isMain(act) && act?.view?.getViewType?.() === target?.view?.getViewType?.()) { kept = false; target = act as Leafish; }
    if (kept) { drawAll(); return; }
    const decision = openDecision({ trigger: d.open ? 'click' : 'refresh', autoOpen: contextAutoOpen(app), mobile: isMobileNow(), collapsed: !!ws.rightSplit?.collapsed, inFront: isInFront(contextLeaf()), noPage: !!d.noPage });
    if (decision.reveal || decision.expand) await reveal({ expand: decision.expand });
    drawAll();
    // announced once, when the sidebar or the tab actually came to the front (never on every click while it shows)
    if (decision.announce && (decision.reveal || decision.expand)) {
      const v = [...views][0];
      const title = (typeof d.title === 'string' ? d.title : '') || (spec && v ? spec.title?.(ctxOf(v)) ?? '' : '');
      if (title) announce(`Context: ${title}`);
    }
  });
  onWin('icor-context:enter', () => enter());

  /* ── the old tabs: the connections tab becomes Context; a replaced tab closes once its part is here ── */
  const sweepReplaced = () => {
    if (!ws.layoutReady) return;
    // a Connections tab Obsidian restores after the host started (a reload of Objects) goes once Context is there
    if (ws.getLeavesOfType(CONTEXT_VIEW_TYPE).length) for (const l of ws.getLeavesOfType(OLD_CONNECTIONS)) l.detach?.();
    // one Context tab: a tab Obsidian revived beside one the migration placed goes (the first in the sidebar stays)
    for (const l of ws.getLeavesOfType(CONTEXT_VIEW_TYPE).slice(1)) l.detach?.();
    for (const spec of reg.parts.values()) for (const type of spec.replaces ?? []) {
      for (const l of ws.getLeavesOfType(type)) if (l.getRoot?.() === ws.rightSplit) l.detach?.();
    }
  };
  const migrate = async () => {
    const old = ws.getLeavesOfType(OLD_CONNECTIONS);
    const have = ws.getLeavesOfType(CONTEXT_VIEW_TYPE);
    if (!have.length && (old.length || app.loadLocalStorage?.(MIGRATED_KEY) !== '1')) {
      const leaf = placeLeaf();
      await leaf?.setViewState?.({ type: CONTEXT_VIEW_TYPE, active: false });
    }
    for (const l of old) l.detach?.();
    app.saveLocalStorage?.(MIGRATED_KEY, '1');
    sweepReplaced();
    target = mainLeaf();
    drawAll();
  };
  ws.onLayoutReady(() => {
    void migrate();
    // Obsidian brings back the tabs of a view type registered at runtime a moment later: look again then; and a host
    // that took over from one that turned off puts Context back if Obsidian did not revive its tab
    w.setTimeout(() => {
      if (released) return;
      sweepReplaced();
      if ((reg as { lastPlace?: boolean }).lastPlace && !ws.getLeavesOfType(CONTEXT_VIEW_TYPE).length) void ensureLeaf();
      (reg as { lastPlace?: boolean }).lastPlace = false;
      drawAll();
    }, 600);
  });

  /* ── commands: no default keys (the scaffold seeds ⌘⇧J in a fresh vault only) ── */
  plugin.addCommand({ id: 'context-go', name: 'Context: go to (and back)', icon: CONTEXT_ICON, callback: () => { void enter(); } });
  plugin.addCommand({ id: 'context-keep', name: 'Context: keep this context or follow again', icon: 'pin', callback: () => setKept(!kept) });
  plugin.addCommand({ id: 'context-open', name: 'Context: show in the sidebar', icon: CONTEXT_ICON, callback: () => { void reveal({ expand: true }); } });

  return {
    release() {
      released = true;
      ac.abort();
      dropFrames();
      popScope();
      (reg as { lastPlace?: boolean }).lastPlace = ws.getLeavesOfType(CONTEXT_VIEW_TYPE).length > 0;
      if (reg.owner === owner) reg.owner = null;
      app.commands?.removeCommand?.(`${owner}:context-go`);
      app.commands?.removeCommand?.(`${owner}:context-keep`);
      app.commands?.removeCommand?.(`${owner}:context-open`);
      // once Obsidian has unregistered the type (the plugin's unload goes on after this), the next copy may claim it
      w.setTimeout(() => fire('icor-context:release', { from: owner }), 0);
    },
  };
}

/* ─── for a plugin's views: the setting row, and going to Context ─────────────────────────────────────────────────── */

/** "Open the sidebar when I select something": the one shared value, drawn in each ICOR plugin's settings. Draws with
 *  the kit's toggleRow when given, else a plain checkbox row. */
export function contextSettingRow(container: HTMLElement, app: object, toggleRow?: (c: HTMLElement, o: { name: string; sub?: string; info?: string; desc?: string; value: boolean; onChange: (v: boolean) => unknown }) => unknown): void {
  const sub = 'A click or Enter shows the item in Context, even when folded';
  const o = {
    name: 'Open the sidebar when I select something',
    sub,
    info: 'One value for every ICOR plugin on this device. Arrow keys never open the sidebar; with this off, Context still follows while it shows, and ⌘⇧J goes there.',
    desc: sub,
    value: contextAutoOpen(app),
    onChange: (v: boolean) => setContextAutoOpen(app, v),
  };
  if (toggleRow) { toggleRow(container, o); return; }
  const row = mk(container, 'label', 'ik-set-row icor-context-setting');
  const box = mk(row, 'input');
  box.type = 'checkbox';
  box.checked = o.value;
  box.addEventListener('change', () => o.onChange(box.checked));
  mk(row, 'span', '', o.name);
}

/** Goes to Context (the command any plugin's view can call, e.g. from its "⌘⇧J details" hint). */
export const contextEnter = (): void => fire('icor-context:enter');
