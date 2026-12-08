/* ICOR kit 1.14.0, copied from icor-for-life-objects/kit by kit/sync.mjs. Do not edit this copy: change kit/ in ICOR Objects, then sync. */
/* The daily page's parts (kit 1.7.0): the rows, groups, menu, toast and skeleton every ICOR plugin draws with in the
 * right sidebar, and the shim that keeps kit 1.5/1.6's `daily.section()` working. Spec: "design - Agenda and Context
 * sidebar" (5 Dec 2026), which replaced the in-pane side of "design - Daily page side section".
 *
 * Kit 1.5.0 drew a column beside the daily note, inside the note's own pane. Kit 1.7.0 moves side content to Obsidian's
 * right sidebar: the Agenda is the Planner's own tab, and Context (kit/context.ts) follows the tab in front. What stays
 * here:
 *
 *   - the builders: kitRow (sideRow), kitGroup (sideGroup), kitNote, kitSkeleton, kitMenu, kitToast, the undo, the fold
 *     store; one look and one ARIA tree for every plugin (the old names stay as aliases);
 *   - dailySide(plugin).section({ part: 'focus' | 'journal', … }): the shim. Each such section becomes a group of the
 *     Day part, Context's first part on a daily note, so Focus 2.8 and Journal 1.8 draw into Context after a kit sync
 *     alone. Sections of part 'agenda' are ignored (the Planner draws its own Agenda tab);
 *   - the pure parts the tests use: foldOpen, landingRow, isDailyName, todayKey, outranks, newerKit.
 *
 * Row events (bubbling, cancelable, on the row): icor-daily:key {key}: the owner that drew the row acts and calls
 * preventDefault. Nothing is imported from Obsidian: its Scope, Platform and setIcon come in through useObsidian. */
import { docOf, drawIcon, kitObsidian, kitQuiet, winOf } from './settings';
import { CONTEXT_DAY_PART, contextRegistry, kitHome, mainWin, stepIndex, type ContextCtx } from './context';

/* ─── the pure parts ─────────────────────────────────────────────────────────────────────────────────────────────── */

export type SidePart = 'agenda' | 'focus' | 'journal';
export const SIDE_PARTS: readonly SidePart[] = ['agenda', 'focus', 'journal'];
export const PART_TITLES: Readonly<Record<SidePart, string>> = { agenda: 'Agenda', focus: 'Focus', journal: 'Journal' };
/** Kept for the sections written for kit 1.5/1.6: in Context a section sees 'column' (desktop) or 'phone'. */
export type SideMode = 'column' | 'sheet' | 'phone';

/** One thing a section says about itself (kit 1.5/1.6 drew a folded line from these; kept so older sections build). */
export interface SideSummary { text: string; role?: 'load' | 'decision' | 'highlight' | 'count'; priority?: number; icon?: string; quiet?: boolean }

/** A fold as it is kept: open or folded, and the day the person set it (a group that folds itself by the time of day
 *  keeps the person's own fold only until the day changes). */
export interface FoldRecord { open: boolean; day?: string }

/** Whether a group is open: the person's own fold, when they set one (for an automatic group: only on the same day),
 *  else the default. Pure. */
export function foldOpen(rec: FoldRecord | undefined, today: string, dflt: boolean, automatic = false): boolean {
  if (!rec) return dflt;
  if (automatic && rec.day !== today) return dflt;
  return rec.open;
}

/** Where focus lands on entering the side: on returning within the same day, the row it left (when it is still there);
 *  else the first row that asks for a decision, else the Highlight, else the first head. Pure: rows in reading order. */
export function landingRow(rows: Array<{ id: string; decision?: boolean; highlight?: boolean; head?: boolean }>, last?: { id: string; day: string } | null, today?: string): string | null {
  if (last && last.day === today && rows.some((r) => r.id === last.id)) return last.id;
  return rows.find((r) => r.decision)?.id ?? rows.find((r) => r.highlight)?.id ?? rows.find((r) => r.head)?.id ?? rows[0]?.id ?? null;
}

/** The date a daily note's file name says, with the Daily notes format (default YYYY-MM-DD), or null. Uses moment
 *  when given one (Obsidian's window.moment); else only YYYY-MM-DD. Pure. */
export function isDailyName(basename: string, format?: string | null, moment?: ((s: string, f: string, strict: boolean) => { isValid(): boolean; format(f: string): string }) | null): string | null {
  const f = format || 'YYYY-MM-DD';
  if (moment) {
    const m = moment(basename, f, true);
    return m.isValid() ? m.format('YYYY-MM-DD') : null;
  }
  return f === 'YYYY-MM-DD' && /^\d{4}-\d{2}-\d{2}$/.test(basename) ? basename : null;
}

/** Today as YYYY-MM-DD, by the clock the page sees. */
export const todayKey = (now: Date = new Date()): string => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

/** The kit versions in order, for the claim: the higher runs the frame. Pure. */
export function newerKit(a: string, b: string): number {
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0);
  return 0;
}
/** Of two copies with the same kit version, this order decides (Objects first: its commands' ids stay the same). */
export const CLAIM_ORDER = ['icor-for-life-objects', 'icor-for-life-planner', 'icor-for-life-focus', 'icor-for-life-journal'];
/** Whether the copy (version, owner) should run the frame instead of the one that runs it now. Pure. */
export function outranks(v: string, owner: string, cur: { version: string; owner: string } | null | undefined): boolean {
  if (!cur) return true;
  const d = newerKit(v, cur.version);
  if (d) return d > 0;
  const rank = (o: string) => { const i = CLAIM_ORDER.indexOf(o); return i < 0 ? CLAIM_ORDER.length : i; };
  return rank(owner) < rank(cur.owner);
}

/* ─── the section a plugin adds ──────────────────────────────────────────────────────────────────────────────────── */

export interface SideCtx {
  /** The note's day (YYYY-MM-DD), whether it is today, the side's presentation, the clock now. */
  date: string; isToday: boolean; mode: SideMode; now: Date;
  /** The note's file path. */
  path: string;
  /** Group ids that were under the pointer or held focus when this render started (a group that would fold itself by
   *  the time of day stays open until they leave it). */
  held: Set<string>;
}
export interface SideSectionSpec {
  /** Unique and stable: agenda-today, agenda-leftover, agenda-due, focus-weekly-goals, focus-process, focus-quarter, journal-today. */
  id: string;
  part: SidePart;
  /** The order inside its part. */
  order: number;
  /** The plugin's manifest id. */
  owner: string;
  /** Draws the section into `el` (emptied before). Leave it empty and the section is not drawn. May be async. */
  render(el: HTMLElement, ctx: SideCtx): void | Promise<void>;
  /** What it says about itself (after render): the folded line and its part's head take from it. */
  summary?(ctx: SideCtx): SideSummary[];
}
export interface SideSection { refresh(): void; dispose(): void }
/** Where a plugin keeps the folds of its groups (its data.json); without one, per device. */
export interface SideFoldStore { get(id: string): FoldRecord | undefined; set(id: string, rec: FoldRecord): void }

interface PluginLike {
  manifest: { id: string };
  app: object;
  register(cb: () => unknown): void;
  registerEvent(ref: unknown): void;
  addCommand(c: { id: string; name: string; callback?: () => unknown; checkCallback?: (checking: boolean) => boolean | void }): unknown;
}
interface Leafish { view?: Viewish; getRoot?(): unknown }
interface Viewish {
  file?: { path: string; basename: string } | null; contentEl?: HTMLElement; containerEl?: HTMLElement; leaf?: Leafish;
  getViewType?(): string; editor?: { focus(): void; getCursor(): unknown; setCursor(p: unknown): void; hasFocus?(): boolean };
}
interface Appish {
  workspace: {
    on(name: string, cb: (...a: unknown[]) => unknown): unknown; offref?(ref: unknown): void;
    getLeavesOfType(t: string): Leafish[]; onLayoutReady(cb: () => unknown): void;
    setActiveLeaf?(leaf: Leafish, o?: { focus?: boolean }): void; getActiveViewOfType?(t: unknown): Viewish | null;
    activeLeaf?: Leafish | null;
  };
  vault: { getAbstractFileByPath(p: string): unknown };
  metadataCache: { getFileCache(f: unknown): { frontmatter?: Record<string, unknown> } | null };
  loadLocalStorage?(k: string): unknown; saveLocalStorage?(k: string, v: unknown): void;
  keymap?: { pushScope(s: unknown): void; popScope(s: unknown): void };
  scope?: unknown;
}

/* ─── small DOM helpers (through the element's own document: pop-out windows) ─────────────────────────────────────── */

function mk<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = docOf(parent).createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  parent.appendChild(e);
  return e;
}
let seq = 0;
const uid = (what: string) => `ids-${what}-${Date.now().toString(36)}-${++seq}`;
const icon = (el: HTMLElement, id: string) => drawIcon(el, id);
const isMacNow = () => kitObsidian()?.Platform?.isMacOS ?? /Mac/.test(mainWin()?.navigator?.platform ?? '');

/* ─── builders the plugins draw their rows with (one look, one tree) ─────────────────────────────────────────────── */

export interface SideMenuItem { label?: string; hint?: string; key?: string; icon?: string; run?: () => unknown; sep?: boolean; title?: string }
export interface SideRowOptions {
  /** Stable id (focus comes back to it). */
  id: string;
  title: string;
  /** The line under the title ("Operations · 30m"); text, or a function that draws it. */
  sub?: string | ((el: HTMLElement) => void);
  subIcon?: string;
  /** The status glyph: 'open', 'done', 'quote' (a To process line), an icon id, or 'none'. A leading time instead: time. */
  glyph?: WorkState | 'quote' | 'none' | { icon: string };
  time?: string;
  kind?: 'task' | 'event' | 'routine' | 'line' | 'entry' | 'add' | 'more' | 'highlight';
  meta?: string;
  metaIcon?: string;
  done?: boolean;
  /** A row that asks for a decision: focus lands on it first; its action button is always shown. */
  decision?: boolean;
  highlight?: boolean;
  past?: boolean;
  /** One button always shown ("Move ▾"): opens `menu`. */
  action?: string;
  /** Icons in place of the meta on hover or focus. */
  hover?: Array<{ icon: string; label: string; run: (ev: MouseEvent) => unknown }>;
  /** The row's menu ("." or the menu key, and the action button). */
  menu?: () => { title?: string; items: SideMenuItem[] };
  /** Keys while the row has focus: 'a', 't', 'n', 'm', 'd', 'x', 'enter', 'mod+enter'. */
  keys?: Record<string, () => unknown>;
  /** The note the row stands for (the twin light finds it). */
  path?: string;
  onOpen?: (ev: MouseEvent | KeyboardEvent) => unknown;
  onGlyph?: () => unknown;
  /** The key hints while it has focus ("↵:open;X:nothing to do"). */
  hints?: string;
  /** Said to screen readers after the title. */
  description?: string;
  /** More classes on the row (the owner's own look). */
  cls?: string;
}

/** A row of the side: a treeitem, 32 px (56 with a subline), its glyph on the first line. */
export function sideRow(parent: HTMLElement, o: SideRowOptions): HTMLElement {
  const two = !!o.sub;
  const kind = o.kind ?? 'task';
  const r = mk(parent, 'div', `ids-row ids-row--${kind}${two ? ' is-two' : ''}${o.done ? ' is-done' : ''}${o.past ? ' is-past' : ''}${o.cls ? ` ${o.cls}` : ''}`);
  r.setAttribute('role', 'treeitem');
  r.setAttribute('aria-level', parent.closest('.ids-group') ? '3' : '2');
  r.tabIndex = -1;
  r.dataset.rowId = o.id;
  if (o.decision) r.dataset.decision = 'true';
  if (o.highlight) r.dataset.highlight = 'true';
  if (o.path) r.dataset.path = o.path;
  if (o.hints) r.dataset.hints = o.hints;
  const actions = o.menu ? 'Actions: press period' : '';
  const desc = [o.description, actions].filter(Boolean).join('. ');
  if (desc) r.setAttribute('aria-description', desc);
  if (o.time !== undefined) mk(r, 'span', 'ids-tm', o.time);
  const g = o.glyph ?? (kind === 'task' ? (o.done ? 'done' : 'open') : 'none');
  if (typeof g === 'string' && (WORK_STATES as readonly string[]).includes(g)) {
    const st = mk(r, 'span', `ids-st is-${g}${g === 'done' ? ' is-done' : ''}`);
    st.setAttribute('aria-hidden', 'true');
    kitStatus(st, g as WorkState);
    if (o.onGlyph) st.addEventListener('click', (ev) => { ev.stopPropagation(); o.onGlyph?.(); });
  } else if (g === 'quote') {
    mk(r, 'span', 'ids-q', '“').setAttribute('aria-hidden', 'true');
  } else if (typeof g === 'object') {
    const gi = mk(r, 'span', 'ids-gi');
    gi.setAttribute('aria-hidden', 'true');
    icon(gi, g.icon);
  }
  const main = mk(r, 'span', 'ids-row__main');
  mk(main, 'span', 'ids-row__t', o.title);
  if (o.sub) {
    const sub = mk(main, 'span', 'ids-row__sub');
    if (o.subIcon) icon(mk(sub, 'span', 'ids-si'), o.subIcon);
    if (typeof o.sub === 'string') sub.appendChild(docOf(sub).createTextNode(o.sub));
    else o.sub(sub);
  }
  if (o.action && o.menu) {
    const b = mk(r, 'button', 'ik-btn ik-btn--sm ids-act');
    b.type = 'button';
    b.tabIndex = -1;
    b.appendChild(docOf(b).createTextNode(o.action));
    icon(mk(b, 'span', 'ids-act__cv'), 'chevron-down');
    b.setAttribute('aria-haspopup', 'menu');
    b.addEventListener('click', (ev) => { ev.stopPropagation(); sideMenu(r, o.menu?.() ?? { items: [] }); });
  } else if (o.meta || o.metaIcon) {
    const m = mk(r, 'span', `ids-row__m${o.hover?.length ? ' ids-hide-on-hover' : ''}`);
    if (o.metaIcon) icon(mk(m, 'span', 'ids-mi'), o.metaIcon);
    if (o.meta) m.appendChild(docOf(m).createTextNode(o.meta));
  }
  if (o.hover?.length && !(o.action && o.menu)) {
    const h = mk(r, 'span', 'ids-hov');
    for (const a of o.hover) {
      const b = mk(h, 'button', 'clickable-icon ids-hov__b');
      b.type = 'button';
      b.tabIndex = -1;
      b.setAttribute('aria-label', a.label);
      kitObsidian()?.setTooltip?.(b, a.label);
      icon(b, a.icon);
      b.addEventListener('click', (ev) => { ev.stopPropagation(); a.run(ev); });
    }
  }
  // kit 1.11.0: a row with something to open says so by the hand (settings.css, .ids-row.is-clickable)
  if (o.onOpen) { r.classList.add('is-clickable'); r.addEventListener('click', (ev) => o.onOpen?.(ev)); }
  r.addEventListener('icor-daily:key', (ev) => {
    const key = (ev as CustomEvent<{ key: string }>).detail?.key;
    if (key === 'menu' && o.menu) { ev.preventDefault(); sideMenu(r, o.menu()); return; }
    if (key === 'enter' && o.onOpen) { ev.preventDefault(); o.onOpen(new KeyboardEvent('keydown', { key: 'Enter' })); return; }
    const k = key ? o.keys?.[key] : undefined;
    if (k) { ev.preventDefault(); k(); }
  });
  return r;
}

export interface SideGroupOptions {
  id: string;
  title: string;
  count?: number | string;
  /** On the right of the head ("1h 25m"), or a quiet button ("All to today · +40m"). */
  end?: string;
  action?: { label: string; run: () => unknown };
  icon?: string;
  /** Open by default (a function of the time of day: an automatic group). */
  open?: boolean | (() => boolean);
  /** What the dock says when this group is below the visible area ("2 left over"). */
  dock?: string;
  store?: SideFoldStore;
  ctx?: SideCtx;
  /** Folded, the head adds this ("2 done · 2 waiting above"). */
  foldedNote?: string;
}

const localFolds = (): SideFoldStore => ({
  get: (id) => { try { const v = JSON.parse(mainWin()?.localStorage?.getItem(`icor-daily:fold:${id}`) ?? 'null') as FoldRecord | null; return v ?? undefined; } catch { return undefined; } },
  set: (id, rec) => { try { mainWin()?.localStorage?.setItem(`icor-daily:fold:${id}`, JSON.stringify(rec)); } catch (e) { kitQuiet(e); /* private mode */ } },
});

/** A group inside a part (Not done this morning, Morning, Afternoon, Left over, Due, To process, This quarter): a 32 px
 *  head with a 4 % fill that folds, and its rows. Returns the rows' container. */
export function sideGroup(parent: HTMLElement, o: SideGroupOptions): { el: HTMLElement; rows: HTMLElement; open: boolean } {
  const store = o.store ?? localFolds();
  const today = todayKey(o.ctx?.now);
  const automatic = typeof o.open === 'function';
  const dflt = typeof o.open === 'function' ? o.open() : o.open !== false;
  let open = foldOpen(store.get(o.id), today, dflt, automatic);
  let pending = false;
  if (!open && automatic && o.ctx?.held.has(o.id)) { open = true; pending = true; }
  const g = mk(parent, 'div', `ids-group${open ? '' : ' is-folded'}`);
  g.dataset.groupId = o.id;
  if (o.dock) g.dataset.dock = o.dock;
  const head = mk(g, 'div', 'ids-group__head');
  const rowsId = uid(`g-${o.id}`);
  head.setAttribute('role', 'treeitem');
  head.setAttribute('aria-level', '2');
  head.setAttribute('aria-expanded', String(open));
  head.setAttribute('aria-controls', rowsId);
  head.tabIndex = -1;
  head.dataset.head = 'group';
  head.dataset.rowId = `group:${o.id}`;
  const cv = mk(head, 'span', 'ids-cv');
  icon(cv, 'chevron-down');
  if (o.icon) icon(mk(head, 'span', 'ids-gi'), o.icon);
  mk(head, 'span', 'ids-group__t', o.title);
  if (o.count !== undefined && o.count !== '') mk(head, 'span', 'ids-group__ct', String(o.count));
  const note = o.foldedNote ? mk(head, 'span', 'ids-group__note', o.foldedNote) : null;
  if (o.action) {
    const b = mk(head, 'button', 'ik-btn ik-btn--sm ids-group__act');
    b.type = 'button';
    b.tabIndex = -1;
    b.textContent = o.action.label;
    b.addEventListener('click', (ev) => { ev.stopPropagation(); o.action?.run(); });
  } else if (o.end) mk(head, 'span', 'ids-group__end', o.end);
  const rows = mk(g, 'div', 'ids-group__rows');
  rows.id = rowsId;
  rows.setAttribute('role', 'group');
  const set = (v: boolean, remember: boolean) => {
    open = v;
    g.classList.toggle('is-folded', !v);
    head.setAttribute('aria-expanded', String(v));
    if (note) note.hidden = v;
    if (remember) store.set(o.id, { open: v, day: today });
    g.dispatchEvent(new CustomEvent('icor-daily:changed', { bubbles: true }));
  };
  if (note) note.hidden = open;
  head.addEventListener('click', () => set(!open, true));
  head.addEventListener('icor-daily:fold', (ev) => { ev.preventDefault(); set((ev as CustomEvent<{ open: boolean }>).detail.open, true); });
  if (pending) {
    // a group that would fold itself by now never folds under the pointer or the focus: it folds when they leave it
    const later = () => { if (!g.matches(':hover') && !g.contains(docOf(g).activeElement)) set(false, false); };
    g.addEventListener('pointerleave', later);
    g.addEventListener('focusout', () => winOf(g).setTimeout(later, 0));
  }
  return { el: g, rows, open };
}

/** A quiet line of help or a calm state ("Nothing is planned for today yet."). */
export function sideNote(parent: HTMLElement, text: string | ((el: HTMLElement) => void)): HTMLElement {
  const n = mk(parent, 'div', 'ids-note');
  if (typeof text === 'string') n.textContent = text; else text(n);
  return n;
}

/** Skeleton rows in the known shapes while a section loads: never a spinner. */
export function sideSkeleton(parent: HTMLElement, o: { card?: boolean; rows?: number } = {}): HTMLElement {
  const s = mk(parent, 'div', 'ids-skel');
  s.setAttribute('aria-busy', 'true');
  if (o.card) mk(s, 'div', 'ik-skel ik-skel--card ids-skel__card');
  for (let i = 0; i < (o.rows ?? 3); i++) {
    const r = mk(s, 'div', 'ids-skel__row');
    mk(r, 'span', 'ik-skel ids-skel__c');
    mk(r, 'span', 'ik-skel ids-skel__l').style.width = `${[72, 56, 64, 48][i % 4]}%`;
  }
  return s;
}

/* ─── the menu: below its row (above it near the foot), inside the side, keys bare on the right ───────────────────── */

let openMenu: { el: HTMLElement; row: HTMLElement; close(back?: boolean): void } | null = null;

export function sideMenu(row: HTMLElement, m: { title?: string; items: SideMenuItem[] }): HTMLElement | null {
  openMenu?.close(false);
  const panel = row.closest<HTMLElement>('.icor-context, .ids-panel, .icor-agenda');
  if (!panel || !m.items.length) return null;
  const doc = docOf(row);
  const el = mk(panel, 'div', 'ids-menu');
  el.setAttribute('role', 'menu');
  if (m.title) el.setAttribute('aria-label', m.title);
  if (m.title) mk(el, 'div', 'ids-menu__label', m.title);
  const items: HTMLElement[] = [];
  const keyed = new Map<string, SideMenuItem>();
  for (const it of m.items) {
    if (it.sep) { mk(el, 'div', 'ids-menu__sep').setAttribute('role', 'separator'); continue; }
    if (it.title) { mk(el, 'div', 'ids-menu__label', it.title); continue; }
    const i = mk(el, 'div', 'ids-menu__item');
    i.setAttribute('role', 'menuitem');
    i.tabIndex = -1;
    if (it.icon) icon(mk(i, 'span', 'ids-menu__icon'), it.icon);
    mk(i, 'span', 'ids-menu__t', it.label ?? '');
    if (it.hint) mk(i, 'span', 'ids-menu__hint', it.hint);
    if (it.key) {
      const k = mk(i, 'kbd', 'ik-key ik-key--bare ids-menu__key', it.key === 'mod+enter' ? (isMacNow() ? '⌘↵' : 'Ctrl+↵') : it.key.toUpperCase());
      k.setAttribute('aria-hidden', 'true');
      keyed.set(it.key.toLowerCase(), it);
    }
    i.addEventListener('click', (ev) => { ev.stopPropagation(); run(it); });
    i.addEventListener('pointermove', () => i.focus({ preventScroll: true }));
    items.push(i);
  }
  // place it: below the row, else above it; never outside the panel
  const pr = panel.getBoundingClientRect(), rr = row.getBoundingClientRect();
  const h = el.offsetHeight || 260;
  const below = rr.bottom + 4 - pr.top;
  const top = below + h <= pr.height - 8 ? below : Math.max(8, rr.top - pr.top - h - 4);
  el.style.top = `${Math.round(top)}px`;
  const close = (back = true) => {
    el.remove();
    doc.removeEventListener('pointerdown', outside, true);
    if (openMenu?.el === el) openMenu = null;
    if (back && row.isConnected) row.focus();
  };
  const run = (it: SideMenuItem) => { close(true); void it.run?.(); };
  const outside = (ev: Event) => { if (!el.contains(ev.target as Node)) close(false); };
  doc.addEventListener('pointerdown', outside, true);
  el.addEventListener('keydown', (ev) => {
    const at = items.indexOf(doc.activeElement as HTMLElement);
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp' || ev.key === 'Home' || ev.key === 'End') {
      items[stepIndex(at < 0 ? -1 : at, items.length, at < 0 && ev.key === 'ArrowDown' ? 'Home' : ev.key)]?.focus();
    } else if (ev.key === 'Enter' && (ev.metaKey || ev.ctrlKey) && keyed.has('mod+enter')) run(keyed.get('mod+enter') as SideMenuItem);
    else if (ev.key === 'Enter' || ev.key === ' ') { const it = m.items.filter((x) => !x.sep && !x.title)[at]; if (it) run(it); }
    else if (ev.key === 'Escape') close(true);
    else if (ev.key === 'Tab') close(false);
    else if (!ev.metaKey && !ev.ctrlKey && !ev.altKey && keyed.has(ev.key.toLowerCase())) run(keyed.get(ev.key.toLowerCase()) as SideMenuItem);
    else return;
    ev.preventDefault();
    ev.stopPropagation();
  });
  openMenu = { el, row, close };
  items[0]?.focus();
  return el;
}

/* ─── the toast: one line, Undo in the text colour ───────────────────────────────────────────────────────────────── */

/** The last action's undo, kept on the window: every plugin's copy of the kit shows toasts, one copy runs the keys. */
type UndoWin = { icorDailyUndo?: (() => unknown) | null };
const undoHome = (): UndoWin => kitHome<UndoWin>();
/** The last action's undo (⌘Z while focus is in the side runs it). */
export const sideUndo = (): boolean => { const u = undoHome().icorDailyUndo; undoHome().icorDailyUndo = null; if (u) { void u(); return true; } return false; };

export function sideToast(near: HTMLElement, text: string, undo?: () => unknown): HTMLElement {
  const doc = docOf(near);
  doc.querySelectorAll('.ids-toast').forEach((t) => t.remove());
  const t = mk(doc.body, 'div', 'ik-toast--quiet ids-toast');
  t.setAttribute('role', 'status');
  mk(t, 'span', 'ids-toast__t', text);
  undoHome().icorDailyUndo = undo ?? null;
  if (undo) {
    const b = mk(t, 'button', 'ids-toast__undo');
    b.type = 'button';
    b.textContent = 'Undo';
    b.addEventListener('click', () => { t.remove(); if (undoHome().icorDailyUndo === undo) undoHome().icorDailyUndo = null; void undo(); });
  }
  winOf(near).setTimeout(() => t.remove(), 6000);
  return t;
}

/* ─── work states by shape (INKLINERL rule 22: only done has a colour, green; stage colours never mark a state) ───── */

export type WorkState = 'captured' | 'open' | 'started' | 'paused' | 'done' | 'logged' | 'dropped';
export const WORK_STATES: readonly WorkState[] = ['captured', 'open', 'started', 'paused', 'done', 'logged', 'dropped'];
type Shape = [tag: 'circle' | 'path', attrs: Record<string, string>];
const RING: Shape = ['circle', { cx: '7', cy: '7', r: '5.25', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.5' }];
/** INKLINE's status glyphs (inkline feat/inklinerl status-glyphs.js, 4b95a80): one 14 px viewBox, 1.5 px line. */
export const STATUS_SHAPES: Readonly<Record<WorkState, Shape[]>> = {
  captured: [RING, ['circle', { cx: '7', cy: '7', r: '1.6', fill: 'currentColor' }]],
  open: [RING],
  started: [['circle', { ...RING[1], opacity: '.35' }], ['path', { d: 'M7 1.75A5.25 5.25 0 0 1 11.55 9.63', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.75', 'stroke-linecap': 'round' }]],
  paused: [['circle', { ...RING[1], 'stroke-dasharray': '2.2 2.2' }]],
  done: [RING, ['path', { d: 'M4.6 7.2 6.3 8.9 9.5 5.4', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }]],
  dropped: [RING, ['path', { d: 'M3.4 10.6 10.6 3.4', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.5', 'stroke-linecap': 'round' }]],
  /** Done and reviewed (kit 1.8.0): the same tick, in the quiet text colour (--ik-state-logged). */
  logged: [RING, ['path', { d: 'M4.6 7.2 6.3 8.9 9.5 5.4', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }]],
};
export const STATUS_LABELS: Readonly<Record<WorkState, string>> = { captured: 'Captured', open: 'Planned', started: 'Started', paused: 'Paused', done: 'Done', logged: 'Done and reviewed', dropped: 'Dropped' };

/** A work state's glyph into `el` (an svg.ik-status.ik-status--<state>; its colour from --ik-state-<state>). */
export function kitStatus(el: HTMLElement, state: WorkState, title?: string): SVGSVGElement {
  const doc = docOf(el);
  const NS = 'http://www.w3.org/2000/svg';
  const s = (WORK_STATES as readonly string[]).includes(state) ? state : 'open';
  const svg = doc.createElementNS(NS, 'svg');
  svg.setAttribute('class', `ik-status ik-status--${s}`);
  svg.setAttribute('viewBox', '0 0 14 14');
  svg.setAttribute('width', '14');
  svg.setAttribute('height', '14');
  if (title) { svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', title); } else svg.setAttribute('aria-hidden', 'true');
  for (const [tag, attrs] of STATUS_SHAPES[s]) {
    const e = doc.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    svg.appendChild(e);
  }
  el.appendChild(svg);
  return svg;
}

/* ─── the kit's names for the builders (kit 1.7.0); the side* names stay as aliases ───────────────────────────────── */

export const kitRow = sideRow;
export const kitGroup = sideGroup;
export const kitNote = sideNote;
export const kitSkeleton = sideSkeleton;
export const kitMenu = sideMenu;
export const kitToast = sideToast;
export const kitUndo = sideUndo;

/* ─── one plugin's handle: kit 1.5/1.6's daily sections, now groups of Context's Day part ────────────────────────── */

export interface DailySide {
  section(spec: SideSectionSpec): SideSection;
  /** The day a note stands for, when it is a daily note (or a scratch note with a date), else null. */
  dateOf(path: string): string | null;
  /** Kit 1.5/1.6 started the in-pane frame; kit 1.7.0 has none (Context is the host). Kept as a no-op. */
  start(): void;
}

/** How the side reads the vault: index.ts hands these over (this file imports nothing from it, so the two never load in
 *  a circle). */
export interface SideVault { version: string; dailyFolder: (app: object) => string; typeOf: (app: object, path: string) => string | null; dailyFormat: (app: object) => string | null }

/** The day a note stands for: a daily note by the Daily notes folder and format, or a scratch note (type scratchpad)
 *  by its date. index.ts's contextHost uses the same. */
export function dailyDateOfWith(appIn: object, vault: Omit<SideVault, 'version'>): (path: string) => string | null {
  const app = appIn as Appish;
  return (path: string): string | null => {
    const f = app.vault.getAbstractFileByPath(path) as { path: string; basename: string; extension?: string } | null;
    if (!f || !f.basename || (f.extension && f.extension !== 'md')) return null;
    const folder = vault.dailyFolder(app);
    const inFolder = !folder || f.path.startsWith(`${folder}/`);
    const moment = mainWin<{ moment?: Parameters<typeof isDailyName>[2] }>()?.moment ?? null;
    // a format with folders in it ("YYYY/MM/YYYY-MM-DD") names the path under the daily folder, else the file name
    const format = vault.dailyFormat(app);
    const rel = folder && f.path.startsWith(`${folder}/`) ? f.path.slice(folder.length + 1).replace(/\.md$/, '') : f.basename;
    const byName = inFolder ? isDailyName(format && format.includes('/') ? rel : f.basename, format, moment) : null;
    if (byName) return byName;
    if (vault.typeOf(app, f.path) === 'scratchpad') {
      const d = app.metadataCache.getFileCache(f)?.frontmatter?.date;
      if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}/.test(d)) return d.slice(0, 10);
      return isDailyName(f.basename.slice(0, 10), 'YYYY-MM-DD', null);
    }
    return null;
  };
}

/** The Day part's id, and the order of its groups: Focus first, then Journal. */
export const DAY_PART = CONTEXT_DAY_PART;
const DAY_ORDER: Record<string, number> = { focus: 0, journal: 1 };

/** The Day part: drawn by whichever copy registered it first; it draws every plugin's daily sections, each its own
 *  `div[data-icor-section][data-owner][data-part]`. It belongs to no plugin: it stays while any section is there. */
function ensureDayPart(version: string): void {
  const reg = contextRegistry(version);
  if (reg.parts.has(DAY_PART)) return;
  reg.part({
    id: DAY_PART, owner: 'icor-kit', label: 'Day', views: ['markdown'], order: 10,
    applies: (ctx) => ctx.isDaily && reg.day.size > 0,
    label2: (ctx) => (ctx.date ? `Day · ${ctx.date}` : 'Day'),
    render: (el, ctx) => {
      const list = [...reg.day.values()].sort((a, b) => (DAY_ORDER[a.part] ?? 9) - (DAY_ORDER[b.part] ?? 9) || a.order - b.order);
      const waits: Array<Promise<void>> = [];
      for (const s of list) {
        const sec = mk(el, 'div', 'ids-section');
        sec.dataset.icorSection = s.id;
        sec.dataset.owner = s.owner;
        sec.dataset.part = s.part;
        sec.dataset.date = ctx.date;
        try {
          const done = s.render(sec, ctx);
          if (done && typeof done.then === 'function') waits.push(done.then(() => { sec.hidden = !sec.childElementCount; }, (e) => { console.error(`ICOR kit: the daily section ${s.id} failed to draw`, e); }));
          else sec.hidden = !sec.childElementCount;
        } catch (e) { console.error(`ICOR kit: the daily section ${s.id} failed to draw`, e); }
      }
      if (waits.length) return Promise.all(waits).then(() => { if (![...el.children].some((c) => !(c as HTMLElement).hidden)) sideNote(el, 'Nothing for this day yet.'); });
      if (![...el.children].some((c) => !(c as HTMLElement).hidden)) sideNote(el, 'Nothing for this day yet.');
      return undefined;
    },
  });
}

/** The daily side for one plugin, as index.ts's dailySide(plugin) makes it: kit 1.5/1.6 sections land in Context. */
export function dailySideWith(plugin: PluginLike, vault: SideVault): DailySide {
  const version = vault.version;
  const owner = plugin.manifest.id;
  const dateOf = dailyDateOfWith(plugin.app, vault);
  const reg = contextRegistry(version);
  const sideCtx = (ctx: ContextCtx, el: HTMLElement): SideCtx => {
    const held = new Set<string>();
    for (const g of el.querySelectorAll<HTMLElement>('.ids-group')) if (g.matches(':hover') || g.contains(docOf(g).activeElement)) held.add(g.dataset.groupId ?? '');
    return { date: ctx.date, isToday: ctx.date === todayKey(ctx.now), mode: ctx.mode === 'drawer' ? 'phone' : 'column', now: ctx.now, path: ctx.file?.path ?? '', held };
  };
  // kit 1.12.2: a section asks for itself only ({ part: 'day', section }): the host draws that one section again, once
  // per animation frame, and never while Context is hidden. A host from before 1.12.2 draws the whole Day part.
  const refreshOf = (section: string) => () => { try { mainWin()?.dispatchEvent(new CustomEvent('icor-context:refresh', { detail: { part: DAY_PART, section } })); } catch (e) { kitQuiet(e); /* no window */ } };
  return {
    dateOf,
    start() { /* kit 1.7.0: Context hosts; nothing to start */ },
    section(spec) {
      if (spec.part === 'agenda') return { refresh() {}, dispose() {} };
      reg.day.set(spec.id, { id: spec.id, part: spec.part, order: spec.order, owner, render: (el, ctx) => spec.render(el, sideCtx(ctx, el)) });
      ensureDayPart(version);
      const refresh = refreshOf(spec.id);
      refresh();
      const dispose = () => {
        if (!reg.day.has(spec.id)) return;
        reg.day.delete(spec.id);
        if (!reg.day.size) reg.parts.delete(DAY_PART);
        try { mainWin()?.dispatchEvent(new CustomEvent('icor-context:refresh', { detail: { parts: true } })); } catch (e) { kitQuiet(e); /* no window */ }
      };
      plugin.register(dispose);
      return { refresh, dispose };
    },
  };
}
