# ICOR Terminal

**Beta.** ICOR for Life 3.0 is in beta: it shows how the ICOR methodology works in Obsidian, and it will change as we learn. An update can bring breaking changes; before a breaking update touches your notes, ICOR for Life tells you what changes, makes a backup and waits for your OK.

**Works best with the ICOR for Life folder.** ICOR Terminal is part of the ICOR for Life suite, and it is built for the free ICOR for Life folder: the scaffold with the folders, the schema, the templates and the AI instructions the plugins share. Get it at [myicor.com/obsidian](https://myicor.com/obsidian). In a vault without that folder, some features won't find what they expect, and things may not work as this README describes.

**A real terminal, in the pane next to your notes.**

Your login shell in a tab or a split, and a one-command start for Claude Code
already pointed at your vault.

Part of the [ICOR for Life](https://myicor.com/obsidian) suite.

## Read this before installing

**A terminal is the largest capability a plugin can have.** Nothing here
should surprise you later, so it is stated first rather than buried:

- **It runs programs on your machine**, as you, with your permissions. Your
  login shell by default, or a command you set up, or `claude`.
- **It reaches files outside your vault**, because a shell does. Whatever you
  can open, it can open.
- **It makes no network connection of its own.** No telemetry, no update
  check. Whatever you run inside the shell is yours.
- **It touches the clipboard only when you press the key.** Copy and paste
  work as you expect. One optional setting, off by default, copies a
  selection as you make it.

If any of that is more than you want in your vault, do not install it. That
is a reasonable decision and the plugin will not try to talk you out of it.

## What it is for

Work that lives in the vault often needs a command run against the vault: a
script, a git status, an AI session in the right folder. Switching to a
separate terminal app means finding the right window and typing the right
`cd`, every time.

Here the terminal is a pane like any other. It sits in Obsidian's tabs and
splits, you rename it from its tab, and it comes back in the same folder
after a reload.

## Getting started

Open a terminal from its icon in the ribbon on the left, or from the command
palette. It starts in your vault folder. The icon opens a short menu: a new
terminal, one at the folder of the note you have open, one in a split, and
Claude Code. You can move or hide it in Settings, Appearance, Ribbon menu.

The **Claude Code launcher** starts a session already in the right place, so
you never start one against the wrong folder.

## Good to know

- **Desktop only**, macOS and Linux. There is no terminal pane on Windows in
  this version.
- **The command palette still works** while the terminal has your keyboard,
  so you are never trapped in the pane.
- **The shell belongs to Obsidian's window.** Reloading, updating or quitting
  Obsidian ends it, the way closing a terminal window ends the shell inside
  it. Closing the lid does not, on its own; what you usually see after a
  sleep is Obsidian reloading on wake. The pane comes back and starts a fresh
  shell in the same folder, without the earlier output. For a job that has to
  survive that, start `tmux` or `screen` in the pane and run it there.
- **INKLINE skins it**, and it stays legible on any other theme.
- **Beta.** It runs in a real vault every day and it has rough edges. If
  something looks off, open an issue.

## Support

What myICOR supports: the plugin as published in a tagged release, on the
current version, installed from that release. Bugs go to this repo's issues,
security reports to the process in `SECURITY.md`.

What the community maintains: anything marked community-maintained, including
community source adapters. We review it before it is merged. We do not support
it, we cannot promise it keeps working, and it can be disabled or removed in
any release.

What is yours: your own changes, your fork, your local patch. Please reproduce
the problem on a clean install of the current release before reporting it.

## Part of the ICOR for Life suite

ICOR Terminal is one of the plugins of [ICOR for Life](https://myicor.com/obsidian): your life and work in Obsidian as plain markdown, organised by ICOR (Input, Control, Output, Refine). Each plugin works on its own. Together they work best, because they share one structure for your notes, one look and one place for your AI.

- [ICOR Objects](https://github.com/myICOR/icor-for-life-objects): your notes as connected objects, each of the right type in its folder.
- [ICOR Journal](https://github.com/myICOR/icor-for-life-journal): your journal entries as a calm journal you can browse.
- [ICOR Planner](https://community.obsidian.md/plugins/icor-for-life-planner): your week on one board, with tasks, starred email and calendars.
- [ICOR Agents](https://community.obsidian.md/plugins/icor-for-life-chat): a chat panel and bots that work from your vault.
- [ICOR Connect](https://community.obsidian.md/plugins/icor-for-life-connect): your myICOR membership inside your vault.
- [ICOR Canvases](https://community.obsidian.md/plugins/icor-for-life-canvases): ink, nested canvases, and where every note sits on them.
- [ICOR Focus](https://community.obsidian.md/plugins/icor-for-life-focus): a map of where your attention goes.
- [ICOR Outliner](https://community.obsidian.md/plugins/icor-for-life-outliner): lists that behave like an outline.
- [ICOR PDF Annotation](https://community.obsidian.md/plugins/icor-for-life-pdf-annotation): highlights on a PDF as notes in your vault.
- [ICOR Scratchpad](https://community.obsidian.md/plugins/icor-for-life-scratchpad): a floating scratchpad behind a shortcut you pick.
- [ICOR SQLite Viewer](https://github.com/myICOR/icor-for-life-sqlite-viewer): the SQLite databases in your vault, read-only, with dashboards.
- **ICOR Terminal** (this plugin): a real terminal inside your vault.
- [ICOR Interface](https://community.obsidian.md/plugins/icor-for-life-interface): the vault's look in one place, drawn by the INKLINE theme.

They are made for the ICOR for Life vault, which sets up the folders, the note types and the AI they share. Get it, and learn the ICOR way, at [myicor.com/obsidian](https://myicor.com/obsidian).

## Licence

Source available, not open source: this plugin is under the [PolyForm Shield License 1.0.0](LICENSE), held by Paperless Movement, S.L. (myICOR).

In plain words:

- **Use it for anything**: privately, at work, in your business, free of charge.
- **Change it** for your own use, and share your changes with the people you help.
- **Don't build a competing product or service on it**: no plugin, app, suite, course or coaching service, free or paid, that does what ICOR for Life or myICOR does. Coaching and setting up ICOR for Life for others is part of the myICOR membership.

Versions released before 0.3.4 stay under the MIT License, as they were published. Releases before 0.2.0 keep the ICOR for Life Source-Available License (Code) v1.0 they were published with.

Changes contributed from outside before 0.3.4 keep their MIT notice; see `NOTICE-mit.md`.

The licence covers the code only. "ICOR", "ICOR for Life", "myICOR" and
"Paperless Movement" are trademarks of Paperless Movement, S.L.; a fork needs
its own plugin id and name. See `TRADEMARK.md`.

Contributions are welcome as pull requests under the same terms as the
project, the PolyForm Shield License 1.0.0, with a DCO sign-off on every
commit. See `CONTRIBUTING.md`.

Bundled third-party components keep their own licences; see
`THIRD-PARTY-NOTICES.md`.
