# DSH Plus

DSH Plus is a plugin for DeepSeek Harness Desktop (DSH). It adds nine optional tools to your local DSH profile: remote access from another device, a memory vault the assistant can use across sessions, a visual catalog for your skills, and more.

| Feature switches | AI Rename | Global behaviour |
| --- | --- | --- |
| ![Feature switches](assets/screenshot-1.png) | ![AI Rename](assets/screenshot-7.png) | ![Global behaviour](assets/screenshot-3.png) |
| **Memory vault** | **Remote access** | **Skill catalog** |
| ![Memory vault](assets/screenshot-6.png) | ![Remote access](assets/screenshot-2.png) | ![Skill catalog](assets/screenshot-4.png) |
| **Subagent roles** | | |
| ![Subagent roles](assets/screenshot-5.png) | | |

## Features

All features are on by default and can be switched off in **Settings → DSH Plus**. Turning a feature off hides its settings page and tools, but keeps its saved data.

- **AI Rename.** Choose **Rename with AI…** in the session context menu and the configured model writes a short title for you. Set the model in **Settings → AI Rename**. An optional switch renames a session on its first prompt.
- **Git status.** A Git section in the Session panel lists the Session's current working directory, creation folder, and Workspace folders with branch, ahead/behind, added/deleted lines, and untracked count. Rows refresh when the panel opens, the folder list changes, or the window regains focus. Folders outside a repository say so.
- **Global behaviour.** Read and edit your global instructions file, `$DSH_HOME/AGENTS.md` (usually `~/.dsh/AGENTS.md`), from **Settings → Global behaviour**. Only the Standard, PTC, Creator, and Read-only presets load this file.
- **Memory vault.** A local notebook the assistant saves notes to with `memory_save`, then finds again in later sessions with `memory_search` and `memory_read`. Relevant notes are added to the prompt automatically. It can also save notes on its own: after a quiet turn, a configured model summarizes the new conversation; when DSH compacts history, the compaction summary is saved. The session's first human message is included when selecting notes for injection. Review, edit, or clear notes, and turn automatic saving and reading on or off, in **Settings → Memory vault**.
- **Remote access.** Use DSH from another device on your LAN or Tailscale. Go to **Settings → Remote access** in the Desktop app and click **Enable remote access**. The listener stays off until you start it. Anyone who signs in gets full owner access, so prefer Tailscale; plain LAN HTTP is not encrypted.
- **Rich diagrams.** When an assistant reply contains an `html-diagram` code block, it is shown as a static diagram instead of code. A fence such as `html-diagram height=360` sets the frame height. This works in the Web GUI Chat view; other clients show the code.
- **Session delete.** Open the session context menu and choose **Delete session…**, or click the red bin button in the session header. This stops running work and deletes the session along with its subagent sessions and linked side conversations. It cannot be undone; forks are kept.
- **Skill catalog.** View, create, edit, delete, and enable or disable skills from every local folder DSH scans, in **Settings → Skill catalog**: project `.dsh/skills` and `.agents/skills`, configured custom folders, `$DSH_HOME/skills`, `$DSH_AGENTS_HOME/skills`, and bundled roots. New skills are created in `$DSH_HOME/skills` (usually `~/.dsh/skills`). Turning a skill off keeps it listed, but neither the model nor the user can invoke it.
- **Subagent roles.** Define named roles in **Settings → Subagent roles**. Each role has a preset, model, reasoning effort, optional behavior instructions, and a list of blocked tools. The assistant picks a role with the `subagent_role` tool, and the role’s instructions are given to the child with its task. The prompt tells the assistant to prefer `subagent_role` when an enabled role fits, fall back to `subagent` when none fits, and use `subagent_fork` when the child needs the conversation’s completed steps. Collapsed roles show their description on one truncated line. The bundle also ships a **Read-only** preset (`dsh-plus-read-only`) for roles such as reviewers and explorers.

## Install

Requires DSH Desktop 0.4.0-rc.2 or later in the 0.4 series (`engines.dsh` in `package.json`).

1. Clone this repository:
   ```sh
   git clone https://github.com/lamweilun/dsh-plus.git
   ```
2. Open DSH Desktop, go to **Plugins**, and choose **Add plugin**.
3. Select the `dsh-plus` folder you cloned.
4. Enable the bundle if it is not enabled already.

The new pages appear under **Settings**. Delete and rename actions appear in the session context menu.

## Good to know

- **Chat and Minimal presets are limited.** They don't load `AGENTS.md`, don't get automatic memory notes or the memory tools, and don't expose `subagent_role`. Rich diagrams still render if the model writes the block.
- **Read-only preset.** It allows only `read`, `read_image`, `glob`, `grep`, `skill`, `memory_search`, and `memory_read`. It has no shell, write, edit, `apply_patch`, `memory_save`, or `subagent_role` tool, so it cannot change workspace files or spawn further roles. It reads project skills and `AGENTS.md`.
- **Automatic memory saving makes an extra model call.** After an idle turn, the configured model receives a bounded conversation excerpt and recent notes and writes new notes. Compaction auto-save reuses DSH's summary with no extra call. Both can be turned off in **Settings → Memory vault**.
- **Roles are prompt guidance and tool limits, not a sandbox.** The parent can still start a generic subagent, and a tool added to a preset later stays allowed unless you deny it.
- **Deleting a session is permanent.** Memory notes are kept, and forks are not deleted.
- **Memory notes are plain text.** They live locally and can end up in session logs when injected.
- **Remote access gives full owner access.** Turning it off closes the listener but does not sign out devices already signed in; sign them out from **Settings → Remote connection** in a remote browser.
- **Git status is read on demand.** It runs `git` on the Host when the panel opens, the folder list changes, or the window regains focus; it does not watch folders in the background. It reads local Host directories only, not a remote execution host, and does not use a Session sandbox. `git` must be on `PATH`.

See [docs/DETAIL.md](docs/DETAIL.md) for the full behavior and limits.

## Where data is stored

| What | Where |
| --- | --- |
| Feature switches, AI Rename model, subagent roles | `dsh-plus` plugin config for the current profile |
| Global behaviour | `$DSH_HOME/AGENTS.md` (default `~/.dsh/AGENTS.md`) |
| Memory vault | `$DSH_HOME/dsh-plus/memory-vault.sqlite3` (default `~/.dsh/dsh-plus/memory-vault.sqlite3`), up to 1 GiB |
| Rich diagrams | Nothing stored; the diagram comes from the reply |
| Skill catalog | Existing DSH skill folders; new skills: `$DSH_HOME/skills` (default `~/.dsh/skills`) |

## Development

The bundle has no build step. Install dependencies and check your work with:

```sh
pnpm install
node --check client.js
for file in host/*.js; do node --check "$file"; done
node --test test/
```

The tests cover the memory vault, AI Rename, git status, the skill catalog, and subagent roles. Reload the plugin in DSH Desktop to try your changes.

Feature settings are ordered alphabetically by display name. Keep the feature keys and section order values in `client.js`, the feature defaults and labels in `host/features.js`, and the feature lists in the README, docs, and locale in the same order. See [docs/DETAIL.md](docs/DETAIL.md#maintenance).

## Project layout

- `host/`: plugin code that runs in DSH (features, remote access, memory, roles, AI Rename, diagrams, git status).
- `client.js`: settings pages, menus, the diagram renderer, and the Git status section.
- `docs/DETAIL.md`: full behavior, limits, and API details.
- `test/`: focused tests for the memory vault, AI Rename, git status, the skill catalog, and subagent roles.
- `assets/`: screenshots and icon.

## License

MIT. See [LICENSE](LICENSE).
