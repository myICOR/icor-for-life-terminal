/* ICOR kit 1.14.0, copied from icor-for-life-objects/kit by kit/sync.mjs. Do not edit this copy: change kit/ in ICOR Objects, then sync. */
/* The ICOR kit: how every ICOR for Life plugin reads the vault's structure, in one place.
 *
 * Source of truth: kit/ in the ICOR Objects repository. Each plugin carries a COPY (node kit/sync.mjs <its repo>), so
 * it stays standalone and its public repository builds on its own; nothing here needs another plugin to run.
 *
 *   schemaOf(app)          the vault's _System/schema.json, parsed and cached; read again when the file changes; the
 *                          schema this kit was built with when the vault has none (or one that is no schema)
 *   typeOf(app, file)      a note's type, from its `type` property (templates are not objects)
 *   folderOf(app, type)    the folder a type lives in, from the schema, as the vault has it
 *   stageOfFolder(app, p)  the ICOR stage of a folder or note: input, control, output, refine
 *   typeColor(app, type)   a type's colour: {key, hex, textVar} from the schema's palette, else its folder's stage
 *   dailyFolder(app)       where the daily notes are: Obsidian's Daily notes setting, then the schema, then the older names
 *   kitFor(app, plugin?)   the same, bound to one vault (and, given a plugin, reloaded the moment the schema changes)
 *
 * And the settings page every plugin draws the INKLINER way (kit/settings.ts, its look kit/settings.css; 1.1.0):
 * useObsidian, settingsPage, header, banner, group, setRow, toggleRow, info, connectBlock, secretField, advanced, the
 * controls (select, segmented, numberField, timeRange, folderPicker, folderChips, hotkeyField, dayPicker, list),
 * link, obsidianTabButton, openSettings, confirmInPlace, empty, and where keys are kept (readKeyStore, keysRow).
 *
 * And one type badge every plugin draws the same way (kit 1.2.0): typeBadge(el, { type, size, app }) draws a type's icon
 * in its colour in a rounded square (a 16 % fill of the colour, a 1 px edge of it at 40 %), 20, 24, 28 or 40 px, with its
 * look in kit/settings.css (.ik-badge); typeBadgeLook(schema, type, size) is the same as data, for the tests.
 *
 * And an object's avatar (kit 1.11.0, kit/avatar.ts): objectAvatar(el, { app, file, size }) draws a person's or a
 * company's `image` (round, or a rounded square) wherever its type badge would be, and the badge when it has none.
 *
 * Every function that takes `app` takes Obsidian's App; the kit imports nothing (not even obsidian), so it runs in plain
 * Node for the tests. The pure functions (…In) take a schema instead of the app.
 *
 * The folders were renamed on 2 Dec 2026 (00 Inbox, 01 Daily Notes, 02 Journal, 03 My Life). Their earlier names live
 * here and nowhere else (LEGACY_FOLDERS); a plugin never writes a folder name of its own.
 *
 * And the nav contract (kit 1.6.0, kit/nav.ts): what each plugin shows in ICOR Interface's App navigation (navItemOk,
 * navItemOf, navChanged, appNavOpen, NAV_VIEW_TYPE, NAV_CHANGED); since kit 1.6.1 a bot's sessions, group rooms and the
 * bots' own faces (navSessionOk, navSessionsOrdered, navSessionsShown, navMarkerSession, navSessionOf, navStateOfAll). */
import { DEFAULT_SCHEMA } from './default-schema';
import { docOf, drawIcon } from './settings';
import { dailySideWith, dailyDateOfWith, type DailySide } from './daily';
import { contextHostWith, contextPartWith, mainWin, type ContextPartSpec, type ContextPartHandle } from './context';
import { avatarShapeIn, avatarSrc, avatarRadius } from './avatar';

export * from './settings';
export * from './daily';
export * from './nav';
export * from './context';
export * from './controls';
export * from './fresh';
export * from './avatar';
export * from './update-guard';

export const kitVersion = '1.14.0';

/** Where an ICOR for Life vault keeps its structure. */
export const SCHEMA_PATH = '_System/schema.json';

/** The type of a daily note (and of a quick scratch note): its `folder` is the daily notes folder. */
export const DAILY_TYPE = 'scratchpad';

/** The earlier names of the four folders the folder order of 2 Dec 2026 renamed, by their name now. Only a fallback,
 *  for a vault (or a schema) from before: the names themselves come from the schema. */
export const LEGACY_FOLDERS: Readonly<Record<string, readonly string[]>> = {
  '00 Inbox': ['01 Inbox'],
  '01 Daily Notes': ['00 Daily Notes', '00 Daily Scratchpad'],
  '02 Journal': ['03 Journal'],
  '03 My Life': ['02 My Life'],
};

/** The ICOR palette (INKLINE's lights), key → hex: the four stages and teams (goals and projects). The schema's own
 *  `palette` and stage colours win over these. */
export const DEFAULT_PALETTE: Readonly<Record<string, string>> = {
  input: '#5271FC', control: '#52F49A', output: '#FD63FF', refine: '#F8A73E', teams: '#8863F3',
};

/* ─── the schema's shape (what the kit reads; a schema may hold more) ─────────────────────────────────────────────── */

export interface KitLink { to: string; many: boolean; label?: string }
export interface KitType {
  label?: string;
  description?: string;
  folder?: string | null;
  template?: string | null;
  icon?: string | null;
  /** a key of the palette ("teams"), or a hex of the person's own */
  color?: string;
  path?: string;
  /** a kind of another type: it wears that type's colour when it has none of its own */
  extends?: string;
  required?: string[];
  fields?: string[];
  values?: Record<string, string[]>;
  links?: Record<string, KitLink>;
  [more: string]: unknown;
}
export interface KitStage { label?: string; color?: string; folders: string[]; [more: string]: unknown }
export interface KitSchema {
  types: Record<string, KitType>;
  stages?: Record<string, KitStage>;
  palette?: Record<string, string>;
  folders?: Record<string, string>;
  [more: string]: unknown;
}

/** A type's colour: `key` the palette key ("teams"), or null for a colour of the person's own; `hex` the colour; `textVar`
 *  the CSS value for its words, the theme's text shade for ink and paper with the hex behind it
 *  (`var(--ik-place-teams, #8863F3)`). */
export interface TypeColor { key: string | null; hex: string; textVar: string }

/* ─── pure: a schema in, an answer out ───────────────────────────────────────────────────────────────────────────── */

const HEX = /^#[0-9a-f]{3,8}$/i;
const clean = (p: string | null | undefined) => (typeof p === 'string' ? p.trim().replace(/^\/+|\/+$/g, '') : '');
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** The schema the kit was built with (the ICOR for Life 3.0 schema), as a fresh copy. */
export function defaultSchema(): KitSchema {
  return JSON.parse(JSON.stringify(DEFAULT_SCHEMA)) as KitSchema;
}

/** A schema from its text, or null when the text is not one (not JSON, or no `types`). */
export function parseSchema(text: string | null | undefined): KitSchema | null {
  if (!text) return null;
  try {
    const s: unknown = JSON.parse(text);
    return isObject(s) && isObject(s.types) ? (s as KitSchema) : null;
  } catch {
    return null;
  }
}

/** A type's folder as the schema writes it, or null (a type the plugins keep elsewhere, or none). */
export function folderIn(schema: KitSchema, type: string): string | null {
  return clean(schema.types?.[type]?.folder ?? null) || null;
}

/** A path, then the same path under the other names its top folder had (or has now): "03 Journal/2026" →
 *  ["03 Journal/2026", "02 Journal/2026"]. A folder that was never renamed is only itself. */
export function folderVariants(path: string): string[] {
  const p = clean(path);
  const [top = '', ...rest] = p.split('/');
  for (const [now, before] of Object.entries(LEGACY_FOLDERS)) {
    const names = [now, ...before];
    if (!names.includes(top)) continue;
    const tail = rest.length ? `/${rest.join('/')}` : '';
    return [p, ...names.filter((n) => n !== top).map((n) => n + tail)];
  }
  return [p];
}

/** The ICOR stage of a folder or note ("05 Contacts/People" → control), from the schema's stages; a folder under a name
 *  it had before counts as the folder. Null outside the stages (_System, the top folder). */
export function stageIn(schema: KitSchema, path: string | null | undefined): string | null {
  if (!clean(path)) return null;
  for (const v of folderVariants(path as string)) {
    for (const [key, st] of Object.entries(schema.stages ?? {})) {
      if ((st?.folders ?? []).some((f) => { const c = clean(f); return !!c && (v === c || v.startsWith(`${c}/`)); })) return key;
    }
  }
  return null;
}

/** The schema's own palette, key → hex: its stages' colours, then `palette` (which wins). Nothing the schema lacks. */
export function paletteIn(schema: KitSchema): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, st] of Object.entries(schema.stages ?? {})) if (typeof st?.color === 'string' && HEX.test(st.color)) out[k] = st.color;
  for (const [k, hex] of Object.entries(schema.palette ?? {})) if (typeof hex === 'string' && HEX.test(hex)) out[k] = hex;
  return out;
}

const colour = (key: string | null, hex: string): TypeColor => ({ key, hex, textVar: key ? `var(--ik-place-${key}, ${hex})` : hex });

/** A type's colour. Its own `color` wins (a palette key, or a hex of the person's own); without one, a kind of a type
 *  wears its parent's, any other the stage of the folder it lives in. Null for a type the schema does not know, or one
 *  that lives outside the stages and has no colour. `lights`: the colours a key may name besides the schema's own
 *  (the ICOR palette by default). */
export function typeColorIn(schema: KitSchema, type: string, lights: Readonly<Record<string, string>> = DEFAULT_PALETTE): TypeColor | null {
  const own = paletteIn(schema);
  const pal: Record<string, string> = { ...lights, ...own };
  for (let t: string | undefined = type, depth = 0; t && depth < 10; depth++) {
    const spec: KitType | undefined = schema.types?.[t];
    if (!spec) return null;
    const c = typeof spec.color === 'string' ? spec.color.trim() : '';
    if (c && !HEX.test(c) && pal[c]) return colour(c, pal[c]);
    if (c && HEX.test(c)) {
      const h = c.toLowerCase();
      const key = Object.keys(own).find((k) => own[k]?.toLowerCase() === h) ?? Object.keys(lights).find((k) => lights[k]?.toLowerCase() === h) ?? null;
      return colour(key, c);
    }
    if (spec.extends && schema.types[spec.extends]) { t = spec.extends; continue; }
    const st = stageIn(schema, spec.folder ?? null);
    return st && pal[st] ? colour(st, pal[st]) : null;
  }
  return null;
}

/** The daily notes folder: the first that exists of Obsidian's Daily notes setting (`core`), the schema's daily-note
 *  folder (`schema`), `also` (a folder a plugin saved before), the folder this kit's schema names and the names that
 *  folder had; when none exists yet, the setting's, else the schema's. */
export function dailyFolderIn(o: { core?: string | null; schema?: string | null; also?: string | null; exists: (path: string) => boolean }): string {
  const lead = [o.core, o.schema].map(clean).filter(Boolean);
  const also = clean(o.also);
  const home = folderIn(DEFAULT_SCHEMA as KitSchema, DAILY_TYPE) ?? '';
  const chain = [...lead, ...(also ? [also] : []), ...folderVariants(home)];
  for (const c of chain) if (c && o.exists(c)) return c;
  return lead[0] ?? (also || home);
}

/** A note in _System (the templates, the schema's own folder) or in the templates folder is a form, not an object. */
export function isTemplatePath(path: string, templatesFolder?: string | null): boolean {
  const p = clean(path), t = clean(templatesFolder);
  return p.startsWith('_System/') || (!!t && p.startsWith(`${t}/`));
}

/* ─── bound to a vault ───────────────────────────────────────────────────────────────────────────────────────────── */

/** Obsidian's App as the kit reads it. Every member is looked up with care: the kit never throws over a missing one. */
export interface KitFile { path?: string; stat?: { mtime?: number; size?: number } }
interface LooseApp {
  vault?: {
    getAbstractFileByPath?(path: string): KitFile | null;
    adapter?: { exists?(path: string): Promise<boolean>; read?(path: string): Promise<string> };
    on?(name: string, cb: (file: KitFile, old?: string) => unknown): unknown;
  };
  metadataCache?: { getFileCache?(file: KitFile): { frontmatter?: Record<string, unknown> } | null };
  internalPlugins?: { getPluginById?(id: string): { instance?: { options?: Record<string, unknown> } } | null };
}
const loose = (app: object) => app as LooseApp;

/** What a plugin hands the kit so its listeners go when the plugin unloads (Obsidian's Plugin, or any Component). */
export interface KitOwner { registerEvent(ref: never): void }

interface Entry { schema: KitSchema; from: string; stamp: string | null; loading: Promise<KitSchema> | null; listeners: Set<(s: KitSchema) => void> }
const cache = new WeakMap<object, Map<string, Entry>>();

function entryOf(app: object, path: string): Entry {
  let byPath = cache.get(app);
  if (!byPath) { byPath = new Map(); cache.set(app, byPath); }
  let e = byPath.get(path);
  if (!e) { e = { schema: defaultSchema(), from: 'built in', stamp: null, loading: null, listeners: new Set() }; byPath.set(path, e); }
  return e;
}

const fileAt = (app: object, path: string): KitFile | null => loose(app).vault?.getAbstractFileByPath?.(path) ?? null;
const stampOf = (app: object, path: string) => {
  const f = fileAt(app, path);
  return f ? `${f.stat?.mtime ?? 0}:${f.stat?.size ?? 0}` : 'none';
};

async function readSchema(app: object, path: string): Promise<{ schema: KitSchema; from: string }> {
  const adapter = loose(app).vault?.adapter;
  try {
    if (adapter?.exists && adapter.read && (await adapter.exists(path))) {
      const s = parseSchema(await adapter.read(path));
      if (s) return { schema: s, from: path };
      console.warn(`ICOR kit: ${path} is not a schema; the built-in one is used`);
    }
  } catch (e) {
    console.warn(`ICOR kit: ${path} could not be read; the built-in one is used`, e);
  }
  return { schema: defaultSchema(), from: 'built in' };
}

/** Reads the schema (again, with `force`) and tells the listeners. Resolves to the schema now in use. */
export function loadSchema(app: object, path: string = SCHEMA_PATH, force = false): Promise<KitSchema> {
  const e = entryOf(app, path);
  if (e.loading) return force ? e.loading.then(() => loadSchema(app, path, true)) : e.loading;
  const stamp = stampOf(app, path);
  if (!force && e.stamp === stamp) return Promise.resolve(e.schema);
  e.loading = readSchema(app, path).then(({ schema, from }) => {
    e.schema = schema; e.from = from; e.stamp = stamp; e.loading = null;
    for (const cb of e.listeners) { try { cb(schema); } catch (err) { console.error('ICOR kit: a schema listener failed', err); } }
    return schema;
  });
  return e.loading;
}

/** The vault's schema, at once: the one read last (the built-in one until the first read is done). When the file has
 *  changed since, it is read again and the listeners hear of it. Never null. */
export function schemaOf(app: object, path: string = SCHEMA_PATH): KitSchema {
  const e = entryOf(app, path);
  if (!e.loading && e.stamp !== stampOf(app, path)) void loadSchema(app, path);
  return e.schema;
}

/** Where the schema in use came from: its path in the vault, or "built in". */
export function schemaSource(app: object, path: string = SCHEMA_PATH): string {
  return entryOf(app, path).from;
}

/** Calls `cb` each time the schema is read again. Returns what stops it. */
export function onSchemaChange(app: object, cb: (s: KitSchema) => void, path: string = SCHEMA_PATH): () => void {
  const e = entryOf(app, path);
  e.listeners.add(cb);
  return () => { e.listeners.delete(cb); };
}

/** Reads the schema again the moment its file is written, made, moved or deleted, for as long as `owner` (a plugin)
 *  is loaded. */
export function watchSchema(app: object, owner: KitOwner, path: string = SCHEMA_PATH): void {
  const vault = loose(app).vault;
  if (!vault?.on) return;
  const hit = (f: KitFile, old?: string) => { if (f?.path === path || old === path) void loadSchema(app, path, true); };
  for (const name of ['modify', 'create', 'delete', 'rename']) owner.registerEvent(vault.on(name, hit) as never);
}

const coreOption = (app: object, plugin: string, key: string): string | null => {
  const v = loose(app).internalPlugins?.getPluginById?.(plugin)?.instance?.options?.[key];
  return typeof v === 'string' && v.trim() ? v.trim() : null;
};

/** Obsidian's Daily notes setting: its folder, or null when it names none. */
export function coreDailyFolder(app: object): string | null {
  return coreOption(app, 'daily-notes', 'folder');
}

/** Obsidian's Daily notes setting: its date format, or null when it names none (kit 1.5.0). */
export function coreDailyFormat(app: object): string | null {
  return coreOption(app, 'daily-notes', 'format');
}

/** The daily page's side for one plugin (kit 1.5.0, kit/daily.ts): `const side = dailySide(this)` in onload, then
 *  `side.section({ id, part, order, owner, render, summary })`. */
export function dailySide(plugin: Parameters<typeof dailySideWith>[0]): DailySide {
  return dailySideWith(plugin, { version: kitVersion, dailyFolder: (app) => dailyFolder(app), typeOf: (app, path) => typeOf(app, path), dailyFormat: coreDailyFormat });
}

/** Context (kit 1.7.0, kit/context.ts): takes part in hosting the right sidebar's Context tab. ICOR Objects registers
 *  it at once; any other plugin only when no copy holds it. Call in onload, after useObsidian({ …, ItemView, Scope }). */
export function contextHost(plugin: Parameters<typeof contextHostWith>[0]): void {
  const dateOf = dailyDateOfWith(plugin.app, { dailyFolder: (app) => dailyFolder(app), typeOf: (app, path) => typeOf(app, path), dailyFormat: coreDailyFormat });
  contextHostWith(plugin, { version: kitVersion, dateOf, todayKey: (now?: Date) => { const d = now ?? new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; } });
}

/** One part of Context for this plugin (kit 1.7.0): `contextPart(this, { id, label, views, order, render })`, kept until
 *  the plugin unloads. → { refresh(), show({ open }), dispose() } */
export function contextPart(plugin: Parameters<typeof contextPartWith>[0], spec: Omit<ContextPartSpec, 'owner'> & { owner?: string }): ContextPartHandle {
  return contextPartWith(plugin, kitVersion, spec);
}

/** Tabs of a plugin's own views that Obsidian keeps asleep (deferred) until they are opened. Once a plugin has been
 *  reloaded or updated, Obsidian keeps such a tab with its view type for a title and a ghost for an icon
 *  ("icor-focus-view"), and saves it so, until someone opens it. This gives each its name and icon back (kit 1.6.0).
 *  Call it once the layout is ready: `onLayoutReady(() => nameSleepingTabs(app, { 'icor-focus-view': { title: 'Focus',
 *  icon: 'target' } }))`; a function of the tab's saved state names a tab that shows one thing. It uses the sleeping view's `title` and `icon` (not public API) and does nothing without them. */
export type SleepingName = { title: string; icon: string };
export function nameSleepingTabs(app: object, names: Record<string, SleepingName | ((state: Record<string, unknown>) => SleepingName | null)>, later = true): number {
  const ws = (app as { workspace?: { getLeavesOfType?(t: string): unknown[]; requestSaveLayout?(): void } }).workspace;
  if (!ws || typeof ws.getLeavesOfType !== 'function') return 0;
  let n = 0;
  for (const [type, name] of Object.entries(names)) {
    for (const leaf of ws.getLeavesOfType(type) as Array<{ isDeferred?: boolean; view?: { title?: unknown; icon?: unknown; state?: unknown }; updateHeader?(): void }>) {
      const v = leaf?.view;
      if (!leaf?.isDeferred || !v || typeof v.title !== 'string' || typeof v.icon !== 'string') continue;
      if (v.title !== type && v.icon !== 'lucide-ghost' && v.icon !== 'ghost') continue;
      let to: SleepingName | null = null;
      try { to = typeof name === 'function' ? name((v.state && typeof v.state === 'object' ? v.state : {}) as Record<string, unknown>) : name; } catch { to = null; }
      if (!to || !to.title) continue;
      v.title = to.title;
      v.icon = to.icon;
      leaf.updateHeader?.();
      n++;
    }
  }
  if (n) ws.requestSaveLayout?.();
  // Obsidian puts a reloaded plugin's tabs back to sleep a moment after the plugin has loaded: look again then
  const w = later ? mainWin() : null;
  if (w) for (const ms of [800, 3000]) w.setTimeout(() => nameSleepingTabs(app, names, false), ms);
  return n;
}

/** A note's type, from its `type` property; null for a note without one, and for templates (they say `type: project`
 *  too, but they are forms). Takes a file or a path. */
export function typeOf(app: object, file: KitFile | string | null | undefined): string | null {
  const path = typeof file === 'string' ? file : file?.path;
  if (!path || isTemplatePath(path, coreOption(app, 'templates', 'folder'))) return null;
  const f = typeof file === 'string' ? fileAt(app, file) : file;
  const t = f ? loose(app).metadataCache?.getFileCache?.(f)?.frontmatter?.type : null;
  return typeof t === 'string' && t.trim() ? t.trim() : null;
}

/** The folder a type lives in, from the schema, under the name the vault has it (a vault not moved to the folder order
 *  of 2 Dec 2026 keeps its older name). Null for a type with no folder. */
export function folderOf(app: object, type: string, path: string = SCHEMA_PATH): string | null {
  const f = folderIn(schemaOf(app, path), type);
  if (!f) return null;
  return folderVariants(f).find((v) => !!fileAt(app, v)) ?? f;
}

/** The ICOR stage of a folder or note. */
export function stageOfFolder(app: object, folderOrNote: string, path: string = SCHEMA_PATH): string | null {
  return stageIn(schemaOf(app, path), folderOrNote);
}

/** A type's colour, from the vault's schema. */
export function typeColor(app: object, type: string, path: string = SCHEMA_PATH): TypeColor | null {
  return typeColorIn(schemaOf(app, path), type);
}

/** Where the daily notes are: Obsidian's Daily notes setting, then the schema, then the older names. */
export function dailyFolder(app: object, path: string = SCHEMA_PATH): string {
  return dailyFolderIn({
    core: coreDailyFolder(app),
    schema: folderIn(schemaOf(app, path), DAILY_TYPE),
    exists: (p) => !!fileAt(app, p),
  });
}

/** The kit for one vault. Given the plugin that uses it, the schema is read again the moment it changes, and that stops
 *  when the plugin unloads. */
export interface Kit {
  version: string;
  schema(): KitSchema;
  load(force?: boolean): Promise<KitSchema>;
  source(): string;
  onChange(cb: (s: KitSchema) => void): () => void;
  typeOf(file: KitFile | string | null | undefined): string | null;
  folderOf(type: string): string | null;
  stageOfFolder(folderOrNote: string): string | null;
  typeColor(type: string): TypeColor | null;
  dailyFolder(): string;
}
export function kitFor(app: object, owner?: KitOwner | null, path: string = SCHEMA_PATH): Kit {
  if (owner) watchSchema(app, owner, path);
  return {
    version: kitVersion,
    schema: () => schemaOf(app, path),
    load: (force = false) => loadSchema(app, path, force),
    source: () => schemaSource(app, path),
    onChange: (cb) => onSchemaChange(app, cb, path),
    typeOf: (file) => typeOf(app, file),
    folderOf: (type) => folderOf(app, type, path),
    stageOfFolder: (p) => stageOfFolder(app, p, path),
    typeColor: (type) => typeColor(app, type, path),
    dailyFolder: () => dailyFolder(app, path),
  };
}

/* ─── the type badge (kit 1.2.0) ─────────────────────────────────────────────────────────────────────────────────── */
/* The numbers are the attention-map spec's "The type badge: final measurements" (08 Workbench/2026-12-03 Attention map
 * redesign/spec.md, 3 Dec 2026), matched exactly. */

/** The sizes a type badge comes in, px: its corner radius and its icon at each. 20 in lists, 24 in heads, rows and the
 *  hover card, 28 (the default) in cells, 40 in a detail and an empty state. */
export const BADGE_SIZES: Readonly<Record<BadgeSize, { radius: number; icon: number }>> = {
  20: { radius: 5, icon: 12 },
  24: { radius: 6, icon: 14 },
  28: { radius: 7, icon: 16 },
  40: { radius: 10, icon: 22 },
};
export type BadgeSize = 20 | 24 | 28 | 40;
/** The badge's fill and edge, as a share (%) of the type's colour, by state: plain; lit (the most attended: a stronger
 *  edge and an inner glow of 24 % inside the box, fill unchanged); quiet (the least attended: a lighter fill and edge,
 *  the icon at 88 %, never the whole badge dimmed). The icon at the full colour stays at 3:1 or more on its fill (AA
 *  for a graphic) in ink and paper, in every state. kit/settings.css uses the same numbers. */
export const BADGE_STATES: Readonly<Record<BadgeState, { fill: number; edge: number; icon: number; glow: number }>> = {
  plain: { fill: 16, edge: 40, icon: 100, glow: 0 },
  lit: { fill: 16, edge: 64, icon: 100, glow: 24 },
  quiet: { fill: 10, edge: 26, icon: 88, glow: 0 },
};
export type BadgeState = 'plain' | 'lit' | 'quiet';
export const BADGE_FILL = BADGE_STATES.plain.fill;
export const BADGE_EDGE = BADGE_STATES.plain.edge;
/** INKLINE's paper shades of the ICOR palette (--ik-place-<key> on paper): the badge's colour on paper when the vault
 *  has no INKLINE theme to give them. */
export const PAPER_PALETTE: Readonly<Record<string, string>> = {
  input: '#2C47C9', control: '#13794A', output: '#A0259F', refine: '#9A5A06', teams: '#5B3AC0',
};
/** The icon of a type the schema does not know, or of a type without one. */
export const BADGE_FALLBACK_ICON = 'file-text';

/** A badge as data: what typeBadge draws. `ink` and `paper` are the CSS colours of the icon (and, mixed, of its fill
 *  and edge) in each theme; both empty for no type, or one the schema does not know (the badge is then neutral: the
 *  text-2 grey, the same fill and edge). */
export interface BadgeLook {
  type: string;
  known: boolean;
  label: string;
  icon: string;
  size: BadgeSize;
  radius: number;
  iconSize: number;
  key: string | null;
  hex: string | null;
  ink: string;
  paper: string;
}

/** A type's icon: its own, else the type it is a kind of; null when neither has one. */
export function iconIn(schema: KitSchema, type: string): string | null {
  for (let t: string | undefined = type, depth = 0; t && depth < 10; depth++) {
    const spec: KitType | undefined = schema.types?.[t];
    if (!spec) return null;
    if (typeof spec.icon === 'string' && spec.icon.trim()) return spec.icon.trim();
    t = spec.extends;
  }
  return null;
}

const SIZES: BadgeSize[] = [20, 24, 28, 40];
const toSize = (n: unknown): BadgeSize => {
  const v = Number(n);
  if (!Number.isFinite(v)) return 28;
  return SIZES.reduce((best, s) => (Math.abs(s - v) < Math.abs(best - v) ? s : best), 28 as BadgeSize);
};

/** A type's badge as data, from the schema: its icon (`types[x].icon`, else its parent's), its colour (`types[x].color`
 *  through the palette, else its parent's, else its folder's stage), its label, and the size's radius and icon.
 *  Pure. Any other size is taken to the nearest of 20, 24, 28 and 40. */
export function typeBadgeLook(schema: KitSchema, type: string, size: number = 28): BadgeLook {
  const s = toSize(size), dims = BADGE_SIZES[s];
  const spec = type ? schema.types?.[type] : undefined;
  const c = spec ? typeColorIn(schema, type) : null;
  const label = typeof spec?.label === 'string' && spec.label.trim() ? spec.label.trim() : type;
  const ink = c ? (c.key ? `var(--ik-place-${c.key}, ${c.hex})` : c.hex) : '';
  const paperHex = c?.key ? PAPER_PALETTE[c.key] : undefined;
  const paper = c ? (c.key ? `var(--ik-place-${c.key}, ${paperHex ?? `color-mix(in srgb, ${c.hex} 62%, #090A0C)`})` : `color-mix(in srgb, ${c.hex} 62%, #090A0C)`) : '';
  return {
    type, known: !!spec, label, icon: (spec ? iconIn(schema, type) : null) ?? BADGE_FALLBACK_ICON,
    size: s, radius: dims.radius, iconSize: dims.icon, key: c?.key ?? null, hex: c?.hex ?? null, ink, paper,
  };
}

export interface TypeBadgeOptions {
  /** the type, as a note's `type` property says it; '' (or one the schema does not know) for a neutral badge */
  type: string;
  /** 20, 24, 28 (the default) or 40 px */
  size?: number;
  /** the vault (Obsidian's App): its _System/schema.json decides the icon and colour */
  app?: object;
  /** or the schema itself (wins over `app`) */
  schema?: KitSchema;
  /** lit (the most attended) or quiet (the least); plain by default */
  state?: BadgeState;
  /** another icon than the type's (a neutral badge: "n more", "Not connected") */
  icon?: string;
  /** a dashed edge ("n more") */
  dashed?: boolean;
  /** false: decoration beside words that already say the type (no tooltip, hidden from a screen reader). By default the
   *  type's label is the badge's tooltip and its accessible name. The badge is never focusable. */
  label?: boolean;
  /** extra classes */
  cls?: string;
}

/** Draws a type's badge at the end of `el`: a rounded square in the type's colour (a light fill and a thin edge), the
 *  type's Lucide icon in it at the full colour. The same badge in every plugin (ICOR Focus, Planner, Objects): the
 *  look is .ik-badge in kit/settings.css, which every plugin bundles. Draws through the element's own document (a
 *  popout window). Needs useObsidian (for setIcon) to draw the icon. Returns the badge. */
export function typeBadge(el: HTMLElement, o: TypeBadgeOptions): HTMLElement {
  const schema = o.schema ?? (o.app ? schemaOf(o.app) : defaultSchema());
  const look = typeBadgeLook(schema, o.type, o.size ?? 28);
  const b = docOf(el).createElement('span');
  const cls = ['ik-badge', `ik-badge--${look.size}`];
  if (!look.ink) cls.push('is-neutral');
  if (o.state === 'lit' || o.state === 'quiet') cls.push(`is-${o.state}`);
  if (o.dashed) cls.push('is-dashed');
  if (o.cls) cls.push(o.cls);
  b.className = cls.join(' ');
  if (look.type) b.setAttribute('data-type', look.type);
  if (look.ink) b.style.setProperty('--ik-badge-ink', look.ink);
  if (look.paper) b.style.setProperty('--ik-badge-paper', look.paper);
  if (o.label === false || !look.label) b.setAttribute('aria-hidden', 'true');
  else { b.setAttribute('role', 'img'); b.setAttribute('aria-label', look.label); b.setAttribute('title', look.label); }
  drawIcon(b, o.icon ?? look.icon);
  el.appendChild(b);
  return b;
}

/* ─── an object's avatar (kit 1.11.0, kit/avatar.ts) ──────────────────────────────────────────────────────────────── */

export interface ObjectAvatarOptions {
  /** the vault (Obsidian's App) */
  app: object;
  /** the note (Obsidian's TFile) whose avatar it is */
  file: KitFile | null | undefined;
  /** its type, when the caller knows it (else read from the note) */
  type?: string | null;
  /** px: 16, 20, 24, 28 (the default) or 40; the badge takes the nearest of its sizes */
  size?: number;
  /** the schema, when the caller has it (else the vault's) */
  schema?: KitSchema;
  /** for the type badge it falls back on */
  state?: BadgeState;
  /** false: decoration beside words that already name it (hidden from a screen reader); by default the note's name, or
   *  the type's label for a badge */
  label?: boolean | string;
  cls?: string;
}

/** Draws a note's avatar at the end of `el` and returns it: its picture (round for a person, a rounded square for a
 *  company), else the type badge. A picture that fails to load is replaced by the badge. Draws through the element's own
 *  document (a pop-out window). */
export function objectAvatar(el: HTMLElement, o: ObjectAvatarOptions): HTMLElement {
  const schema = o.schema ?? schemaOf(o.app);
  const type = o.type ?? typeOf(o.app, o.file ?? null) ?? '';
  const size = o.size ?? 28;
  const badge = (): HTMLElement => typeBadge(el, { type, size, schema, state: o.state, label: o.label === false ? false : undefined, cls: o.cls });
  const shape = avatarShapeIn(schema, type);
  const src = shape ? avatarSrc(o.app, o.file) : null;
  if (!shape || !src) return badge();
  const doc = docOf(el);
  const box = doc.createElement('span');
  box.className = ['ik-avatar', `is-${shape}`, o.cls ?? ''].filter(Boolean).join(' ');
  box.style.setProperty('--ik-avatar-size', `${size}px`);
  if (shape === 'square') box.style.setProperty('--ik-avatar-radius', `${avatarRadius(size)}px`);
  box.setAttribute('data-type', type);
  const name = typeof o.label === 'string' ? o.label : '';
  if (o.label === false || !name) box.setAttribute('aria-hidden', 'true');
  else { box.setAttribute('role', 'img'); box.setAttribute('aria-label', name); }
  const img = doc.createElement('img');
  img.alt = '';
  img.draggable = false;
  img.decoding = 'async';
  img.src = src;
  img.addEventListener('error', () => {
    // the picture is gone or unreadable: the type badge in its place
    const holder = doc.createElement('span');
    box.replaceWith(holder);
    const b = typeBadge(holder, { type, size, schema, state: o.state, label: o.label === false ? false : undefined, cls: o.cls });
    holder.replaceWith(b);
  }, { once: true });
  box.appendChild(img);
  el.appendChild(box);
  return box;
}
