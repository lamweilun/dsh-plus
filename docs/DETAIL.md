# DSH Plus

DSH Plus adds owner-only tools to DeepSeek Harness Desktop. The Host half runs in the DSH Host and the Client half adds Settings sections, a DSH Plus settings page, and a Session menu action. Remote access is off by default.

## Features

- **Feature switches** in **Settings → DSH Plus** turn each feature on or off. All five default to on. Turning a feature off hides its own Settings page and removes its menu action, assistant tool, or listener; its Host routes then refuse requests. Saved data is kept, so turning the feature back on restores it. The DSH Plus page always stays visible.
- **Remote access** starts a listener on one selected LAN or Tailscale address and uses DSH's own Remote connection sign-in flow for browser access. The Desktop page can copy the address, copy the launch-token login link, and show a one-use QR code. Tailscale is recommended. Plain LAN HTTP requires an explicit full-owner confirmation. One address is active at a time; switching address requires turning Remote access off and signing in again. Turning it off closes the listener but does not revoke DSH browser cookies.
- **Session delete** deletes a session from its context menu. If the session is open, it closes that session first. It also deletes that session's subagent sessions and linked side conversations, and stops running work. Ordinary forks remain.
- **Global behaviour** shows and edits `$DSH_HOME/AGENTS.md` (default `~/.dsh/AGENTS.md`). It does not edit project instruction files or `~/.agents/AGENTS.md`.
- **Skill catalog** lists valid skills directly in `$DSH_HOME/skills` (default `~/.dsh/skills`). It is read-only.
- **Subagent roles** defines named subagents with an agent preset, a model, and a reasoning effort. The assistant chooses an enabled role through the `subagent_role` tool; the role's model and effort are fixed and are not tool arguments. Role changes apply to new spawns, while running children keep their composition. The generic `subagent` and `subagent_fork` tools remain.

## Limitations

- Only Standard, PTC, and Creator sessions load the DSH-home `AGENTS.md` through their preset. Chat and Minimal do not.
- The Skill catalog shows only the DSH-home skills folder, not project, shared agents, custom, or bundled skills.
- A session deletion cannot be undone. Forks of the deleted session are not deleted.
- Remote access is plain HTTP in this version; use Tailscale where possible. Pairing requests and device sign-out remain on DSH's Remote connection page in a remote browser.
- Chat and Minimal do not expose the `subagent_role` tool. Role presets are ordinary DSH agent presets, not security sandboxes.
- A signed-in remote browser is still a DSH owner and can change DSH Plus feature switches. Turning Remote access off there stops the listener and drops that connection, so the save may appear to fail. The Desktop app can confirm the setting and turn Remote access back on.
