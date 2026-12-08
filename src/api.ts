/* ICOR Terminal's API for the other ICOR for Life plugins (suite contract,
 * 2 Dec 2026), at `app.plugins.plugins["icor-for-life-terminal"].api`.
 * ICOR Agents used to call `newTerminalWithText` and `holdsSession` on the
 * plugin instance and the `new-terminal` command id; it now calls only
 * this. Callers feature-detect every method and fall back (the clipboard,
 * for ICOR Agents) without it.
 *
 *   api.version                     this plugin's version, a string
 *   api.newTerminal({ text?, cwd? }) opens a shell pane (the default
 *                                   profile, in `cwd` or the profile's
 *                                   folder). With `text`, types it once
 *                                   the shell has drawn its first prompt,
 *                                   and NEVER presses Enter: the member
 *                                   reads the line and runs it, or not.
 *                                   Resolves true when the pane opened
 *                                   (and the text sits on its input line),
 *                                   false when the text was refused (a
 *                                   line break or another control
 *                                   character, checked before any pane
 *                                   opens), no pane could open, or the
 *                                   shell ended first.
 *   api.holdsSession(id)            true while a terminal pane runs a live
 *                                   `claude --resume <id>` on that id
 *                                   (docs/handoff.md, section 4)
 *
 * Pure: the plugin hands its functions in, so the test pins the shape. */

export interface NewTerminalRequest {
  readonly text?: string;
  readonly cwd?: string;
}

export interface TerminalApi {
  readonly version: string;
  newTerminal(request?: NewTerminalRequest): Promise<boolean>;
  holdsSession(sessionId: string): boolean;
}

export interface ApiHost {
  version: string;
  /* Opens a pane; resolves true when one opened. */
  open(cwd: string | undefined): Promise<boolean>;
  /* Opens a pane with `text` typed after the prompt. */
  openWithText(text: string, cwd: string | undefined): Promise<boolean>;
  holdsSession(sessionId: string): boolean;
}

export function makeApi(host: ApiHost): TerminalApi {
  return Object.freeze({
    version: host.version,
    newTerminal: async (request?: NewTerminalRequest): Promise<boolean> => {
      const r = request && typeof request === 'object' ? request : {};
      const cwd = typeof r.cwd === 'string' && r.cwd.trim() !== '' ? r.cwd : undefined;
      if (typeof r.text === 'string' && r.text !== '') return host.openWithText(r.text, cwd);
      return host.open(cwd);
    },
    holdsSession: (sessionId: string): boolean => typeof sessionId === 'string' && host.holdsSession(sessionId),
  });
}
