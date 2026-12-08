/* ICOR kit 1.14.0, copied from icor-for-life-objects/kit by kit/sync.mjs. Do not edit this copy: change kit/ in ICOR Objects, then sync. */
/* The nav contract (kit 1.6.0, ICOR-67; first written as a parallel 1.5.0; kit 1.6.1, ICOR-72: a bot's sessions, group
 * rooms and the bots' own faces): what each ICOR plugin shows in ICOR Interface's App navigation, and how.
 *
 * ICOR Interface draws the App navigation, a tab in the left sidebar beside Files. A plugin with a place there (Focus:
 * Home and the Inbox; ICOR Agents: its bots; Connect: the myICOR row; Planner: today's count) MAY expose
 *
 *   plugin.api.navItem(place?: string): NavItem | null
 *
 * and fire `app.workspace.trigger('icor:nav-changed', pluginId)` (navChanged, below) when anything it returns changes.
 * Interface checks the method and the shape (navItemOk) before it uses it, and falls back to the plugin's plain ribbon
 * item when either is missing, so every plugin works with an older Interface, and Interface with an older plugin. No
 * plugin imports another: the contract is these names and this shape, copied into each plugin with the kit.
 *
 * Kept in a file of its own, so it merges beside the rest of the kit without touching it. Imports only settings.ts's
 * kitQuiet (kit 1.12.3: no empty catch). */
import { kitQuiet } from './settings';

/** The view type Interface registers for the App navigation. */
export const NAV_VIEW_TYPE = 'icor-app-nav';
/** The workspace event a plugin fires when its navItem() would answer differently now. */
export const NAV_CHANGED = 'icor:nav-changed';

/** A place's state, shown as a glyph: working a thin ring, needs-you the view's one marker dot, stopped a ×. */
export type NavState = 'working' | 'needs-you' | 'stopped' | null;
/** The account dot of a row such as myICOR: filled grey (signed in), a hollow ring (signed out), the marker (refused). */
export type NavDot = 'filled' | 'ring' | 'marker' | null;
const STATES: readonly string[] = ['working', 'needs-you', 'stopped'];
const DOTS: readonly string[] = ['filled', 'ring', 'marker'];

/** A session's state (kit 1.6.1): the four a place has, and `failed` (a turn that ended on an error), which Interface
 *  draws as `stopped` with the words "Stopped · error" on hover. */
export type NavSessionState = 'working' | 'needs-you' | 'stopped' | 'failed' | null;
const SESSION_STATES: readonly string[] = ['working', 'needs-you', 'stopped', 'failed'];
/** What a session is: a bot's main chat, one of its nested sessions, or a group room (several bots in one talk). */
export type NavSessionKind = 'main' | 'nested' | 'room';
/** The three kinds by name, for code that should not spell them (a plugin whose own words avoid one). */
export const NAV_KIND = { main: 'main', nested: 'nested', room: 'room' } as const;
const KINDS: readonly string[] = Object.values(NAV_KIND);

/** Which view in front is this session (kit 1.6.1): the view's type, and the values its state must have. A value of null
 *  means the key must be absent (a bot's main chat is its chat view with no `nested` and no `group`). */
export interface NavMatch {
  viewType: string;
  state: Record<string, string | null>;
}

/** One conversation of a bot, or a group room (kit 1.6.1, ICOR-72). */
export interface NavSession {
  /** Unique among every session and room of the item (ICOR Agents: the bot's id for its main chat, `<bot>#<id>` for a
   *  nested session, `group:<id>` for a room). */
  id: string;
  /** What it narrows down to ("Garden shed plan"); a main chat says "Main". */
  name: string;
  kind: NavSessionKind;
  state?: NavSessionState;
  /** When it last changed (ms): a message, a start, a new state. Interface lists the newest first. */
  updatedAt?: number;
  /** A room's bots, by their child ids, the lead first. */
  bots?: string[];
  /** Which view in front is this session, so its row lights. */
  match?: NavMatch;
  /** Opens it in the chat view; `newTab` in a new tab (⌘-click, ⌘↵). */
  open(newTab?: boolean): void;
}

export interface NavChild {
  id: string;
  label: string;
  /** One or two letters drawn in a round face (a bot's initial); an icon name (Lucide) with `icon` instead. */
  face?: string;
  /** kit 1.6.1: the bot's own face, as an icon id the plugin registered with Obsidian (`addIcon`), a still drawing in
   *  its own colours; Interface draws it 18 px, never animated, before `face`. A shape in the marker colour carries the
   *  class `is-marker` in the SVG: Interface draws it in the text colour (the window's one marker is a state). */
  faceIcon?: string;
  /** kit 1.6.1: a picture for a bot that has one (a resource URL, `app.vault.getResourcePath`). */
  faceSrc?: string;
  icon?: string;
  state?: NavState;
  /** The bot the person talks to first (Holista). */
  lead?: boolean;
  /** kit 1.6.1: its sessions, in any order (Interface orders them: navSessionsOrdered). Its main chat is one of them. */
  sessions?: NavSession[];
  open(newTab?: boolean): void;
}

export interface NavItem {
  /** Quiet meta on the right of the row ("4 bots", "Synced 2 min ago"); a count is a string of digits. */
  meta?: string;
  /** The meta in words, for a screen reader and the tooltip ("12 in the inbox"). */
  metaLabel?: string;
  state?: NavState;
  dot?: NavDot;
  children?: NavChild[];
  /** kit 1.6.1: rooms, sessions shared by several children (ICOR Agents' group rooms), shown after the children. */
  rooms?: NavSession[];
  /** The view type, or types, that mean this place is in front (read by Interface 1.8.3 on; not checked by navItemOk). */
  viewType?: string | string[];
  open(newTab?: boolean): void;
}

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object';
const optStr = (x: unknown): boolean => x === undefined || x === null || typeof x === 'string';
const optIn = (x: unknown, list: readonly string[]): boolean => x === undefined || x === null || (typeof x === 'string' && list.includes(x));

const optList = (x: unknown, ok: (y: unknown) => boolean): boolean => x === undefined || x === null || (Array.isArray(x) && x.every(ok));

/** Whether a session's match has the contract's shape. */
function navMatchOk(x: unknown): x is NavMatch {
  return isObj(x) && typeof x.viewType === 'string' && !!x.viewType && isObj(x.state)
    && Object.values(x.state).every((v) => v === null || typeof v === 'string');
}

/** Whether a session (or a room) has the contract's shape (kit 1.6.1). */
export function navSessionOk(x: unknown): x is NavSession {
  return isObj(x) && typeof x.id === 'string' && !!x.id && typeof x.name === 'string' && typeof x.open === 'function'
    && typeof x.kind === 'string' && KINDS.includes(x.kind) && optIn(x.state, SESSION_STATES)
    && (x.updatedAt === undefined || x.updatedAt === null || (typeof x.updatedAt === 'number' && Number.isFinite(x.updatedAt)))
    && optList(x.bots, (b) => typeof b === 'string')
    && (x.match === undefined || x.match === null || navMatchOk(x.match));
}

/** Whether a child row has the contract's shape. */
export function navChildOk(x: unknown): x is NavChild {
  return isObj(x) && typeof x.id === 'string' && !!x.id && typeof x.label === 'string' && typeof x.open === 'function'
    && optStr(x.face) && optStr(x.faceIcon) && optStr(x.faceSrc) && optStr(x.icon) && optIn(x.state, STATES)
    && optList(x.sessions, navSessionOk);
}

/** Whether what a plugin's navItem() returned has the contract's shape (children that do not are a failed shape too). */
export function navItemOk(x: unknown): x is NavItem {
  if (!isObj(x) || typeof x.open !== 'function') return false;
  if (!optStr(x.meta) || !optStr(x.metaLabel) || !optIn(x.state, STATES) || !optIn(x.dot, DOTS)) return false;
  if (x.children !== undefined && x.children !== null && (!Array.isArray(x.children) || !x.children.every(navChildOk))) return false;
  if (!optList(x.rooms, navSessionOk)) return false;
  return true;
}

/** A plugin's nav item for a place, checked; null when the plugin is off, has no navItem, throws, or answers in
 *  another shape. `app` is Obsidian's App. */
export function navItemOf(app: unknown, pluginId: string, place?: string): NavItem | null {
  try {
    const plugins = isObj(app) && isObj(app.plugins) ? app.plugins : null;
    const all = plugins && isObj(plugins.plugins) ? plugins.plugins : null;
    const p = all ? all[pluginId] : null;
    const api = isObj(p) && isObj(p.api) ? p.api : null;
    if (!api || typeof api.navItem !== 'function') return null;
    const item = (api.navItem as (place?: string) => unknown)(place);
    return navItemOk(item) ? item : null;
  } catch {
    return null;
  }
}

/** Tells the App navigation that this plugin's navItem() answers differently now. */
export function navChanged(app: unknown, pluginId: string): void {
  try {
    const ws = isObj(app) && isObj(app.workspace) ? (app.workspace as { trigger?: (name: string, ...data: unknown[]) => void }) : null;
    if (ws && typeof ws.trigger === 'function') ws.trigger(NAV_CHANGED, pluginId);
  } catch (e) { kitQuiet(e); /* nothing listens, or no workspace (tests) */ }
}

/** Whether an App navigation tab is open in this window (Connect drops its file-tree band while one is). */
export function appNavOpen(app: unknown): boolean {
  try {
    const ws = isObj(app) && isObj(app.workspace) ? (app.workspace as { getLeavesOfType?: (t: string) => unknown[] }) : null;
    return !!ws && typeof ws.getLeavesOfType === 'function' && ws.getLeavesOfType(NAV_VIEW_TYPE).length > 0;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------ sessions (kit 1.6.1, ICOR-72) */

/** How many sessions of one bot show before "N more". */
export const NAV_SESSIONS_SHOWN = 5;

/** A bot's sessions in the order the navigation lists them: its main chat first, then the others, the most recent first
 *  (a session with no time last), by name when two are as recent. Pure; a new array. */
export function navSessionsOrdered<T extends Pick<NavSession, 'kind' | 'name' | 'updatedAt'>>(list: readonly T[] | null | undefined): T[] {
  const at = (s: T): number => (typeof s.updatedAt === 'number' && Number.isFinite(s.updatedAt) ? s.updatedAt : -Infinity);
  const src: readonly T[] = list ?? [];
  return [...src].sort((a: T, b: T) => {
    const ma = a.kind === 'main' ? 0 : 1, mb = b.kind === 'main' ? 0 : 1;
    if (ma !== mb) return ma - mb;
    const d = at(b) - at(a);
    if (d) return d > 0 ? 1 : -1;
    return String(a.name).localeCompare(String(b.name));
  });
}

/** The sessions a bot's row shows unfolded: its main chat and the first `max` others (in navSessionsOrdered's order),
 *  plus any of `keep` further down (the session in front, the one that wears the window's marker), so a row that must
 *  light is always drawn; `more` the rest, for "N more". Pure. */
export function navSessionsShown<T extends Pick<NavSession, 'id' | 'kind' | 'name' | 'updatedAt'>>(list: readonly T[] | null | undefined, o: { max?: number; keep?: ReadonlyArray<string | null | undefined> } = {}): { shown: T[]; more: T[] } {
  const max = typeof o.max === 'number' && o.max >= 0 ? o.max : NAV_SESSIONS_SHOWN;
  const keep = new Set((o.keep ?? []).filter((k): k is string => typeof k === 'string'));
  const shown: T[] = [], more: T[] = [];
  let others = 0;
  for (const s of navSessionsOrdered(list)) {
    if (s.kind === 'main') { shown.push(s); continue; }
    if (others < max) { shown.push(s); others += 1; continue; }
    (keep.has(s.id) ? shown : more).push(s);
  }
  return { shown, more };
}

/** The one session that wears the window's marker: the first that needs the person, in the order the navigation lists
 *  them (each child's sessions in navSessionsOrdered's order, the children in their order, then the rooms, newest first).
 *  Null when none does. Pure. */
export function navMarkerSession(item: Pick<NavItem, 'children' | 'rooms'> | null | undefined): string | null {
  if (!item) return null;
  for (const c of Array.isArray(item.children) ? item.children : []) {
    for (const s of navSessionsOrdered(c.sessions)) if (s.state === 'needs-you') return s.id;
  }
  for (const r of navSessionsOrdered(item.rooms)) if (r.state === 'needs-you') return r.id;
  return null;
}

/** Whether a view in front (its type and state) is this session. Pure. */
export function navSessionMatches(s: Pick<NavSession, 'match'> | null | undefined, viewType: string, state: Record<string, unknown> | null | undefined): boolean {
  const m = s && s.match;
  if (!m || m.viewType !== viewType) return false;
  const st = isObj(state) ? state : {};
  for (const [k, v] of Object.entries(m.state)) {
    const have = st[k];
    if (v === null ? have !== undefined && have !== null && have !== '' : have !== v) return false;
  }
  return true;
}

/** The session in front, among an item's children's sessions and its rooms: `{ child, session }` (child null for a
 *  room), or null. Pure. */
export function navSessionOf(item: Pick<NavItem, 'children' | 'rooms'> | null | undefined, viewType: string, state: Record<string, unknown> | null | undefined): { child: string | null; session: string } | null {
  if (!item || !viewType) return null;
  for (const c of Array.isArray(item.children) ? item.children : []) {
    for (const s of Array.isArray(c.sessions) ? c.sessions : []) if (navSessionMatches(s, viewType, state)) return { child: c.id, session: s.id };
  }
  for (const r of Array.isArray(item.rooms) ? item.rooms : []) if (navSessionMatches(r, viewType, state)) return { child: null, session: r.id };
  return null;
}

/** Several sessions' states as one, for a folded row: needs-you, else working, else nothing (a stopped session says so
 *  on its own row only). Pure. */
export function navStateOfAll(states: Iterable<NavSessionState | undefined>): NavState {
  let working = false;
  for (const s of states) {
    if (s === 'needs-you') return 'needs-you';
    if (s === 'working') working = true;
  }
  return working ? 'working' : null;
}
