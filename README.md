# DSH Plus

DSH Plus adds owner-only tools to DeepSeek Harness (DSH) Desktop. It is an independent local bundle with six features: Remote access, Session delete, Global behaviour, Skill catalog, Subagent roles, and Rich diagrams. All features are on by default and can be switched off in **Settings → DSH Plus**.

Remote access is off by default.

## Features

- **Remote access**: In **Settings → Remote access**, start a listener on one LAN or Tailscale address. Browser access uses DSH's existing Remote connection sign-in. The page can copy the access address, copy the login link, and show a one-use QR code. Tailscale is recommended. Plain LAN HTTP is unencrypted. One address is active at a time; switching addresses requires turning Remote access off and signing in again.
- **Session delete**: In a session's context menu, choose **Delete session…**. It closes the session if it is open, stops running work, and deletes the session with its subagent sessions and linked side conversations. Ordinary forks remain. Deletion cannot be undone.
- **Global behaviour**: In **Settings → Global behaviour**, read and edit `$DSH_HOME/AGENTS.md` (default `~/.dsh/AGENTS.md`). Saving checks the loaded digest, refuses a symbolic link, allows at most 1 MiB, and warns when the file exceeds DSH's 65,536-byte prompt budget. Only Standard, PTC, and Creator presets load this file; Chat and Minimal do not.
- **Skill catalog**: In **Settings → Skill catalog**, see a read-only list of valid skills directly in `$DSH_HOME/skills` (default `~/.dsh/skills`). Other skill roots are not shown.
- **Subagent roles**: In **Settings → Subagent roles**, define named subagents with a DSH agent preset, LLM provider, model, and reasoning effort. The assistant picks an enabled role through the `subagent_role` tool; the role fixes the provider, model, and effort. Role changes apply to new children, while running children keep their composition. Chat and Minimal do not expose the role tool. The generic `subagent` and `subagent_fork` tools remain.
- **Rich diagrams**: An assistant reply can include a fenced `html-diagram` block. After the reply settles, the block renders as a self-contained static HTML diagram in DSH Desktop and the web GUI; while the reply streams, it stays code. The assistant is told about the format while the feature is on in presets that receive the DSH prompt sections; Chat and Minimal do not. The renderer reparses and sanitizes until the document is stable; scripts, form submission, links, `href`/`xlink:href` references, HTML templates, SVG animation, and external resources are removed. A `height=<pixels>` field in the fence info string sets the frame height (80–1200, default 320). A block that is empty, over 256 KiB, or cannot be rendered stays code.

## Feature switches

**Settings → DSH Plus** lists each feature with an on/off switch. All switches default to on. Turning a feature off hides its own settings page (or menu action), removes its assistant tool or model guidance, and makes its routes refuse requests. Turning it off does not delete its saved data, so turning it back on restores the feature. The DSH Plus page itself always stays visible. Turning Remote access off also stops any running listener.

## Requirements

- DeepSeek Harness Desktop. The bundle targets DSH 0.4.0-rc.2; `package.json` declares `engines.dsh` as `^0.4.0-rc.2`.
- A DSH Desktop profile. Remote access is controlled from the Desktop app; the other features appear under Settings and the session menu.

## Install

1. Clone this repository.
2. In DSH Desktop, open **Plugins** and choose **Add plugin**.
3. Select the cloned `dsh-plus` directory. DSH installs the bundle in the current profile.
4. Enable the bundle if it is not already enabled.

The new settings sections appear under **Settings**. The delete action appears in the session context menu.

## Configuration and data

- **Global behaviour** edits `$DSH_HOME/AGENTS.md` (default `~/.dsh/AGENTS.md`). If the file does not exist, saving creates it.
- **Skill catalog** reads `$DSH_HOME/skills` (default `~/.dsh/skills`).
- **Subagent roles** are stored in the `dsh-plus` plugin configuration of the current profile. Use **Settings → Subagent roles** to change them.
- **Feature switches** are stored in the `features` field of the `dsh-plus` plugin configuration of the current profile. Use **Settings → DSH Plus** to change them.
- **Rich diagrams** stores no diagram data. Its only saved value is the feature switch; the diagram comes from the reply itself.
- **Remote access** is off by default. Use **Settings → Remote access** to enable it.

## Security

Remote access grants full owner access to the DSH profile. A signed-in remote browser can read files, run commands, change settings and plugins, and use the launch-token login link. DSH Plus does not add its own authentication; browser access uses DSH's existing Remote connection sign-in.

Prefer Tailscale. Plain LAN HTTP is unencrypted. Turning Remote access off closes the listener but does not revoke DSH browser cookies already issued; sign out devices from **Settings → Remote connection** in a remote browser.

## Limitations

- Only Standard, PTC, and Creator sessions load the DSH-home `AGENTS.md` through their preset. Chat and Minimal do not.
- The Skill catalog shows only the DSH-home skills folder, not project, shared agents, custom, or bundled skill roots.
- Chat and Minimal do not expose the `subagent_role` tool. Role presets are ordinary DSH agent presets, not security sandboxes.
- Rich diagrams render only in the Web GUI Chat flow: answers, reasoning, and compaction summaries. Other clients show the code block. Diagrams are static, with no JavaScript, form submission, links, or external resources, and the frame height is fixed by the `height` field.
- Chat and Minimal presets use a complete persona prompt and do not receive the Rich diagrams instruction; a fence still renders if the model produces it.
- Remote access is plain HTTP in this version. Pairing requests and device sign-out remain on DSH's Remote connection page in a remote browser.
- Session deletion cannot be undone. Forks of the deleted session are not deleted.
- The Remote access page is available only in the Desktop app.

See [docs/DETAIL.md](docs/DETAIL.md) for the full behavior and limits.

## Project layout

- `host/index.js`: plugin entry and owner API mount.
- `host/api.js`: session delete, instructions, skills, roles, and Remote access HTTP routes.
- `host/features.js`: feature switch defaults, validation, and saving.
- `host/remote.js`: Remote access listener, proxy, and QR tickets.
- `host/files.js`: `AGENTS.md` reads and writes and DSH-home skill discovery.
- `host/roles.js`: role validation and storage, and the `subagent_role` tool.
- `host/diagrams.js`: model guidance for the `html-diagram` fence.
- `client.js`: the DSH Plus feature switches, Settings sections, Remote access UI, session delete menu and dialog, and the diagram fence layer.
- `cordis.patch.yml`: bundle patch that inserts the Host plugin.
- `docs/DETAIL.md`: feature behavior and limits.
- `locale/en.json`: plugin title and description.
- `icon.svg`: plugin icon.

## Development

The bundle has no build step. Install its dependencies with pnpm:

```sh
pnpm install
```

Check the JavaScript syntax with:

```sh
node --check client.js
for file in host/*.js; do node --check "$file"; done
```

Reload the plugin after editing, then verify the change in DSH Desktop. No automated test suite is included.

## License

MIT. See [LICENSE](LICENSE).
