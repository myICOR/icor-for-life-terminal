/* ICOR kit 1.14.0, copied from icor-for-life-objects/kit by kit/sync.mjs. Do not edit this copy: change kit/ in ICOR Objects, then sync. */
/* The kit's controls (kit 1.8.0, ICOR-70): one segmented control and the work-state glyphs every ICOR plugin draws the
 * same way. Feedback, 5 Dec 2026, on Focus's Today/Map/List and the Planner tray's tabs: "tabs like this are not properly
 * INKLINERL designed yet ... ensure that all the designs are properly refactored and use common tokens".
 *
 *   segmentedControl(parent, { label, options: [{ value, label, icon?, key?, count?, disabled? }], value, onChange })
 *       2 to 4 views or filters worth seeing at once (more than four: chips, or `scroll`). The look is INKLINE's plugin
 *       kit .ik-seg (plugin kit 2.2.0, bundled in every plugin): a hairline track, the chosen segment a flat soft fill
 *       (no raised shadow, rule 18), 32 px under a mouse and 44 px on touch (rule 11), our own look (rule 21).
 *       - role: 'tablist' (views; each segment role=tab, aria-selected, aria-controls when `controls` is given) or
 *         'radiogroup' (a filter or a setting; role=radio, aria-checked). Default: tablist.
 *       - Roving focus: one tab stop (the chosen segment); ← → (and ↑ ↓ in a radiogroup) move and choose, Home and End,
 *         disabled segments are skipped. A redraw after a choice keeps the focus on the chosen segment (`id`).
 *       - Keys are quiet hints (rule 10): `key` goes into aria-keyshortcuts and the segment's tooltip ("Week · W"),
 *         never a digit glued to the label. The plugin handles the key itself; the kit claims none.
 *       - Icon-only (`icons: true`, or an option with `iconOnly`): square segments, the label for screen readers and
 *         on hover (Obsidian's tooltip reads aria-label).
 *       - A count is a quiet figure after the label (`count`), tabular.
 *     Returns { el, value(), set(value), focus() }; set() changes the choice without calling onChange.
 *   statusGlyph(el, state, { title? })
 *       A work state's glyph (status-glyphs.js's seven, INKLINE feat/inklinerl 4b95a80): captured, open (planned),
 *       started, paused, done, logged (done and reviewed), dropped; 'waiting' draws paused. Only done has a colour
 *       (--ik-state-done, green); the rest are the text greys by shape (rules 21-22).
 * Pure helpers for tests: segStep, segKeyTip, workStateOf. */
import { docOf, drawIcon, segFits, winOf, type KitSetting } from './settings';
import { kitStatus, type WorkState } from './daily';
import { mainWin } from './context';

export interface SegOption {
  value: string;
  label: string;
  /** A Lucide icon before the label (or alone, with iconOnly / icons). */
  icon?: string;
  iconOnly?: boolean;
  /** The key the plugin handles for this segment ("W", "Mod+1"): a quiet hint, never drawn beside the label. */
  key?: string;
  /** A quiet figure after the label (a filter's count). */
  count?: string | number;
  /** The tooltip, when it should say more than the label ("Look back from today"). */
  tip?: string;
  disabled?: boolean;
  /** Extra classes on the segment (a plugin's own hook for tests and its keys). */
  cls?: string;
}
export interface SegSpec {
  /** What the control chooses ("Planner views"): its accessible name. */
  label: string;
  options: SegOption[];
  value: string | null;
  onChange: (value: string, ev: Event) => unknown;
  role?: 'tablist' | 'radiogroup';
  /** Every segment icon-only. */
  icons?: boolean;
  /** 'sm': 28 px, for a bar inside a panel head. */
  size?: 'md' | 'sm';
  /** The segments share the whole width. */
  fill?: boolean;
  /** Too many words for the width: it scrolls sideways. */
  scroll?: boolean;
  /** Stable id: a redraw after a keyboard choice puts the focus back on the chosen segment. */
  id?: string;
  /** Extra classes on the track. */
  cls?: string;
  /** For a tablist: the id prefix of the panels (`${controls}-${value}`). */
  controls?: string;
  /** Arrow keys move the focus only; Enter or Space chooses (a view that is slow to draw). Default: arrows choose. */
  manual?: boolean;
}
export interface SegHandle { el: HTMLElement; value(): string | null; set(value: string | null): void; focus(): void }

/** The next segment for an arrow key, skipping disabled ones; -1 when none. Pure. */
export function segStep(i: number, disabled: boolean[], key: string): number {
  const n = disabled.length;
  if (!n) return -1;
  const ok = (j: number) => j >= 0 && j < n && !disabled[j];
  if (key === 'Home') { for (let j = 0; j < n; j++) if (ok(j)) return j; return -1; }
  if (key === 'End') { for (let j = n - 1; j >= 0; j--) if (ok(j)) return j; return -1; }
  const d = key === 'ArrowRight' || key === 'ArrowDown' ? 1 : key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 0;
  if (!d) return -1;
  for (let k = 1; k <= n; k++) { const j = (((i < 0 ? (d > 0 ? -1 : 0) : i) + d * k) % n + n) % n; if (ok(j)) return j; }
  return -1;
}
/** The tooltip of a segment: its tip or label, then its key after a middle dot ("Week · W"). Pure. */
export function segKeyTip(label: string, key?: string, tip?: string): string {
  const k = (key ?? '').trim();
  return k ? `${tip || label} · ${k.replace(/^Mod\+/i, isMac() ? '⌘' : 'Ctrl+')}` : (tip || label);
}
const isMac = () => { try { return /Mac|iPhone|iPad/.test(mainWin()?.navigator?.platform ?? ''); } catch { return false; } };

let segUid = 0;
/** Where a redraw after a keyboard choice puts the focus: the control's id, and until when (ms). */
const refocus: { id: string; until: number } = { id: '', until: 0 };

export function segmentedControl(parent: HTMLElement, spec: SegSpec): SegHandle {
  const doc = docOf(parent);
  const role = spec.role ?? 'tablist';
  const itemRole = role === 'tablist' ? 'tab' : 'radio';
  const on = role === 'tablist' ? 'aria-selected' : 'aria-checked';
  const el = doc.createElement('div');
  el.className = ['ik-seg', spec.icons ? 'ik-seg--icons' : '', spec.size === 'sm' ? 'ik-seg--sm' : '', spec.fill ? 'ik-seg--fill' : '', spec.scroll ? 'ik-seg--scroll' : '', spec.cls ?? ''].filter(Boolean).join(' ');
  el.setAttribute('role', role);
  // named through a hidden label, not aria-label: Obsidian shows an aria-label as a tooltip over the whole track
  const nameEl = doc.createElement('span');
  nameEl.id = `ik-seg-${++segUid}`;
  nameEl.hidden = true;
  nameEl.textContent = spec.label;
  el.appendChild(nameEl);
  el.setAttribute('aria-labelledby', nameEl.id);
  if (spec.id) el.dataset.segId = spec.id;
  parent.appendChild(el);
  let value = spec.value;
  const buttons: HTMLButtonElement[] = [];
  for (const o of spec.options) {
    const b = doc.createElement('button');
    b.type = 'button';
    const iconOnly = !!(spec.icons || o.iconOnly) && !!o.icon;
    b.className = ['ik-seg__opt', iconOnly ? 'ik-seg__opt--icon' : '', o.cls ?? ''].filter(Boolean).join(' ');
    b.setAttribute('role', itemRole);
    b.dataset.value = o.value;
    if (o.icon) { const i = doc.createElement('span'); i.className = 'ik-seg__icon'; i.setAttribute('aria-hidden', 'true'); b.appendChild(i); drawIcon(i, o.icon); }
    const l = doc.createElement('span');
    l.className = 'ik-seg__label';
    l.textContent = o.label;
    b.appendChild(l);
    if (o.count !== undefined && o.count !== '') { const c = doc.createElement('span'); c.className = 'ik-seg__count'; c.textContent = String(o.count); b.appendChild(c); }
    if (o.key) b.setAttribute('aria-keyshortcuts', o.key);
    // icon-only: Obsidian's tooltip reads aria-label (the name); with words, a quiet native tooltip with the key
    if (iconOnly) { b.setAttribute('aria-label', o.tip || o.label); if (o.key) b.title = segKeyTip(o.label, o.key, o.tip); }
    else if (o.key || o.tip) b.title = segKeyTip(o.label, o.key, o.tip);
    if (o.disabled) b.setAttribute('aria-disabled', 'true');
    if (role === 'tablist' && spec.controls) b.setAttribute('aria-controls', `${spec.controls}-${o.value}`);
    b.addEventListener('click', (ev) => choose(o.value, ev));
    el.appendChild(b);
    buttons.push(b);
  }
  const paint = () => {
    const at = buttons.findIndex((b) => b.dataset.value === value);
    const stop = at >= 0 ? at : buttons.findIndex((b) => b.getAttribute('aria-disabled') !== 'true');
    buttons.forEach((b, i) => {
      const sel = b.dataset.value === value;
      b.setAttribute(on, String(sel));
      b.classList.toggle('is-sel', sel);
      b.tabIndex = i === stop ? 0 : -1;
    });
  };
  const choose = (v: string, ev: Event) => {
    const b = buttons.find((x) => x.dataset.value === v);
    if (!b || b.getAttribute('aria-disabled') === 'true') return;
    const changed = v !== value;
    value = v;
    paint();
    if (spec.id && ev.type === 'keydown') { refocus.id = spec.id; refocus.until = Date.now() + 1500; }
    if (changed) void spec.onChange(v, ev);
  };
  el.addEventListener('keydown', (ev) => {
    // a host that handled the key first (an Obsidian Scope) keeps it; a tablist moves sideways only, so ↓ can lead
    // into the panel below it
    if (ev.defaultPrevented || ev.altKey || ev.metaKey || ev.ctrlKey) return;
    if (role === 'tablist' && (ev.key === 'ArrowUp' || ev.key === 'ArrowDown')) return;
    const i = buttons.indexOf(doc.activeElement as HTMLButtonElement);
    if (i < 0) return;
    if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ev.stopPropagation(); choose(buttons[i]?.dataset.value ?? '', ev); return; }
    const n = segStep(i, buttons.map((b) => b.getAttribute('aria-disabled') === 'true'), ev.key);
    if (n < 0) return;
    ev.preventDefault();
    ev.stopPropagation();
    buttons.forEach((b, j) => { b.tabIndex = j === n ? 0 : -1; });
    const to = buttons[n];
    if (!to) return;
    to.focus();
    if (!spec.manual) choose(to.dataset.value ?? '', ev);
  });
  // the track itself forwards the focus to the chosen segment (a form that focuses its fields in turn)
  el.tabIndex = -1;
  el.addEventListener('focus', () => { buttons.find((b) => b.tabIndex === 0)?.focus(); });
  paint();
  // a redraw right after a keyboard choice: the focus comes back to the chosen segment
  if (spec.id && refocus.id === spec.id && Date.now() < refocus.until) {
    refocus.id = '';
    const put = () => { const b = buttons.find((x) => x.tabIndex === 0); if (b && b.isConnected) b.focus(); };
    try { winOf(parent).requestAnimationFrame(put); } catch { put(); }
  }
  return {
    el,
    value: () => value,
    set(v) { value = v; paint(); },
    focus() { buttons.find((b) => b.tabIndex === 0)?.focus(); },
  };
}

/* ─── work states ───────────────────────────────────────────────────────────────────────────────────────────────── */

export type WorkStateName = WorkState | 'waiting';
/** A state name as the glyphs know it: waiting is paused (a dashed ring); anything unknown is open. Pure. */
export function workStateOf(state: string | null | undefined): WorkState {
  const s = String(state ?? '');
  if (s === 'waiting') return 'paused';
  return (['captured', 'open', 'started', 'paused', 'done', 'logged', 'dropped'] as string[]).includes(s) ? (s as WorkState) : 'open';
}
/** A work state's glyph into `el`: svg.ik-status.ik-status--<state>, 14 px, coloured by --ik-state-<state>. */
export function statusGlyph(el: HTMLElement, state: string, o: { title?: string } = {}): SVGSVGElement {
  return kitStatus(el, workStateOf(state), o.title);
}

/* ─── the settings page's segmented row (kit 1.1.0; drawn with the one control since kit 1.8.0) ─────────────────── */

const isSettingHost = (h: HTMLElement | KitSetting): h is KitSetting => !!(h as KitSetting).controlEl && !!(h as KitSetting).settingEl;
/** A segmented control for 2 to 4 options worth seeing at once. In a row too wide for the column, the row stacks.
 *  Kit 1.8.0: the kit's one segmented control (controls.ts), a radiogroup with roving focus and arrow keys. */
export function segmented(host: HTMLElement | KitSetting, o: { options: Array<[string, string]>; value: string; label?: string; onChange: (v: string) => unknown }): HTMLElement {
  if (isSettingHost(host) && !segFits(o.options.map(([, l]) => l))) host.settingEl.classList.add('ik-set-row--stack');
  return segmentedControl((isSettingHost(host) ? host.controlEl : host), {
    label: o.label ?? 'Choose one', role: 'radiogroup', cls: 'ik-set-seg', value: o.value,
    options: o.options.map(([value, label]) => ({ value, label })),
    onChange: (v) => o.onChange(v),
  }).el;
}
