# DSH Plus

DSH Plus adds owner-only tools to DeepSeek Harness Desktop. The Host half runs in the DSH Host and the Client half adds Settings sections, a DSH Plus settings page, a Session menu action, and a Chat Markdown fence layer. Remote access is off by default.

## Features

- **Feature switches** in **Settings → DSH Plus** turn each feature on or off. All six default to on. Turning a feature off hides its own Settings page and removes its menu action, assistant tool, listener, or model guidance; its Host routes then refuse requests. Saved data is kept, so turning the feature back on restores it. The DSH Plus page always stays visible.
- **Remote access** starts a listener on one selected LAN or Tailscale address and uses DSH's own Remote connection sign-in flow for browser access. The Desktop page can copy the address, copy the launch-token login link, and show a one-use QR code. Tailscale is recommended. Plain LAN HTTP requires an explicit full-owner confirmation. One address is active at a time; switching address requires turning Remote access off and signing in again. Turning it off closes the listener but does not revoke DSH browser cookies.
- **Session delete** deletes a session from its context menu. If the session is open, it closes that session first. It also deletes that session's subagent sessions and linked side conversations, and stops running work. Ordinary forks remain.
- **Global behaviour** shows and edits `$DSH_HOME/AGENTS.md` (default `~/.dsh/AGENTS.md`). It does not edit project instruction files or `~/.agents/AGENTS.md`.
- **Skill catalog** lists valid skills directly in `$DSH_HOME/skills` (default `~/.dsh/skills`). It is read-only.
- **Subagent roles** defines named subagents with an agent preset, a model, and a reasoning effort. The assistant chooses an enabled role through the `subagent_role` tool; the role's model and effort are fixed and are not tool arguments. Role changes apply to new spawns, while running children keep their composition. The generic `subagent` and `subagent_fork` tools remain.
- **Rich diagrams** turns an `html-diagram` code block in an assistant reply into a static, self-contained HTML diagram. The assistant is told about the format in presets that load the DSH prompt sections; Chat and Minimal suppress it.

## Rich diagrams

A settled assistant reply can include a fenced code block whose language is `html-diagram`. The body is one self-contained HTML document or fragment. The info string can set the frame height with `height=<pixels>` (80–1200, default 320). After the reply settles, the diagram replaces the plain code block; the code stays visible while streaming, when the feature is off, when the body is empty or over 256 KiB, or when it cannot be rendered.

The renderer shows only a static, script-free frame. It reparses and sanitizes until the serialized document is stable (at most five passes; if it does not stabilize, the code block remains visible), then adds a CSP that blocks network access. It removes scripts, HTML templates, SVG animation elements, nested frames, objects, all `href`/`xlink:href` attributes, form actions, event handlers, and every URL-based resource except `data:` URLs in `src` values and CSS. The frame uses an empty sandbox, so scripts and same-origin access are refused. Links inside the diagram are inert. The diagram's colors come from its own CSS and do not inherit the DSH theme.

The Host always registers a system prompt section named `dsh-plus:html-diagrams`; it supplies the guidance while the feature is on and empty text while it is off. Turning the feature off withdraws the guidance at the next request and makes the client show the code block. Chat and Minimal presets use a complete persona prompt, which suppresses this section, so the assistant is not told about the format there; the renderer still works if a model produces the fence. The feature has no data, route, or tool.

Rich diagrams render only where the Web GUI Chat flow renders Markdown: answers, reasoning, and compaction summaries. Other clients show the code block. Interactive JavaScript diagrams are not supported.

## Limitations

- Only Standard, PTC, and Creator sessions load the DSH-home `AGENTS.md` through their preset. Chat and Minimal do not.
- The Skill catalog shows only the DSH-home skills folder, not project, shared agents, custom, or bundled skills.
- A session deletion cannot be undone. Forks of the deleted session are not deleted.
- Remote access is plain HTTP in this version; use Tailscale where possible. Pairing requests and device sign-out remain on DSH's Remote connection page in a remote browser.
- Chat and Minimal do not expose the `subagent_role` tool. Role presets are ordinary DSH agent presets, not security sandboxes.
- Rich diagrams render only in the Web GUI Chat flow. They are static, with no JavaScript, form submission, links, or external resources. Other clients show the code block, and the frame height is fixed by the `height` field.
- Chat and Minimal presets use a complete persona prompt and do not receive the Rich diagrams instruction; a fence still renders if the model produces it.
- All `href`/`xlink:href` attributes are removed, so SVG `<use>` and inherited gradient references do not work; define shapes and gradients inline.
- A signed-in remote browser is still a DSH owner and can change DSH Plus feature switches. Turning Remote access off there stops the listener and drops that connection, so the save may appear to fail. The Desktop app can confirm the setting and turn Remote access back on.
