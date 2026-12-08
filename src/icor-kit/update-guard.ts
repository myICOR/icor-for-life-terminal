/* ICOR kit 1.14.0, copied from icor-for-life-objects/kit by kit/sync.mjs. Do not edit this copy: change kit/ in ICOR Objects, then sync. */
/* ICOR kit: the update guard (kit 1.12.0, 1.12.1, 1.12.2, feedback, 7 Dec 2026: before ICOR for Life 3.0 goes public, every plugin gets an
 * update guard, so the first public release already protects members from later breaking changes).
 *
 * Obsidian may install a plugin's update on its own, and the directory forbids a plugin that updates itself, so the guard
 * can only act after the new version has loaded, before it changes anything. Each plugin declares its breaking changes:
 *
 *   const CHANGES: BreakingChange[] = [];   // empty until a release breaks something
 *   { version: '1.30.0', title: 'how tasks are stored',            // heading: "ICOR Planner 1.30.0 changes how tasks are stored"
 *     changes: ['Each task keeps its date in a property.', …],      // the plain-words list
 *     touches: (app) => ['07 Planner/…', …],                        // the files (or folders) the migration may change, nothing else
 *     migrate: async (app) => { … },                                 // null: nothing to migrate, only to tell
 *     compatible: true }                                             // false: the plugin cannot work the old way meanwhile
 *
 *   const guard = updateGuard(this, { changes: CHANGES, views: ['icor-planner-board'] });
 *   await guard.check();                  // first thing in onload, before the plugin reads or writes its data
 *   if (guard.waiting) …                  // compatibility mode: keep the old behaviour, never write the new format
 *
 * What it does:
 *   - The version that last ran is kept in the plugin's data (data.json, key `icorUpdateGuard`), beside the plugin's own
 *     settings; the guard wraps the plugin's saveData so a plugin that saves its settings object never drops it, and the
 *     guard writes its record beside what the plugin last saved (never settings older than that).
 *   - The plugin never sees the record (kit 1.12.1): the guard wraps the plugin's loadData too, so it gives the plugin's
 *     own data without the record, and null when the record is all there is. A fresh install the guard has recorded
 *     still reads as a fresh install, and the plugin's own "first run" check (no data) keeps its first-run defaults.
 *     A record kit 1.12.0 wrote is read as it is (same key, same place): nothing to migrate.
 *   - The record survives every save (kit 1.12.2): whatever the plugin hands saveData, the record is written back with
 *     it, through the one writer. Nothing (`saveData(null)` after a first run's loadData gave null, or undefined) leaves
 *     the record alone in data.json, so the plugin still reads a first run and the guard still knows which version ran.
 *     Data that is no plain object (an array, a text, a number) is kept whole under `icorUpdateGuardData` beside the
 *     record, and the plugin's loadData gives it back as it was saved.
 *   - A fresh install (no data, and none of the files a declared change touches): nothing is asked, the version is
 *     recorded. An update with no breaking change in between, the same version, a downgrade: nothing is asked. Data that
 *     cannot be read counts as coming from before every change (nothing is skipped).
 *   - A breaking change between the last version that ran (exclusive) and this one (inclusive): nothing is migrated. Once
 *     the layout is ready (and no other dialog is open; one notice at a time across every ICOR plugin), one calm notice
 *     says what changes, makes a backup of exactly the files the migrations name (a zip in
 *     .icor-for-life/backups/<plugin>/<version>-<date>.zip, inside the vault, through the vault's adapter, checked after
 *     writing, never over an existing file) and waits:
 *       Continue  backs up again if the files changed since, runs the migrations in version order (one run at a time per
 *                 plugin in this Obsidian window, its pop-outs and reloads; two devices over Sync are not locked), records each one that ran (it never runs twice), then the version;
 *       Not now   (also Esc) keeps compatibility mode: the plugin runs, nothing migrates, a quiet line in its settings
 *                 and a small "Update waiting: review" in its views' headers; it asks again at the next start.
 *     While a migration runs the notice cannot be closed. A run that stopped (a crash, a reload) is told at the next start,
 *     with its backup. The command "Review pending update" opens it again. A "What's new" link goes to the release notes
 *     (https://github.com/myICOR/<id>/releases/tag/<version>), shown only for a breaking update.
 *   - Without a backup there is no Continue; a path that would leave the vault makes the backup fail. Nothing here
 *     reaches the network. Only the notice's Continue runs a migration: there is no other way in.
 *
 * Pure, for the tests: compareVersions, pendingChanges, guardDecision, ownData, backupPathFor, crc32, zipStore, releaseNotesUrl,
 * guardHeading, safeVaultPath. The rest takes the plugin (and through it the app); the kit imports nothing. */
import { docOf, kitObsidian, kitQuiet, registerHeaderHook, banner } from './settings';
import { kitHome, mainWin } from './context';

// ------------------------------------------------------------------------------------------------------------------
// Types

export interface GuardApp {
  vault: {
    adapter: {
      exists(path: string): Promise<boolean>;
      mkdir(path: string): Promise<void>;
      readBinary(path: string): Promise<ArrayBuffer>;
      writeBinary(path: string, data: ArrayBuffer): Promise<void>;
      stat?(path: string): Promise<{ type?: string; size: number; mtime: number } | null>;
      list?(path: string): Promise<{ files: string[]; folders: string[] }>;
      remove?(path: string): Promise<void>;
    };
    /** the vault's config folder (.obsidian), where the plugin's data.json is */
    configDir?: string;
    /** Obsidian's Vault API, for notes it indexes (undo writes through it, so open notes and the cache follow) */
    getAbstractFileByPath?(path: string): unknown;
    modifyBinary?(file: never, data: ArrayBuffer): Promise<void>;
    createBinary?(path: string, data: ArrayBuffer): Promise<unknown>;
  };
  workspace?: {
    onLayoutReady?(cb: () => void): void;
    getLeavesOfType?(type: string): Array<{ view?: { containerEl?: HTMLElement } }>;
    on?(name: string, cb: () => void): unknown;
    offref?(ref: unknown): void;
  };
}
/** One breaking change, as a plugin declares it. */
export interface BreakingChange {
  /** the release that brings it ("1.30.0") */
  version: string;
  /** what it changes, after "changes": "how tasks are stored" */
  title: string;
  /** the plain-words list: what changes for the person */
  changes: string[];
  /** the vault paths (files or folders) the migration may change; only these are backed up, and the migration touches
   *  nothing else */
  touches?: ((app: GuardApp) => string[] | Promise<string[]>) | null;
  /** the migration; null when there is nothing to migrate, only to tell. It must be safe to run twice (an undo that
   *  skipped an edited note, a retry after a stop) */
  migrate: ((app: GuardApp) => Promise<void>) | null;
  /** when the plugin has no data at all: true when notes in the old format are there (a vault from before the guard
   *  whose plugin never saved a setting). Without it, no data means a fresh install, never asked */
  present?: ((app: GuardApp) => boolean | Promise<boolean>) | null;
  /** true: the plugin keeps working the old way until Continue; false: some of its features wait */
  compatible: boolean;
}
export interface GuardBackup { paths: string[]; print: string; /** the backup made before the first try: what undo puts back */ first?: string }
/** One migration that ran, for its undo: the backup made right before it, and a fingerprint (CRC-32, null: no file) of
 *  each file it touched as the migration left it, to tell which the person edited since. */
export interface GuardAppliedChange { version: string; title: string; backup: string | null; after: Record<string, number | null>; at: string }
/** The migrations the last Continue ran (newest last), from the version that ran before. */
export interface GuardApplied { from: string; to: string; changes: GuardAppliedChange[] }
export interface GuardState {
  /** the version that last ran to the end of its check */
  lastRunVersion: string;
  /** each migration that ran: its version → when (ISO) */
  done: Record<string, string>;
  /** a migration under way (written before it starts, cleared after): a start that finds it knows a run stopped */
  running?: { version: string; since: string } | null;
  /** the backups made for each waiting version (the first is the notes as they were before any try) */
  backups?: Record<string, GuardBackup>;
  /** what the last Continue ran: offered as "Undo this update's changes to my notes" until the next Continue */
  applied?: GuardApplied | null;
  /** an undo under way: where the notes as they were before it are (a start that finds it says the undo stopped) */
  undoing?: { saved: string | null; since: string } | null;
}
export type GuardKind = 'fresh' | 'same' | 'normal' | 'downgrade' | 'breaking';
export interface GuardPlugin {
  app: GuardApp;
  manifest: { id: string; name: string; version: string };
  loadData(): Promise<unknown>;
  saveData(data: unknown): Promise<void>;
  addCommand(cmd: { id: string; name: string; checkCallback?: (checking: boolean) => boolean | void }): unknown;
  register(cb: () => unknown): void;
}
export interface GuardOptions {
  /** the plugin's name in the notice ("ICOR Planner"); the manifest's name when left out */
  name?: string;
  changes: BreakingChange[];
  /** the plugin's own view types: a small "Update waiting: review" sits in their headers while an update waits */
  views?: string[];
  /** the release notes of a version; https://github.com/myICOR/<id>/releases/tag/<version> when left out */
  releaseNotes?: (version: string) => string;
  /** after Continue has migrated everything (the plugin may leave compatibility mode) */
  onMigrated?: () => void;
  /** after an undo put the notes back (the plugin goes back to compatibility mode; without it the person is asked to
   *  restart Obsidian) */
  onUndone?: () => void;
  /** the clock (tests) */
  now?: () => Date;
}
export interface UpdateGuard {
  /** reads the last version that ran and decides; call it first in onload. Never migrates. */
  check(): Promise<GuardKind>;
  /** what check() decided */
  readonly kind: GuardKind | null;
  /** the breaking changes waiting for the person's OK, oldest first */
  readonly pending: BreakingChange[];
  /** an update waits: keep the old behaviour */
  readonly waiting: boolean;
  /** a waiting change cannot run the old way: the features it names wait too */
  readonly blocking: boolean;
  readonly state: GuardState | null;
  /** a run that stopped partway before this start (its version), or null */
  readonly interrupted: string | null;
  /** opens the notice (the command, the badge and the settings line do this) */
  open(o?: { user?: boolean }): Promise<void>;
  /** Not now: compatibility mode until the next start */
  notNow(): void;
  /** the person chose Not now in this session */
  readonly deferred: boolean;
  /** what the last Continue ran, while it can be undone (null: nothing to undo) */
  readonly undoable: GuardApplied | null;
  /** opens "Undo this update's changes to my notes" (the settings line and the command do this) */
  openUndo(): Promise<void>;
}

export const GUARD_KEY = 'icorUpdateGuard';
/** Where a plugin's data that is no plain object (an array, a text, a number) is kept beside the record (kit 1.12.2). */
export const GUARD_OWN_KEY = 'icorUpdateGuardData';
const isPlain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
export const BACKUP_ROOT = '.icor-for-life/backups';

// ------------------------------------------------------------------------------------------------------------------
// Pure

/** Compares two versions the SemVer way ("1.12.0", "1.8.0-beta.10"): numbers part by part, then a pre-release before
 *  its release, pre-release parts numbers as numbers, numbers before words, fewer parts first; "+build" is ignored. */
export function compareVersions(a: string, b: string): number {
  const split = (v: string) => {
    const s = String(v ?? '').trim().replace(/^v/i, '').replace(/\+.*$/, '');
    const dash = s.indexOf('-');
    const main = dash < 0 ? s : s.slice(0, dash), pre = dash < 0 ? '' : s.slice(dash + 1);
    return { nums: main.split('.').map((n) => parseInt(n, 10) || 0), pre: pre ? pre.split('.') : [] };
  };
  const x = split(a), y = split(b);
  for (let i = 0; i < Math.max(x.nums.length, y.nums.length, 3); i++) {
    const d = (x.nums[i] ?? 0) - (y.nums[i] ?? 0);
    if (d) return d < 0 ? -1 : 1;
  }
  if (!x.pre.length && !y.pre.length) return 0;
  if (!x.pre.length) return 1;
  if (!y.pre.length) return -1;
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    const p = x.pre[i], q = y.pre[i];
    if (p === undefined) return -1;
    if (q === undefined) return 1;
    const pn = /^\d+$/.test(p), qn = /^\d+$/.test(q);
    if (pn && qn) { const d = Number(p) - Number(q); if (d) return d < 0 ? -1 : 1; continue; }
    if (pn !== qn) return pn ? -1 : 1;
    if (p !== q) return p < q ? -1 : 1;
  }
  return 0;
}

/** A version as one key ("1.2" and "1.2.0" are one version). */
export const versionKey = (v: string) => {
  const s = String(v ?? '').trim().replace(/^v/i, '').replace(/\+.*$/, '');
  const dash = s.indexOf('-');
  const nums = (dash < 0 ? s : s.slice(0, dash)).split('.').map((n) => parseInt(n, 10) || 0);
  while (nums.length < 3) nums.push(0);
  return `${nums.join('.')}${dash < 0 ? '' : s.slice(dash)}`;
};
const doneHas = (done: Record<string, string>, v: string) => Object.keys(done).some((k) => versionKey(k) === versionKey(v));

/** The breaking changes after `last` (exclusive) up to `current` (inclusive) that have not run, oldest first. */
export function pendingChanges(changes: readonly BreakingChange[], last: string, current: string, done: Record<string, string> = {}): BreakingChange[] {
  return changes
    .filter((c) => c && typeof c.version === 'string' && compareVersions(c.version, last) > 0 && compareVersions(c.version, current) <= 0 && !doneHas(done, c.version))
    .sort((a, b) => compareVersions(a.version, b.version));
}

/** The plugin's data as the plugin itself gets it from loadData (kit 1.12.1): without the guard's record, and null when
 *  the record is all there is, so a fresh install the guard has recorded still reads as one. Anything that is not a
 *  plain object (null, an array, a string) is passed through as it is; such data saved beside the record (kit 1.12.2,
 *  under GUARD_OWN_KEY) comes back as it was saved. */
export function ownData(data: unknown): unknown {
  if (!isPlain(data) || !Object.prototype.hasOwnProperty.call(data, GUARD_KEY)) return data;
  const { [GUARD_KEY]: _g, ...own } = data;
  void _g;
  const keys = Object.keys(own);
  if (keys.length === 1 && keys[0] === GUARD_OWN_KEY) return own[GUARD_OWN_KEY];
  return keys.length ? own : null;
}

/** What goes into data.json (kit 1.12.2): the plugin's own data with the guard's record beside it, whatever the plugin
 *  saved. A plain object: its keys and the record. Nothing (null, undefined): the record alone. Anything else (an
 *  array, a text, a number): kept whole under GUARD_OWN_KEY beside the record. Without a record: the data as it is. Pure. */
export function withRecord(own: unknown, state: unknown): unknown {
  // (a plain object that has a key named like the guard's own wrapper is kept whole under it too, so it reads back as it was)
  if (isPlain(own) && !(state && Object.prototype.hasOwnProperty.call(own, GUARD_OWN_KEY))) {
    const { [GUARD_KEY]: _g, ...rest } = own;
    void _g;
    return state ? { ...rest, [GUARD_KEY]: state } : rest;
  }
  if (!state) return own;
  if (own === null || own === undefined) return { [GUARD_KEY]: state };
  return { [GUARD_KEY]: state, [GUARD_OWN_KEY]: own };
}

/** The stored state, read leniently (null when there is none or it is not ours). */
export function readState(data: unknown): GuardState | null {
  const s = data && typeof data === 'object' ? (data as Record<string, unknown>)[GUARD_KEY] : null;
  if (!s || typeof s !== 'object') return null;
  const o = s as Record<string, unknown>;
  const last = o.lastRunVersion;
  if (typeof last !== 'string' || !last) return null;
  const done: Record<string, string> = {};
  if (o.done && typeof o.done === 'object') for (const [k, v] of Object.entries(o.done as Record<string, unknown>)) if (typeof v === 'string') done[k] = v;
  const r = o.running as { version?: unknown; since?: unknown } | null | undefined;
  const running = r && typeof r === 'object' && typeof r.version === 'string' ? { version: r.version, since: typeof r.since === 'string' ? r.since : '' } : null;
  const backups: Record<string, GuardBackup> = {};
  if (o.backups && typeof o.backups === 'object') {
    for (const [k, v] of Object.entries(o.backups as Record<string, unknown>)) {
      const b = v as { paths?: unknown; print?: unknown } | null;
      const first = (b as { first?: unknown } | null)?.first;
      if (b && Array.isArray(b.paths) && b.paths.every((p) => typeof p === 'string')) backups[k] = { paths: b.paths.map(String), print: typeof b.print === 'string' ? b.print : '', ...(typeof first === 'string' ? { first } : {}) };
    }
  }
  let applied: GuardApplied | null = null;
  const a = o.applied as { from?: unknown; to?: unknown; changes?: unknown } | null | undefined;
  if (a && typeof a === 'object' && typeof a.from === 'string' && typeof a.to === 'string' && Array.isArray(a.changes)) {
    const changes: GuardAppliedChange[] = [];
    for (const c of a.changes as Array<Record<string, unknown>>) {
      if (!c || typeof c.version !== 'string') continue;
      const after: Record<string, number | null> = {};
      if (c.after && typeof c.after === 'object') for (const [k, v] of Object.entries(c.after as Record<string, unknown>)) after[k] = typeof v === 'number' ? v : null;
      changes.push({ version: c.version, title: typeof c.title === 'string' ? c.title : '', backup: typeof c.backup === 'string' ? c.backup : null, after, at: typeof c.at === 'string' ? c.at : '' });
    }
    if (changes.length) applied = { from: a.from, to: a.to, changes };
  }
  const u = o.undoing as { saved?: unknown; since?: unknown } | null | undefined;
  const undoing = u && typeof u === 'object' ? { saved: typeof u.saved === 'string' ? u.saved : null, since: typeof u.since === 'string' ? u.since : '' } : null;
  return { lastRunVersion: last, done, running, backups, applied, undoing };
}

/** What the guard does at a start: data is the plugin's data as loaded (null when there is none; `unreadable` when it
 *  could not be read). A vault that ran this plugin before the guard existed (data, but no record) and data that cannot
 *  be read count as coming from before every declared change, so nothing it needs is skipped. */
export function guardDecision(data: unknown, current: string, changes: readonly BreakingChange[], unreadable = false): { kind: GuardKind; last: string; pending: BreakingChange[]; state: GuardState } {
  const stored = unreadable ? null : readState(data);
  const hadData = unreadable || (!!data && typeof data === 'object' && Object.keys(data).some((k) => k !== GUARD_KEY));
  if (!stored && !hadData) return { kind: 'fresh', last: current, pending: [], state: { lastRunVersion: current, done: {}, running: null, backups: {}, applied: null, undoing: null } };
  const last = stored?.lastRunVersion ?? '0.0.0';
  const done = stored?.done ?? {};
  const keep = { running: stored?.running ?? null, backups: stored?.backups ?? {}, applied: stored?.applied ?? null, undoing: stored?.undoing ?? null };
  const pending = pendingChanges(changes, last, current, done);
  if (pending.length) return { kind: 'breaking', last, pending, state: { lastRunVersion: last, done, ...keep } };
  const cmp = compareVersions(current, last);
  return { kind: cmp === 0 && stored ? 'same' : cmp < 0 ? 'downgrade' : 'normal', last, pending: [], state: { lastRunVersion: current, done, running: null, backups: {}, undoing: stored?.undoing ?? null,
    // undo is offered for the update that made the changes, not after a later one
    applied: stored?.applied && compareVersions(stored.applied.to, current) === 0 ? stored.applied : null } };
}

/** A backup path read from data.json, only when it is one of this plugin's own zips. */
export function ownBackupPath(pluginId: string, path: unknown): string | null {
  const p = safeVaultPath(path, true);
  const dir = `${BACKUP_ROOT}/${String(pluginId).replace(/[^a-z0-9._-]/gi, '-')}/`;
  return p && p.startsWith(dir) && /\.zip$/i.test(p) && !p.slice(dir.length).includes('/') ? p : null;
}

const two = (n: number) => String(n).padStart(2, '0');
export const localDay = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;

/** Where a version's backup goes: .icor-for-life/backups/<plugin>/<version>-<YYYY-MM-DD>[-n].zip */
export function backupPathFor(pluginId: string, version: string, day: Date, n = 1): string {
  const id = String(pluginId).replace(/[^a-z0-9._-]/gi, '-');
  const v = String(version).replace(/[^a-z0-9._-]/gi, '-');
  return `${BACKUP_ROOT}/${id}/${v}-${localDay(day)}${n > 1 ? `-${n}` : ''}.zip`;
}

/** A vault path as the adapter takes it, or null for one that would leave the vault (absolute, "..", a drive) or that
 *  lies in the backups. */
export function safeVaultPath(path: unknown, inBackups = false): string | null {
  if (typeof path !== 'string') return null;
  const p = path.replace(/\\/g, '/').replace(/\/{2,}/g, '/').replace(/^\.\//, '').replace(/\/$/, '');
  if (!p || p.startsWith('/') || /^[a-z]:/i.test(p) || p.split('/').some((s) => s === '..' || s === '.' || s === '')) return null;
  const low = p.toLowerCase();
  if (!inBackups && (low === BACKUP_ROOT || low.startsWith(`${BACKUP_ROOT}/`))) return null;
  return p;
}

let CRC: Uint32Array | null = null;
/** CRC-32 (the zip's checksum). */
export function crc32(bytes: Uint8Array): number {
  if (!CRC) {
    CRC = new Uint32Array(256);
    for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[i] = c >>> 0; }
  }
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC[(c ^ (bytes[i] as number)) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const utf8 = (s: string) => new TextEncoder().encode(s);
/** A zip of the files as they are (stored, not compressed: every system opens it), names in UTF-8. Throws past what a
 *  plain zip holds (65,535 files, 4 GiB). */
export function zipStore(files: Array<{ name: string; data: Uint8Array; date?: Date }>): Uint8Array {
  if (files.length > 0xffff) throw new Error(`a backup of ${files.length} files is more than one zip holds`);
  const parts: Uint8Array[] = [], central: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const name = utf8(f.name), data = f.data, crc = crc32(data), d = f.date ?? new Date();
    const time = ((d.getHours() & 31) << 11) | ((d.getMinutes() & 63) << 5) | (Math.floor(d.getSeconds() / 2) & 31);
    const date = (((Math.max(1980, d.getFullYear()) - 1980) & 127) << 9) | (((d.getMonth() + 1) & 15) << 5) | (d.getDate() & 31);
    const local = new Uint8Array(30 + name.length), lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x0800, true); lv.setUint16(8, 0, true);
    lv.setUint16(10, time, true); lv.setUint16(12, date, true); lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true); lv.setUint32(22, data.length, true); lv.setUint16(26, name.length, true); lv.setUint16(28, 0, true);
    local.set(name, 30);
    const cen = new Uint8Array(46 + name.length), cv = new DataView(cen.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, 0x0800, true); cv.setUint16(10, 0, true);
    cv.setUint16(12, time, true); cv.setUint16(14, date, true); cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true); cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true);
    cen.set(name, 46);
    parts.push(local, data); central.push(cen);
    offset += local.length + data.length;
    if (offset > 0xffffffff) throw new Error('a backup of more than 4 GiB is more than one zip holds');
  }
  const size = central.reduce((n, c) => n + c.length, 0);
  if (offset + size > 0xffffffff) throw new Error('a backup of more than 4 GiB is more than one zip holds');
  const end = new Uint8Array(22), ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true);
  ev.setUint32(12, size, true); ev.setUint32(16, offset, true);
  const out = new Uint8Array(offset + size + 22);
  let at = 0;
  for (const p of [...parts, ...central, end]) { out.set(p, at); at += p.length; }
  return out;
}

/** The files in a zip zipStore made (stored, not compressed), each checked against its CRC-32. Throws on anything else. */
export function unzipStore(zip: Uint8Array): Array<{ name: string; data: Uint8Array }> {
  const v = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  let end = -1;
  for (let i = zip.length - 22; i >= Math.max(0, zip.length - 22 - 0xffff); i--) if (v.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error('not a zip');
  const count = v.getUint16(end + 10, true);
  let at = v.getUint32(end + 16, true);
  const out: Array<{ name: string; data: Uint8Array }> = [];
  const dec = new TextDecoder();
  for (let k = 0; k < count; k++) {
    if (v.getUint32(at, true) !== 0x02014b50) throw new Error('a damaged zip');
    const method = v.getUint16(at + 10, true), crc = v.getUint32(at + 16, true), size = v.getUint32(at + 20, true), raw = v.getUint32(at + 24, true);
    const nl = v.getUint16(at + 28, true), xl = v.getUint16(at + 30, true), cl = v.getUint16(at + 32, true), off = v.getUint32(at + 42, true);
    const name = dec.decode(zip.subarray(at + 46, at + 46 + nl));
    if (method !== 0 || size !== raw) throw new Error(`${name} in the backup is compressed; only the guard's own backups can be put back`);
    if (v.getUint32(off, true) !== 0x04034b50) throw new Error('a damaged zip');
    const start = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true);
    const data = zip.slice(start, start + size);
    if (data.length !== size || crc32(data) !== crc) throw new Error(`${name} in the backup is damaged`);
    out.push({ name, data });
    at += 46 + nl + xl + cl;
  }
  return out;
}

export const releaseNotesUrl = (pluginId: string, version: string) => `https://github.com/myICOR/${pluginId}/releases/tag/${version}`;

/** "ICOR Planner 1.30.0 changes how tasks are stored" */
export function guardHeading(name: string, change: Pick<BreakingChange, 'version' | 'title'>): string {
  const t = String(change.title ?? '').trim().replace(/^changes\s+/i, '');
  return `${name} ${change.version} changes ${t || 'how it works'}`;
}

// ------------------------------------------------------------------------------------------------------------------
// With Obsidian

const GUARDS = new Map<string, UpdateGuardImpl>();

/** One notice at a time across every ICOR plugin, and one migration run per plugin across its copies (a reload, a
 *  second instance) in this window: each plugin has its own kit copy, so the queue and the locks live on the window.
 *  Two devices over Sync are not locked against each other; migrations must be safe to run twice. */
type GuardBus = { chain: Promise<unknown>; running: Record<string, true> };
const bus = (): GuardBus => {
  const w = kitHome<{ icorUpdateGuard?: Partial<GuardBus> }>();
  const b = (w.icorUpdateGuard ??= {});
  b.chain ??= Promise.resolve();
  b.running ??= {};
  return b as GuardBus;
};
const sleep = (ms: number) => new Promise<void>((r) => { const w = mainWin(); if (w) w.setTimeout(r, ms); else r(); });
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));
type Doc = Document & { body: HTMLElement };
const mainDoc = (): Doc | undefined => { const w = mainWin<{ activeDocument?: Doc; document?: Doc }>(); return w?.activeDocument ?? w?.document; };

class UpdateGuardImpl implements UpdateGuard {
  kind: GuardKind | null = null;
  pending: BreakingChange[] = [];
  state: GuardState | null = null;
  interrupted: string | null = null;
  deferred = false;
  private checked = false;
  private openNow = false;
  private busy = false;
  private badgeRef: unknown = null;
  /** what the plugin last saved (or loaded), whatever it is (kit 1.12.2: a plain object, nothing, or an array or text):
   *  every write, the plugin's and the guard's, is the whole of it with the guard's record beside it (withRecord),
   *  started in the order they were asked for; so the guard never writes back older settings */
  private own: unknown = null;
  /** the plugin saved since this start: data.json that could not be read may be written over from then on */
  private saved = false;
  private saves = 0;
  /** while check() reads what ran last: settles once the record is known (or reading failed) */
  private deciding: Promise<void> | null = null;
  private raw: ((d: unknown) => Promise<void>) | null = null;
  /** the plugin's own loadData, unwrapped: the guard reads its record through it */
  private rawLoad: (() => Promise<unknown>) | null = null;
  constructor(private plugin: GuardPlugin, private o: GuardOptions) {
    const seen = new Set<string>();
    for (const c of o.changes ?? []) {
      const k = versionKey(c.version);
      if (seen.has(k)) throw new Error(`ICOR kit update guard: two breaking changes for ${c.version}; one change per version`);
      seen.add(k);
    }
  }

  get name() { return this.o.name || this.plugin.manifest.name; }
  get version() { return String(this.plugin.manifest.version ?? '0.0.0'); }
  get waiting() { return this.pending.length > 0; }
  get blocking() { return this.pending.some((c) => !c.compatible); }
  private now() { return this.o.now ? this.o.now() : new Date(); }

  /** data.json is written by one writer: one write at a time, and what is asked for while one runs is folded into one
   *  more write, made with what is newest when it starts (the plugin's last settings and the guard's record). So no two
   *  writes overlap, and the last write to finish is always the newest. An idle write starts at once, as before. */
  private writing = false;
  private again: { promise: Promise<void>; resolve: () => void; reject: (e: unknown) => void } | null = null;
  /** data.json could not be read: nothing is written over it until the plugin saves settings of its own */
  private unreadable = false;
  private payload(): unknown { return withRecord(this.own, this.state); }
  private write(): Promise<void> {
    if (this.writing) {
      if (!this.again) {
        let resolve!: () => void, reject!: (e: unknown) => void;
        const promise = new Promise<void>((a, b) => { resolve = a; reject = b; });
        this.again = { promise, resolve, reject };
      }
      return this.again.promise;
    }
    this.writing = true;
    let run: Promise<void>;
    try { run = Promise.resolve(this.raw!(this.payload())); } catch (e) { run = Promise.reject(e instanceof Error ? e : new Error(String(e))); }
    const settle = () => {
      this.writing = false;
      const next = this.again;
      this.again = null;
      if (next) this.write().then(next.resolve, next.reject);
    };
    run.then(settle, settle);
    return run;
  }

  /** The guard's record, written beside what the plugin last saved. */
  private persist(): Promise<void> {
    if (this.unreadable && !this.saved) return Promise.resolve();
    return this.write();
  }

  /** The plugin's loadData without the guard's record (ownData): the plugin's first-run check never takes the record
   *  for settings of its own. */
  private wrapLoad() {
    const p = this.plugin;
    if (this.rawLoad || typeof p.loadData !== 'function') return;
    const load = p.loadData.bind(p);
    this.rawLoad = load;
    // what the plugin reads later (Obsidian Sync changed data.json: onExternalSettingsChange) is what the guard writes
    // its record beside from then on, unless the plugin saved meanwhile (its save is newer than what was read)
    p.loadData = async () => {
      const saves = this.saves;
      const own = ownData(await load());
      if (this.state && this.saves === saves && !this.writing && !this.again) this.own = own;
      return own;
    };
  }

  private wrapSave() {
    const p = this.plugin;
    if (this.raw) return;
    if (typeof p.saveData !== 'function') { this.raw = async () => {}; return; }
    this.raw = p.saveData.bind(p);
    // kit 1.12.2: every save goes through the one writer with the record beside it. Before, a save of nothing
    // (saveData(null) after loadData gave null) or of an array went straight to Obsidian and dropped the record.
    p.saveData = (data: unknown) => {
      this.own = ownData(data);
      this.saved = true;
      this.saves++;
      // a save while the guard is still reading what ran last (a plugin that saves before check() is through): written
      // once the record is known, so it is never written without it
      if (!this.state && this.deciding) return this.deciding.then(() => this.write());
      return this.write();
    };
  }

  async check(): Promise<GuardKind> {
    if (this.checked) return this.kind ?? 'same';
    this.checked = true;
    this.wrapSave();
    this.wrapLoad();
    let decided!: () => void;
    this.deciding = new Promise<void>((r) => { decided = r; });
    try { return await this.decide(); } finally { this.deciding = null; decided(); }
  }

  private async decide(): Promise<GuardKind> {
    let data: unknown = null, unreadable = false;
    try { data = this.rawLoad ? await this.rawLoad() : null; } catch (e) { unreadable = true; console.warn(`${this.name}: its data could not be read; the update guard assumes it comes from before every change`, e); }
    // what the plugin has, as its own loadData gives it: its settings, nothing, or data that is no plain object
    if (!unreadable && !this.saved) this.own = ownData(data);
    this.unreadable = unreadable;
    let d = guardDecision(data, this.version, this.o.changes ?? [], unreadable);
    // no data at all: a fresh install, never asked, unless a change says its old format is there (a vault from before the
    // guard whose plugin never saved a setting)
    if (d.kind === 'fresh') {
      const since0 = pendingChanges(this.o.changes ?? [], '0.0.0', this.version);
      let older = false;
      for (const c of since0) { if (!c.present) continue; try { if (await c.present(this.plugin.app)) { older = true; break; } } catch (e) { console.warn(`${this.name}: could not tell whether notes from an older version are there`, e); } }
      if (older) d = { kind: 'breaking', last: '0.0.0', pending: since0, state: { lastRunVersion: '0.0.0', done: {}, running: null, backups: {}, applied: null, undoing: null } };
    }
    this.kind = d.kind;
    this.pending = d.pending;
    this.state = d.state;
    this.interrupted = d.state.running?.version ?? null;
    if (d.state.undoing) console.warn(`${this.name}: an undo stopped partway; the notes as they were before it are in ${d.state.undoing.saved ?? 'no backup (none was needed)'}`);
    if (d.kind !== 'breaking' && d.kind !== 'same' && !unreadable) {
      try { await this.persist(); } catch (e) { console.warn(`${this.name}: could not record the version that ran`, e); }
    }
    GUARDS.set(this.plugin.manifest.id, this);
    if (typeof this.plugin.register === 'function') this.plugin.register(() => {
      if (GUARDS.get(this.plugin.manifest.id) === this) GUARDS.delete(this.plugin.manifest.id);
      this.dropBadges();
      const ws = this.plugin.app.workspace;
      if (this.badgeRef && ws?.offref) ws.offref(this.badgeRef);
    });
    if (typeof this.plugin.addCommand === 'function') this.plugin.addCommand({
      id: 'review-pending-update',
      name: 'Review pending update',
      checkCallback: (checking: boolean) => {
        if (!this.waiting && !this.undoable) return false;
        if (!checking) void (this.waiting ? this.open({ user: true }) : this.openUndo());
        return true;
      },
    });
    if (d.kind === 'breaking') {
      const ws = this.plugin.app.workspace;
      const go = () => { this.drawBadges(); void this.open(); };
      if (ws?.onLayoutReady) ws.onLayoutReady(go); else go();
      if (ws?.on) this.badgeRef = ws.on('layout-change', () => this.drawBadges());
    }
    return d.kind;
  }

  notNow() {
    this.deferred = true;
    this.drawBadges();
  }

  /** The affected files now (folders opened up to their files): their safe paths and a fingerprint (path, size, time) to
   *  tell whether they changed. A path that would leave the vault fails the whole backup. `existing`: only those there. */
  private async affected(c: BreakingChange, existing = false): Promise<{ paths: string[]; print: string }> {
    const raw = c.touches ? await c.touches(this.plugin.app) : [];
    const ad = this.plugin.app.vault.adapter;
    const out = new Set<string>();
    const add = async (p: string, depth: number): Promise<void> => {
      const s = ad.stat ? await ad.stat(p).catch(() => null) : null;
      if (s?.type === 'folder') {
        if (!ad.list) throw new Error(`${p} is a folder, and this vault cannot list it`);
        if (depth > 32) throw new Error(`${p} is nested too deep`);
        const l = await ad.list(p);
        for (const f of l.files) { const q = safeVaultPath(f); if (q) out.add(q); }
        for (const f of l.folders) { const q = safeVaultPath(f); if (q) await add(q, depth + 1); }
        return;
      }
      if (existing && !s && !(await ad.exists(p))) return;
      out.add(p);
    };
    for (const r of raw ?? []) {
      const p = safeVaultPath(r);
      if (!p) throw new Error(`the update names a path outside the vault (${String(r)}), so nothing is backed up or changed`);
      await add(p, 0);
    }
    const paths = [...out].sort();
    const marks: string[] = [];
    for (const p of paths) {
      const s = ad.stat ? await ad.stat(p).catch(() => null) : null;
      marks.push(`${p}\u0000${s ? `${s.size}:${s.mtime}` : (await ad.exists(p)) ? '?' : '-'}`);
    }
    return { paths, print: marks.join('\n') };
  }

  /** Makes a version's backup (never over an existing file: the next free name), and checks it was written whole. */
  private async backup(c: BreakingChange, paths: string[], print: string): Promise<string> {
    const ad = this.plugin.app.vault.adapter;
    const files: Array<{ name: string; data: Uint8Array; date?: Date }> = [];
    const missing: string[] = [];
    for (const p of paths) {
      if (!(await ad.exists(p))) { missing.push(p); continue; }
      const s = ad.stat ? await ad.stat(p).catch(() => null) : null;
      files.push({ name: p, data: new Uint8Array(await ad.readBinary(p)), ...(s?.mtime ? { date: new Date(s.mtime) } : {}) });
    }
    const now = this.now();
    const about = { plugin: this.plugin.manifest.id, name: this.name, from: this.state?.lastRunVersion ?? null, to: this.version, change: c.version, title: c.title, made: now.toISOString(), files: files.map((f) => f.name), missing };
    let aboutName = 'icor-backup.json';
    for (let n = 2; files.some((f) => f.name === aboutName); n++) aboutName = `icor-backup-${n}.json`;
    files.push({ name: aboutName, data: utf8(`${JSON.stringify(about, null, 2)}\n`), date: now });
    const zip = zipStore(files);
    const dir = `${BACKUP_ROOT}/${this.plugin.manifest.id.replace(/[^a-z0-9._-]/gi, '-')}`;
    let at = '';
    for (const part of dir.split('/')) { at = at ? `${at}/${part}` : part; if (!(await ad.exists(at))) await ad.mkdir(at); }
    let n = 1, path = backupPathFor(this.plugin.manifest.id, c.version, now, n);
    while (await ad.exists(path)) path = backupPathFor(this.plugin.manifest.id, c.version, now, ++n);
    const buf = zip.byteOffset === 0 && zip.byteLength === zip.buffer.byteLength ? zip.buffer as ArrayBuffer : zip.slice().buffer;
    await ad.writeBinary(path, buf);
    const back = new Uint8Array(await ad.readBinary(path));
    if (back.length !== zip.length || crc32(back) !== crc32(zip)) throw new Error(`the backup ${path} could not be read back as written`);
    const st = this.state!;
    st.backups ??= {};
    const was = st.backups[c.version];
    st.backups[c.version] = { paths: [...(was?.paths ?? []), path], print, ...(was?.first ? { first: was.first } : {}) };
    return path;
  }

  /** The backup for each waiting change: the one already made is kept while it is there and its files are as they were;
   *  otherwise a new one (never over the old). One at a time. */
  private backingUp: Promise<void> | null = null;
  private ensureBackups(): Promise<void> {
    const run = (this.backingUp ?? Promise.resolve()).then(async () => {
      const ad = this.plugin.app.vault.adapter;
      let changed = false;
      for (const c of this.pending) {
        const { paths, print } = await this.affected(c);
        if (!paths.length) continue;
        const had = this.state?.backups?.[c.version];
        const last = had?.paths[had.paths.length - 1];
        if (had && last && had.print === print && (await ad.exists(last))) continue;
        await this.backup(c, paths, print);
        changed = true;
      }
      if (changed) await this.persist();
    });
    this.backingUp = run.catch(() => undefined);
    return run;
  }

  /** Backs up, then runs the migrations: only the notice's Continue calls this. */
  async #proceed(progress: (text: string) => void): Promise<{ ok: boolean; error?: string }> {
    const id = this.plugin.manifest.id, b = bus();
    if (this.busy || b.running[id]) return { ok: false, error: `${this.name} is already updating (in this window or another copy of it)` };
    this.busy = true;
    b.running[id] = true;
    try {
      progress('Making the backup…');
      await this.ensureBackups();
      // data.json that could not be read: kept as it is beside the backups, then the record may be written over it, so
      // what runs now is on record (it never runs twice)
      if (this.unreadable && !this.saved) {
        const ad = this.plugin.app.vault.adapter, cfg = this.plugin.app.vault.configDir;
        const src = cfg ? `${cfg}/plugins/${id}/data.json` : null;
        if (src && (await ad.exists(src))) {
          const bytes = new Uint8Array(await ad.readBinary(src));
          await this.writeZip(`data-unreadable`, zipStore([{ name: 'data.json', data: bytes }]));
        }
        this.unreadable = false;
      }
      const from = this.state!.lastRunVersion;
      // a retry after a stop adds to what the earlier try applied, so undo covers both
      const was = this.state!.applied;
      const applied: GuardAppliedChange[] = was && was.from === from && compareVersions(was.to, this.version) === 0 ? [...was.changes] : [];
      for (const c of [...this.pending]) {
        if (this.state && doneHas(this.state.done, c.version)) { this.pending = this.pending.filter((x) => x !== c); continue; }
        if (c.migrate) {
          progress(`Updating for ${c.version}…`);
          // the backup made before the FIRST try is what undo puts back (a retry's backup holds half-changed notes)
          const before = this.state!.backups?.[c.version];
          if (before && !before.first) before.first = before.paths[before.paths.length - 1];
          this.state!.running = { version: c.version, since: this.now().toISOString() };
          await this.persist();
          await c.migrate(this.plugin.app);
          // for its undo: that backup, and each touched file as the migration left it
          const at = applied.findIndex((x) => versionKey(x.version) === versionKey(c.version));
          const entry = { version: c.version, title: c.title, backup: before?.first ?? null, after: await this.fingerprints(c), at: this.now().toISOString() };
          if (at >= 0) applied[at] = entry; else applied.push(entry);
          this.state!.applied = { from, to: this.version, changes: [...applied] };
        }
        this.state!.done[c.version] = this.now().toISOString();
        this.state!.running = null;
        if (this.state!.backups) delete this.state!.backups[c.version];
        this.pending = this.pending.filter((x) => x !== c);
        await this.persist();
      }
      this.state!.lastRunVersion = this.version;
      this.state!.running = null;
      await this.persist();
      this.kind = 'normal';
      this.interrupted = null;
      this.deferred = false;
      this.dropBadges();
      try { this.o.onMigrated?.(); } catch (e) { console.error(e); }
      return { ok: true };
    } catch (e) {
      try { if (this.state) { this.state.running = null; await this.persist(); } } catch (e) { kitQuiet(e); /* the record stays as it was */ }
      return { ok: false, error: errText(e) };
    } finally {
      this.busy = false;
      delete b.running[id];
    }
  }

  /** Each file a change touches as it is now: its CRC-32, or null when there is none. */
  private async fingerprints(c: BreakingChange): Promise<Record<string, number | null>> {
    const ad = this.plugin.app.vault.adapter;
    const out: Record<string, number | null> = {};
    let paths: string[] = [];
    try { paths = (await this.affected(c)).paths; } catch { paths = []; }
    for (const p of paths) out[p] = (await ad.exists(p)) ? crc32(new Uint8Array(await ad.readBinary(p))) : null;
    return out;
  }

  // --- undo: "Undo this update's changes to my notes" ---------------------------------------------------------------
  get undoable(): GuardApplied | null {
    const a = this.state?.applied;
    return a && a.changes.some((c) => c.backup) ? a : null;
  }

  /** What an undo would do: the files to put back (from each backup, newest change first, so the oldest state wins),
   *  those edited since the migration, and those the migration made that the backup cannot have. */
  private async undoPlan(): Promise<{ files: Map<string, Uint8Array>; edited: string[]; made: string[] }> {
    const a = this.undoable;
    if (!a) throw new Error('there is nothing to undo');
    const ad = this.plugin.app.vault.adapter;
    const files = new Map<string, Uint8Array>();
    const edited = new Set<string>(), made = new Set<string>();
    const checked = new Set<string>();
    for (const c of [...a.changes].reverse()) {
      if (!c.backup) continue;
      const zipPath = ownBackupPath(this.plugin.manifest.id, c.backup);
      if (!zipPath) throw new Error(`the backup recorded for ${c.version} is not one of ${this.name}'s own`);
      if (!(await ad.exists(zipPath))) throw new Error(`the backup ${zipPath} is no longer there`);
      const entries = unzipStore(new Uint8Array(await ad.readBinary(zipPath)));
      const aboutEntry = entries[entries.length - 1];
      let about: { files?: unknown; missing?: unknown } = {};
      try { about = JSON.parse(new TextDecoder().decode(aboutEntry?.data)) as typeof about; } catch { throw new Error(`the backup ${c.backup} has no list of its notes`); }
      const names = new Set(Array.isArray(about.files) ? about.files.filter((x): x is string => typeof x === 'string') : []);
      for (const m of Array.isArray(about.missing) ? about.missing : []) if (typeof m === 'string' && safeVaultPath(m)) made.add(m);
      for (const e of entries.slice(0, -1)) {
        if (!names.has(e.name)) continue;
        const p = safeVaultPath(e.name);
        if (!p) throw new Error(`the backup names a path outside the vault (${e.name})`);
        files.set(p, e.data);   // an older change's backup, read later, wins: the notes as they were before the update
      }
      for (const p of names) {
        const q = safeVaultPath(p);
        // a note two changes touched is compared with what the newest left, once
        if (!q || checked.has(q)) continue;
        checked.add(q);
        const now = (await ad.exists(q)) ? crc32(new Uint8Array(await ad.readBinary(q))) : null;
        const after = Object.prototype.hasOwnProperty.call(c.after, q) ? c.after[q] : undefined;
        if (after === undefined ? now !== null : now !== after) edited.add(q);
      }
    }
    for (const p of files.keys()) made.delete(p);
    for (const p of [...made]) if (!(await ad.exists(p))) made.delete(p);
    return { files, edited: [...edited].filter((p) => files.has(p)).sort(), made: [...made].sort() };
  }

  /** Writes one note: through Obsidian's Vault API when it indexes the path (open notes and the cache follow), else
   *  through the adapter (folders made as needed). */
  private async putFile(p: string, data: Uint8Array): Promise<void> {
    const app = this.plugin.app, v = app.vault, ad = v.adapter;
    const buf = data.slice().buffer;
    const f = v.getAbstractFileByPath?.(p) as { extension?: unknown } | null | undefined;
    if (f && typeof f.extension === 'string' && v.modifyBinary) await v.modifyBinary(f as never, buf);
    else {
      const parts = p.split('/');
      let at = '';
      for (const part of parts.slice(0, -1)) { at = at ? `${at}/${part}` : part; if (!(await ad.exists(at))) await ad.mkdir(at); }
      if (!f && !(await ad.exists(p)) && v.createBinary && !p.split('/').some((x) => x.startsWith('.'))) await v.createBinary(p, buf);
      else await ad.writeBinary(p, buf);
    }
    if (crc32(new Uint8Array(await ad.readBinary(p))) !== crc32(data)) throw new Error(`${p} could not be put back as it was`);
  }

  /** Puts the notes back as they were before the update (`skip`: leave these as they are), after a backup of them as
   *  they are now; then the migrations count as not applied and the plugin works the old way until Continue again.
   *  `seen`: the edited notes the person was shown; a note edited since (Sync, another window) stops it, to be shown.
   *  A write that fails takes back the notes already put back; a stop (a crash) is on record (`undoing`). */
  async #undo(skip: Set<string>, seen: Set<string>, progress: (t: string) => void): Promise<{ ok: boolean; restored?: number; saved?: string | null; error?: string; edited?: string[]; partly?: string[] }> {
    const id = this.plugin.manifest.id, b = bus();
    if (this.busy || b.running[id]) return { ok: false, error: `${this.name} is already updating` };
    this.busy = true;
    b.running[id] = true;
    const written: Array<{ p: string; before: Uint8Array | null }> = [];
    let saved: string | null = null;
    try {
      const a = this.undoable!;
      const plan = await this.undoPlan();
      const unseen = plan.edited.filter((p) => !seen.has(p) && !skip.has(p));
      if (unseen.length) return { ok: false, edited: plan.edited, error: `${unseen.length === 1 ? 'a note was' : 'notes were'} edited while this was open` };
      const ad = this.plugin.app.vault.adapter;
      const put = [...plan.files.entries()].filter(([p]) => !skip.has(p));
      if (!put.length) return { ok: false, error: 'every note it would put back is skipped, so the update stays as it is' };
      // first, the notes as they are now (nothing is lost, the edits since the update included)
      progress('Making a backup of the notes as they are now…');
      const now = new Map<string, Uint8Array | null>();
      for (const [p] of put) now.set(p, (await ad.exists(p)) ? new Uint8Array(await ad.readBinary(p)) : null);
      const nowFiles = [...now.entries()].filter((e): e is [string, Uint8Array] => !!e[1]).map(([name, data]) => ({ name, data }));
      if (nowFiles.length) {
        nowFiles.push({ name: 'icor-backup.json', data: utf8(`${JSON.stringify({ plugin: id, name: this.name, undo: a.to, made: this.now().toISOString(), files: nowFiles.map((f) => f.name) }, null, 2)}\n`) });
        saved = await this.writeZip(`undo-${a.to}`, zipStore(nowFiles));
      }
      this.state!.undoing = { saved, since: this.now().toISOString() };
      await this.persist();
      progress('Putting the notes back…');
      for (const [p, data] of put) {
        written.push({ p, before: now.get(p) ?? null });
        await this.putFile(p, data);
      }
      const st = this.state!;
      for (const c of a.changes) for (const k of Object.keys(st.done)) if (versionKey(k) === versionKey(c.version)) delete st.done[k];
      st.lastRunVersion = a.from;
      st.applied = null;
      st.undoing = null;
      await this.persist();
      this.pending = pendingChanges(this.o.changes ?? [], a.from, this.version, st.done);
      this.kind = this.pending.length ? 'breaking' : this.kind;
      this.deferred = true;
      this.drawBadges();
      try { this.o.onUndone?.(); } catch (e) { console.error(e); }
      return { ok: true, restored: put.length, saved };
    } catch (e) {
      // take back what was already put back, newest first
      const left: string[] = [];
      for (const w of written.reverse()) {
        try {
          if (w.before) await this.putFile(w.p, w.before);
          else if (this.plugin.app.vault.adapter.remove) await this.plugin.app.vault.adapter.remove(w.p);
          else left.push(w.p);
        } catch { left.push(w.p); }
      }
      try { if (this.state) { this.state.undoing = left.length ? this.state.undoing : null; await this.persist(); } } catch (e) { kitQuiet(e); /* as it was */ }
      return { ok: false, error: errText(e), saved, ...(left.length ? { partly: left } : {}) };
    } finally {
      this.busy = false;
      delete b.running[id];
    }
  }

  /** Writes a zip in the plugin's backups folder under `<stem>-<date>[-n].zip` (never over a file) and checks it. */
  private async writeZip(stem: string, zip: Uint8Array): Promise<string> {
    const ad = this.plugin.app.vault.adapter;
    const dir = `${BACKUP_ROOT}/${this.plugin.manifest.id.replace(/[^a-z0-9._-]/gi, '-')}`;
    let at = '';
    for (const part of dir.split('/')) { at = at ? `${at}/${part}` : part; if (!(await ad.exists(at))) await ad.mkdir(at); }
    let n = 1, path = backupPathFor(this.plugin.manifest.id, stem, this.now(), n);
    while (await ad.exists(path)) path = backupPathFor(this.plugin.manifest.id, stem, this.now(), ++n);
    await ad.writeBinary(path, zip.slice().buffer);
    const back = new Uint8Array(await ad.readBinary(path));
    if (back.length !== zip.length || crc32(back) !== crc32(zip)) throw new Error(`the backup ${path} could not be read back as written`);
    return path;
  }

  /** "Undo this update's changes to my notes": one confirmation, in plain words. */
  async openUndo(): Promise<void> {
    const a = this.undoable;
    if (!a || this.openNow) return;
    const Modal = (kitObsidian() as unknown as { Modal?: new (app: unknown) => ObModal } | null)?.Modal;
    if (!Modal) return;
    this.openNow = true;
    (this.plugin.app as unknown as { setting?: { close?(): void } }).setting?.close?.();
    await new Promise<void>((done) => {
      const m = new Modal(this.plugin.app);
      const el = m.contentEl, doc = docOf(el);
      const mk = <K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, cls?: string, text?: string) => {
        const e = doc.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; parent.appendChild(e); return e;
      };
      m.modalEl.classList.add('ik-guard', 'ik-guard--undo');
      m.modalEl.setAttribute('role', 'alertdialog');
      m.modalEl.setAttribute('aria-modal', 'true');
      const tid = `ik-guard-u-${this.plugin.manifest.id}`;
      m.titleEl.textContent = `Undo ${this.name} ${a.to}'s changes to your notes?`;
      m.titleEl.id = tid;
      m.modalEl.setAttribute('aria-labelledby', tid);
      const body = mk(el, 'div', 'ik-guard__body');
      const lede = mk(body, 'p', 'ik-guard__line', 'Looking at the backup…');
      const status = mk(body, 'p', 'ik-guard__status');
      status.setAttribute('role', 'status');
      status.setAttribute('aria-live', 'polite');
      status.tabIndex = -1;
      const foot = mk(el, 'div', 'ik-guard__foot');
      const actions = mk(foot, 'div', 'ik-guard__actions');
      const keep = mk(actions, 'button', 'ik-btn ik-btn--ghost ik-btn--sm', 'Keep the changes');
      keep.type = 'button';
      const skipBtn = mk(actions, 'button', 'ik-btn ik-btn--ghost ik-btn--sm', 'Skip the edited notes');
      skipBtn.type = 'button';
      skipBtn.hidden = true;
      const go = mk(actions, 'button', 'ik-btn ik-btn--marker ik-btn--sm', 'Undo the changes');
      go.type = 'button';
      go.disabled = true;
      let isOpen = true;
      const close = m.close.bind(m);
      m.close = () => { if (!this.busy && isOpen) close(); };
      m.onClose = () => { isOpen = false; this.openNow = false; el.empty?.(); done(); };
      keep.addEventListener('click', () => m.close());
      let edited: string[] = [];
      const editedBox = mk(body, 'div', 'ik-guard__edited');
      const showEdited = (list: string[]) => {
        edited = list;
        editedBox.textContent = '';
        skipBtn.hidden = !list.length;
        if (!list.length) return;
        mk(editedBox, 'p', 'ik-guard__line', `${list.length === 1 ? 'This note was' : 'These notes were'} edited after the update; undoing puts back the version from before it:`);
        const ul = mk(editedBox, 'ul', 'ik-guard__list');
        for (const p of list) mk(ul, 'li', '', p);
      };
      const run = (skip: Set<string>) => {
        go.disabled = true; keep.disabled = true; skipBtn.disabled = true;
        status.focus();
        void this.#undo(skip, new Set(edited), (t) => { status.textContent = t; }).then((r) => {
          if (r.ok) {
            const next = this.o.onUndone
              ? `${this.name} works the old way until you choose Continue again.`
              : `Restart Obsidian so ${this.name} works the old way again; it asks about the update at the next start.`;
            status.textContent = `${r.restored ?? 0} note${r.restored === 1 ? '' : 's'} put back. ${next}${r.saved ? ` The notes as they were just now are in ${r.saved}.` : ''}`;
            keep.textContent = 'Close';
            keep.disabled = false;
            go.hidden = true; skipBtn.hidden = true;
            keep.focus();
            return;
          }
          if (r.edited) showEdited(r.edited);
          status.textContent = r.partly
            ? `The undo stopped: ${r.error ?? 'unknown error'}. These notes may not be right: ${r.partly.join(', ')}.${r.saved ? ` Their copy from just before the undo is in ${r.saved}.` : ''} Undo again to finish it.`
            : r.edited ? `Nothing was undone: ${r.error ?? ''}. Look at the list again, then choose.` : `Nothing was undone: ${r.error ?? 'unknown error'}.`;
          keep.disabled = false; go.disabled = false; skipBtn.disabled = false;
          keep.focus();
        });
      };
      go.addEventListener('click', () => { if (!go.disabled) run(new Set()); });
      skipBtn.addEventListener('click', () => { if (!skipBtn.disabled) run(new Set(edited)); });
      void this.undoPlan().then((plan) => {
        const n = plan.files.size;
        lede.textContent = `This puts back ${n} note${n === 1 ? '' : 's'} as ${n === 1 ? 'it was' : 'they were'} before the update, from its backup. ${this.name} then works the old way until you choose Continue again. Your notes as they are now are backed up first.`;
        showEdited(plan.edited);
        if (plan.made.length) {
          mk(body, 'p', 'ik-guard__line', `The update also made ${plan.made.length === 1 ? 'this note; it stays' : 'these notes; they stay'} as ${plan.made.length === 1 ? 'it is' : 'they are'}:`);
          const ul = mk(body, 'ul', 'ik-guard__list');
          for (const p of plan.made) mk(ul, 'li', '', p);
        }
        body.appendChild(status);
        go.disabled = false;
      }, (e: unknown) => {
        lede.textContent = `This update cannot be undone here: ${errText(e)}.`;
      });
      m.open();
      keep.focus();
    });
  }

  // --- the badge in the plugin's views' headers -------------------------------------------------------------------
  private drawBadges() {
    const ws = this.plugin.app.workspace;
    for (const type of this.o.views ?? []) {
      for (const leaf of ws?.getLeavesOfType?.(type) ?? []) {
        const root = leaf.view?.containerEl;
        const actions = root?.querySelector?.<HTMLElement>('.view-header .view-actions');
        if (!actions) continue;
        const had = actions.querySelector('.ik-guard-badge');
        if (!this.waiting) { had?.remove(); continue; }
        if (had) continue;
        const b = docOf(actions).createElement('button');
        b.type = 'button';
        b.className = 'ik-guard-badge';
        b.textContent = 'Update waiting: review';
        b.addEventListener('click', () => { void this.open({ user: true }); });
        actions.insertBefore(b, actions.firstChild);
      }
    }
  }
  private dropBadges() {
    const ws = this.plugin.app.workspace;
    for (const type of this.o.views ?? []) for (const leaf of ws?.getLeavesOfType?.(type) ?? []) leaf.view?.containerEl?.querySelector?.('.ik-guard-badge')?.remove();
  }

  /** The quiet line under the settings page's header. */
  settingsLine(page: HTMLElement) {
    const u = this.state?.undoing;
    if (u) {
      const stop = banner(page, { text: `An undo of ${this.name}'s update stopped partway, so some notes may be back and others not.${u.saved ? ` Your notes as they were before it are in ${u.saved}.` : ''} Undo again to finish it.`, icon: 'alert-triangle' });
      stop.classList.add('ik-set-banner--quiet', 'ik-guard-line');
    }
    if (!this.waiting) {
      const a = this.undoable;
      if (!a) return;
      const latest = a.changes[a.changes.length - 1]!;
      const undo = banner(page, { text: `${guardHeading(this.name, latest)}. If it does not suit you, you can put your notes back as they were.`, icon: 'history', action: { label: "Undo this update's changes to my notes", run: () => this.openUndo() } });
      undo.classList.add('ik-set-banner--quiet', 'ik-guard-line', 'ik-guard-line--undo');
      return;
    }
    const latest = this.pending[this.pending.length - 1]!;
    const line = banner(page, { text: `Update waiting: ${guardHeading(this.name, latest)}. It works as before until you review it.`, icon: 'info', action: { label: 'Review', run: () => this.open({ user: true }) } });
    line.classList.add('ik-set-banner--quiet', 'ik-guard-line');
  }

  // --- the notice --------------------------------------------------------------------------------------------------
  /** the automatic notice is queued behind another dialog (not shown yet) */
  private queued = false;
  async open(o: { user?: boolean } = {}): Promise<void> {
    if (!this.waiting || this.openNow) return;
    if (o.user) {
      // asked for (the command, the badge, the settings line): now, not after the dialog in front, also when the
      // automatic notice is still queued. The settings window steps aside first (the notice never stacks on it); the
      // command palette has gone by then.
      this.openNow = true;
      try {
        (this.plugin.app as unknown as { setting?: { close?(): void } }).setting?.close?.();
        const doc = mainDoc();
        for (let i = 0; doc?.body?.querySelector?.('.modal-container') && i < 10; i++) await sleep(100);
        await this.show(true);
      } catch (e) { console.error(e); this.openNow = false; }
      return;
    }
    if (this.queued) return;
    this.queued = true;
    const b = bus();
    const run = b.chain.then(() => this.show(false)).catch((e) => { console.error(e); this.openNow = false; }).finally(() => { this.queued = false; });
    b.chain = run;
    await run;
  }

  private async show(now: boolean): Promise<void> {
    try {
      const doc = mainDoc();
      // never on top of another dialog: wait (up to ten minutes) until none is open; then the next start asks again
      if (!now) {
        let i = 0;
        for (; doc?.body?.querySelector?.('.modal-container') && i < 300; i++) await sleep(2000);
        if (i >= 300) return;
        if (this.openNow) return;   // the person opened it meanwhile (the command, the badge)
        this.openNow = true;
      }
      if (!this.waiting) { this.openNow = false; return; }
      const Modal = (kitObsidian() as unknown as { Modal?: new (app: unknown) => ObModal } | null)?.Modal;
      if (!Modal) { console.warn(`${this.name}: an update waits for your OK (review it in the settings)`); this.openNow = false; return; }
      await new Promise<void>((done) => {
        const m = new Modal(this.plugin.app);
        const first = this.drawNotice(m, done);
        m.open();
        first.focus();
      });
    } catch (e) {
      this.openNow = false;
      throw e;
    }
  }

  private drawNotice(m: ObModal, done: () => void): HTMLElement {
    const latest = this.pending[this.pending.length - 1]!;
    const el = m.contentEl, doc = docOf(el);
    const mk = <K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, cls?: string, text?: string) => {
      const e = doc.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; parent.appendChild(e); return e;
    };
    m.modalEl.classList.add('ik-guard');
    m.modalEl.setAttribute('role', 'alertdialog');
    m.modalEl.setAttribute('aria-modal', 'true');
    const tid = `ik-guard-t-${this.plugin.manifest.id}`;
    m.titleEl.textContent = guardHeading(this.name, latest);
    m.titleEl.id = tid;
    m.modalEl.setAttribute('aria-labelledby', tid);
    el.empty?.();
    const body = mk(el, 'div', 'ik-guard__body');
    body.id = `${tid}-d`;
    m.modalEl.setAttribute('aria-describedby', body.id);
    if (this.interrupted) mk(body, 'p', 'ik-guard__line ik-guard__stopped', `The last update of ${this.name} (${this.interrupted}) stopped partway. Continue runs it again from the start; the notes as they were before it are in the first backup below.`);
    for (const c of this.pending) {
      if (this.pending.length > 1) mk(body, 'div', 'ik-guard__version', guardHeading(this.name, c));
      const ul = mk(body, 'ul', 'ik-guard__list');
      for (const line of c.changes) mk(ul, 'li', '', line);
    }
    mk(body, 'p', 'ik-guard__meanwhile', this.blocking
      ? `Until you continue, ${this.name} leaves these notes as they are, and what needs the new way waits.`
      : `Until you continue, ${this.name} keeps working the old way.`);
    const backupEl = mk(body, 'p', 'ik-guard__backup', 'Making a backup of the affected notes…');
    backupEl.setAttribute('role', 'status');
    backupEl.setAttribute('aria-live', 'polite');
    const status = mk(body, 'p', 'ik-guard__status');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.tabIndex = -1;
    const foot = mk(el, 'div', 'ik-guard__foot');
    const notes = mk(foot, 'a', 'ik-guard__whatsnew', "What's new");
    notes.href = (this.o.releaseNotes ?? ((v) => releaseNotesUrl(this.plugin.manifest.id, v)))(latest.version);
    notes.target = '_blank';
    notes.rel = 'noopener';
    const actions = mk(foot, 'div', 'ik-guard__actions');
    const later = mk(actions, 'button', 'ik-btn ik-btn--ghost ik-btn--sm', 'Not now');
    later.type = 'button';
    const go = mk(actions, 'button', 'ik-btn ik-btn--marker ik-btn--sm', 'Continue');
    go.type = 'button';
    go.disabled = true;
    // while a migration runs the notice stays: Esc, the close button and a click beside it do nothing
    let isOpen = true;
    const close = m.close.bind(m);
    m.close = () => { if (!this.busy && isOpen) close(); };
    const closeButton = m.modalEl.querySelector<HTMLElement>('.modal-close-button');
    m.onClose = () => {
      isOpen = false;
      this.openNow = false;
      if (this.waiting) this.notNow();
      el.empty?.();
      done();
    };
    later.addEventListener('click', () => m.close());
    const showBackups = () => {
      backupEl.textContent = '';
      const all = this.pending.map((c) => this.state?.backups?.[c.version]?.paths ?? []).filter((p) => p.length);
      if (!all.length) { backupEl.textContent = 'This update changes no notes, so no backup was needed.'; return; }
      mk(backupEl, 'span', '', 'A backup of the affected notes was made in ');
      all.forEach((paths, i) => { if (i) mk(backupEl, 'span', '', ' and '); mk(backupEl, 'code', '', paths[0] ?? ''); });
      mk(backupEl, 'span', '', '.');
      const later2 = all.map((p) => p.slice(1)).flat();
      if (later2.length) { mk(backupEl, 'span', '', ' Later copies: '); later2.forEach((p, i) => { if (i) mk(backupEl, 'span', '', ', '); mk(backupEl, 'code', '', p); }); mk(backupEl, 'span', '', '.'); }
    };
    if (this.pending.some((c) => this.state?.backups?.[c.version]?.paths.length)) showBackups();
    go.addEventListener('click', () => {
      if (go.disabled) return;
      go.disabled = true; later.disabled = true;
      if (closeButton) closeButton.hidden = true;
      status.focus();
      void this.#proceed((t) => { status.textContent = t; }).then((r) => {
        if (closeButton) closeButton.hidden = false;
        showBackups();
        if (r.ok) {
          status.textContent = `${this.name} ${this.version} is ready.`;
          mainWin()?.setTimeout(() => { if (isOpen) m.close(); }, 900);
        } else {
          status.textContent = `The update stopped: ${r.error ?? 'unknown error'}. Your notes from before are in the backup.`;
          go.textContent = 'Try again';
          go.disabled = false; later.disabled = false;
          go.focus();
        }
      });
    });
    void this.ensureBackups().then(() => {
      showBackups();
      go.disabled = false;
    }, (e: unknown) => {
      backupEl.textContent = `The backup could not be made (${errText(e)}), so nothing will change. It asks again at the next start.`;
      backupEl.classList.add('is-bad');
    });
    return later;
  }
}

interface ObModal { app: unknown; modalEl: HTMLElement; titleEl: HTMLElement; contentEl: HTMLElement & { empty?(): void }; open(): void; close(): void; onClose(): void }

/** The update guard for a plugin (kit 1.12.0). Make it first thing in onload and await its check(). */
export function updateGuard(plugin: GuardPlugin, options: GuardOptions): UpdateGuard {
  return new UpdateGuardImpl(plugin, options);
}

// The quiet line under every guarded plugin's settings header (header() calls the hooks).
registerHeaderHook((page, pluginId) => { GUARDS.get(pluginId)?.settingsLine(page); });
