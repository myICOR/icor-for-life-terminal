/* ICOR kit 1.15.0, copied from icor-for-life-objects/kit by kit/sync.mjs. Do not edit this copy: change kit/ in ICOR Objects, then sync. */
/* The ICOR kit's settings page: one way for every ICOR for Life plugin to draw its settings tab, the INKLINER way
 * (kit 1.1.0). The look is kit/settings.css (classes ik-set-*); this file draws the parts and wires their behaviour.
 *
 *   useObsidian(o)                      hand the kit Obsidian's Setting (and setIcon, FuzzySuggestModal, Menu, Platform)
 *   settingsPage(containerEl, id)       the tab's root: the ik-set scope, the 720 px column
 *   header(page, o)                     icon, short name, one-line lede, version · How it works ↗ · What's new ↗, deps
 *   banner(page, o)                     only when something blocks the plugin: one line, one small button
 *   group(page, o)                      a heading outside one card; rows go in its body
 *   setRow(body, o)                     a row on Obsidian's Setting (settings search finds it): label, subline, "i"
 *   info(host, o)                       the "i": a focusable button, its tooltip (one link), tap-to-expand on touch
 *   connectBlock(page, o)               a service: logo, status dot and line, one button, numbered steps, foot
 *   secretField(host, o)                a pasted key; once saved it shows "•••• saved on this device", never the value
 *   advanced(page, o)                   the folded Advanced, last; open or closed per plugin and device
 *   select / segmented / numberField / timeRange / folderPicker / folderChips / hotkeyField / dayPicker / list
 *   keyTable(host, o)                   the shortcuts: a compact key table, folded after 8 rows
 *   keyHints(host, o) / setHints        the quiet key hints: at most three small muted caps, right-aligned (kit 1.3.0)
 *   link / obsidianTabButton / openObsidianTab / openSettings / confirmInPlace / empty
 *   readKeyStore / writeKeyStore / keysRow   where keys are kept: one suite-wide setting, shown in each Advanced
 *   searchableSettings(tab, o)          Obsidian 1.13+'s settings search: the page as one definition, every setting
 *                                       as an ordinary one beside it (kit 1.1.4)
 *
 * Plain DOM only, through el.doc and el.win (never document or window: Obsidian 1.16 draws phone settings in a
 * document of their own), and nothing imported: Obsidian's classes come in through useObsidian, so the kit runs in
 * plain Node for the tests and in a hand-written main.js as it is. */

/* ─── what the kit needs from Obsidian ───────────────────────────────────────────────────────────────────────────── */

/** Obsidian's toggle, text, dropdown and button, as far as the kit and its callers use them. */
export interface KitToggle { toggleEl: HTMLElement; getValue(): boolean; setValue(v: boolean): unknown; onChange(cb: (v: boolean) => unknown): unknown }
export interface KitText { inputEl: HTMLInputElement; getValue(): string; setValue(v: string): unknown; setPlaceholder(p: string): unknown; onChange(cb: (v: string) => unknown): unknown }
export interface KitDropdown { selectEl: HTMLSelectElement; addOption(v: string, label: string): unknown; setValue(v: string): unknown; onChange(cb: (v: string) => unknown): unknown }
export interface KitButton { buttonEl: HTMLButtonElement; setButtonText(t: string): unknown; onClick(cb: (ev: MouseEvent) => unknown): unknown }
/** Obsidian's Setting, as far as the kit uses it: the row's parts and its controls. */
export interface KitSetting {
  settingEl: HTMLElement; infoEl: HTMLElement; nameEl: HTMLElement; descEl: HTMLElement; controlEl: HTMLElement;
  setName(name: string): unknown;
  setDesc(desc: string): unknown;
  setClass(cls: string): unknown;
  addToggle(cb: (t: KitToggle) => unknown): unknown;
  addText(cb: (t: KitText) => unknown): unknown;
  addDropdown(cb: (d: KitDropdown) => unknown): unknown;
  addButton(cb: (b: KitButton) => unknown): unknown;
}
/** Obsidian's FuzzySuggestModal, as the folder picker uses it. */
export interface KitFuzzyModal<T> { open(): void; setPlaceholder(p: string): void; getItems(): T[]; getItemText(item: T): string; onChooseItem(item: T, ev: unknown): void }
export interface KitMenu { addItem(cb: (i: { setTitle(t: string): unknown; setIcon(i: string): unknown; onClick(cb: () => unknown): unknown }) => unknown): unknown; showAtMouseEvent(ev: MouseEvent): unknown }
export interface KitObsidian {
  Setting: new (containerEl: HTMLElement) => KitSetting;
  setIcon?: (el: HTMLElement, icon: string) => void;
  setTooltip?: (el: HTMLElement, text: string) => void;
  FuzzySuggestModal?: new (app: never) => KitFuzzyModal<unknown>;
  Menu?: new () => KitMenu;
  Platform?: { isMobile?: boolean; isMacOS?: boolean };
  /** Obsidian's Scope (kit 1.5.0: the daily side's keys while focus is in it). */
  Scope?: new (parent?: unknown) => { register(modifiers: string[], key: string | null, func: (evt: KeyboardEvent) => boolean | void): unknown };
  /** Obsidian's ItemView (kit 1.7.0: the Context tab, for the copy that hosts it). */
  ItemView?: unknown;
  /** Obsidian's Modal (kit 1.12.0: the update guard's notice). */
  Modal?: unknown;
}

let OB: KitObsidian | null = null;

/** Hands the kit Obsidian's classes, once, before the first settings page: `useObsidian({ Setting, setIcon,
 *  setTooltip, FuzzySuggestModal, Menu, Platform })` (TypeScript), or `IcorKit.useObsidian(require('obsidian'))`. */
export function useObsidian(o: KitObsidian): void {
  OB = o;
}
/** What useObsidian handed over, or null (kit 1.5.0). */
export const kitObsidian = (): KitObsidian | null => OB;
const ob = (): KitObsidian => {
  if (!OB) throw new Error('ICOR kit: call useObsidian({ Setting, … }) before drawing a settings page');
  return OB;
};

/* ─── the DOM, through el.doc and el.win ─────────────────────────────────────────────────────────────────────────── */

type Owned = Node & { doc?: Document; win?: Window };
/** The document an element lives in: Obsidian's el.doc (a phone's settings, a popout window), else its owner. */
export const docOf = (el: Node): Document => (el as Owned).doc ?? (el.ownerDocument as Document);
/** The window an element lives in: Obsidian's el.win, else its document's. */
export const winOf = (el: Node): Window => (el as Owned).win ?? (docOf(el).defaultView as Window);
/** Obsidian's element maker, which it puts on every window it opens (a pop-out window has its own). */
type WinMakes = { createEl?: <K extends keyof HTMLElementTagNameMap>(tag: K) => HTMLElementTagNameMap[K] };
/** The DOM's own maker: only where Obsidian's is not loaded (the tests' fake DOMs). */
type DomMakes = { createElement<K extends keyof HTMLElementTagNameMap>(tag: K): HTMLElementTagNameMap[K] };
/** A new element, not attached yet, in the window `near` lives in (`near` is an element or a document): Obsidian's
 *  `createEl` (kit 1.15.0, the directory's obsidianmd/prefer-create-el), else the DOM's own `createElement`. */
export function newEl<K extends keyof HTMLElementTagNameMap>(near: Node, tag: K): HTMLElementTagNameMap[K] {
  const doc = typeof (near as Partial<DomMakes>).createElement === 'function' ? (near as Document) : docOf(near);
  const win = ((doc as Owned & { win?: Window }).win ?? doc.defaultView) as WinMakes | null;
  return typeof win?.createEl === 'function' ? win.createEl(tag) : (doc as DomMakes).createElement(tag);
}

/* ─── a failure the kit lets pass (kit 1.12.3) ───────────────────────────────────────────────────────────────────── */

let QUIET_DEBUG = false;
/** Turns the kit's debug notes on or off for this copy (kitQuiet below): off unless a plugin or a developer asks. */
export function kitDebug(on: boolean): void {
  QUIET_DEBUG = on;
}
/** A failure the kit expects and lets pass (no window in tests, private mode, a folder that is already there): quiet,
 *  unless kitDebug(true), then it goes to the console's debug level. Every such catch calls it (kit 1.12.3), so no catch
 *  block is empty in a built main.js, where esbuild drops the comment that explained it (the directory's scanner). */
export function kitQuiet(e: unknown): void {
  if (QUIET_DEBUG) console.debug('ICOR kit: passed over', e);
}

let seq = 0;
const uid = (what: string) => `ik-set-${what}-${++seq}`;

function mk<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = newEl(parent, tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  parent.appendChild(e);
  return e;
}
const icon = (el: HTMLElement, id: string) => { OB?.setIcon?.(el, id); return el; };
/** Draws a Lucide icon into `el` with Obsidian's setIcon, once useObsidian has handed it over (kit 1.2.0: the type badge
 *  draws with it); without it, nothing is drawn. Returns `el`. */
export const drawIcon = icon;
const btn = (parent: HTMLElement, label: string, kind: '' | 'ghost' | 'sm' | 'ghost sm' = '') => {
  const b = mk(parent, 'button', ['ik-btn', ...kind.split(' ').filter(Boolean).map((k) => `ik-btn--${k}`)].join(' '), label);
  b.type = 'button';
  return b;
};
const isSetting = (h: HTMLElement | KitSetting): h is KitSetting => !!(h as KitSetting).controlEl && !!(h as KitSetting).settingEl;
/** Where a control goes: a Setting's control column, or the element itself. */
const mountOf = (host: HTMLElement | KitSetting): HTMLElement => (isSetting(host) ? host.controlEl : host);
const hide = (el: HTMLElement, hidden: boolean) => { el.hidden = hidden; };

/* ─── the page, the header, the banner, the groups ───────────────────────────────────────────────────────────────── */

/** The settings tab's page: a 720 px column (the ik-set scope, with data-ink-plugin so INKLINE leaves the plugin's
 *  controls alone) inside the tab's scrolling container, which keeps its full width and its scroll bar at the edge.
 *  Draw everything into the page it returns. */
export function settingsPage(containerEl: HTMLElement, pluginId: string): HTMLElement {
  containerEl.classList.add('ik-set-tab');
  containerEl.setAttribute('data-ink-plugin', pluginId);
  const page = mk(containerEl, 'div', 'ik-set');
  page.setAttribute('data-ink-plugin', pluginId);
  return page;
}

export interface HeaderLink { label: string; href: string }
export interface HeaderDep { name: string; on: boolean; turnOn?: () => unknown }
export interface HeaderOptions {
  /** the plugin's short name ("Planner"): Obsidian's left column already says "ICOR …" */
  title: string;
  /** one line, at most 60 characters */
  lede: string;
  /** the plugin's ribbon icon (a Lucide id), drawn at 20 px in `place` */
  icon?: string;
  /** a CSS colour for the icon: the plugin's stage light */
  place?: string;
  version?: string;
  /** "How it works ↗" (the manual lesson), "What's new ↗" */
  links?: HeaderLink[];
  /** the plugins this one uses: "ICOR Objects · on", or "· off" with "Turn on" (only after a click) */
  deps?: HeaderDep[];
}

/** Lines drawn right under a settings page's header (kit 1.12.0: the update guard's quiet "Update waiting" line). */
const HEADER_HOOKS: Array<(page: HTMLElement, pluginId: string) => void> = [];
export function registerHeaderHook(hook: (page: HTMLElement, pluginId: string) => void): void { if (!HEADER_HOOKS.includes(hook)) HEADER_HOOKS.push(hook); }

/** The page header: who this is and what it does. No card. */
export function header(page: HTMLElement, o: HeaderOptions): HTMLElement {
  const head = mk(page, 'div', 'ik-set-head');
  if (o.icon) {
    const i = icon(mk(head, 'div', 'ik-set-head__icon'), o.icon);
    i.setAttribute('aria-hidden', 'true');
    if (o.place) i.style.setProperty('--place', o.place);
  }
  const main = mk(head, 'div', 'ik-set-head__main');
  const title = mk(main, 'div', 'ik-set-head__title', o.title);
  title.setAttribute('role', 'heading');
  title.setAttribute('aria-level', '2');
  mk(main, 'div', 'ik-set-head__lede', o.lede);
  const meta = mk(main, 'div', 'ik-set-head__meta');
  if (o.version) mk(meta, 'span', 'ik-set-head__version', o.version);
  for (const l of o.links ?? []) link(meta, { text: l.label, href: l.href });
  if (o.deps?.length) {
    const deps = mk(main, 'div', 'ik-set-head__deps');
    for (const d of o.deps) {
      const chip = mk(deps, 'span', `ik-chip ik-set-dep ${d.on ? 'is-on' : 'is-off'}`);
      mk(chip, 'span', 'ik-dot');
      mk(chip, 'span', '', `${d.name} · ${d.on ? 'on' : 'off'}`);
      if (!d.on && d.turnOn) {
        const turn = btn(deps, 'Turn on', 'ghost sm');
        turn.addEventListener('click', () => { void d.turnOn?.(); });
      }
    }
  }
  const id = page.getAttribute('data-ink-plugin') ?? '';
  for (const hook of HEADER_HOOKS) { try { hook(page, id); } catch (e) { console.error(e); } }
  return head;
}

export interface Action { label: string; run: () => unknown }

/** A banner, only for something that blocks the plugin: an icon in --ik-warn, one line, one small button. */
export function banner(page: HTMLElement, o: { text: string; icon?: string; action?: Action }): HTMLElement {
  const b = mk(page, 'div', 'ik-set-banner');
  b.setAttribute('role', 'status');
  icon(mk(b, 'span', 'ik-set-banner__icon'), o.icon ?? 'alert-triangle').setAttribute('aria-hidden', 'true');
  mk(b, 'span', 'ik-set-banner__text', o.text);
  if (o.action) {
    const a = o.action;
    btn(b, a.label, 'sm').addEventListener('click', () => { void a.run(); });
  }
  return b;
}

export interface Group { el: HTMLElement; head: HTMLElement; body: HTMLElement }

/** A group: its heading outside the card (no numbers, no capitals), an optional one-line lede or "i", and the card
 *  (`body`) the rows go in. */
export function group(page: HTMLElement, o: { name: string; lede?: string; info?: string | InfoOptions; id?: string }): Group {
  const el = mk(page, 'section', 'ik-set-group');
  if (o.id) el.id = o.id;
  const head = mk(el, 'div', 'ik-set-group__head');
  const title = mk(head, 'span', 'ik-set-group__title', o.name);
  title.setAttribute('role', 'heading');
  title.setAttribute('aria-level', '3');
  if (o.lede) mk(el, 'div', 'ik-set-group__lede', o.lede);
  const body = mk(el, 'div', 'ik-set-group__body');
  if (o.info) info(head, { label: o.name, ...(typeof o.info === 'string' ? { text: o.info } : o.info) }, el);
  return { el, head, body };
}

/* ─── the row and its "i" ────────────────────────────────────────────────────────────────────────────────────────── */

export interface InfoOptions {
  /** the explanation, at most 240 characters; its first sentence reads stronger */
  text: string;
  /** at most one link: "How it works ↗" to the manual */
  link?: string;
  linkText?: string;
}
export interface RowOptions {
  /** two to four words, sentence case */
  name: string;
  /** one line, at most 70 characters: what the setting does */
  sub?: string;
  /** the "i": only when the subline cannot say it all. Never a warning: cost, data leaving the device and what cannot
   *  be undone stay in the subline. */
  info?: string | InfoOptions;
  /** the tooltip's one link (with `info` as text) */
  link?: string;
  /** a wide control (more than 3 segments, a list, a text area) goes under the label */
  stack?: boolean;
  id?: string;
  cls?: string;
}

/** A row on Obsidian's Setting, so Obsidian's settings search lists it: the label, the subline, an "i" when given,
 *  and the control column (add the control to the Setting it returns). */
export function setRow<S extends KitSetting = KitSetting>(container: HTMLElement, o: RowOptions): S {
  const s = new (ob().Setting)(container) as S;
  s.setName(o.name);
  if (o.sub) s.setDesc(o.sub);
  s.settingEl.classList.add('ik-set-row');
  if (!o.sub) s.settingEl.classList.add('ik-set-row--bare');
  if (o.stack) s.settingEl.classList.add('ik-set-row--stack');
  if (o.cls) for (const c of o.cls.split(/\s+/).filter(Boolean)) s.settingEl.classList.add(c);
  if (o.id) s.settingEl.id = o.id;
  s.nameEl.classList.add('ik-set-row__label');
  s.descEl.classList.add('ik-set-row__sub');
  s.controlEl.classList.add('ik-set-row__control');
  if (o.info) {
    const io: InfoOptions = typeof o.info === 'string' ? { text: o.info } : { ...o.info };
    if (o.link && !io.link) io.link = o.link;
    info(s.nameEl, { label: o.name, ...io }, s.settingEl, s.infoEl);
  }
  return s;
}

/** A toggle row: the label toggles too (as a `<label for>` would). Returns the Setting. */
export function toggleRow<S extends KitSetting = KitSetting>(container: HTMLElement, o: RowOptions & { value: boolean; onChange: (v: boolean) => unknown }): S {
  const s = setRow<S>(container, o);
  s.addToggle((t) => {
    t.setValue(o.value);
    t.onChange(o.onChange);
    t.toggleEl.classList.add('ik-toggle');
    t.toggleEl.setAttribute('aria-label', o.name);
    s.nameEl.classList.add('is-toggle-label');
    s.nameEl.addEventListener('click', (ev) => { if (!(ev.target as HTMLElement).closest?.('.ik-set-info, .ik-tip')) t.toggleEl.click(); });
  });
  return s;
}

/** Where a tooltip goes, inside its row (`host`): above the "i", or below when it would leave the visible area
 *  (`boundTop`, the scrolling pane's top), never past the row's sides. Pure. */
export function tipPlace(o: {
  btn: { top: number; bottom: number; left: number; width: number };
  host: { top: number; left: number; width: number };
  tip: { width: number; height: number };
  boundTop: number;
  gap?: number;
}): { side: 'above' | 'below'; top: number; left: number } {
  const gap = o.gap ?? 6;
  const above = o.btn.top - o.tip.height - gap >= o.boundTop;
  const top = above ? o.btn.top - o.host.top - o.tip.height - gap : o.btn.bottom - o.host.top + gap;
  const centre = o.btn.left + o.btn.width / 2 - o.host.left - o.tip.width / 2;
  const left = Math.max(0, Math.min(centre, Math.max(0, o.host.width - o.tip.width)));
  return { side: above ? 'above' : 'below', top: Math.round(top), left: Math.round(left) };
}

export interface Info { button: HTMLButtonElement; tip: HTMLElement; more: HTMLElement | null; open(): void; close(): void; isOpen(): boolean }

const fillTip = (box: HTMLElement, o: InfoOptions) => {
  const m = /^(.+?[.!?])(\s+[\s\S]*)?$/.exec(o.text.trim());
  mk(box, 'span', 'ik-tip__lead', m ? m[1] : o.text);
  if (m?.[2]) mk(box, 'span', 'ik-tip__rest', m[2]);
  if (o.link) {
    const l = link(box, { text: o.linkText ?? 'How it works', href: o.link });
    l.classList.add('ik-tip__link');
  }
};

/** The "i" after a label: a focusable button (24 × 24, aria-label "About <label>", aria-describedby the tooltip) and
 *  its tooltip (at most 240 characters and one link). Opens after 300 ms on hover, at once on focus; closes on Escape,
 *  on blur, or 120 ms after the pointer leaves (time to reach the link). On a phone or a touch, a tap opens the same
 *  text inline under the subline (`more`, aria-expanded) and a second tap closes it. The text is in the DOM either
 *  way, for screen readers. `host` holds the tooltip (positioned); `moreIn`, the inline text. */
export function info(after: HTMLElement, o: InfoOptions & { label: string }, host: HTMLElement = after, moreIn?: HTMLElement): Info {
  const win = winOf(after);
  const button = mk(after, 'button', 'ik-set-info');
  button.type = 'button';
  icon(button, 'info');
  button.setAttribute('aria-label', `About ${o.label.toLowerCase().startsWith('about ') ? o.label.slice(6) : o.label}`);
  const tipId = uid('tip');
  button.setAttribute('aria-describedby', tipId);
  host.classList.add('ik-set-tiphost');
  const tip = mk(host, 'div', 'ik-tip');
  tip.id = tipId;
  tip.setAttribute('role', 'tooltip');
  fillTip(tip, o);
  hide(tip, true);
  let more: HTMLElement | null = null;
  if (moreIn) {
    more = mk(moreIn, 'div', 'ik-set-row__more');
    more.id = uid('more');
    fillTip(more, o);
    hide(more, true);
    button.setAttribute('aria-controls', more.id);
    button.setAttribute('aria-expanded', 'false');
  }
  let openT: number | null = null, closeT: number | null = null, touch = false;
  const clear = () => {
    if (openT !== null) { win.clearTimeout(openT); openT = null; }
    if (closeT !== null) { win.clearTimeout(closeT); closeT = null; }
  };
  const place = () => {
    const b = button.getBoundingClientRect?.(), h = host.getBoundingClientRect?.(), t = tip.getBoundingClientRect?.();
    if (!b || !h || !t) return;
    const pane = host.closest?.<HTMLElement>('.vertical-tab-content, .ik-set');
    const p = tipPlace({ btn: b, host: h, tip: { width: t.width, height: t.height }, boundTop: pane?.getBoundingClientRect?.().top ?? 0 });
    tip.style.setProperty('--ik-tip-x', `${p.left}px`);
    tip.style.setProperty('--ik-tip-y', `${p.top}px`);
    tip.classList.toggle('is-below', p.side === 'below');
  };
  const api: Info = {
    button, tip, more,
    open() { clear(); if (!tip.hidden) return; hide(tip, false); place(); tip.classList.add('is-open'); },
    close() { clear(); tip.classList.remove('is-open'); hide(tip, true); },
    isOpen: () => !tip.hidden,
  };
  const later = (fn: () => void, ms: number) => win.setTimeout(fn, ms);
  const leave = () => { if (openT !== null) { win.clearTimeout(openT); openT = null; } if (closeT === null && !tip.hidden) closeT = later(() => api.close(), 120); };
  const stay = () => { if (closeT !== null) { win.clearTimeout(closeT); closeT = null; } };
  button.addEventListener('pointerdown', (ev) => { touch = ev.pointerType === 'touch' || ev.pointerType === 'pen'; });
  button.addEventListener('pointerenter', (ev) => {
    if (ev.pointerType && ev.pointerType !== 'mouse') return;
    stay();
    if (tip.hidden && openT === null) openT = later(() => { openT = null; api.open(); }, 300);
  });
  button.addEventListener('pointerleave', leave);
  tip.addEventListener('pointerenter', stay);
  tip.addEventListener('pointerleave', leave);
  button.addEventListener('focus', () => { if (!touch && !OB?.Platform?.isMobile) api.open(); });
  button.addEventListener('blur', (ev) => { const to = ev.relatedTarget as Node | null; if (!to || !tip.contains(to)) api.close(); });
  tip.addEventListener('focusout', (ev) => { const to = ev.relatedTarget as Node | null; if (to !== button && (!to || !tip.contains(to))) api.close(); });
  const esc = (ev: Event) => {
    const k = ev as KeyboardEvent;
    if (k.key !== 'Escape') return;
    const wasOpen = !tip.hidden || (more ? !more.hidden : false);
    api.close();
    if (more && !more.hidden) { hide(more, true); button.setAttribute('aria-expanded', 'false'); }
    if (wasOpen) { k.preventDefault(); k.stopPropagation(); }
  };
  button.addEventListener('keydown', esc);
  tip.addEventListener('keydown', esc);
  button.addEventListener('click', (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    if ((touch || OB?.Platform?.isMobile) && more) {
      const open = more.hidden;
      hide(more, !open);
      button.setAttribute('aria-expanded', String(open));
      api.close();
    } else if (tip.hidden) api.open();
    touch = false;
  });
  return api;
}

/** The "i" on its own, for a control the kit does not draw: `tip(button-host, { label, text, link })`. */
export const tip = (after: HTMLElement, o: InfoOptions & { label: string }): Info => info(after, o, after);

/* ─── links and buttons that go there ────────────────────────────────────────────────────────────────────────────── */

const outside = (href: string) => /^(https?:|mailto:)/i.test(href);

/** A link: --ik-text with a light underline; "↗" marks a page outside Obsidian. */
export function link(host: HTMLElement, o: { text: string; href: string }): HTMLAnchorElement {
  const a = mk(host, 'a', 'ik-set-link', o.text);
  a.href = o.href;
  if (outside(o.href)) {
    a.target = '_blank';
    a.rel = 'noopener';
    mk(a, 'span', 'ik-set-link__out', '↗').setAttribute('aria-hidden', 'true');
  }
  return a;
}

/** Obsidian's App, as far as the settings links use it. */
export interface SettingsApp {
  setting?: {
    open?(): void;
    openTabById?(id: string): unknown;
    activeTab?: { containerEl?: HTMLElement; searchComponent?: { setValue?(v: string): unknown; inputEl?: HTMLInputElement }; updateHotkeyVisibility?(): void } | null;
  };
  plugins?: { enabledPlugins?: Set<string>; manifests?: Record<string, unknown>; enablePluginAndSave?(id: string): Promise<unknown> };
  workspace?: { trigger?(name: string, ...data: unknown[]): void; on?(name: string, cb: (...data: unknown[]) => unknown): unknown };
  vault?: {
    adapter?: { exists?(p: string): Promise<boolean>; read?(p: string): Promise<string>; write?(p: string, t: string): Promise<void>; mkdir?(p: string): Promise<void> };
    getAllFolders?(includeRoot?: boolean): Array<{ path: string }>;
    getAllLoadedFiles?(): Array<{ path: string; children?: unknown[] }>;
  };
  secretStorage?: { getSecret?: unknown; setSecret?: unknown };
}
const sapp = (app: object) => app as SettingsApp;

/** Opens one of Obsidian's own settings tabs ("editor", "hotkeys", "core-plugins", …). For "hotkeys", `filter` is
 *  typed into its search, so the list shows that plugin's commands. */
export function openObsidianTab(app: object, tabId: string, filter?: string): void {
  const s = sapp(app).setting;
  s?.open?.();
  s?.openTabById?.(tabId);
  if (filter) {
    const t = s?.activeTab;
    t?.searchComponent?.setValue?.(filter);
    t?.updateHotkeyVisibility?.();
  }
}

/** A small ghost button that opens one of Obsidian's settings tabs: "Open Editor settings", "Open Hotkeys". */
export function obsidianTabButton(host: HTMLElement | KitSetting, o: { app: object; tab: string; label: string; filter?: string }): HTMLButtonElement {
  const b = btn(mountOf(host), o.label, 'ghost sm');
  b.addEventListener('click', () => openObsidianTab(o.app, o.tab, o.filter));
  return b;
}

const FIELDS = 'input:not([type=hidden]):not([disabled]), select:not([disabled]), textarea:not([disabled])';
const FOCUSABLE = `${FIELDS}, button:not([disabled]), [tabindex]:not([tabindex="-1"])`;
const shown = (el: HTMLElement) => { for (let x: HTMLElement | null = el; x; x = x.parentElement) if (x.hidden) return false; return true; };
/** The first field in `el` a person can reach (a field before a button), or `el` itself when it takes the focus. */
function firstField(el: HTMLElement): HTMLElement | null {
  for (const sel of [FIELDS, FOCUSABLE]) {
    if (el.matches?.(sel) && shown(el)) return el;
    const f = Array.from(el.querySelectorAll?.<HTMLElement>(sel) ?? []).find(shown);
    if (f) return f;
  }
  return null;
}
function findIn(root: Element, id: string): HTMLElement | null {
  if (root.id === id) return root as HTMLElement;
  for (const c of Array.from(root.children)) { const f = findIn(c, id); if (f) return f; }
  return null;
}

/** Opens another (or this) plugin's settings tab and, given an anchor ("connect-todoist"), scrolls to it and puts the
 *  focus on its first field: a view's empty state asks at the moment of need. Resolves true when the anchor was found. */
export function openSettings(app: object, pluginId: string, anchor?: string): Promise<boolean> {
  const s = sapp(app).setting;
  s?.open?.();
  s?.openTabById?.(pluginId);
  if (!anchor) return Promise.resolve(!!s?.openTabById);
  const root = s?.activeTab?.containerEl;
  if (!root) return Promise.resolve(false);
  const win = winOf(root);
  const go = (): boolean => {
    const el = findIn(root, anchor);
    if (!el) return false;
    const det = el.closest?.('details') ?? null;
    if (det && !det.open) det.open = true;
    el.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
    firstField(el)?.focus?.();
    return true;
  };
  // the tab draws itself when it opens; look once it has, and once more a moment later
  return new Promise((done) => win.setTimeout(() => (go() ? done(true) : win.setTimeout(() => done(go()), 120)), 0));
}

/** Asks in place, not in a modal: the button gives way to "<ask> [confirm] [Cancel]". Escape or Cancel brings the
 *  button back; confirm runs `run` and brings it back. */
export function confirmInPlace(button: HTMLElement, o: { ask: string; confirm: string; run: () => unknown }): void {
  button.addEventListener('click', () => {
    const parent = button.parentElement;
    if (!parent) return;
    const box = newEl(button, 'span');
    box.className = 'ik-set-confirm';
    box.setAttribute('role', 'group');
    parent.insertBefore(box, button);
    hide(button, true);
    mk(box, 'span', 'ik-set-confirm__ask', o.ask);
    const yes = btn(box, o.confirm, 'sm');
    yes.classList.add('ik-set-confirm__yes');
    const no = btn(box, 'Cancel', 'ghost sm');
    const back = () => { box.remove(); hide(button, false); button.focus?.(); };
    yes.addEventListener('click', () => { back(); void o.run(); });
    no.addEventListener('click', back);
    box.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); back(); } });
    no.focus?.();
  });
}

/** A compact empty state: a title, one line, one button. "No calendars yet · Add calendar". */
export function empty(host: HTMLElement, o: { title: string; text?: string; action?: Action }): HTMLElement {
  const e = mk(host, 'div', 'ik-empty ik-empty--compact');
  mk(e, 'div', 'ik-empty__title', o.title);
  if (o.text) mk(e, 'div', 'ik-empty__text', o.text);
  if (o.action) { const a = o.action; btn(e, a.label, 'sm').addEventListener('click', () => { void a.run(); }); }
  return e;
}

/* ─── the connection block and the secret field ──────────────────────────────────────────────────────────────────── */

export type ConnectState = 'off' | 'checking' | 'on' | 'error' | 'partial';
export const CONNECT_STATES: readonly ConnectState[] = ['off', 'checking', 'on', 'error', 'partial'];

export interface SecretOptions {
  /** true once a value is saved: then only "•••• saved on this device" and "Replace" show, never the value */
  saved: boolean;
  /** what it is, for the field's label: "Todoist API token" */
  label: string;
  placeholder?: string;
  savedText?: string;
  /** the button that saves; none inside a connection block, where Connect saves */
  submit?: string | null;
  onSave: (value: string) => unknown;
}
export interface SecretField { el: HTMLElement; input: HTMLInputElement | null; setSaved(saved: boolean): void; submit(): void; value(): string }

/** A pasted key: a password field with "Paste". Once saved, the field goes and only "•••• saved on this device" and
 *  "Replace" show: the value is never shown again, nor kept in the DOM. */
export function secretField(host: HTMLElement | KitSetting, o: SecretOptions & { onInput?: (has: boolean) => void }): SecretField {
  const el = mk(mountOf(host), 'div', 'ik-set-secret');
  let input: HTMLInputElement | null = null;
  const api: SecretField = {
    el,
    get input() { return input; },
    setSaved(saved: boolean) { draw(saved); },
    submit() {
      const v = input?.value.trim() ?? '';
      if (!v) return;
      if (input) input.value = '';
      o.onInput?.(false);
      void o.onSave(v);
    },
    value: () => input?.value.trim() ?? '',
  };
  const draw = (saved: boolean) => {
    el.textContent = '';
    input = null;
    el.classList.toggle('is-saved', saved);
    if (saved) {
      const s = mk(el, 'span', 'ik-set-secret__saved');
      mk(s, 'span', 'ik-set-secret__dots', '••••').setAttribute('aria-hidden', 'true');
      mk(s, 'span', '', o.savedText ?? 'saved on this device');
      btn(el, 'Replace', 'ghost sm').addEventListener('click', () => { draw(false); input?.focus?.(); });
      return;
    }
    const field = mk(el, 'div', 'ik-field ik-set-secret__field');
    input = mk(field, 'input');
    input.type = 'password';
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.setAttribute('aria-label', o.label);
    if (o.placeholder) input.placeholder = o.placeholder;
    const inp = input;
    inp.addEventListener('input', () => o.onInput?.(!!inp.value.trim()));
    inp.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && o.submit !== null) { ev.preventDefault(); api.submit(); } });
    const paste = btn(field, 'Paste', 'ghost sm');
    paste.addEventListener('click', () => {
      const clip = winOf(el).navigator?.clipboard;
      void clip?.readText?.().then((t) => { inp.value = t.trim(); o.onInput?.(!!inp.value); inp.focus?.(); }, () => inp.focus?.());
    });
    if (o.submit !== null) btn(el, o.submit ?? 'Save', 'sm').addEventListener('click', () => api.submit());
  };
  draw(o.saved);
  return api;
}

export interface ConnectStep { text: string; href?: string }
export interface ConnectView {
  state: ConnectState;
  /** the status line: "Connected as Alex Rivera (alex@example.com) · synced 2 min ago", "Todoist didn't accept this token." */
  status: string;
  /** the one button: "Connect", "Sync now", "Test", "Try again", the fix. Null: none (a pasted token not pasted yet) */
  action?: Action | null;
}
export interface ConnectOptions extends ConnectView {
  /** the service's id: the block's anchor is connect-<service> */
  service: string;
  name: string;
  /** a Lucide icon, monochrome */
  logo?: string;
  /** a pasted token: the numbered steps shown while off (step 1 a link to the exact page), the secret field in the
   *  last step, and "Connect" once something is pasted */
  token?: { steps: Array<string | ConnectStep>; label: string; placeholder?: string; connect: (value: string) => unknown };
  foot?: { disconnect?: { ask: string; run: () => unknown }; manage?: HeaderLink };
}
export interface ConnectBlock { el: HTMLElement; body: HTMLElement; button: HTMLButtonElement; secret: SecretField | null; view(): ConnectView; setState(v: ConnectView): void }

const statusClass = (s: ConnectState) => `is-${s}`;

/** A service in "Start here": logo, name, a status dot and line, one primary button (it shows ↵ while the block has
 *  focus, and Enter in its field runs it), the numbered steps while off, the service's own rows in `body` while on,
 *  and a foot with a quiet "Disconnect" that asks in place and "Manage access at … ↗". */
export function connectBlock(page: HTMLElement, o: ConnectOptions): ConnectBlock {
  const el = mk(page, 'section', 'ik-set-group ik-set-connect');
  el.id = `connect-${o.service}`;
  const card = mk(el, 'div', 'ik-set-group__body');
  const head = mk(card, 'div', 'ik-set-connect__head');
  icon(mk(head, 'span', 'ik-set-connect__logo'), o.logo ?? 'plug').setAttribute('aria-hidden', 'true');
  const who = mk(head, 'div', 'ik-set-connect__who');
  const name = mk(who, 'div', 'ik-set-connect__name', o.name);
  name.setAttribute('role', 'heading');
  name.setAttribute('aria-level', '3');
  const status = mk(who, 'div', 'ik-set-status ik-set-connect__sub');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  mk(status, 'span', 'ik-dot');
  const statusText = mk(status, 'span', 'ik-set-status__text');
  const button = btn(head, '', '');
  button.classList.add('ik-set-connect__btn');
  const label = mk(button, 'span', 'ik-set-connect__label');
  mk(button, 'span', 'ik-key ik-set-connect__key', '↵').setAttribute('aria-hidden', 'true');
  let steps: HTMLElement | null = null, secret: SecretField | null = null, pasted = false;
  if (o.token) {
    const t = o.token;
    steps = mk(card, 'ol', 'ik-set-steps');
    t.steps.forEach((st) => {
      const li = mk(steps as HTMLElement, 'li', 'ik-set-steps__step');
      const s = typeof st === 'string' ? { text: st } : st;
      if (s.href) link(li, { text: s.text, href: s.href }); else li.textContent = s.text;
    });
    const last = (steps.lastElementChild as HTMLElement | null) ?? steps;
    secret = secretField(last, { saved: false, label: t.label, placeholder: t.placeholder, submit: null, onSave: (v) => t.connect(v), onInput: (has) => { pasted = has; draw(); } });
    secret.input?.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); if (pasted) button.click(); } });
  }
  const body = mk(card, 'div', 'ik-set-connect__body');
  let foot: HTMLElement | null = null;
  if (o.foot) {
    foot = mk(card, 'div', 'ik-set-connect__foot');
    if (o.foot.disconnect) {
      const d = o.foot.disconnect;
      const off = btn(foot, 'Disconnect', 'ghost sm');
      off.classList.add('ik-set-connect__off');
      confirmInPlace(off, { ask: d.ask, confirm: 'Disconnect', run: d.run });
    }
    if (o.foot.manage) link(foot, { text: o.foot.manage.label, href: o.foot.manage.href }).classList.add('ik-set-connect__manage');
  }
  let view: ConnectView = { state: o.state, status: o.status, action: o.action ?? null };
  const draw = () => {
    for (const s of CONNECT_STATES) el.classList.remove(statusClass(s));
    el.classList.add(statusClass(view.state));
    el.setAttribute('data-state', view.state);
    statusText.textContent = view.status;
    const off = view.state === 'off';
    // a pasted token: "Connect" once something is pasted, and only then
    const tokenWaits = off && !!o.token;
    const action = tokenWaits ? (pasted ? { label: 'Connect', run: () => secret?.submit() } : null) : view.action ?? null;
    label.textContent = action?.label ?? '';
    hide(button, !action);
    button.disabled = view.state === 'checking';
    if (steps) hide(steps, !off);
    hide(body, !(view.state === 'on' || view.state === 'partial'));
    if (foot) hide(foot, off || view.state === 'checking');
  };
  button.addEventListener('click', () => {
    if (button.disabled) return;
    if (view.state === 'off' && o.token) { if (pasted) secret?.submit(); return; }
    void view.action?.run();
  });
  draw();
  return { el, body, button, secret, view: () => ({ ...view }), setState(v: ConnectView) { view = { ...v, action: v.action ?? null }; draw(); } };
}

/* ─── Advanced: folded, last ─────────────────────────────────────────────────────────────────────────────────────── */

/** The shortcuts as a compact key table, never as Setting rows (they are no settings): a name and its one key cap per
 *  row; after `fold` rows (8), the rest behind "All keys (n)". */
export function keyTable(host: HTMLElement, o: { rows: Array<{ name: string; keys: string }>; fold?: number }): HTMLElement {
  const el = mk(host, 'div', 'ik-set-keys');
  const mac = isMac();
  const row = (into: HTMLElement, r: { name: string; keys: string }) => {
    const line = mk(into, 'div', 'ik-set-keys__row');
    mk(line, 'span', 'ik-set-keys__name', r.name);
    mk(line, 'span', 'ik-key', chordCaps(r.keys, mac));
  };
  const fold = o.fold ?? 8;
  o.rows.slice(0, fold).forEach((r) => row(el, r));
  if (o.rows.length > fold) {
    const more = mk(el, 'details', 'ik-set-keys__more');
    mk(more, 'summary', 'ik-set-keys__all', `All keys (${o.rows.length})`);
    o.rows.slice(fold).forEach((r) => row(more, r));
  }
  return el;
}

/* ─── key hints: one quiet footer (kit 1.3.0) ────────────────────────────────────────────────────────────────────── */

/** One hint: the key as it is shown (one cap per chord: "⌘↵", "↑↓", "esc"), or a chord in Obsidian's way of writing
 *  it ("Mod+Enter", turned into the cap for this platform), and one or two words for what it does. */
export type KeyHint = { keys: string; label: string } | [string, string];

/** The most a footer shows (feedback, 4 Dec 2026: "too much in your face for just keyboard shortcuts"): the rest is in the
 *  command palette or behind one "more". */
export const HINTS_MAX = 3;

/** The hints a footer shows: at most three, each with a key and a label, in the order given (the most used first).
 *  A chord ("Mod+Enter") becomes its one cap for the platform; a cap already drawn ("⌘↵", "esc") stays. Pure. */
export function hintsOf(hints: KeyHint[], mac: boolean): Array<{ keys: string; label: string }> {
  return hints
    .map((h) => (Array.isArray(h) ? { keys: h[0], label: h[1] } : h))
    .filter((h) => h && h.keys && h.label)
    .slice(0, HINTS_MAX)
    .map((h) => ({ keys: /[A-Za-z]\+./.test(h.keys) ? chordCaps(h.keys, mac) : h.keys, label: h.label }));
}

/** The quiet key hints, the INKLINER x Raycast way: small muted key caps and a word or two, right-aligned, in one
 *  place (a thin footer of a picker, menu or panel, or the bottom right of an element), at most three. `bar: true`
 *  draws it as a footer bar with a hairline above; without it, it sits inline (the bottom right of a box). When the
 *  space is too narrow the last hints drop out (CSS only: no observer), the first one stays. Re-drawing the same host
 *  replaces its hints. Returns the footer element. */
export function keyHints(host: HTMLElement, o: { hints: KeyHint[]; bar?: boolean; cls?: string }): HTMLElement {
  const el = mk(host, 'div', `ik-hints${o.bar ? ' ik-hints--bar' : ''}${o.cls ? ` ${o.cls}` : ''}`);
  setHints(el, o.hints);
  return el;
}

/** Replaces the hints inside a footer `keyHints` made (when what the keys mean changes with the focus). */
export function setHints(el: HTMLElement, hints: KeyHint[]): void {
  el.textContent = '';
  for (const h of hintsOf(hints, isMac())) {
    const hint = mk(el, 'span', 'ik-hint');
    mk(hint, 'kbd', 'ik-key ik-key--quiet', h.keys);
    mk(hint, 'span', 'ik-hint__label', h.label);
  }
}

/** The key the Advanced fold's open state is kept under, per plugin (and per device: localStorage). */
export const advancedKey = (pluginId: string) => `icor-kit:settings-advanced:${pluginId}`;

/** The folded Advanced, closed the first time: folders, keys, programs, server details, intervals, formats, then
 *  "Debug logging" and "Reset …" last. Its open state is kept per plugin and device (localStorage, never data.json). */
export function advanced(page: HTMLElement, o: { pluginId: string; sub?: string; title?: string; open?: boolean }): { el: HTMLDetailsElement; body: HTMLElement } {
  const el = mk(page, 'details', 'ik-set-advanced');
  const sum = mk(el, 'summary', 'ik-set-advanced__summary');
  const words = mk(sum, 'span', 'ik-set-advanced__words');
  mk(words, 'span', 'ik-set-advanced__title', o.title ?? 'Advanced');
  mk(words, 'span', 'ik-set-advanced__sub', o.sub ?? 'Folders, keys, programs and logs');
  icon(mk(sum, 'span', 'ik-set-advanced__chev'), 'chevron-right').setAttribute('aria-hidden', 'true');
  const body = mk(el, 'div', 'ik-set-advanced__body');
  const store = (() => { try { return winOf(page).localStorage ?? null; } catch { return null; } })();
  const key = advancedKey(o.pluginId);
  // `open`: a fold that must show now (a connection's server details when the provider is "Other")
  try { el.open = o.open ?? store?.getItem(key) === 'open'; } catch { el.open = !!o.open; }
  el.addEventListener('toggle', () => { try { store?.setItem(key, el.open ? 'open' : 'closed'); } catch (e) { kitQuiet(e); /* private mode: it only forgets */ } });
  return { el, body };
}

/* ─── controls ───────────────────────────────────────────────────────────────────────────────────────────────────── */

/** A select: the ik-field well with a chevron. Options are 1 to 3 words; "(recommended)" stays on the one to pick. */
export function select(host: HTMLElement | KitSetting, o: { options: Array<[string, string]>; value: string; label?: string; onChange: (v: string) => unknown }): HTMLSelectElement {
  const wrap = mk(mountOf(host), 'div', 'ik-field ik-select');
  const sel = mk(wrap, 'select');
  for (const [v, l] of o.options) { const op = mk(sel, 'option', '', l); op.value = v; }
  sel.value = o.value;
  if (o.label) sel.setAttribute('aria-label', o.label);
  icon(mk(wrap, 'span', 'ik-select__chev'), 'chevron-down').setAttribute('aria-hidden', 'true');
  sel.addEventListener('change', () => { void o.onChange(sel.value); });
  return sel;
}

/** Whether a segmented control fits the 240 px control column (at most 3 options, short words); else it stacks
 *  under the label, so it never covers the subline. Pure. */
export function segFits(labels: string[], column = 240): boolean {
  if (labels.length > 3) return false;
  const width = 6 + labels.reduce((w, l) => w + 24 + l.length * 6.6, 0) + (labels.length - 1) * 2;
  return width <= column;
}

/* segmented(): in controls.ts since kit 1.8.0 (the kit's one segmented control); index.ts exports it as before. */

/** "Between 3 and 24.5 mm". */
export const rangeText = (min: number, max: number, unit?: string) => `Between ${min} and ${max}${unit ? ` ${unit}` : ''}`;
/** A number in its range, or null. Pure. */
export function numberIn(text: string, min = -Infinity, max = Infinity): number | null {
  const t = text.trim().replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  return n >= min && n <= max ? n : null;
}

/** A 96 px number field with its unit inside ("min", "days", "mm", "$"). Out of range, the edge turns --ik-bad and
 *  the row's subline says the range until the value is right again. */
export function numberField(host: HTMLElement | KitSetting, o: { value: number; unit?: string; min?: number; max?: number; step?: number; label?: string; onChange: (v: number) => unknown }): HTMLInputElement {
  const wrap = mk(mountOf(host), 'div', 'ik-field ik-set-number');
  const input = mk(wrap, 'input');
  input.type = 'text';
  input.inputMode = 'decimal';
  input.value = String(o.value);
  if (o.label) input.setAttribute('aria-label', o.label);
  if (o.unit) mk(wrap, 'span', 'ik-field__unit', o.unit);
  const desc = isSetting(host) ? host.descEl : null;
  const said = desc?.textContent ?? '';
  input.addEventListener('input', () => {
    const n = numberIn(input.value, o.min, o.max);
    wrap.classList.toggle('is-bad', n === null);
    input.setAttribute('aria-invalid', String(n === null));
    if (desc) { desc.textContent = n === null && o.min !== undefined && o.max !== undefined ? rangeText(o.min, o.max, o.unit) : said; desc.classList.toggle('is-bad', n === null); }
    if (n !== null) void o.onChange(n);
  });
  return input;
}

/** A time as HH:MM from what a person types: "8", "8:30", "8.30 pm", "20:15", "0830". Null when it is no time. Pure. */
export function parseTime(text: string): string | null {
  const m = /^(\d{1,2})(?:[:.]?(\d{2}))?(am|pm|a\.m\.|p\.m\.)?$/.exec(text.trim().toLowerCase().replace(/\s+/g, ''));
  if (!m?.[1]) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  const ap = m[3]?.charAt(0);
  if (min > 59) return null;
  if (ap) { if (h < 1 || h > 12) return null; h = (h % 12) + (ap === 'p' ? 12 : 0); }
  if (h > 23) return null;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

/** Two 72 px time fields with "–" between ("08:00 – 18:00"). Each takes "8", "8:30" or "8.30 pm" and writes HH:MM. */
export function timeRange(host: HTMLElement | KitSetting, o: { from: string; to: string; label?: string; onChange: (from: string, to: string) => unknown }): HTMLElement {
  const wrap = mk(mountOf(host), 'div', 'ik-set-time');
  let from = o.from, to = o.to;
  const field = (value: string, which: string, set: (v: string) => void) => {
    const f = mk(wrap, 'div', 'ik-field ik-set-time__field');
    const i = mk(f, 'input');
    i.type = 'text';
    i.value = value;
    i.setAttribute('aria-label', `${o.label ?? 'Time'}, ${which}`);
    i.addEventListener('change', () => {
      const v = parseTime(i.value);
      f.classList.toggle('is-bad', v === null);
      if (v === null) return;
      i.value = v;
      set(v);
      void o.onChange(from, to);
    });
    return i;
  };
  field(from, 'from', (v) => { from = v; });
  mk(wrap, 'span', 'ik-set-time__dash', '–').setAttribute('aria-hidden', 'true');
  field(to, 'to', (v) => { to = v; });
  return wrap;
}

/** The folders of the vault, for the folder picker. */
export function vaultFolders(app: object): string[] {
  const v = sapp(app).vault;
  const all = v?.getAllFolders?.(false)?.map((f) => f.path) ?? (v?.getAllLoadedFiles?.() ?? []).filter((f) => Array.isArray(f.children)).map((f) => f.path);
  return all.filter((p) => p && p !== '/').sort((a, b) => a.localeCompare(b));
}

/** Obsidian's own picker (FuzzySuggestModal) over the vault's folders. */
export function pickFolder(app: object, chosen: (path: string) => unknown, placeholder = 'Pick a folder'): void {
  const Modal = OB?.FuzzySuggestModal;
  if (!Modal) return;
  const folders = vaultFolders(app);
  const m = new (Modal as unknown as new (app: object) => KitFuzzyModal<string>)(app);
  m.getItems = () => folders;
  m.getItemText = (f: string) => f;
  m.onChooseItem = (f: string) => { void chosen(f); };
  m.setPlaceholder(placeholder);
  m.open();
}

const lastPart = (p: string) => p.split('/').filter(Boolean).pop() ?? p;

/** A folder: a field-looking button with a folder icon and the folder's own name (the whole path on hover). A click
 *  opens Obsidian's folder picker; "↺ Default" shows only when it differs from the default. Nobody types a path. */
export function folderPicker(host: HTMLElement | KitSetting, o: { app: object; value: string; defaultValue?: string; emptyText?: string; onChange: (path: string) => unknown }): HTMLElement {
  const wrap = mk(mountOf(host), 'div', 'ik-set-folder-wrap');
  const b = mk(wrap, 'button', 'ik-set-folder');
  b.type = 'button';
  icon(mk(b, 'span', 'ik-set-folder__icon'), 'folder').setAttribute('aria-hidden', 'true');
  const name = mk(b, 'span', 'ik-set-folder__name');
  const reset = btn(wrap, '↺ Default', 'ghost sm');
  reset.classList.add('ik-set-folder__reset');
  let value = o.value;
  const draw = () => {
    name.textContent = value ? lastPart(value) : o.emptyText ?? 'Pick a folder';
    b.classList.toggle('is-empty', !value);
    b.setAttribute('aria-label', value ? `Folder: ${value}. Change` : o.emptyText ?? 'Pick a folder');
    if (OB?.setTooltip) OB.setTooltip(b, value || (o.emptyText ?? '')); else b.title = value;
    hide(reset, o.defaultValue === undefined || value === o.defaultValue);
  };
  const set = (p: string) => { value = p; draw(); void o.onChange(p); };
  b.addEventListener('click', () => pickFolder(o.app, set));
  reset.addEventListener('click', () => set(o.defaultValue ?? ''));
  draw();
  return wrap;
}

/** A list of folders as chips, each with ×, and "Add folder". */
export function folderChips(host: HTMLElement | KitSetting, o: { app: object; values: string[]; onChange: (paths: string[]) => unknown }): HTMLElement {
  const wrap = mk(mountOf(host), 'div', 'ik-set-chips');
  let values = [...o.values];
  const draw = () => {
    wrap.textContent = '';
    for (const p of values) {
      const c = mk(wrap, 'span', 'ik-chip ik-set-chip');
      mk(c, 'span', '', lastPart(p));
      if (OB?.setTooltip) OB.setTooltip(c, p); else c.title = p;
      const x = mk(c, 'button', 'ik-set-chip__x');
      x.type = 'button';
      x.setAttribute('aria-label', `Remove ${p}`);
      icon(x, 'x');
      x.addEventListener('click', () => { values = values.filter((v) => v !== p); draw(); void o.onChange(values); });
    }
    btn(wrap, 'Add folder', 'ghost sm').addEventListener('click', () => pickFolder(o.app, (p) => {
      if (!values.includes(p)) { values = [...values, p]; draw(); void o.onChange(values); }
    }));
  };
  draw();
  return wrap;
}

/* ─── shortcuts ──────────────────────────────────────────────────────────────────────────────────────────────────── */

const MOD_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'OS', 'AltGraph', 'CapsLock']);
const KEY_NAMES: Record<string, string> = { ' ': 'Space', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Enter: 'Enter', Tab: 'Tab', Backspace: 'Backspace', Delete: 'Delete', Escape: 'Escape' };

/** A key press as a chord, "Mod+Shift+F" (Mod: ⌘ on a Mac, Ctrl elsewhere; Obsidian's way of writing it). Null for a
 *  modifier alone. Letters and digits come from the key's place, so ⌥N on a Mac is still N. Pure. */
export function chordOf(e: { key: string; code?: string; ctrlKey?: boolean; altKey?: boolean; shiftKey?: boolean; metaKey?: boolean }, mac: boolean): string | null {
  if (MOD_KEYS.has(e.key)) return null;
  const code = e.code ?? '';
  let key = /^Key([A-Z])$/.exec(code)?.[1] ?? /^Digit(\d)$/.exec(code)?.[1] ?? KEY_NAMES[e.key] ?? (e.key.length === 1 ? e.key.toUpperCase() : e.key);
  if (!key) return null;
  if (key === 'Dead') key = code || key;
  const mods: string[] = [];
  if (mac ? e.metaKey : e.ctrlKey) mods.push('Mod');
  if (mac && e.ctrlKey) mods.push('Ctrl');
  if (!mac && e.metaKey) mods.push('Meta');
  if (e.altKey) mods.push('Alt');
  if (e.shiftKey) mods.push('Shift');
  return [...mods, key].join('+');
}

const MAC_SIGNS: Record<string, string> = { Ctrl: '⌃', Alt: '⌥', Shift: '⇧', Mod: '⌘', Meta: '⌘', Up: '↑', Down: '↓', Left: '←', Right: '→', Enter: '↵', Backspace: '⌫', Delete: '⌦', Escape: 'esc', Tab: '⇥', Space: 'Space' };
const MAC_ORDER = ['Ctrl', 'Alt', 'Shift', 'Mod', 'Meta'];

/** A chord as the one key cap it is shown on: "⌃⌥N" on a Mac (⌃⌥⇧⌘, then the key), "Ctrl+Alt+N" elsewhere. Pure. */
export function chordCaps(chord: string, mac: boolean): string {
  const parts = chord.split('+').filter(Boolean);
  const key = parts.pop() ?? '';
  if (mac) {
    const mods = [...parts].sort((a, b) => MAC_ORDER.indexOf(a) - MAC_ORDER.indexOf(b));
    return mods.map((m) => MAC_SIGNS[m] ?? m).join('') + (MAC_SIGNS[key] ?? key);
  }
  const names: Record<string, string> = { Mod: 'Ctrl', Meta: 'Win' };
  const order = ['Mod', 'Ctrl', 'Meta', 'Alt', 'Shift'];
  return [...parts].sort((a, b) => order.indexOf(a) - order.indexOf(b)).map((m) => names[m] ?? m).concat(key).join('+');
}

const isMac = () => OB?.Platform?.isMacOS ?? false;

export interface HotkeyField { el: HTMLElement; value(): string | null; set(chord: string | null): void }

/** One field that shows the shortcut as one key cap (placeholder "Record shortcut"). A click records ("Press keys…",
 *  Escape cancels); a clear × sits inside. A conflict shows inline ("⌃⌥N is taken by another app. Pick another."),
 *  a suggestion as a ghost link ("Use ⌃⌥N"). */
export function hotkeyField(host: HTMLElement | KitSetting, o: { value: string | null; label?: string; placeholder?: string; suggest?: string; conflict?: (chord: string) => string | null; onChange: (chord: string | null) => unknown }): HotkeyField {
  const root = mk(mountOf(host), 'div', 'ik-set-hotkey-wrap');
  const field = mk(root, 'div', 'ik-field ik-set-hotkey');
  const rec = mk(field, 'button', 'ik-set-hotkey__keys');
  rec.type = 'button';
  const clear = mk(field, 'button', 'ik-set-hotkey__clear');
  clear.type = 'button';
  clear.setAttribute('aria-label', 'Clear shortcut');
  icon(clear, 'x');
  const msg = mk(root, 'div', 'ik-set-hotkey__msg');
  msg.setAttribute('role', 'status');
  let value = o.value, recording = false;
  const mac = isMac();
  const draw = () => {
    rec.textContent = '';
    field.classList.toggle('is-recording', recording);
    if (recording) rec.textContent = 'Press keys…';
    else if (value) mk(rec, 'span', 'ik-key', chordCaps(value, mac));
    else mk(rec, 'span', 'ik-set-hotkey__placeholder', o.placeholder ?? 'Record shortcut');
    rec.setAttribute('aria-label', `${o.label ?? 'Shortcut'}: ${recording ? 'press keys' : value ? chordCaps(value, mac) : 'none'}`);
    hide(clear, !value || recording);
    msg.textContent = '';
    const who = value && !recording ? o.conflict?.(value) : null;
    field.classList.toggle('is-bad', !!who);
    root.classList.toggle('is-bad', !!who);
    if (who) msg.textContent = `${chordCaps(value as string, mac)} is taken by ${who}. Pick another.`;
    else if (!value && !recording && o.suggest) {
      const s = o.suggest;
      const use = btn(msg, `Use ${chordCaps(s, mac)}`, 'ghost sm');
      use.classList.add('ik-set-hotkey__suggest');
      use.addEventListener('click', () => api.set(s));
    }
  };
  const api: HotkeyField = { el: root, value: () => value, set(c) { value = c; recording = false; draw(); void o.onChange(c); } };
  rec.addEventListener('click', () => { recording = !recording; draw(); });
  rec.addEventListener('blur', () => { if (recording) { recording = false; draw(); } });
  rec.addEventListener('keydown', (k) => {
    if (!recording) return;
    k.preventDefault();
    k.stopPropagation();
    if (k.key === 'Escape') { recording = false; draw(); return; }
    const c = chordOf(k, mac);
    if (c) api.set(c);
  });
  clear.addEventListener('click', () => api.set(null));
  draw();
  return api;
}

/* ─── days and lists ─────────────────────────────────────────────────────────────────────────────────────────────── */

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** The day picker: M T W T F S S chips (radius 6), each pressed or not. Days as JS numbers (0 Sunday … 6 Saturday). */
export function dayPicker(host: HTMLElement | KitSetting, o: { value: number[]; mondayFirst?: boolean; onChange: (days: number[]) => unknown }): HTMLElement {
  const wrap = mk(mountOf(host), 'div', 'ik-set-days');
  wrap.setAttribute('role', 'group');
  wrap.setAttribute('aria-label', 'Days');
  const on = new Set(o.value);
  const order = o.mondayFirst === false ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6, 0];
  for (const d of order) {
    const b = mk(wrap, 'button', 'ik-set-day', (DAY_NAMES[d] ?? '?').charAt(0));
    b.type = 'button';
    b.setAttribute('aria-label', DAY_NAMES[d] ?? '');
    b.setAttribute('aria-pressed', String(on.has(d)));
    b.addEventListener('click', () => {
      if (on.has(d)) on.delete(d); else on.add(d);
      b.setAttribute('aria-pressed', String(on.has(d)));
      void o.onChange(order.filter((x) => on.has(x)));
    });
  }
  return wrap;
}

export interface ListItem { name: string; sub?: string; icon?: string; status?: string; menu?: Action[] }

/** A list (folders, calendars, connectors, routines, profiles): 44 px rows with an icon, the name, a subline, the
 *  status and one "⋯" menu; "Add …" in the foot on the right. Over 8 items, the first 6 and "Show all (n)". An empty
 *  list is the compact empty state. Editing a complex item opens a dialog (the menu's job), never a nested form. */
export function list(host: HTMLElement, o: { items: ListItem[]; add?: Action; empty?: { title: string; text?: string; action?: Action }; max?: number }): HTMLElement {
  const el = mk(host, 'div', 'ik-set-list');
  const max = o.max ?? 8;
  if (!o.items.length && o.empty) { empty(el, o.empty); return el; }
  const rows = mk(el, 'div', 'ik-set-list__rows');
  const items = o.items.map((it) => {
    const r = mk(rows, 'div', 'ik-set-list__row');
    if (it.icon) icon(mk(r, 'span', 'ik-set-list__icon'), it.icon).setAttribute('aria-hidden', 'true');
    const main = mk(r, 'div', 'ik-set-list__main');
    mk(main, 'span', 'ik-set-list__name', it.name);
    if (it.sub) { mk(main, 'span', 'ik-set-list__sub', it.sub); r.classList.add('has-sub'); }
    if (it.status) mk(r, 'span', 'ik-set-list__status', it.status);
    if (it.menu?.length) {
      const m = mk(r, 'button', 'ik-icon-btn ik-set-list__menu');
      m.type = 'button';
      m.setAttribute('aria-label', `More for ${it.name}`);
      icon(m, 'more-horizontal');
      const acts = it.menu;
      m.addEventListener('click', (ev) => {
        const Menu = OB?.Menu;
        if (Menu) {
          const menu = new Menu();
          for (const a of acts) menu.addItem((i) => { i.setTitle(a.label); i.onClick(() => { void a.run(); }); });
          menu.showAtMouseEvent(ev);
        } else if (acts[0]) void acts[0].run();
      });
    }
    return r;
  });
  const foot = mk(el, 'div', 'ik-set-list__foot');
  if (items.length > max) {
    const shown = max - 2;
    items.slice(shown).forEach((r) => hide(r, true));
    const all = btn(foot, `Show all (${items.length})`, 'ghost sm');
    all.classList.add('ik-set-list__all');
    all.addEventListener('click', () => { items.forEach((r) => hide(r, false)); all.remove(); });
  }
  if (o.add) { const a = o.add; const b = btn(foot, a.label, 'ghost sm'); b.classList.add('ik-set-list__add'); b.addEventListener('click', () => { void a.run(); }); }
  if (!foot.childElementCount) foot.remove();
  return el;
}

/* ─── where keys are kept: one suite-wide setting ────────────────────────────────────────────────────────────────── */

export type KeyPlace = 'secret-storage' | 'env-file';
export interface KeyStore { where: KeyPlace; envFile: string }
/** This computer's ICOR for Life file (hidden, not synced by Obsidian): the suite settings every plugin shares. */
export const SUITE_FILE = '.icor-for-life/suite.json';
export const DEFAULT_ENV_FILE = '.icor-for-life/.env';
export const KEYS_EVENT = 'icor-kit:keys';

/** Obsidian's keychain (app.secretStorage, Obsidian 1.11.4 and newer) is there to use. */
export function keychainUsable(app: object): boolean {
  const s = sapp(app).secretStorage;
  return !!s && typeof s.getSecret === 'function' && typeof s.setSecret === 'function';
}

/** A key store made sound: the keychain only where it is usable (else the env file), an env file inside the vault. */
export function keyStoreFrom(app: object, v: unknown): KeyStore | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (o.where !== 'secret-storage' && o.where !== 'env-file') return null;
  const file = typeof o.envFile === 'string' && o.envFile.trim() && !o.envFile.includes('..') ? o.envFile.trim().replace(/^\/+/, '') : DEFAULT_ENV_FILE;
  return { where: o.where === 'secret-storage' && !keychainUsable(app) ? 'env-file' : o.where, envFile: file };
}

export const defaultKeyStore = (app: object): KeyStore => ({ where: keychainUsable(app) ? 'secret-storage' : 'env-file', envFile: DEFAULT_ENV_FILE });

/** Where keys are kept, for every ICOR plugin: the suite file's choice, else `fallback` (the plugin's own setting from
 *  before kit 1.1.0), else the keychain where Obsidian has one. */
export async function readKeyStore(app: object, fallback?: Partial<KeyStore> | null): Promise<KeyStore> {
  const a = sapp(app).vault?.adapter;
  try {
    if (a?.exists && a.read && (await a.exists(SUITE_FILE))) {
      const s = keyStoreFrom(app, (JSON.parse(await a.read(SUITE_FILE)) as Record<string, unknown>)?.keys);
      if (s) return s;
    }
  } catch (e) { kitQuiet(e); /* a broken suite file: the fallback */ }
  return keyStoreFrom(app, fallback ?? null) ?? defaultKeyStore(app);
}

/** Saves where keys are kept (the suite file keeps what else it holds) and tells every plugin (workspace event
 *  "icor-kit:keys"): each moves its own keys. */
export async function writeKeyStore(app: object, ks: KeyStore): Promise<KeyStore> {
  const sound = keyStoreFrom(app, ks) ?? defaultKeyStore(app);
  const a = sapp(app).vault?.adapter;
  if (!a?.write) throw new Error('ICOR kit: this vault cannot be written');
  let all: Record<string, unknown> = {};
  try { if (a.exists && a.read && (await a.exists(SUITE_FILE))) all = JSON.parse(await a.read(SUITE_FILE)) as Record<string, unknown>; } catch { all = {}; }
  const dir = SUITE_FILE.split('/').slice(0, -1).join('/');
  try { if (a.exists && a.mkdir && !(await a.exists(dir))) await a.mkdir(dir); } catch (e) { kitQuiet(e); /* it is there */ }
  await a.write(SUITE_FILE, `${JSON.stringify({ ...all, keys: sound }, null, 2)}\n`);
  sapp(app).workspace?.trigger?.(KEYS_EVENT, sound);
  return sound;
}

/** Calls `cb` when another plugin (or this one) changes where keys are kept, for as long as `owner` is loaded. */
export function onKeyStoreChange(app: object, owner: { registerEvent(ref: never): void }, cb: (ks: KeyStore) => unknown): void {
  const ref = sapp(app).workspace?.on?.(KEYS_EVENT, (ks) => { void cb(ks as KeyStore); });
  if (ref) owner.registerEvent(ref as never);
}

/** What Obsidian's keychain (Settings, Keychain: app.secretStorage) is called on the page (kit 1.1.3). */
export const KEYCHAIN_NAME = 'Obsidian\'s keychain';

/** "Obsidian's keychain", "A file in the vault: .icor-for-life/.env". */
export const keyStoreText = (ks: KeyStore) => (ks.where === 'secret-storage' ? KEYCHAIN_NAME : `A file in the vault: ${ks.envFile}`);

/** The "i" of the Keys row: where each place keeps the keys. */
export const KEYS_INFO = 'Every ICOR plugin keeps its keys in one place. Obsidian\'s keychain (Settings, Keychain) keeps them outside the vault and outside data.json. A file in the vault goes wherever the vault goes: keep it out of shared folders.';

/** The row for Advanced: "Keys · Obsidian's keychain", with the one choice every ICOR plugin follows. */
export function keysRow<S extends KitSetting = KitSetting>(container: HTMLElement, o: { app: object; current: KeyStore; onChange?: (ks: KeyStore) => unknown }): S {
  const s = setRow<S>(container, {
    name: 'Keys',
    sub: keyStoreText(o.current),
    info: KEYS_INFO,
  });
  const opts: Array<[string, string]> = [['env-file', 'A file in the vault']];
  if (keychainUsable(o.app)) opts.unshift(['secret-storage', KEYCHAIN_NAME]);
  select(s, {
    options: opts, value: o.current.where, label: 'Where keys are kept',
    onChange: async (v) => {
      const ks = await writeKeyStore(o.app, { ...o.current, where: v as KeyPlace });
      s.descEl.textContent = keyStoreText(ks);
      await o.onChange?.(ks);
    },
  });
  return s;
}

/* ─── Obsidian's settings search (kit 1.1.4) ───────────────────────────────────────────────────────────────────── */

/** One setting as Obsidian's settings search lists it: the name and subline the page shows (a COPY entry fits as it
 *  is; its other fields are ignored), more search words, and the control Obsidian draws in a search result: its own
 *  `SettingControl` ({ type: 'toggle', key }, { type: 'dropdown', key, options }, { type: 'text', key, validate }, …),
 *  read and written through the tab's getControlValue and setControlValue. Without a control the result names the
 *  setting. `visible` as Obsidian's (false: not listed this time). */
export interface SearchRow {
  name: string;
  sub?: string;
  aliases?: string[];
  control?: { type: string; key: string } & Record<string, unknown>;
  visible?: boolean | (() => boolean);
  /** kit 1.1.5: the block the row sits in ("Todoist"), so two rows of one name in two blocks stay two settings */
  group?: string;
  /** kit 1.1.5: an explicit id, when neither the name nor the group tells the row apart */
  id?: string;
  /** kit 1.1.5: of rows whose control is the same setting, the one the search lists (else the first) */
  primary?: boolean;
}

/** A setting definition as Obsidian 1.13+ reads it (`SettingDefinitionItem` in obsidian.d.ts), as far as this helper
 *  writes one. */
export interface SearchDefinition {
  /** Obsidian's own identity for a definition (kit 1.1.5): it keys a definition by `id`, else `ctrl:<control key>`,
   *  else `name:<name>`, and logs an error for every key it meets twice */
  id?: string;
  name: string;
  desc?: string;
  aliases?: string[];
  searchable?: boolean;
  visible?: boolean | (() => boolean);
  control?: SearchRow['control'];
  render?: () => void;
}

/** The class the tab carries while it holds the kit's page beside Obsidian's own rows (settings.css hides the rows). */
export const SEARCH_TAB_CLASS = 'ik-set-tab--search';

/** One setting as Obsidian's own definition: its name, its subline as the description, its search words, its control. */
export function searchDefinition(row: SearchRow): SearchDefinition {
  const d: SearchDefinition = { name: row.name };
  if (row.sub) d.desc = row.sub;
  if (row.aliases?.length) d.aliases = [...row.aliases];
  if (row.visible !== undefined) d.visible = row.visible;
  if (row.control) d.control = row.control;
  return d;
}

/** The kit's page, drawn into the tab beside Obsidian's rows: any page already there goes first (never Obsidian's
 *  rows), and the next frame draws it again when Obsidian's render cleared the tab after this ran. */
function drawSearchablePage(el: HTMLElement, draw: (containerEl: HTMLElement) => unknown): void {
  const pageIn = () => Array.from(el.children).find((c) => c.classList.contains('ik-set')) ?? null;
  const once = () => {
    pageIn()?.remove();
    el.classList.add('ik-set-tab', SEARCH_TAB_CLASS);
    void draw(el);
  };
  once();
  const win = winOf(el) as Window | null;
  win?.requestAnimationFrame?.(() => { if (!pageIn()) once(); });
}

/** Obsidian 1.13 and newer index only `getSettingDefinitions()` for the settings search, and draw the tab from it
 *  (`display()` is not called while there are definitions). This gives a tab both: first one definition that draws
 *  the kit's page (`draw`, the same function `display()` uses, which must not empty the container: Obsidian's rows
 *  are in it), then every setting as an ordinary definition under the same name and subline. In the tab only the page
 *  shows (settings.css hides Obsidian's rows); the search lists Obsidian's rows, which work as they are.
 *  Since kit 1.1.5 every definition has its own `id`, so Obsidian never meets one key twice: the row's `id`, else its
 *  `group` and name ("Todoist · Token"), else its name, numbered when it still repeats; and a setting shown in several
 *  blocks (rows with one control key) is listed once (searchRowsOnce).
 *
 *    getSettingDefinitions() { return searchableSettings(this, { name: 'Focus', draw: (el) => this.draw(el), rows }); }
 *    display() { this.containerEl.empty(); this.draw(this.containerEl); }   // Obsidian before 1.13
 */
export function searchableSettings(tab: { containerEl: HTMLElement }, o: { name: string; draw: (containerEl: HTMLElement) => unknown; rows: SearchRow[] }): SearchDefinition[] {
  const page: SearchDefinition = { id: 'ik-set-page', name: o.name, searchable: false, render: () => drawSearchablePage(tab.containerEl, o.draw) };
  const used = new Set<string>([settingKey(page, 0)]);
  const rows = searchRowsOnce(o.rows).map((row) => {
    const d = searchDefinition(row);
    const base = row.id ?? (row.group ? `${row.group} · ${row.name}` : row.name);
    let id = base;
    for (let n = 2; used.has(`id:${id}`); n++) id = `${base} #${n}`;
    used.add(`id:${id}`);
    return { id, ...d };
  });
  return [page, ...rows];
}

/** Rows whose control is the same setting (one switch shown in several blocks) as one row (kit 1.1.5): the row marked
 *  `primary`, else the first, with the others' names and search words as its search words, listed while any of them
 *  is. Rows without a control stay as they are. Pure. */
export function searchRowsOnce(rows: SearchRow[]): SearchRow[] {
  const byKey = new Map<string, SearchRow[]>();
  for (const r of rows) if (r.control) byKey.set(r.control.key, [...(byKey.get(r.control.key) ?? []), r]);
  const out: SearchRow[] = [];
  for (const r of rows) {
    if (!r.control) { out.push(r); continue; }
    const same = byKey.get(r.control.key) ?? [r];
    const keep = same.find((x) => x.primary) ?? same[0];
    if (r !== keep) continue;
    if (same.length === 1) { out.push(r); continue; }
    const words: string[] = [];
    for (const x of same) for (const w of [x.name, ...(x.aliases ?? [])]) if (w !== keep.name && !words.includes(w)) words.push(w);
    const shown = (x: SearchRow) => (x.visible === undefined ? true : typeof x.visible === 'function' ? x.visible() : x.visible);
    const merged: SearchRow = { ...keep, aliases: words };
    if (same.every((x) => x.visible !== undefined)) merged.visible = () => same.some(shown);
    else delete merged.visible;
    out.push(merged);
  }
  return out;
}

/** The key Obsidian gives a setting definition when it draws a tab (kit 1.1.5; its own rule): a page by its name, else
 *  `id:<id>`, `ctrl:<control key>`, `name:<name>`, or the item's place. Two definitions with one key make Obsidian log
 *  "duplicate setting key" as an error. Pure. */
export function settingKey(d: { id?: string; name?: string; control?: { key: string }; type?: string }, index: number): string {
  if (d.type === 'page') return `page:${d.name ?? index}`;
  if (d.id) return `id:${d.id}`;
  if (d.control) return `ctrl:${d.control.key}`;
  if (d.name) return `name:${d.name}`;
  return `item#${index}`;
}

/** The keys that more than one definition has, at the top level and inside each group (kit 1.1.5). Empty when Obsidian
 *  will log nothing. A plugin's test: `assert.deepEqual(duplicateSettingKeys(tab.getSettingDefinitions()), [])`. */
export function duplicateSettingKeys(defs: ReadonlyArray<{ id?: string; name?: string; type?: string; heading?: unknown; control?: { key: string }; items?: unknown }>): string[] {
  const dup: string[] = [];
  const seen = new Set<string>();
  defs.forEach((d, i) => {
    const label = typeof d.id === 'string' ? d.id : typeof d.heading === 'string' ? d.heading : `#${i}`;
    const k = d.type === 'group' || d.type === 'list' ? `${d.type}:${label}` : settingKey(d, i);
    if (seen.has(k)) { if (!dup.includes(k)) dup.push(k); } else seen.add(k);
    if (Array.isArray(d.items)) for (const k2 of duplicateSettingKeys(d.items as Parameters<typeof duplicateSettingKeys>[0])) if (!dup.includes(k2)) dup.push(k2);
  });
  return dup;
}

/* ─── words ──────────────────────────────────────────────────────────────────────────────────────────────────────── */

/** Words that never appear outside Advanced or an "i" (INKLINER settings review, "Words"). */
export const SETTINGS_JARGON: ReadonlyArray<[string, RegExp]> = [
  ['env', /\benv\b/i], ['data.json', /data\.json/i], ['keychain id', /keychain id/i], ['CLI', /\bCLI\b/], ['PATH', /\bPATH\b/],
  ['runtime', /\bruntime\b/i], ['schema', /\bschema\b/i], ['_System', /_System/], ['IMAP', /\bIMAP\b/i], ['TLS', /\bTLS\b/],
  ['iCal', /\biCal\b/i], ['ICS', /\bICS\b/], ['webcal', /\bwebcal\b/i], ['client ID', /client ID/i], ['moment tokens', /moment tokens?/i],
  ['SVG', /\bSVG\b/], ['JSON', /\bJSON\b/], ['Electron', /\bElectron\b/], ['WebGL', /\bWebGL\b/i], ['DOM', /\bDOM\b/], ['pty', /\bpty\b/i],
  ['chords', /\bchords?\b/i], ['subtree', /\bsubtrees?\b/i], ['outdent', /\boutdent/i],
];
/** The jargon in a text (a label, a subline): the words a member should not meet outside Advanced or an "i". Pure. */
export function jargonIn(text: string): string[] {
  return SETTINGS_JARGON.filter(([, re]) => re.test(text)).map(([w]) => w);
}
