# DSH Plus

DSH Plus adds owner-only tools to DeepSeek Harness (DSH) Desktop. It is an independent local bundle with eight features: Remote access, Session delete, AI Rename, Global behaviour, Skill catalog, Subagent roles, Rich diagrams, and Memory vault. All features are on by default and can be switched off in **Settings → DSH Plus**.

Remote access is off by default.

## Screenshots

| DSH Plus feature switches | Remote access |
| --- | --- |
| ![DSH Plus feature switches](assets/screenshot-1.png) | ![Remote access settings](assets/screenshot-2.png) |
| **Global behaviour** | **Skill catalog** |
| ![Global behaviour settings](assets/screenshot-3.png) | ![Skill catalog settings](assets/screenshot-4.png) |
| **Subagent roles** | **Memory vault** |
| ![Subagent roles settings](assets/screenshot-5.png) | ![Memory vault settings](assets/screenshot-6.png) |

## Features

- **Remote access**: In **Settings → Remote access**, start a listener on one LAN or Tailscale address, optionally on a chosen port (blank uses an automatic port). Browser access uses DSH's existing Remote connection sign-in. The page can copy the access address, copy the login link, show a one-use QR code, and approve or deny pending pairing requests while the listener is on. Tailscale is recommended. Plain LAN HTTP is unencrypted. One address and port are active at a time; switching addresses or the port requires turning Remote access off and signing in again.
- **Session delete**: In a session's context menu, choose **Delete session…**, or click the red bin button in the session header next to the mode label. It closes the session if it is open, stops running work, and deletes the session with its subagent sessions and linked side conversations. Ordinary forks remain. Deletion cannot be undone.
- **AI Rename**: In a session's context menu, choose **Rename with AI…**. The plugin reads a bounded excerpt of the conversation, asks the configured model for a short title, and applies it as the session title. **Settings → AI Rename** chooses the provider, model, and reasoning effort; leaving the provider unset uses the session's recorded primary model with its lowest supported effort. A toggle, off by default, also runs AI Rename immediately on a session's first human prompt and applies as soon as it is switched. The title is user-owned, so later automatic title updates do not replace it.
- **Global behaviour**: In **Settings → Global behaviour**, read and edit `$DSH_HOME/AGENTS.md` (default `~/.dsh/AGENTS.md`). Saving checks the loaded digest, refuses a symbolic link, allows at most 1 MiB, and warns when the file exceeds DSH's 65,536-byte prompt budget. Only Standard, PTC, and Creator presets load this file; Chat and Minimal do not.
- **Skill catalog**: In **Settings → Skill catalog**, list, create, edit, and delete skills directly in `$DSH_HOME/skills` (default `~/.dsh/skills`). Other skill roots are not shown. Create makes a folder-form skill (`<name>/SKILL.md`); existing file-form skills (`<name>.md`) can be edited too. The list skips symbolic links and files over 256 KiB, and a skill file may be at most 256 KiB. Saving and deleting check the loaded digest, refuse symbolic links, and validate frontmatter; deleting re-checks the digest before removing the file and works even when the frontmatter is invalid. Deleting removes the skill file and removes its folder only when it is empty. Renaming through the editor is not supported.
- **Subagent roles**: In **Settings → Subagent roles**, define named subagents with a DSH agent preset, LLM provider, model, reasoning effort, and the tools the role may use. Each role entry has an arrow button to collapse or expand it; existing roles start collapsed, new roles start expanded, and the choice is remembered in the browser. The assistant picks an enabled role through the `subagent_role` tool; the role fixes the provider, model, and effort, and its children cannot use the denied tools. The tool description lists each role's denied tools. Role changes apply to new children, while running children keep their composition; a resumed role child gets the role's current denied tools, even if the role's agent preset changed after the child was created. A child gets a role's restrictions only when its durable label names that role. Chat and Minimal do not expose the role tool. The generic `subagent` and `subagent_fork` tools remain.
- **Rich diagrams**: An assistant reply can include a fenced `html-diagram` block. After the reply settles, the block renders as a self-contained static HTML diagram in DSH Desktop and the web GUI; while the reply streams, it stays code. The assistant is told about the format while the feature is on in presets that receive the DSH prompt sections; Chat and Minimal do not. The renderer reparses and sanitizes until the document is stable; scripts, form submission, links, `href`/`xlink:href` references, HTML templates, SVG animation, and external resources are removed. A `height=<pixels>` field in the fence info string sets the frame height (80–1200, default 320). A block that is empty, over 256 KiB, or cannot be rendered stays code.
- **Memory vault**: A local SQLite notebook shared across sessions. The assistant saves durable notes with `memory_save`; relevant notes and pinned notes are injected automatically into sessions whose preset allows runtime context. The assistant can use `memory_search` and `memory_read` for more. **Settings → Memory vault** shows usage, the latest memories, and lets the owner edit or delete any listed memory or clear the whole vault.

## Feature switches

**Settings → DSH Plus** lists each feature with an on/off switch. All switches default to on. Turning a feature off hides its own settings page (or menu action), removes its assistant tool or model guidance, and makes its routes refuse requests. Turning it off does not delete its saved data, so turning it back on restores the feature. The DSH Plus page itself always stays visible. Turning Remote access off also stops any running listener.

Turning Memory vault off stops saving and automatic injection. Stored notes remain until the vault is cleared while the feature is on.

Turning Subagent roles off removes the `subagent_role` tool and its settings page. A role child session that already exists, or is resumed afterwards, still keeps its role's denied tools, so turning the feature off cannot widen an existing child's tools.

Turning AI Rename off removes its menu action and settings page. Saved model choices remain.

## Requirements

- DeepSeek Harness Desktop. The bundle targets DSH 0.4.0-rc.2; `package.json` declares `engines.dsh` as `^0.4.0-rc.2`.
- A DSH Desktop profile. Remote access is controlled from the Desktop app; the other features appear under Settings and the session menu.

## Install

1. Clone this repository.
2. In DSH Desktop, open **Plugins** and choose **Add plugin**.
3. Select the cloned `dsh-plus` directory. DSH installs the bundle in the current profile.
4. Enable the bundle if it is not already enabled.

The new settings sections appear under **Settings**. The delete and AI rename actions appear in the session context menu.

## Configuration and data

- **Global behaviour** edits `$DSH_HOME/AGENTS.md` (default `~/.dsh/AGENTS.md`). If the file does not exist, saving creates it.
- **Skill catalog** edits files directly in `$DSH_HOME/skills` (default `~/.dsh/skills`).
- **Subagent roles** are stored in the `dsh-plus` plugin configuration of the current profile. Each role record includes `denyTools`, the array of tool names its children may not use. Use **Settings → Subagent roles** to change them.
- **AI Rename** stores its provider, model, reasoning effort, and first-prompt toggle in the `aiRename` field of the `dsh-plus` plugin configuration of the current profile. Use **Settings → AI Rename** to change them.
- **Feature switches** are stored in the `features` field of the `dsh-plus` plugin configuration of the current profile. Use **Settings → DSH Plus** to change them.
- **Rich diagrams** stores no diagram data. Its only saved value is the feature switch; the diagram comes from the reply itself.
- **Memory vault** is stored in `$DSH_HOME/dsh-plus/memory-vault.sqlite3` (default `~/.dsh/dsh-plus/memory-vault.sqlite3`). It contains assistant-written memory notes. The main database is limited to 1 GiB. Use **Settings → Memory vault** to inspect usage, edit or delete memories, and clear it.
- **Remote access** is off by default. Use **Settings → Remote access** to enable it.

## Security

Remote access grants full owner access to the DSH profile. A signed-in remote browser can read files, run commands, change settings and plugins, and use the launch-token login link. DSH Plus does not add its own authentication; browser access uses DSH's existing Remote connection sign-in.

Prefer Tailscale. Plain LAN HTTP is unencrypted. Turning Remote access off closes the listener but does not revoke DSH browser cookies already issued; sign out devices from **Settings → Remote connection** in a remote browser.

Skill editing is limited to entries directly under `$DSH_HOME/skills`: a folder whose `SKILL.md` holds the skill, or a top-level `<name>.md` file. Keys must be a single file name: no path separators, control characters, leading or trailing spaces, trailing dots, or `.system`. Writes are atomic, symbolic links are refused, and a stale loaded digest is rejected. Role tool restrictions are deny-only and apply to the role child's tool scope; they are not a security sandbox, because the parent can still spawn a generic subagent with its own tools.

Memory vault contents are stored locally in plain text. Sessions can receive them through automatic injection, even when memory tools are denied, so a role child denied `memory_read` can still receive injected notes; treat role restrictions as tool limits, not a security boundary. Session deletion keeps vault notes. Clear removes the vault, but copies already recorded in session logs, including injected context and tool-call arguments, remain until those sessions are deleted.

## Limitations

- Only Standard, PTC, and Creator sessions load the DSH-home `AGENTS.md` through their preset. Chat and Minimal do not.
- The Skill catalog edits only the DSH-home skills folder, not project, shared agents, custom, or bundled skill roots. Symbolic links and skill files over 256 KiB are not listed. A skill cannot be renamed through the editor; delete it and create a new one. Deleting a skill keeps its folder when other files remain in it.
- Chat and Minimal do not expose the `subagent_role` tool. Role presets are ordinary DSH agent presets, not security sandboxes. Tool restrictions are deny-only; a tool added to the preset later stays allowed unless you deny it. Deleting a role removes its restrictions from children resumed afterwards, unless another role later reuses the same role id.
- The role tool list comes from the selected preset's scope. Presets that expose only a program entry, such as some PTC setups, may list no tools; you can still type tool names to deny.
- Rich diagrams render only in the Web GUI Chat flow: answers, reasoning, and compaction summaries. Other clients show the code block. Diagrams are static, with no JavaScript, form submission, links, or external resources, and the frame height is fixed by the `height` field.
- Chat and Minimal presets use a complete persona prompt and do not receive the Rich diagrams instruction; a fence still renders if the model produces it.
- Chat and Minimal do not receive automatic memory context, and their sessions do not expose the memory tools. Automatic memory also requires a preset that allows runtime context.
- AI Rename reads at most 16 KiB of conversation text and asks the model for a short title. Sessions with no human or assistant text cannot be renamed this way. An explicitly chosen model must be available in the provider catalog; a request times out after 60 seconds. The first-prompt toggle is off by default, skips subagent sessions and seeded or forked history, and only triggers on the first human prompt. AI-renamed titles are user-owned and are not replaced by automatic title updates.
- Memory search is lexical, not semantic. The vault does not copy full transcripts when a session is deleted.
- A memory note is at most 16 KiB. The main SQLite database is limited to 1 GiB; temporary SQLite files can add space while a write is in progress.
- Remote access is plain HTTP in this version. Device sign-out remains on DSH's Remote connection page in a remote browser.
- Session deletion cannot be undone. Forks of the deleted session are not deleted.
- The Remote access page is available only in the Desktop app.

See [docs/DETAIL.md](docs/DETAIL.md) for the full behavior and limits.

## Project layout

- `host/index.js`: plugin entry and owner API mount.
- `host/api.js`: session delete, instructions, skills, roles, and Remote access HTTP routes.
- `host/features.js`: feature switch defaults, validation, and saving.
- `host/remote.js`: Remote access listener, proxy, and QR tickets.
- `host/files.js`: `AGENTS.md` reads and writes, DSH-home skill discovery, and skill file edits.
- `host/roles.js`: role validation and storage, preset tool listing, per-role tool restrictions, and the `subagent_role` tool.
- `host/rename.js`: AI Rename model settings, transcript extraction, title generation, and session renaming.
- `host/diagrams.js`: model guidance for the `html-diagram` fence.
- `host/memory.js`: SQLite memory vault, automatic injection, and memory tools.
- `client.js`: the DSH Plus feature switches, Settings sections, Remote access UI, session delete menu and dialog, and the diagram fence layer.
- `cordis.patch.yml`: bundle patch that inserts the Host plugin.
- `docs/DETAIL.md`: feature behavior and limits.
- `test/memory-vault.test.js` and `test/ai-rename.test.js`: focused feature tests.
- `locale/en.json`: plugin title and description.
- `icon.svg`: plugin icon.
- `assets/`: plugin icon and screenshots.
- `screenshots.json`: storefront screenshot list.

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

Run the focused tests with:

```sh
node --test test/
```

Reload the plugin after editing, then verify the change in DSH Desktop. The memory vault and AI Rename have focused tests; the other features have no automated suite.

## License

MIT. See [LICENSE](LICENSE).
