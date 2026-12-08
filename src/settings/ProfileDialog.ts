/* One shell profile, edited in a dialog (INKLINER settings review, T1): the
 * profile's rows on the ICOR kit's page inside Obsidian's own Modal, the
 * environment in a folded Advanced, Remove as a quiet button that asks in
 * place, and Done. Every change is saved as it is made, as the profile cards
 * did before; closing the dialog draws the settings tab again. */

import { Modal, Setting } from 'obsidian';
import type { App } from 'obsidian';
import { advanced, confirmInPlace, group, select, setRow, settingsPage } from '../icor-kit/settings';
import type { KitSetting } from '../icor-kit/settings';
import { INK_PLUGIN_NAME } from '../constants';
import { formatArgs, formatEnvLines, parseArgs, parseEnvLines } from '../profiles';
import type { CwdRule, ShellProfile } from '../profiles';
import { COPY, CWD_OPTIONS } from './definitions';

export interface ProfileDialogSpec {
  profile: ShellProfile;
  isNew: boolean;
  canRemove: boolean;
  save: () => Promise<void>;
  remove: () => Promise<void>;
  closed: () => void;
}

const D = COPY.dialog;

export class ProfileDialog extends Modal {
  constructor(app: App, private readonly spec: ProfileDialogSpec) {
    super(app);
  }

  override onOpen(): void {
    const p = this.spec.profile;
    const save = (): void => void this.spec.save();
    this.modalEl.addClass('ict-set-dialog');
    this.titleEl.setText(this.spec.isNew ? D.add : D.edit);
    this.contentEl.empty();
    const page = settingsPage(this.contentEl, INK_PLUGIN_NAME);

    const box = group(page, { name: D.group });
    const text = (copy: { name: string; sub: string }, value: string, set: (v: string) => void, placeholder?: string): Setting => {
      const row = setRow<Setting>(box.body, copy);
      row.addText((t) => {
        if (placeholder) t.setPlaceholder(placeholder);
        t.setValue(value);
        t.inputEl.title = value;
        t.inputEl.setAttr('aria-label', copy.name);
        t.onChange((v) => {
          t.inputEl.title = v;
          set(v);
          save();
        });
      });
      return row;
    };
    text(D.name, p.name, (v) => { p.name = v.trim() || p.name; });
    text(D.command, p.command, (v) => { p.command = v.trim(); }, COPY.loginShell);
    text(D.args, formatArgs(p.args), (v) => { p.args = parseArgs(v); });
    let fixed: Setting | null = null;
    select(setRow<KitSetting>(box.body, D.cwd), {
      options: CWD_OPTIONS, value: p.cwd, label: D.cwd.name,
      onChange: (v) => {
        p.cwd = v as CwdRule;
        if (fixed) fixed.settingEl.hidden = p.cwd !== 'fixed';
        save();
      },
    });
    fixed = text(D.fixedCwd, p.fixedCwd, (v) => { p.fixedCwd = v.trim(); });
    fixed.settingEl.hidden = p.cwd !== 'fixed';

    const adv = advanced(page, { pluginId: `${INK_PLUGIN_NAME}-profile`, sub: D.advancedSub });
    const env = group(adv.body, { name: D.envGroup });
    setRow<Setting>(env.body, { ...D.env, stack: true, cls: 'ict-set-textarea' }).addTextArea((t) => {
      t.setValue(formatEnvLines(p.env));
      t.inputEl.rows = 4;
      t.inputEl.setAttr('aria-label', D.env.name);
      t.onChange((v) => {
        p.env = parseEnvLines(v);
        save();
      });
    });

    const foot = new Setting(page).setClass('ict-set-dialog-foot');
    if (this.spec.canRemove) {
      foot.addButton((b) => {
        b.setButtonText(D.remove);
        b.buttonEl.addClass('ik-btn', 'ik-btn--ghost', 'ict-set-remove');
        confirmInPlace(b.buttonEl, { ask: D.removeAsk, confirm: D.remove, run: () => this.spec.remove().then(() => this.close()) });
      });
    }
    foot.addButton((b) => {
      b.setButtonText(D.done);
      b.buttonEl.addClass('ik-btn');
      b.onClick(() => this.close());
    });
  }

  override onClose(): void {
    this.contentEl.empty();
    this.spec.closed();
  }
}
