/* The settings tab, on the ICOR kit's settings page (src/icor-kit), drawn
 * from the table in definitions.ts. Page order: the header; Start here; Look;
 * Keyboard; Profiles (a list, each profile edited in a dialog); Advanced,
 * folded and last. INKLINER settings review, Terminal (T1 to T5).
 *
 * Obsidian 1.13+ draws a tab that declares getSettingDefinitions() from them,
 * not through display(), and indexes only them for its settings search. Since
 * 1.2.1 (ICOR kit 1.1.4, searchableSettings) the tab declares both: first one
 * definition that draws the kit's page (drawPage, which never empties the
 * tab), then every setting the page shows under the same name and subline,
 * with Obsidian's control on the same key, written through set() as the page
 * writes it. display() draws the page alone on Obsidian before 1.13.
 *
 * Settings code draws through the element (el.doc, el.win), never the global
 * document or window. */

import { FuzzySuggestModal, Menu, Modal, Platform, PluginSettingTab, Setting, setIcon } from 'obsidian';
import type { App } from 'obsidian';
import process from 'node:process';
import {
  advanced, chordCaps, group, header, hotkeyField, list, numberField, searchableSettings, select, setRow, settingsPage, toggleRow, useObsidian,
} from '../icor-kit/settings';
import type { KitObsidian, KitSetting, ListItem } from '../icor-kit/settings';
import { INK_PLUGIN_NAME } from '../constants';
import type TerminalPlugin from '../main';
import { formatArgs, loginShellProfile, profileId } from '../profiles';
import type { ShellProfile } from '../profiles';
import {
  COPY, PLUGIN_LINKS, copyOf, extraKeys, fromKitChord, joinKeys, lineHeightOptions, passthroughSub, pythonSub, rowsIn, searchRows, SETTING_ROWS, toKitChord,
} from './definitions';
import type { SettingRow } from './definitions';
import type { TerminalSettings } from './model';
import { ProfileDialog } from './ProfileDialog';

/* No setTooltip: the floor is 1.7.2 and this d.ts dates it 1.13.0; the kit then
   shows a folder's whole path in the element's title instead. */
useObsidian({ Setting, Modal, setIcon, Menu, Platform, FuzzySuggestModal: FuzzySuggestModal as unknown as KitObsidian['FuzzySuggestModal'] });

/* A profile's line in the list: what it runs. */
export function profileSub(p: ShellProfile): string {
  const command = p.command || COPY.loginShell;
  const args = formatArgs(p.args);
  return args ? `${command} ${args}` : command;
}

export class TerminalSettingsTab extends PluginSettingTab {
  constructor(app: App, private readonly plugin: TerminalPlugin) {
    super(app, plugin);
  }

  private get platform(): string {
    return process.platform;
  }

  /* Obsidian 1.13 and newer: the page, and every setting beside it for the settings search (ICOR kit 1.1.4). */
  override getSettingDefinitions(): ReturnType<PluginSettingTab['getSettingDefinitions']> {
    const mac = Platform.isMacOS;
    const rows = searchRows(this.plugin.settings, this.platform, (c) => chordCaps(c, mac), this.plugin.pythonExecutable());
    return searchableSettings(this, { name: COPY.head.title, draw: (el: HTMLElement) => this.drawPage(el), rows }) as ReturnType<PluginSettingTab['getSettingDefinitions']>;
  }

  override getControlValue(key: string): unknown {
    const value = (this.plugin.settings as unknown as Record<string, unknown>)[key];
    return key === 'lineHeight' ? String(value) : value;
  }

  /* A change from a search result, through set(), as the page's controls write it. */
  override async setControlValue(key: string, value: unknown): Promise<void> {
    const row = SETTING_ROWS.find((r) => r.key === key && r.kind !== 'hotkeys' && r.kind !== 'profiles');
    if (row) await this.set(row.key, row.key === 'lineHeight' ? Number(value) : value);
  }

  /* Obsidian before 1.13: the page alone. */
  override display(): void {
    this.containerEl.empty();
    this.drawPage(this.containerEl);
  }

  /* The page again, in place: on Obsidian 1.13+ its rows for the search stay in the tab. */
  redraw(): void {
    const el = this.containerEl;
    Array.from(el.children).find((c) => c.classList.contains('ik-set'))?.remove();
    this.drawPage(el);
  }

  /* The page, into the tab (never emptying it: on Obsidian 1.13+ its own rows for the search are there too). */
  drawPage(containerEl: HTMLElement): void {
    const page = settingsPage(containerEl, INK_PLUGIN_NAME);
    const s = this.plugin.settings;

    header(page, { ...COPY.head, icon: 'terminal', version: this.plugin.manifest.version, links: PLUGIN_LINKS });

    const start = group(page, COPY.start);
    for (const row of rowsIn('start', this.platform)) this.control(start.body, row, s);

    const look = group(page, COPY.look);
    for (const row of rowsIn('look', this.platform)) this.control(look.body, row, s);

    const keyboard = group(page, COPY.keyboard);
    for (const row of rowsIn('keyboard', this.platform)) this.control(keyboard.body, row, s);

    const profiles = group(page, { name: COPY.profiles.name, lede: COPY.profiles.lede });
    this.profileList(profiles.body);

    const adv = advanced(page, { pluginId: INK_PLUGIN_NAME, sub: COPY.advanced.sub });
    for (const g of ['drawing', 'programs', 'windows'] as const) {
      const rows = rowsIn('advanced', this.platform).filter((r) => r.group === g);
      if (!rows.length) continue;
      const box = group(adv.body, COPY[g]);
      for (const row of rows) this.control(box.body, row, s);
    }
  }

  /* One setting's row, by its kind. */
  private control(body: HTMLElement, row: SettingRow, s: TerminalSettings): void {
    const copy = copyOf(row.key);
    const value = (s as unknown as Record<string, unknown>)[row.key];
    switch (row.kind) {
      case 'toggle':
        toggleRow<Setting>(body, { ...copy, value: value === true, onChange: (v) => this.set(row.key, v) });
        return;
      case 'select': {
        const options = row.key === 'lineHeight' ? lineHeightOptions(Number(value)) : row.options ?? [];
        select(setRow<KitSetting>(body, copy), {
          options, value: String(value), label: copy.name,
          onChange: (v) => this.set(row.key, row.key === 'lineHeight' ? Number(v) : v),
        });
        return;
      }
      case 'number':
        numberField(setRow<KitSetting>(body, copy), {
          value: Number(value), label: copy.name, ...(row.unit ? { unit: row.unit } : {}), ...(row.min !== undefined ? { min: row.min } : {}), ...(row.max !== undefined ? { max: row.max } : {}),
          onChange: (v) => this.set(row.key, v),
        });
        return;
      case 'text': {
        const r = setRow<Setting>(body, row.key === 'pythonPath' ? { ...copy, sub: pythonSub(this.plugin.pythonExecutable()) } : copy);
        r.addText((t) => {
          if (row.placeholder) t.setPlaceholder(row.placeholder);
          t.setValue(typeof value === 'string' ? value : '');
          t.inputEl.title = t.getValue();
          t.inputEl.setAttr('aria-label', copy.name);
          t.onChange((v) => {
            t.inputEl.title = v;
            void this.set(row.key, v);
          });
        });
        return;
      }
      case 'textarea': {
        const r = setRow<Setting>(body, { ...copy, stack: true, cls: 'ict-set-textarea' });
        r.addTextArea((t) => {
          if (row.placeholder) t.setPlaceholder(row.placeholder);
          t.setValue(typeof value === 'string' ? value : '');
          t.inputEl.rows = 3;
          t.inputEl.setAttr('aria-label', copy.name);
          t.onChange((v) => void this.set(row.key, v));
        });
        return;
      }
      case 'hotkeys':
        this.hotkeys(body, typeof value === 'string' ? value : '');
        return;
      default:
        return;
    }
  }

  /* "Keys that stay with Obsidian" (T4): the keys that always stay, then one
     recorder per key the member added and one empty recorder to add another.
     data.json keeps them as before, one per line in Obsidian's notation. */
  private hotkeys(body: HTMLElement, raw: string): void {
    const mac = Platform.isMacOS;
    setRow(body, { ...COPY.passthrough, sub: passthroughSub(this.platform, (c) => chordCaps(c, mac)) });
    const keys: (string | null)[] = extraKeys(raw);
    const save = async (redraw: boolean): Promise<void> => {
      await this.set('passthroughKeys', joinKeys(keys));
      if (redraw) this.redraw();
    };
    keys.forEach((k, i) => {
      hotkeyField(setRow<KitSetting>(body, COPY.extraKey), {
        value: k ? toKitChord(k) : null, label: COPY.extraKey.name,
        onChange: (chord) => {
          keys[i] = chord ? fromKitChord(chord) : null;
          void save(chord === null);
        },
      });
    });
    hotkeyField(setRow<KitSetting>(body, COPY.addKey), {
      value: null, label: COPY.addKey.name,
      onChange: (chord) => {
        if (!chord) return;
        keys.push(fromKitChord(chord));
        void save(true);
      },
    });
  }

  /* The profiles as a list (T1): one line each, the default marked, a menu to
     edit or make it the default; "Add profile" in its foot. Editing opens a
     dialog, never a form inside the card; Remove is in the dialog, where it
     asks in place. */
  private profileList(body: HTMLElement): void {
    const s = this.plugin.settings;
    const items: ListItem[] = s.profiles.map((p) => ({
      name: p.name,
      sub: profileSub(p),
      icon: 'terminal',
      ...(p.id === s.defaultProfile ? { status: COPY.isDefault } : {}),
      menu: [
        { label: COPY.menu.edit, run: () => this.edit(p, false) },
        ...(p.id === s.defaultProfile ? [] : [{ label: COPY.menu.makeDefault, run: () => this.set('defaultProfile', p.id).then(() => this.redraw()) }]),
      ],
    }));
    list(body, { items, add: { label: COPY.addProfile, run: () => this.add() } });
  }

  private add(): void {
    const taken = this.plugin.settings.profiles.map((x) => x.id);
    const fresh: ShellProfile = { ...loginShellProfile(), id: profileId('profile', taken), name: 'New profile', args: [] };
    this.plugin.settings.profiles.push(fresh);
    void this.plugin.saveSettings().then(() => this.edit(fresh, true));
  }

  private edit(p: ShellProfile, isNew: boolean): void {
    const found = this.plugin.settings.profiles.find((x) => x.id === p.id) ?? p;
    new ProfileDialog(this.app, {
      profile: found,
      isNew,
      canRemove: found.id !== loginShellProfile().id,
      save: () => this.plugin.saveSettings(),
      remove: () => this.remove(found),
      closed: () => this.redraw(),
    }).open();
  }

  private async remove(p: ShellProfile): Promise<void> {
    const s = this.plugin.settings;
    s.profiles = s.profiles.filter((x) => x.id !== p.id);
    await this.plugin.saveSettings();
    this.redraw();
  }

  /* Writes one setting; saveSettings normalises it and applies it to every
     open terminal. */
  async set(key: keyof TerminalSettings, value: unknown): Promise<void> {
    Object.assign(this.plugin.settings, { [key]: value });
    await this.plugin.saveSettings();
  }
}

export type { TerminalSettings };
