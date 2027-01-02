window.__ModuleLoader__.load({
  id: '@lamweilun/dsh-plus',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { IconTrashOutlineRegular, IconGitBranchOutlineRegular, IconFolderCloseRegular, IconWarningTriangleOutlineRegular } = require('@deepseek-ai/dsh-client-ui-primitives/client')
    const { useCallback, useEffect, useMemo, useRef, useState } = React
    const NS = 'dshPlus'
    const API = '/dsh-plus/api'
    // Keep alphabetical by display name; see docs/DETAIL.md#maintenance.
    const FEATURE_KEYS = ['aiRename', 'gitStatus', 'globalBehaviour', 'memoryVault', 'remoteAccess', 'richDiagrams', 'sessionDelete', 'skillCatalog', 'subagentRoles']
    const SKILL_SOURCE_LABEL_KEYS = {
      'project-dsh': 'sourceProjectDsh',
      'project-agents': 'sourceProjectAgents',
      custom: 'sourceCustom',
      'user-dsh': 'sourceUserDsh',
      'user-agents': 'sourceUserAgents',
      bundled: 'sourceBundled',
    }
    const SKILL_DESCRIPTION_PREVIEW = 180
    const skillId = item => `${item.root}\u0000${item.key}`

    const en = {
      sections: {
        plus: 'DSH Plus',
        remoteAccess: 'Remote access',
        aiRename: 'AI Rename',
        globalBehaviour: 'Global behaviour',
        skills: 'Skill catalog',
        subagentRoles: 'Subagent roles',
        memoryVault: 'Memory vault',
      },
      common: {
        loading: 'Loading…',
        reload: 'Reload',
        retry: 'Try again',
        close: 'Close',
        cancel: 'Cancel',
        count: '{count} skills',
      },
      plus: {
        title: 'DSH Plus',
        description: 'Turn each DSH Plus feature on or off. Disabled features hide their settings page and are unavailable. Changes apply immediately.',
        saveFailed: 'The feature setting could not be saved.',
        features: {
          remoteAccess: {
            name: 'Remote access',
            description: 'Let another device on your LAN or Tailscale reach this Desktop session. Turning this off stops a running listener and hides the Remote access page on the Desktop app.',
          },
          sessionDelete: {
            name: 'Session delete',
            description: 'Add a delete button to the session header and “Delete session…” to the session context menu. Deletion is permanent.',
          },
          aiRename: {
            name: 'AI Rename',
            description: 'Add “Rename with AI…” to the session context menu. It asks the configured model for a short title based on the conversation.',
          },
          gitStatus: {
            name: 'Git status',
            description: 'Show a Git section in the Session panel with a row for each Workspace folder: branch, ahead/behind, and added/deleted lines. Rows refresh when the panel opens or the window regains focus.',
          },
          globalBehaviour: {
            name: 'Global behaviour',
            description: 'Edit the DSH-home AGENTS.md file from Settings.',
          },
          skillCatalog: {
            name: 'Skill catalog',
            description: 'Create, edit, delete, and turn off skills in every folder DSH scans.',
          },
          subagentRoles: {
            name: 'Subagent roles',
            description: 'Offer the subagent_role tool for the configured roles.',
          },
          richDiagrams: {
            name: 'Rich diagrams',
            description: 'Show self-contained HTML diagrams in assistant replies. The assistant writes an html-diagram block; DSH renders it as a static, script-free frame. Turning this off shows the block as code and removes the instruction.',
          },
          memoryVault: {
            name: 'Memory vault',
            description: 'Keep a local SQLite notebook of durable notes. Relevant notes are injected automatically where the session preset allows runtime context. Turning this off stops saving and injection but keeps stored data.',
          },
        },
      },
      diagrams: {
        frameTitle: 'HTML diagram',
      },
      global: {
        title: 'Global behaviour',
        description: 'Edit the AGENTS.md file in the DSH home. DSH adds it to the user-global instruction chain for sessions whose preset loads agent instructions; Chat and Minimal do not load it. Changes apply to new requests and resumed sessions; a session that already loaded the file may keep the old text.',
        file: 'File',
        missing: 'The file does not exist. Saving creates it.',
        symlink: 'This path is a symbolic link. Editing is disabled; replace the link with a regular file in your file manager.',
        bytes: '{bytes} bytes',
        budget: 'DSH’s shipped instruction chains have a 65,536-byte prompt budget, and the chain also includes ~/.agents/AGENTS.md. DSH may truncate or omit this file from prompts.',
        overBudget: 'This file is {bytes} bytes, above DSH’s 65,536-byte prompt budget. DSH may truncate or omit it from prompts.',
        sourceLimit: 'Maximum file size: {bytes} bytes.',
        contentLabel: 'AGENTS.md content',
        save: 'Save',
        saving: 'Saving…',
        reload: 'Reload',
        saved: 'Saved.',
        conflict: 'AGENTS.md changed after it was loaded. Reload before saving.',
        failed: 'The instruction file could not be loaded.',
        saveFailed: 'The instruction file could not be saved.',
        loadAgain: 'Reload',
      },
      skills: {
        title: 'Skill catalog',
        description: 'Skills from every folder DSH scans. Turning a skill off keeps it listed here but makes it non-invocable by both the model and the user.',
        createFolder: 'New skills are created in {path}.',
        empty: 'No valid skills found in these folders.',
        missing: 'The DSH home skills folder does not exist. Creating a skill makes it.',
        failed: 'The skill catalog could not be loaded.',
        rootFailed: 'The folder {path} could not be read: {message}',
        newSkill: 'New skill',
        edit: 'Edit',
        editTitle: 'Edit skill · {name}',
        newTitle: 'New skill',
        formFolder: 'folder',
        formFile: 'file',
        name: 'Skill name',
        nameHint: 'Lower-case letters, digits, and single hyphens, for example my-skill.',
        descriptionLabel: 'Description',
        bodyLabel: 'Instructions',
        contentLabel: 'SKILL.md content',
        bytes: '{bytes} / {limit} bytes',
        sizeLimit: 'Maximum skill file size: {bytes} bytes.',
        save: 'Save',
        saving: 'Saving…',
        reload: 'Reload',
        saved: 'Saved.',
        deleted: 'Skill deleted.',
        keepFolder: 'Skill deleted. The skill folder was kept.',
        delete: 'Delete…',
        deleting: 'Deleting…',
        loadFailed: 'The skill could not be loaded.',
        unsaved: 'Unsaved changes. Save or reload before switching skills.',
        deleteTitle: 'Delete skill?',
        deleteBody: 'This permanently deletes “{name}” by removing its skill file. The skill folder is removed only when it is empty. This cannot be undone.',
        deleteConfirm: 'Delete skill',
        enabled: 'Enabled',
        disabled: 'Disabled',
        readOnly: 'Read-only',
        enable: 'Enable {name}',
        disable: 'Disable {name}',
        toggledOff: 'Skill disabled. Neither the model nor the user can invoke it.',
        toggledOn: 'Skill enabled.',
        toggleFailed: 'The skill could not be updated.',
        showMore: 'Show more',
        showLess: 'Show less',
        sourceProjectDsh: 'Project · .dsh',
        sourceProjectAgents: 'Project · .agents',
        sourceCustom: 'Custom',
        sourceUserDsh: 'User · .dsh',
        sourceUserAgents: 'User · .agents',
        sourceBundled: 'Bundled',
      },
      roles: {
        title: 'Subagent roles',
        description: 'Define named subagents the assistant can choose when it delegates work. Each role fixes an agent preset (prompt, tools, and skills), optional behavior instructions, an LLM provider, a model, a reasoning effort, and which tools the role may use. The assistant chooses the role; there is no manual role picker.',
        liveNote: 'Changes apply after Save. Subagents already running keep the composition they were created with. Resumed role subagents use the role’s current instructions and denied tools. Disabled roles are not offered to the assistant.',
        add: 'Add role',
        empty: 'No roles configured.',
        newRole: 'New role',
        name: 'Name',
        descriptionLabel: 'Description',
        instructionsLabel: 'Instructions',
        instructionsHint: 'Given to this role’s subagents as behavior guidance. The agent preset still supplies the base prompt, tools, and skills. Up to 8000 characters.',
        preset: 'Agent preset',
        provider: 'Provider',
        model: 'Model',
        effort: 'Reasoning effort',
        effortDefault: 'Model default',
        enabled: 'Enabled',
        roleId: 'Role id',
        collapse: 'Collapse role',
        expand: 'Expand role',
        remove: 'Remove',
        save: 'Save roles',
        saving: 'Saving…',
        reload: 'Reload',
        saved: 'Roles saved.',
        saveFailed: 'Roles could not be saved.',
        failed: 'The role editor could not be loaded.',
        modelFailures: 'Some model catalogs could not be loaded: {providers}.',
        noPresets: 'No agent presets are available.',
        noProviders: 'No LLM providers are available.',
        effortFailed: 'The model’s reasoning efforts could not be loaded.',
        currentEffort: '{effort} (unavailable)',
        missing: '{value} (missing)',
        selectPreset: 'Select a preset',
        selectProvider: 'Select a provider',
        selectModel: 'Select a model',
        toolsLabel: 'Tools this role may use',
        toolsHint: 'Uncheck a tool to deny it to this role’s subagents. A tool added to the preset later stays allowed unless you deny it.',
        toolsLoading: 'Loading tools…',
        toolsFailed: 'The tools for this preset could not be listed. You can still add tool names below.',
        toolsRetry: 'Try again',
        toolUnlisted: 'not listed for this preset',
        addToolPlaceholder: 'Add a tool name to deny',
        addTool: 'Add',
        toolInvalid: 'Use a plain tool name. run_code cannot be denied.',
        toolsLimit: 'A role can deny at most 100 tools.',
      },
      aiRename: {
        title: 'AI Rename',
        description: 'Choose the model and reasoning effort used when “Rename with AI…” titles a session. The model reads a bounded excerpt of the conversation and returns a short title.',
        primaryModel: 'Session’s primary model',
        model: 'Model',
        effort: 'Reasoning effort',
        effortDefault: 'Model default',
        provider: 'Provider',
        selectModel: 'Select a model',
        save: 'Save model',
        saving: 'Saving…',
        reload: 'Reload',
        saved: 'AI Rename settings saved.',
        saveFailed: 'AI Rename settings could not be saved.',
        failed: 'AI Rename settings could not be loaded.',
        modelFailures: 'Some model catalogs could not be loaded: {providers}.',
        effortFailed: 'The model’s reasoning efforts could not be loaded.',
        currentEffort: '{effort} (unavailable)',
        missing: '{value} (missing)',
        hint: 'With no model chosen, AI Rename uses the model recorded in the session and its lowest supported reasoning effort. Choosing a model here overrides that for AI Rename only.',
        firstPrompt: 'Rename automatically on the first prompt',
        firstPromptHint: 'When a session gets its first human prompt, AI Rename runs immediately. Subagent sessions and seeded or forked history are skipped.',
        done: 'Renamed to “{title}”.',
      },
      remote: {
        title: 'Remote access',
        description: 'Make this Desktop session reachable from another device on the same network or over Tailscale. DSH’s Remote connection sign-in handles browser access.',
        loading: 'Loading remote access…',
        failed: 'Remote access settings could not be loaded.',
        noAddresses: 'No non-loopback LAN or Tailscale address was found.',
        address: 'Reachable address',
        tailscale: 'Tailscale',
        lan: 'LAN',
        recommended: 'Recommended',
        warningTitle: 'Remote browsers get full owner access',
        warning: 'A signed-in remote browser can read files, run commands, change settings and plugins, and use the launch-token link in DSH’s Remote connection page. This Desktop profile currently uses danger-full-access with approval never. Use Tailscale. Plain LAN HTTP is unencrypted.',
        persistLabel: 'Keep remote access after restart',
        persistHint: 'When on, this connection and its port resume automatically after DSH restarts. When off, they do not resume, but the address and port stay as next-time defaults.',
        lanConfirm: 'I understand that enabling this LAN address exposes full DSH owner access over unencrypted HTTP.',
        enable: 'Enable remote access',
        enabling: 'Starting…',
        stop: 'Turn off remote access',
        stopping: 'Stopping…',
        current: 'Current address',
        accessUrl: 'Access address',
        copyUrl: 'Copy URL',
        copiedUrl: 'Access URL copied.',
        copyFailed: 'Could not copy. Check clipboard permissions.',
        copyLogin: 'Copy login link',
        copiedLogin: 'Login link copied.',
        loginLinkNote: 'The login link contains the reusable DSH launch token. Keep it private.',
        loginLinkUnavailable: 'A login link is not available for this address.',
        createQr: 'Create login QR code',
        qrTitle: 'One-use login QR code',
        qrWarning: 'Anyone with this code can sign in until it is used or expires. Keep it private.',
        qrUsed: 'Code used. Check the device to confirm sign-in.',
        qrExpired: 'This code has expired. Create a new one to sign in.',
        qrCancelled: 'Code cancelled.',
        qrReplaced: 'Another code replaced this one. Create a new code to continue.',
        qrFailed: 'Could not create a login code.',
        qrStatusFailed: 'Could not confirm this code’s status.',
        qrExpires: 'Expires in {seconds}s',
        qrCancel: 'Cancel code',
        qrNew: 'New code',
        qrClose: 'Close',
        statusUnavailable: 'DSH’s Remote connection service is unavailable, so browser sign-in controls are disabled.',
        statusUntrusted: 'DSH does not trust this advertised address, so QR login is disabled.',
        statusUnreachable: 'DSH sees this advertised address as unreachable, so QR login is disabled.',
        stopNote: 'Turning this off closes the listener. DSH browser cookies already issued are not revoked; sign out devices from Settings → Remote connection in a remote browser.',
        manage: 'Device sign-out is available from Settings → Remote connection in a remote browser.',
        pairingTitle: 'Pairing requests',
        pairingDescription: 'Open this app on the other device and request pairing. Compare the codes before approving.',
        pairingPermission: 'Approval gives that browser full access to this app, including approving other devices.',
        pairingCode: 'Pairing code',
        pairingSourceIp: 'Source IP',
        pairingSourceIpUnknown: 'Unknown',
        pairingApprove: 'Approve',
        pairingDeny: 'Deny',
        pairingEmpty: 'No pairing requests.',
        pairingLoading: 'Loading pairing requests…',
        pairingReadFailed: 'Could not load pairing requests.',
        pairingApproved: 'Request approved.',
        pairingDenied: 'Request denied.',
        pairingUnavailable: 'This request is no longer awaiting approval.',
        pairingFailed: 'Could not confirm your decision. Try again.',
        port: 'Port',
        portPlaceholder: 'Automatic',
        portHint: 'Leave blank for an automatic port. The port can be changed only while remote access is off.',
        portInvalid: 'The port must be a whole number from 1 to 65535.',
        addressChangeNote: 'One address and port are active at a time. To switch between LAN and Tailscale or change the port, turn remote access off and enable it again; the new address needs a new sign-in.',
        checkAgain: 'Check again',
      },
      menu: {
        deleteSession: 'Delete session…',
        aiRename: 'Rename with AI…',
      },
      deleteSession: {
        title: 'Delete session?',
        deletedTitle: 'Session deleted',
        body: 'This permanently deletes “{title}”, its subagent sessions, linked side conversations, and any running work. Ordinary forks remain. This cannot be undone. Memory vault notes are kept.',
        confirm: 'Delete session',
        deleting: 'Deleting…',
        failed: 'The session could not be deleted.',
        deletedRefreshFailed: 'The session was deleted, but the session list could not be refreshed.',
        retryRefresh: 'Try again',
        errors: {
          unknown: 'Session not found. It may already have been deleted.',
          'subagent-root': 'This is a subagent session. Delete its parent session instead.',
          'delete-unsupported': 'Session storage does not support deletion.',
          'delete-timeout': 'The session did not release its running work in time. Stop it and try again.',
          'in-use': 'Another process is using this session. Close it and try again.',
          'delete-failed': 'The session could not be deleted.',
        },
      },
      memory: {
        title: 'Memory vault',
        description: 'A local SQLite notebook shared by sessions. The assistant saves durable notes; relevant notes and pinned notes are injected automatically where the session preset allows runtime context. Chat and Minimal do not receive automatic memory or the memory tools.',
        warning: 'Memories are stored locally in plain text. Sessions can receive them through automatic injection, even when memory tools are denied. Automatic idle saving sends a bounded conversation excerpt and recent notes to the configured model. Session deletion keeps this data. Clear removes the vault, but copies already recorded in session logs remain until those sessions are deleted.',
        autoSettingsTitle: 'Automatic memory',
        autoSettingsDescription: 'Choose which automatic memory actions are enabled. Changes apply immediately.',
        autoSaveIdle: 'Save automatically after a quiet turn',
        autoSaveIdleHint: 'When a turn ends and the session stays quiet for the idle time, a model summarizes the new conversation into memory notes.',
        autoSaveCompaction: 'Save compaction summaries',
        autoSaveCompactionHint: 'When DSH compacts older history, save the summary as a memory note.',
        autoReadFirstMessage: 'Use the session’s first message when finding notes',
        autoReadFirstMessageHint: 'Include the first human message with the latest messages when selecting notes for automatic injection.',
        summarizerTitle: 'Idle summarizer',
        summarizerDescription: 'Choose the model and reasoning effort used to write notes after a quiet turn, and how long to wait.',
        primaryModel: 'Session’s primary model',
        provider: 'Provider',
        model: 'Model',
        effort: 'Reasoning effort',
        effortDefault: 'Model default',
        selectModel: 'Select a model',
        currentEffort: '{effort} (unavailable)',
        missing: '{value} (missing)',
        modelFailures: 'Some model catalogs could not be loaded: {providers}.',
        noProviders: 'No LLM providers are available.',
        effortFailed: 'The model’s reasoning efforts could not be loaded.',
        idleMinutes: 'Idle time (minutes)',
        idleMinutesHint: 'From 1 to 60 minutes. The timer starts when a turn ends and resets on new activity.',
        saveSettings: 'Save',
        savingSettings: 'Saving…',
        settingsSaved: 'Settings saved.',
        settingsSaveFailed: 'The memory settings could not be saved.',
        settingsFailed: 'The memory settings could not be loaded.',
        source: {
          manual: 'Assistant',
          idle: 'Auto (idle)',
          compaction: 'Auto (compaction)',
        },
        sourceSession: 'Session {id}',
        usageTitle: 'Storage',
        mainUsage: '{used} of {quota} ({percent}%)',
        totalUsage: 'Total on disk including temporary SQLite files: {total}',
        counts: '{memories} memories',
        memories: 'Memories',
        memoriesEmpty: 'No memories saved.',
        bounded: 'Showing the latest {count} memories.',
        pinned: 'pinned',
        updated: 'Updated {time}',
        edit: 'Edit',
        delete: 'Delete',
        save: 'Save',
        saving: 'Saving…',
        saved: 'Entry saved.',
        deleted: 'Entry deleted.',
        titleLabel: 'Title',
        contentLabel: 'Content',
        tagsLabel: 'Tags',
        tagsHint: 'Separate tags with commas.',
        pinnedLabel: 'Pin this note for automatic injection',
        deleteTitle: 'Delete entry?',
        deleteBody: 'This permanently deletes “{title}”. This cannot be undone.',
        deleteConfirm: 'Delete entry',
        deleting: 'Deleting…',
        clear: 'Clear memory vault',
        clearTitle: 'Clear memory vault?',
        clearBody: 'This permanently removes {count} records. This cannot be undone.',
        clearBodyError: 'This permanently removes all vault records and replaces an unreadable database. This cannot be undone.',
        clearConfirm: 'Clear vault',
        clearing: 'Clearing…',
        cleared: 'Memory vault cleared.',
        clearFailed: 'The memory vault could not be cleared.',
        loadFailed: 'The memory vault could not be loaded.',
        storageError: 'The vault could not be read: {message}',
        retry: 'Try again',
      },
      gitStatus: {
        title: 'Git',
        checking: 'Checking…',
        notRepository: 'Not a git repository',
        unavailable: 'Git status unavailable',
        error: 'Git error',
        branch: 'Branch',
        detached: 'detached',
        upstream: 'Upstream',
        changes: 'Changes',
        modified: 'Modified',
        untracked: 'Untracked',
        root: 'Repository root',
        worktree: 'Worktree',
        lastCommit: 'Last commit',
        ahead: 'Ahead',
        behind: 'Behind',
      },
    }

    function flattenLocale(dictionary, prefix = '', target = {}) {
      for (const [key, value] of Object.entries(dictionary)) {
        const path = prefix === '' ? key : `${prefix}.${key}`
        if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
          flattenLocale(value, path, target)
        } else {
          target[path] = value
        }
      }
      return target
    }

    function normalizeFeatures(value) {
      const features = {}
      for (const key of FEATURE_KEYS) {
        features[key] = value?.[key] !== false
      }
      return features
    }

    const DIAGRAM_FENCE = 'html-diagram'
    const DIAGRAM_MAX_BYTES = 256 * 1024
    const DIAGRAM_DEFAULT_HEIGHT = 320
    const DIAGRAM_MIN_HEIGHT = 80
    const DIAGRAM_MAX_HEIGHT = 1200
    const DIAGRAM_MAX_PASSES = 5
    const MAX_DENY_TOOLS = 100
    const MAX_ROLE_INSTRUCTIONS = 8000
    const DIAGRAM_CSP = "default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:; media-src data:; script-src 'none'; connect-src 'none'; frame-src 'none'; object-src 'none'; form-action 'none'; base-uri 'none'"

    function diagramHeight(meta) {
      const match = typeof meta === 'string' ? /(?:^|\s)height\s*=\s*(\d+)/i.exec(meta) : null
      if (match === null) return DIAGRAM_DEFAULT_HEIGHT
      const value = Number(match[1])
      if (!Number.isFinite(value)) return DIAGRAM_DEFAULT_HEIGHT
      return Math.min(DIAGRAM_MAX_HEIGHT, Math.max(DIAGRAM_MIN_HEIGHT, value))
    }

    function diagramTooLarge(code) {
      if (code.length > DIAGRAM_MAX_BYTES) return true
      if (typeof TextEncoder !== 'function') return false
      return new TextEncoder().encode(code).length > DIAGRAM_MAX_BYTES
    }

    function sanitizeDiagramDocument(parsed) {
      for (const element of parsed.querySelectorAll('script, object, embed, iframe, frame, frameset, base, link, meta, template, noscript, set, animate, animateColor, animateMotion, animateTransform, discard, mpath')) {
        element.remove()
      }
      for (const element of parsed.querySelectorAll('*')) {
        for (const attribute of [...element.attributes]) {
          const name = attribute.name.toLowerCase()
          const value = attribute.value.trim().toLowerCase()
          if (name.startsWith('on') || name === 'srcdoc' || name === 'srcset' || name === 'poster' || name === 'action' || name === 'formaction' || name === 'href' || name === 'xlink:href') {
            element.removeAttribute(attribute.name)
          } else if (name === 'src' && !value.startsWith('data:')) {
            element.removeAttribute(attribute.name)
          }
        }
      }
    }

    function buildDiagramDocument(code) {
      if (typeof code !== 'string' || diagramTooLarge(code) || !/\S/.test(code)) return null
      if (typeof DOMParser !== 'function') return null
      try {
        let html = code
        for (let pass = 0; pass < DIAGRAM_MAX_PASSES; pass++) {
          const parsed = new DOMParser().parseFromString(`<!doctype html>${html}`, 'text/html')
          if (parsed.documentElement === null || parsed.head === null) return null
          sanitizeDiagramDocument(parsed)
          const next = parsed.documentElement.outerHTML
          if (next !== html) {
            html = next
            continue
          }
          const charset = parsed.createElement('meta')
          charset.setAttribute('charset', 'utf-8')
          const policy = parsed.createElement('meta')
          policy.setAttribute('http-equiv', 'Content-Security-Policy')
          policy.setAttribute('content', DIAGRAM_CSP)
          parsed.head.prepend(policy)
          parsed.head.prepend(charset)
          return `<!doctype html>${parsed.documentElement.outerHTML}`
        }
        return null
      } catch {
        return null
      }
    }

    function iconSvg(size, ...children) {
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.5,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
        focusable: 'false',
        style: { display: 'block' },
      }, ...children)
    }

    function DshPlusIcon({ size = 16 }) {
      return iconSvg(size,
        h('path', { d: 'M4 7h9M19 7h1M4 17h1M11 17h9' }),
        h('circle', { cx: 16, cy: 7, r: 2 }),
        h('circle', { cx: 8, cy: 17, r: 2 }))
    }

    function RemoteAccessIcon({ size = 16 }) {
      return iconSvg(size,
        h('circle', { cx: 12, cy: 12, r: 2 }),
        h('path', { d: 'M7.7 9.5a5 5 0 0 0 0 5' }),
        h('path', { d: 'M16.3 9.5a5 5 0 0 1 0 5' }),
        h('path', { d: 'M4.2 7.5a9 9 0 0 0 0 9' }),
        h('path', { d: 'M19.8 7.5a9 9 0 0 1 0 9' }))
    }

    function GlobalBehaviourIcon({ size = 16 }) {
      return iconSvg(size,
        h('path', { d: 'M6.5 3h7l5 5v11.5a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 5 19.5V4.5A1.5 1.5 0 0 1 6.5 3Z' }),
        h('path', { d: 'M13.5 3v5h5' }),
        h('path', { d: 'M8.5 12.5h7M8.5 16.5h7' }))
    }

    function SkillCatalogIcon({ size = 16 }) {
      return iconSvg(size,
        h('path', { d: 'M12 6.5C10 5.3 7.2 4.5 4 4.5v13c3.2 0 6 .8 8 2' }),
        h('path', { d: 'M12 6.5c2-1.2 4.8-2 8-2v13c-3.2 0-6 .8-8 2' }),
        h('path', { d: 'M12 6.5v13' }))
    }

    function SubagentRolesIcon({ size = 16 }) {
      return iconSvg(size,
        h('circle', { cx: 9, cy: 8.5, r: 3 }),
        h('path', { d: 'M3.5 20a5.5 5.5 0 0 1 11 0' }),
        h('circle', { cx: 17, cy: 9, r: 2.2 }),
        h('path', { d: 'M16.5 15.5a4.5 4.5 0 0 1 4.5 4.5' }))
    }

    function SessionDeleteIcon({ size = 16 }) {
      return iconSvg(size,
        h('path', { d: 'M4.5 7h15' }),
        h('path', { d: 'M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7' }),
        h('path', { d: 'M6.5 7l.8 11.5A1.5 1.5 0 0 0 8.8 20h6.4a1.5 1.5 0 0 0 1.5-1.5L17.5 7' }),
        h('path', { d: 'M10 11v5M14 11v5' }))
    }

    function RichDiagramsIcon({ size = 16 }) {
      return iconSvg(size,
        h('rect', { x: 3, y: 4, width: 7, height: 5, rx: 1.5 }),
        h('rect', { x: 14, y: 15, width: 7, height: 5, rx: 1.5 }),
        h('path', { d: 'M10 6.5h3.5a2 2 0 0 1 2 2V15' }),
        h('path', { d: 'M13 13l2.5 2 2.5-2' }))
    }

    function MemoryVaultIcon({ size = 16 }) {
      return iconSvg(size,
        h('rect', { x: 4, y: 4, width: 16, height: 16, rx: 2 }),
        h('path', { d: 'M8 8.5h8M8 12h8M8 15.5h5' }))
    }

    function AiRenameIcon({ size = 16 }) {
      return iconSvg(size,
        h('path', { d: 'M4 6h9M4 10h6M4 14h4' }),
        h('path', { d: 'M14.5 4l1.2 2.8L18.5 8l-2.8 1.2L14.5 12l-1.2-2.8L10.5 8l2.8-1.2z' }),
        h('path', { d: 'M15 14.5l.8 1.7 1.7.8-1.7.8-.8 1.7-.8-1.7-1.7-.8 1.7-.8z' }))
    }

    function GitStatusIcon({ size = 16 }) {
      return iconSvg(size,
        h('circle', { cx: 7, cy: 6, r: 2 }),
        h('circle', { cx: 7, cy: 18, r: 2 }),
        h('circle', { cx: 17, cy: 8, r: 2 }),
        h('path', { d: 'M7 8v8M17 10c0 3-2 4-5 4H7' }))
    }

    const FEATURE_ICONS = {
      remoteAccess: RemoteAccessIcon,
      sessionDelete: SessionDeleteIcon,
      aiRename: AiRenameIcon,
      gitStatus: GitStatusIcon,
      globalBehaviour: GlobalBehaviourIcon,
      skillCatalog: SkillCatalogIcon,
      subagentRoles: SubagentRolesIcon,
      richDiagrams: RichDiagramsIcon,
      memoryVault: MemoryVaultIcon,
    }

    const css = `
.dsh-plus-section{display:flex;flex-direction:column;gap:24px;max-width:760px;color:var(--dsw-alias-label-primary);font-size:14px;line-height:1.5}
.dsh-plus-heading{margin:0;font-size:16px;font-weight:500;line-height:24px}
.dsh-plus-text{margin:0;font-size:14px;line-height:22px;color:var(--dsw-alias-label-secondary)}
.dsh-plus-card{border:0.5px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1);padding:16px;display:flex;flex-direction:column;gap:12px}
.dsh-plus-meta{display:flex;flex-direction:column;gap:4px}
.dsh-plus-label{font-size:12px;font-weight:500;color:var(--dsw-alias-label-secondary)}
.dsh-plus-path{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;line-height:18px;overflow-wrap:anywhere;color:var(--dsw-alias-label-secondary)}
.dsh-plus-textarea{width:100%;min-height:320px;box-sizing:border-box;resize:vertical;border:0.5px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);padding:10px 12px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:13px;line-height:1.5}
.dsh-plus-textarea:focus-visible,.dsh-plus-button:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.dsh-plus-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.dsh-plus-button{appearance:none;border:0.5px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);padding:6px 12px;font:inherit;font-weight:500;cursor:pointer}
.dsh-plus-button--primary{background:var(--dsw-alias-brand-primary);border-color:transparent;color:var(--dsw-alias-bg-base)}
.dsh-plus-button--danger{background:var(--dsw-alias-state-error-primary);border-color:transparent;color:var(--dsw-alias-bg-base)}
.dsh-plus-button:disabled{opacity:.5;cursor:default}
.dsh-plus-button:not(:disabled):hover{filter:brightness(1.05)}
.dsh-plus-notice{border-left:3px solid var(--dsw-alias-state-warn-primary);border-radius:6px;background:var(--dsw-alias-bg-layer-2);padding:10px 12px;font-size:13px;line-height:20px}
.dsh-plus-error{margin:0;color:var(--dsw-alias-state-error-primary);font-size:13px;line-height:20px}
.dsh-plus-success{margin:0;color:var(--dsw-alias-state-success-primary);font-size:13px;line-height:20px}
.dsh-plus-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column}
.dsh-plus-item{padding:14px 0;border-top:0.5px solid var(--dsw-alias-border-l1);display:flex;flex-direction:column;gap:4px}
.dsh-plus-item:first-child{border-top:0;padding-top:0}
.dsh-plus-item:last-child{padding-bottom:0}
.dsh-plus-item-name{margin:0;font-size:14px;font-weight:500}
.dsh-plus-item--editing{gap:12px;border-radius:8px;background:var(--dsw-alias-bg-base);padding:12px}
.dsh-plus-list .dsh-plus-item--editing{border-top-color:transparent;padding-top:12px}
.dsh-plus-empty{margin:0;font-size:14px;line-height:22px;color:var(--dsw-alias-label-secondary)}
.dsh-plus-role{border:0.5px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1);padding:16px;display:flex;flex-direction:column;gap:12px}
.dsh-plus-role-head{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
.dsh-plus-role-title{display:flex;align-items:center;gap:8px;min-width:0;flex:1 1 0}
.dsh-plus-role-title .dsh-plus-item-name{flex:0 0 auto}
.dsh-plus-role-summary{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;color:var(--dsw-alias-label-secondary)}
.dsh-plus-role-body{display:flex;flex-direction:column;gap:12px}
.dsh-plus-role-toggle{appearance:none;display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;width:22px;height:22px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}
.dsh-plus-role-toggle:hover{background:var(--dsw-alias-bg-layer-2)}
.dsh-plus-role-toggle:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.dsh-plus-role-id{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:var(--dsw-alias-label-secondary)}
.dsh-plus-field{display:flex;flex-direction:column;gap:4px;min-width:0}
.dsh-plus-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(168px,1fr));gap:12px}
.dsh-plus-input,.dsh-plus-select{width:100%;box-sizing:border-box;border:0.5px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);padding:6px 8px;font:inherit;min-width:0}
.dsh-plus-input{min-height:60px;resize:vertical}
.dsh-plus-input:focus-visible,.dsh-plus-select:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.dsh-plus-check{display:flex;align-items:center;gap:8px;font-size:14px;line-height:22px}
.dsh-plus-check input{accent-color:var(--dsw-alias-brand-primary)}
.dsh-plus-feature-list{display:flex;flex-direction:column;gap:12px}
.dsh-plus-feature{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;border:0.5px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1);padding:16px}
.dsh-plus-feature-main{display:flex;align-items:flex-start;gap:12px;flex:1;min-width:0}
.dsh-plus-feature-icon{display:flex;align-items:center;justify-content:center;flex:0 0 auto;width:32px;height:32px;border-radius:8px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary)}
.dsh-plus-feature-copy{display:flex;flex-direction:column;gap:4px;min-width:0}
.dsh-plus-switch{appearance:none;box-sizing:border-box;position:relative;flex:0 0 auto;width:40px;height:24px;border-radius:12px;border:0.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);padding:0;margin:2px 0 0;cursor:pointer}
.dsh-plus-switch::after{content:'';position:absolute;top:2px;left:2px;width:18px;height:18px;border-radius:50%;background:var(--dsw-alias-label-secondary);transition:transform .15s ease,background .15s ease}
.dsh-plus-switch[aria-checked="true"]{background:var(--dsw-alias-brand-primary);border-color:transparent}
.dsh-plus-switch[aria-checked="true"]::after{transform:translateX(16px);background:var(--dsw-alias-bg-base)}
.dsh-plus-switch:disabled{opacity:.5;cursor:default}
.dsh-plus-switch:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.dsh-plus-role .dsh-plus-button{align-self:flex-start}
.dsh-plus-address-list{display:flex;flex-direction:column;gap:8px}
.dsh-plus-address{display:flex;align-items:flex-start;gap:8px;border:0.5px solid var(--dsw-alias-border-l1);border-radius:8px;padding:10px 12px;cursor:pointer}
.dsh-plus-address input{margin:3px 0 0;accent-color:var(--dsw-alias-brand-primary)}
.dsh-plus-address-main{display:flex;flex-direction:column;gap:2px;min-width:0}
.dsh-plus-kicker{font-size:12px;font-weight:500;color:var(--dsw-alias-label-secondary)}
.dsh-plus-url{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:13px;line-height:20px;overflow-wrap:anywhere;color:var(--dsw-alias-label-primary)}
.dsh-plus-qr{display:block;width:min(240px,100%);height:auto;aspect-ratio:1/1;border-radius:8px;border:0.5px solid var(--dsw-alias-border-l2)}
.dsh-plus-qr-layout{display:flex;gap:16px;flex-wrap:wrap;align-items:flex-start}
.dsh-plus-qr-meta{display:flex;flex-direction:column;gap:8px;min-width:220px;flex:1}
.dsh-plus-overlay{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;padding:24px;background:color-mix(in srgb,var(--dsw-alias-bg-base) 65%,transparent);pointer-events:auto}
.dsh-plus-header-delete{appearance:none;display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;width:24px;height:24px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-state-error-primary);cursor:pointer}
.dsh-plus-header-delete:hover{background:var(--dsw-alias-bg-layer-2)}
.dsh-plus-header-delete:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.dsh-plus-dialog{width:min(460px,100%);box-sizing:border-box;border:0.5px solid var(--dsw-alias-border-l2);border-radius:14px;background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);padding:20px;display:flex;flex-direction:column;gap:14px}
.dsh-plus-dialog-title{margin:0;font-size:16px;font-weight:500;line-height:24px}
.dsh-plus-dialog-actions{display:flex;justify-content:flex-end;flex-wrap:wrap;gap:8px}
.dsh-plus-item-row{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
.dsh-plus-item-main{display:flex;flex-direction:column;gap:4px;min-width:0}
.dsh-plus-skill-group{display:flex;flex-direction:column;gap:6px}
.dsh-plus-skill-group+.dsh-plus-skill-group{margin-top:16px}
.dsh-plus-skill-group-head{display:flex;flex-wrap:wrap;align-items:center;gap:8px;border-bottom:0.5px solid var(--dsw-alias-border-l1);padding-bottom:6px}
.dsh-plus-skill-meta{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.dsh-plus-skill-actions{display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:8px}
.dsh-plus-link{align-self:flex-start;appearance:none;border:0;background:transparent;padding:0;color:var(--dsw-alias-brand-primary);font:inherit;font-size:12px;font-weight:500;cursor:pointer}
.dsh-plus-link:hover{text-decoration:underline}
.dsh-plus-link:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.dsh-plus-tools{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:6px 12px;border:0.5px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-base);padding:10px 12px;max-height:220px;overflow:auto}
.dsh-plus-tools .dsh-plus-check{font-size:13px;line-height:20px;min-width:0}
.dsh-plus-tool-input{box-sizing:border-box;border:0.5px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);padding:6px 8px;font:inherit;min-width:0;flex:1 1 180px;max-width:260px}
.dsh-plus-tool-add{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.dsh-plus-tool-add .dsh-plus-button{align-self:center}
.dsh-plus-vault-meta{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.dsh-plus-badge{display:inline-flex;align-items:center;border:0.5px solid var(--dsw-alias-border-l2);border-radius:999px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);padding:1px 7px;font-size:11px;line-height:16px}
.dsh-plus-badge--pinned{border-color:transparent;background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base)}
.dsh-plus-badge--disabled{border-color:transparent;background:var(--dsw-alias-state-warn-primary);color:var(--dsw-alias-bg-base)}
`

    function requestError(code, message, status) {
      const error = new Error(message)
      error.name = 'PlusRequestError'
      error.code = code
      error.status = status
      return error
    }

    function formatBytes(bytes) {
      if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
      const units = ['B', 'KiB', 'MiB', 'GiB']
      let value = bytes
      let index = 0
      while (value >= 1024 && index < units.length - 1) {
        value /= 1024
        index += 1
      }
      const digits = index === 0 ? 0 : value >= 100 ? 0 : value >= 10 ? 1 : 2
      return `${value.toFixed(digits)} ${units[index]}`
    }

    async function api(suffix, options = {}) {
      const init = {
        method: options.method ?? 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
        redirect: 'error',
        signal: options.signal,
      }
      if (options.body !== undefined) {
        init.headers = { 'content-type': 'application/json' }
        init.body = JSON.stringify(options.body)
      }
      let response
      try {
        response = await fetch(`${API}${suffix}`, init)
      } catch (error) {
        if (error?.name === 'AbortError') throw error
        throw requestError('network', 'Could not reach the Host.', 0)
      }
      const text = await response.text()
      let data
      try {
        data = text === '' ? undefined : JSON.parse(text)
      } catch {
        data = undefined
      }
      if (!response.ok) {
        const code = typeof data?.code === 'string' ? data.code : `http-${response.status}`
        const message = typeof data?.message === 'string' ? data.message : `The request failed (${response.status}).`
        throw requestError(code, message, response.status)
      }
      return data
    }

    async function copyText(text) {
      try {
        if (navigator.clipboard !== undefined) {
          await navigator.clipboard.writeText(text)
          return true
        }
      } catch {
        // Fall back to a selected textarea when the async clipboard is refused.
      }
      try {
        const area = document.createElement('textarea')
        area.value = text
        area.setAttribute('readonly', '')
        area.style.position = 'fixed'
        area.style.opacity = '0'
        document.body.appendChild(area)
        area.select()
        const copied = document.execCommand('copy')
        area.remove()
        return copied
      } catch {
        return false
      }
    }

    function emptyQr() {
      return { phase: 'idle', ticketId: null, dataUrl: null, expiresAt: 0, remaining: 0, error: null, statusError: false }
    }

    function useLoader(load) {
      const [state, setState] = useState({ phase: 'loading', data: null, error: null })
      const generation = useRef(0)
      const reload = useCallback(async () => {
        const id = ++generation.current
        setState(current => ({ phase: 'loading', data: current.data, error: null }))
        try {
          const data = await load()
          if (generation.current === id) setState({ phase: 'ready', data, error: null })
        } catch (error) {
          if (generation.current === id) setState({ phase: 'error', data: null, error })
        }
      }, [load])
      useEffect(() => {
        void reload()
        return () => { generation.current += 1 }
      }, [reload])
      return { state, reload }
    }

    function useDialogFocus(dialogRef, cancelRef, open, onCancel) {
      const onCancelRef = useRef(onCancel)
      onCancelRef.current = onCancel
      useEffect(() => {
        if (!open) return undefined
        const previous = document.activeElement
        const timer = window.setTimeout(() => { cancelRef.current?.focus() }, 0)
        const onKeyDown = event => {
          if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            onCancelRef.current()
            return
          }
          if (event.key !== 'Tab') return
          const dialog = dialogRef.current
          if (dialog === null) return
          const focusable = [...dialog.querySelectorAll('button:not([disabled])')]
          if (focusable.length === 0) return
          const first = focusable[0]
          const last = focusable[focusable.length - 1]
          if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
            event.preventDefault()
            last.focus()
          } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
            event.preventDefault()
            first.focus()
          }
        }
        document.addEventListener('keydown', onKeyDown, true)
        return () => {
          window.clearTimeout(timer)
          document.removeEventListener('keydown', onKeyDown, true)
          if (previous instanceof HTMLElement) previous.focus()
        }
      }, [open])
    }

    function Styles() {
      return h('style', null, css)
    }

    function ErrorNotice({ message }) {
      return h('p', { className: 'dsh-plus-error', role: 'alert' }, message)
    }

    function GlobalBehaviourSection({ t }) {
      const [draft, setDraft] = useState(null)
      const [digest, setDigest] = useState(null)
      const [saving, setSaving] = useState(false)
      const [note, setNote] = useState(null)
      const [failure, setFailure] = useState(null)
      const load = useCallback(() => api('/instructions'), [])
      const { state, reload } = useLoader(load)

      useEffect(() => {
        if (state.phase !== 'ready' || state.data === null) return
        setDraft(state.data.content)
        setDigest(state.data.digest)
        setFailure(null)
      }, [state.phase, state.data])

      const save = async () => {
        if (draft === null || saving || state.data?.symlink) return
        setSaving(true)
        setNote(null)
        setFailure(null)
        try {
          const saved = await api('/instructions', { method: 'POST', body: { content: draft, digest } })
          setDigest(saved.digest)
          setDraft(saved.content)
          setNote(t('global.saved'))
          await reload()
        } catch (error) {
          setFailure(error)
        } finally {
          setSaving(false)
        }
      }

      const data = state.phase === 'ready' ? state.data : null
      const fileMissing = data !== null && !data.exists
      const symlink = data?.symlink === true
      const sourceLimit = data?.limits?.sourceBytes ?? 1048576
      const promptLimit = data?.limits?.promptBytes ?? 65536
      const draftBytes = useMemo(() => new TextEncoder().encode(draft ?? '').length, [draft])

      return h('div', { className: 'dsh-plus-section' },
        h(Styles),
        h('h2', { className: 'dsh-plus-heading' }, t('global.title')),
        h('p', { className: 'dsh-plus-text' }, t('global.description')),
        state.phase === 'error'
          ? h('div', { className: 'dsh-plus-card' },
            h(ErrorNotice, { message: state.error?.message ?? t('global.failed') }),
            h('div', { className: 'dsh-plus-actions' },
              h('button', { type: 'button', className: 'dsh-plus-button', onClick: () => { void reload() } }, t('common.retry'))))
          : h('div', { className: 'dsh-plus-card' },
            data === null
              ? h('p', { className: 'dsh-plus-text' }, t('common.loading'))
              : [
                h('div', { key: 'meta', className: 'dsh-plus-meta' },
                  h('span', { className: 'dsh-plus-label' }, t('global.file')),
                  h('span', { className: 'dsh-plus-path' }, data.path),
                  h('span', { className: 'dsh-plus-text' }, fileMissing
                    ? t('global.missing')
                    : t('global.bytes', { bytes: draftBytes }))),
                symlink
                  ? h('div', { key: 'symlink', className: 'dsh-plus-notice' }, t('global.symlink'))
                  : null,
                symlink
                  ? null
                  : h('textarea', {
                    key: 'editor',
                    className: 'dsh-plus-textarea',
                    'aria-label': t('global.contentLabel'),
                    spellCheck: false,
                    disabled: saving,
                    value: draft ?? '',
                    onChange: event => { setDraft(event.target.value); setNote(null); setFailure(null) },
                  }),
                h('div', { key: 'budget', className: 'dsh-plus-notice' }, draftBytes > promptLimit
                  ? t('global.overBudget', { bytes: draftBytes })
                  : t('global.budget')),
                h('span', { key: 'limit', className: 'dsh-plus-label' }, t('global.sourceLimit', { bytes: sourceLimit })),
                h('div', { key: 'actions', className: 'dsh-plus-actions' },
                  h('button', {
                    type: 'button',
                    className: 'dsh-plus-button dsh-plus-button--primary',
                    disabled: saving || draft === null || symlink || draftBytes > sourceLimit,
                    onClick: () => { void save() },
                  }, saving ? t('global.saving') : t('global.save')),
                  h('button', {
                    type: 'button',
                    className: 'dsh-plus-button',
                    disabled: saving,
                    onClick: () => { setNote(null); setFailure(null); void reload() },
                  }, t('global.reload'))),
                note === null ? null : h('p', { key: 'note', className: 'dsh-plus-success', role: 'status' }, note),
                failure === null ? null : h('div', { key: 'failure' },
                  h(ErrorNotice, { message: failure.code === 'instructions/changed' ? t('global.conflict') : failure.message }),
                  failure.code === 'instructions/changed'
                    ? h('button', {
                      type: 'button',
                      className: 'dsh-plus-button',
                      disabled: saving,
                      onClick: () => { setFailure(null); setNote(null); void reload() },
                    }, t('common.reload'))
                    : null),
              ]))
    }

    function ConfirmDialog({ title, body, confirmLabel, cancelLabel, danger, busy, onCancel, onConfirm }) {
      const dialogRef = useRef(null)
      const cancelRef = useRef(null)
      useDialogFocus(dialogRef, cancelRef, true, onCancel)
      return h('div', { className: 'dsh-plus-overlay', role: 'presentation' },
        h('div', {
          ref: dialogRef,
          className: 'dsh-plus-dialog',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-labelledby': 'dsh-plus-confirm-title',
          'aria-busy': busy ? 'true' : undefined,
        },
        h('h2', { id: 'dsh-plus-confirm-title', className: 'dsh-plus-dialog-title' }, title),
        h('p', { className: 'dsh-plus-text' }, body),
        h('div', { className: 'dsh-plus-dialog-actions' },
          h('button', {
            ref: cancelRef,
            type: 'button',
            className: 'dsh-plus-button',
            disabled: busy,
            onClick: onCancel,
          }, cancelLabel),
          h('button', {
            type: 'button',
            className: danger ? 'dsh-plus-button dsh-plus-button--danger' : 'dsh-plus-button dsh-plus-button--primary',
            disabled: busy,
            onClick: onConfirm,
          }, confirmLabel))))
    }

    function MemoryVaultSection({ t }) {
      const load = useCallback(() => api('/memory'), [])
      const { state, reload } = useLoader(load)
      const [confirming, setConfirming] = useState(false)
      const [busy, setBusy] = useState(false)
      const [note, setNote] = useState(null)
      const [failure, setFailure] = useState(null)
      const [editingId, setEditingId] = useState(null)
      const [draft, setDraft] = useState(null)
      const [entryBusy, setEntryBusy] = useState(null)
      const [entryFailure, setEntryFailure] = useState(null)
      const [deleting, setDeleting] = useState(null)
      const data = state.phase === 'ready' ? state.data : null
      const total = data?.counts?.memories ?? 0
      const entryActionsDisabled = entryBusy !== null || deleting !== null || editingId !== null
      const loadSettings = useCallback(() => api('/memory/settings'), [])
      const { state: settingsState, reload: reloadSettings } = useLoader(loadSettings)
      const [settingsDraft, setSettingsDraft] = useState(null)
      const [settingsBaseline, setSettingsBaseline] = useState('')
      const [settingsSaving, setSettingsSaving] = useState(false)
      const [settingsNote, setSettingsNote] = useState(null)
      const [settingsFailure, setSettingsFailure] = useState(null)
      const [toggles, setToggles] = useState({
        autoSaveIdle: true,
        autoSaveCompaction: true,
        autoReadFirstMessage: true,
      })
      const [toggleBusy, setToggleBusy] = useState(null)
      const [toggleFailure, setToggleFailure] = useState(null)

      useEffect(() => {
        if (settingsState.phase !== 'ready' || settingsState.data === null) return
        const saved = settingsState.data.settings
        if (saved === undefined || saved === null || typeof saved !== 'object') return
        setToggles({
          autoSaveIdle: saved.autoSaveIdle === true,
          autoSaveCompaction: saved.autoSaveCompaction === true,
          autoReadFirstMessage: saved.autoReadFirstMessage === true,
        })
        const draft = {
          provider: saved.provider,
          model: saved.model,
          reasoningEffort: saved.reasoningEffort,
          idleMinutes: String(saved.idleMinutes),
        }
        setSettingsDraft(draft)
        setSettingsBaseline(JSON.stringify(draft))
        setSettingsNote(null)
        setSettingsFailure(null)
        setToggleFailure(null)
      }, [settingsState.phase, settingsState.data])

      const provider = settingsDraft?.provider ?? ''
      const model = settingsDraft?.model ?? ''
      const efforts = useModelEfforts(provider, model, '/memory/settings')
      const settingsDirty = settingsDraft !== null && JSON.stringify(settingsDraft) !== settingsBaseline
      const settingsIncomplete = provider.length > 0 && model.length === 0

      const toggleSetting = async (key, checked) => {
        if (toggleBusy !== null) return
        const previous = toggles[key]
        setToggles(current => ({ ...current, [key]: checked }))
        setToggleBusy(key)
        setToggleFailure(null)
        setSettingsFailure(null)
        setSettingsNote(null)
        try {
          const result = await api('/memory/settings', { method: 'POST', body: { [key]: checked } })
          const saved = result?.settings?.[key]
          if (typeof saved !== 'boolean') {
            throw requestError('memory/invalid', 'The Host returned an invalid setting.', 0)
          }
          setToggles(current => ({ ...current, [key]: saved }))
        } catch (error) {
          setToggles(current => ({ ...current, [key]: previous }))
          setToggleFailure(error)
        } finally {
          setToggleBusy(null)
        }
      }

      const saveSettings = async () => {
        if (settingsSaving || settingsDraft === null) return
        const idle = settingsDraft.idleMinutes.trim()
        if (!/^\d+$/.test(idle) || Number(idle) < 1 || Number(idle) > 60) {
          setSettingsFailure(requestError('memory/invalid', t('memory.idleMinutesHint'), 0))
          return
        }
        setSettingsSaving(true)
        setSettingsNote(null)
        setSettingsFailure(null)
        setToggleFailure(null)
        try {
          const result = await api('/memory/settings', {
            method: 'POST',
            body: {
              provider: settingsDraft.provider,
              model: settingsDraft.model,
              reasoningEffort: settingsDraft.reasoningEffort,
              idleMinutes: Number(idle),
            },
          })
          const saved = result?.settings
          if (saved === undefined || typeof saved !== 'object') {
            throw requestError('memory/invalid', 'The Host returned invalid settings.', 0)
          }
          const next = {
            provider: saved.provider,
            model: saved.model,
            reasoningEffort: saved.reasoningEffort,
            idleMinutes: String(saved.idleMinutes),
          }
          setSettingsDraft(next)
          setSettingsBaseline(JSON.stringify(next))
          setSettingsNote(t('memory.settingsSaved'))
        } catch (error) {
          setSettingsFailure(error)
        } finally {
          setSettingsSaving(false)
        }
      }

      const clear = async () => {
        if (busy) return
        setBusy(true)
        setNote(null)
        setFailure(null)
        try {
          await api('/memory/clear', { method: 'POST', body: { confirm: true } })
          setConfirming(false)
          setNote(t('memory.cleared'))
          await reload()
        } catch (error) {
          setConfirming(false)
          setFailure(error)
        } finally {
          setBusy(false)
        }
      }

      const resetEntry = () => {
        setEditingId(null)
        setDraft(null)
        setEntryFailure(null)
      }

      const closeEntry = () => {
        if (entryBusy !== null) return
        resetEntry()
      }

      const updateDraft = patch => {
        setDraft(current => ({ ...current, ...patch }))
        setEntryFailure(null)
        setNote(null)
      }

      const openEntry = async row => {
        if (entryBusy !== null) return
        setEditingId(row.id)
        setDraft(null)
        setEntryBusy('load')
        setEntryFailure(null)
        setNote(null)
        try {
          const result = await api(`/memory/entry?id=${encodeURIComponent(row.id)}`)
          setDraft({
            title: result.entry.title,
            content: result.entry.content,
            tags: result.entry.tags.join(', '),
            originalTags: result.entry.tags,
            originalTagsText: result.entry.tags.join(', '),
            pinned: result.entry.pinned,
            updatedAt: result.entry.updatedAt,
          })
        } catch (error) {
          setEditingId(null)
          setEntryFailure(error)
        } finally {
          setEntryBusy(null)
        }
      }

      const saveEntry = async () => {
        if (entryBusy !== null || draft === null || editingId === null) return
        setEntryBusy('save')
        setEntryFailure(null)
        setNote(null)
        try {
          await api('/memory/entry', {
            method: 'POST',
            body: {
              id: editingId,
              title: draft.title,
              content: draft.content,
              tags: draft.tags === draft.originalTagsText
                ? draft.originalTags
                : draft.tags.split(',').map(tag => tag.trim()).filter(tag => tag.length > 0),
              pinned: draft.pinned,
              expectedUpdatedAt: draft.updatedAt,
            },
          })
          resetEntry()
          setNote(t('memory.saved'))
          await reload()
        } catch (error) {
          setEntryFailure(error)
        } finally {
          setEntryBusy(null)
        }
      }

      const removeEntry = async () => {
        if (deleting === null || entryBusy !== null) return
        setEntryBusy('delete')
        setEntryFailure(null)
        setNote(null)
        try {
          await api('/memory/delete', { method: 'POST', body: { id: deleting.id } })
          if (editingId === deleting.id) resetEntry()
          setDeleting(null)
          setNote(t('memory.deleted'))
          await reload()
        } catch (error) {
          setDeleting(null)
          setEntryFailure(error)
        } finally {
          setEntryBusy(null)
        }
      }

      const renderEditor = () => draft === null
        ? h('p', { className: 'dsh-plus-text' }, t('common.loading'))
        : [
          h('label', { key: 'title', className: 'dsh-plus-field' },
            h('span', { className: 'dsh-plus-label' }, t('memory.titleLabel')),
            h('input', {
              type: 'text',
              className: 'dsh-plus-select',
              value: draft.title,
              disabled: entryBusy !== null,
              onChange: event => updateDraft({ title: event.target.value }),
            })),
          h('label', { key: 'content', className: 'dsh-plus-field' },
            h('span', { className: 'dsh-plus-label' }, t('memory.contentLabel')),
            h('textarea', {
              className: 'dsh-plus-textarea',
              value: draft.content,
              disabled: entryBusy !== null,
              spellCheck: false,
              onChange: event => updateDraft({ content: event.target.value }),
            })),
          h('label', { key: 'tags', className: 'dsh-plus-field' },
            h('span', { className: 'dsh-plus-label' }, t('memory.tagsLabel')),
            h('input', {
              type: 'text',
              className: 'dsh-plus-select',
              value: draft.tags,
              disabled: entryBusy !== null,
              onChange: event => updateDraft({ tags: event.target.value }),
            }),
            h('span', { className: 'dsh-plus-label' }, t('memory.tagsHint'))),
          h('label', { key: 'pinned', className: 'dsh-plus-check' },
            h('input', {
                type: 'checkbox',
                checked: draft.pinned,
                disabled: entryBusy !== null,
                onChange: event => updateDraft({ pinned: event.target.checked }),
              }),
            t('memory.pinnedLabel')),
          h('div', { key: 'actions', className: 'dsh-plus-actions' },
            h('button', {
              type: 'button',
              className: 'dsh-plus-button dsh-plus-button--primary',
              disabled: entryBusy !== null || draft.title.trim().length === 0 || draft.content.trim().length === 0,
              onClick: () => { void saveEntry() },
            }, entryBusy === 'save' ? t('memory.saving') : t('memory.save')),
            h('button', {
              type: 'button',
              className: 'dsh-plus-button',
              disabled: entryBusy !== null,
              onClick: closeEntry,
            }, t('common.cancel'))),
          entryFailure === null ? null : h(ErrorNotice, { key: 'failure', message: entryFailure.message }),
        ]

      const renderRows = () => {
        const rows = data.memories
        if (rows.length === 0) return h('p', { className: 'dsh-plus-empty' }, t('memory.memoriesEmpty'))
        return h('ul', { className: 'dsh-plus-list' }, rows.map(row => {
          if (editingId === row.id) {
            return h('li', { key: row.id, className: 'dsh-plus-item dsh-plus-item--editing' }, renderEditor())
          }
          return h('li', { key: row.id, className: 'dsh-plus-item' },
            h('div', { className: 'dsh-plus-item-row' },
              h('div', { className: 'dsh-plus-item-main' },
                h('p', { className: 'dsh-plus-item-name' }, row.title),
                h('p', { className: 'dsh-plus-text' }, row.excerpt),
                h('div', { className: 'dsh-plus-vault-meta' },
                  h('span', { className: 'dsh-plus-badge' }, t(`memory.source.${row.source ?? 'manual'}`)),
                  row.sourceSessionId
                    ? h('span', { className: 'dsh-plus-label' }, t('memory.sourceSession', {
                      id: row.sourceSessionId.slice(0, 8),
                    }))
                    : null,
                  row.pinned ? h('span', { className: 'dsh-plus-badge dsh-plus-badge--pinned' }, t('memory.pinned')) : null,
                  ...row.tags.map(tag => h('span', { key: tag, className: 'dsh-plus-badge' }, tag)),
                  h('span', { className: 'dsh-plus-label' }, t('memory.updated', {
                    time: new Date(row.updatedAt).toLocaleString(),
                  })))),
              h('div', { className: 'dsh-plus-actions' },
                h('button', {
                  type: 'button',
                  className: 'dsh-plus-button',
                  disabled: entryActionsDisabled,
                  onClick: () => { void openEntry(row) },
                }, t('memory.edit')),
                h('button', {
                  type: 'button',
                  className: 'dsh-plus-button dsh-plus-button--danger',
                  disabled: entryActionsDisabled,
                  onClick: () => {
                    setDeleting(row)
                    setEntryFailure(null)
                    setNote(null)
                  },
                }, t('memory.delete')))))
        }))
      }

      const renderSettings = () => {
        if (
          settingsState.phase === 'error'
          || (settingsState.data !== null && (settingsState.data.settings === undefined || settingsState.data.settings === null))
        ) {
          return h('div', { key: 'settings', className: 'dsh-plus-card' },
            h('h3', { className: 'dsh-plus-item-name' }, t('memory.autoSettingsTitle')),
            h(ErrorNotice, { message: settingsState.error?.message ?? t('memory.settingsFailed') }),
            h('div', { className: 'dsh-plus-actions' },
              h('button', {
                type: 'button',
                className: 'dsh-plus-button',
                onClick: () => { void reloadSettings() },
              }, t('common.retry'))))
        }
        if (settingsState.data === null || settingsDraft === null) {
          return h('div', { key: 'settings', className: 'dsh-plus-card' },
            h('p', { className: 'dsh-plus-text' }, t('common.loading')))
        }
        const settingsData = settingsState.data
        const modelErrorEntries = Object.entries(settingsData.modelErrors ?? {})
        const providerNames = new Map(settingsData.providers.map(entry => [entry.id, entry.name]))
        const providerChoices = [{ value: '', label: t('memory.primaryModel') }]
        for (const entry of settingsData.providers) providerChoices.push({ value: entry.id, label: entry.name })
        if (provider.length > 0 && !settingsData.providers.some(entry => entry.id === provider)) {
          providerChoices.push({ value: provider, label: t('memory.missing', { value: provider }), disabled: true })
        }
        const modelChoices = provider.length === 0
          ? [{ value: '', label: t('memory.primaryModel') }]
          : roleSelectChoices(settingsData.models[provider] ?? [], model, t('memory.missing', { value: model }))
        if (provider.length > 0 && model.length === 0) {
          modelChoices.unshift({ value: '', label: t('memory.selectModel'), disabled: true })
        }
        const effortChoices = [{ value: '', label: t('memory.effortDefault') }]
        for (const effort of efforts.data?.efforts ?? []) effortChoices.push({ value: effort.id, label: effort.name })
        if (
          typeof settingsDraft.reasoningEffort === 'string'
          && settingsDraft.reasoningEffort.length > 0
          && !effortChoices.some(choice => choice.value === settingsDraft.reasoningEffort)
        ) {
          effortChoices.push({
            value: settingsDraft.reasoningEffort,
            label: t('memory.currentEffort', { effort: settingsDraft.reasoningEffort }),
            disabled: true,
          })
        }
        const toggleRow = (key, labelKey, hintKey) => h('div', { key },
          h('label', { className: 'dsh-plus-check' },
            h('input', {
              type: 'checkbox',
              checked: toggles[key],
              disabled: toggleBusy !== null,
              onChange: event => { void toggleSetting(key, event.target.checked) },
            }),
            t(labelKey)),
          h('p', { className: 'dsh-plus-text' }, t(hintKey)))
        return h(React.Fragment, { key: 'settings' },
          h('div', { className: 'dsh-plus-card' },
            h('h3', { className: 'dsh-plus-item-name' }, t('memory.autoSettingsTitle')),
            h('p', { className: 'dsh-plus-text' }, t('memory.autoSettingsDescription')),
            toggleRow('autoSaveIdle', 'memory.autoSaveIdle', 'memory.autoSaveIdleHint'),
            toggleRow('autoSaveCompaction', 'memory.autoSaveCompaction', 'memory.autoSaveCompactionHint'),
            toggleRow('autoReadFirstMessage', 'memory.autoReadFirstMessage', 'memory.autoReadFirstMessageHint'),
            toggleFailure === null
              ? null
              : h(ErrorNotice, { message: `${t('memory.settingsSaveFailed')} ${toggleFailure.message ?? ''}`.trim() })),
          toggles.autoSaveIdle
            ? h('div', { className: 'dsh-plus-card' },
            h('h3', { className: 'dsh-plus-item-name' }, t('memory.summarizerTitle')),
            h('p', { className: 'dsh-plus-text' }, t('memory.summarizerDescription')),
            modelErrorEntries.length === 0
              ? null
              : h('div', { className: 'dsh-plus-notice' },
                t('memory.modelFailures', {
                  providers: modelErrorEntries.map(([id]) => providerNames.get(id) ?? id).join(', '),
                })),
            settingsData.providers.length === 0
              ? h('div', { className: 'dsh-plus-notice' }, t('memory.noProviders'))
              : null,
            h('div', { className: 'dsh-plus-grid' },
              h('label', { className: 'dsh-plus-field' },
                h('span', { className: 'dsh-plus-label' }, t('memory.provider')),
                h('select', {
                  className: 'dsh-plus-select',
                  value: provider,
                  disabled: settingsSaving,
                  onChange: event => {
                    const nextProvider = event.target.value
                    setSettingsDraft({
                      ...settingsDraft,
                      provider: nextProvider,
                      model: nextProvider.length === 0 ? '' : (settingsData.models[nextProvider]?.[0]?.id ?? ''),
                      reasoningEffort: '',
                    })
                    setSettingsNote(null)
                    setSettingsFailure(null)
                  },
                }, providerChoices.map(choice => h('option', {
                  key: choice.value,
                  value: choice.value,
                  disabled: choice.disabled,
                }, choice.label)))),
              h('label', { className: 'dsh-plus-field' },
                h('span', { className: 'dsh-plus-label' }, t('memory.model')),
                h('select', {
                  className: 'dsh-plus-select',
                  value: model,
                  disabled: settingsSaving || provider.length === 0,
                  onChange: event => {
                    setSettingsDraft({ ...settingsDraft, model: event.target.value, reasoningEffort: '' })
                    setSettingsNote(null)
                    setSettingsFailure(null)
                  },
                }, modelChoices.map(choice => h('option', {
                  key: choice.value,
                  value: choice.value,
                  disabled: choice.disabled,
                }, choice.label)))),
              h('label', { className: 'dsh-plus-field' },
                h('span', { className: 'dsh-plus-label' }, t('memory.effort')),
                h('select', {
                  className: 'dsh-plus-select',
                  value: settingsDraft.reasoningEffort ?? '',
                  disabled: settingsSaving || provider.length === 0,
                  onChange: event => {
                    setSettingsDraft({ ...settingsDraft, reasoningEffort: event.target.value })
                    setSettingsNote(null)
                    setSettingsFailure(null)
                  },
                }, effortChoices.map(choice => h('option', {
                  key: choice.value,
                  value: choice.value,
                  disabled: choice.disabled,
                }, choice.label))),
                efforts.phase === 'loading'
                  ? h('span', { className: 'dsh-plus-label' }, t('common.loading'))
                  : efforts.phase === 'error'
                    ? h('span', { className: 'dsh-plus-error', role: 'alert' }, t('memory.effortFailed'))
                    : null),
              h('label', { className: 'dsh-plus-field' },
                h('span', { className: 'dsh-plus-label' }, t('memory.idleMinutes')),
                h('input', {
                  type: 'number',
                  min: 1,
                  max: 60,
                  step: 1,
                  className: 'dsh-plus-select',
                  value: settingsDraft.idleMinutes,
                  disabled: settingsSaving,
                  onChange: event => {
                    setSettingsDraft({ ...settingsDraft, idleMinutes: event.target.value })
                    setSettingsNote(null)
                    setSettingsFailure(null)
                  },
                }),
                h('span', { className: 'dsh-plus-label' }, t('memory.idleMinutesHint')))),
            h('div', { className: 'dsh-plus-actions' },
              h('button', {
                type: 'button',
                className: 'dsh-plus-button dsh-plus-button--primary',
                disabled: settingsSaving || !settingsDirty || settingsIncomplete,
                onClick: () => { void saveSettings() },
              }, settingsSaving ? t('memory.savingSettings') : t('memory.saveSettings')),
              h('button', {
                type: 'button',
                className: 'dsh-plus-button',
                disabled: settingsSaving,
                onClick: () => {
                  setSettingsNote(null)
                  setSettingsFailure(null)
                  setToggleFailure(null)
                  void reloadSettings()
                },
              }, t('common.reload'))),
            settingsNote === null ? null : h('p', { className: 'dsh-plus-success', role: 'status' }, settingsNote),
            settingsFailure === null
              ? null
              : h(ErrorNotice, { message: `${t('memory.settingsSaveFailed')} ${settingsFailure.message ?? ''}`.trim() }))
            : null)
      }

      return h('div', { className: 'dsh-plus-section' },
        h(Styles),
        h('h2', { className: 'dsh-plus-heading' }, t('memory.title')),
        h('p', { className: 'dsh-plus-text' }, t('memory.description')),
        h('div', { className: 'dsh-plus-notice' }, t('memory.warning')),
        state.phase === 'error'
          ? h('div', { className: 'dsh-plus-card' },
            h(ErrorNotice, { message: state.error?.message ?? t('memory.loadFailed') }),
            h('div', { className: 'dsh-plus-actions' },
              h('button', { type: 'button', className: 'dsh-plus-button', onClick: () => { void reload() } }, t('memory.retry'))))
          : data === null
            ? h('div', { className: 'dsh-plus-card' }, h('p', { className: 'dsh-plus-text' }, t('common.loading')))
            : h(React.Fragment, null,
              renderSettings(),
              h('div', { className: 'dsh-plus-card' },
                h('h3', { className: 'dsh-plus-item-name' }, t('memory.usageTitle')),
                h('p', { className: 'dsh-plus-text' }, t('memory.mainUsage', {
                  used: formatBytes(data.usage.mainBytes),
                  quota: formatBytes(data.usage.quotaBytes),
                  percent: data.usage.percent.toFixed(1),
                })),
                h('p', { className: 'dsh-plus-text' }, t('memory.totalUsage', {
                  total: formatBytes(data.usage.totalBytes),
                })),
                h('p', { className: 'dsh-plus-text' }, t('memory.counts', {
                  memories: data.counts.memories,
                })),
                data.error === null ? null : h(ErrorNotice, {
                  message: t('memory.storageError', { message: data.error.message }),
                }),
                h('div', { className: 'dsh-plus-actions' },
                  h('button', {
                    type: 'button',
                    className: 'dsh-plus-button dsh-plus-button--danger',
                    disabled: busy
                      || entryActionsDisabled
                      || data.error?.code === 'memory/schema-newer'
                      || data.error?.code === 'memory/symlink-directory'
                      || (data.error === null && total === 0),
                    onClick: () => { setConfirming(true); setNote(null); setFailure(null) },
                  }, t('memory.clear')),
                  h('button', {
                    type: 'button',
                    className: 'dsh-plus-button',
                    disabled: busy || entryActionsDisabled,
                    onClick: () => { setNote(null); setFailure(null); void reload() },
                  }, t('common.reload'))),
                note === null ? null : h('p', { className: 'dsh-plus-success', role: 'status' }, note),
                failure === null ? null : h(ErrorNotice, {
                  message: `${t('memory.clearFailed')} ${failure.message ?? ''}`.trim(),
                })),
              data.error === null
                ? h('div', { className: 'dsh-plus-card' },
                  h('h3', { className: 'dsh-plus-item-name' }, t('memory.memories')),
                  renderRows(),
                  editingId !== null
                    && !data.memories.some(row => row.id === editingId)
                    ? h('ul', { className: 'dsh-plus-list' },
                      h('li', { className: 'dsh-plus-item dsh-plus-item--editing' }, renderEditor()))
                    : null,
                  data.counts.memories > data.limits.listMemories
                    ? h('p', { className: 'dsh-plus-label' }, t('memory.bounded', {
                      count: data.limits.listMemories,
                    }))
                    : null,
                  entryFailure === null || editingId !== null ? null : h(ErrorNotice, { message: entryFailure.message }))
                : null),
        deleting === null
          ? null
          : h(ConfirmDialog, {
            title: t('memory.deleteTitle'),
            body: t('memory.deleteBody', { title: deleting.title }),
            confirmLabel: entryBusy === 'delete' ? t('memory.deleting') : t('memory.deleteConfirm'),
            cancelLabel: t('common.cancel'),
            danger: true,
            busy: entryBusy !== null,
            onCancel: () => { if (entryBusy === null) setDeleting(null) },
            onConfirm: () => { void removeEntry() },
          }),
        confirming
          ? h(ConfirmDialog, {
            title: t('memory.clearTitle'),
            body: data.error === null
              ? t('memory.clearBody', { count: total })
              : t('memory.clearBodyError'),
            confirmLabel: busy ? t('memory.clearing') : t('memory.clearConfirm'),
            cancelLabel: t('common.cancel'),
            danger: true,
            busy,
            onCancel: () => { if (!busy) setConfirming(false) },
            onConfirm: () => { void clear() },
          })
          : null)
    }

    function SkillSection({ t }) {
      const load = useCallback(() => api('/skills'), [])
      const { state, reload } = useLoader(load)
      const data = state.data
      const skillLimit = data?.limits?.skillBytes ?? 0
      const [mode, setMode] = useState('idle')
      const [skillTarget, setSkillTarget] = useState(null)
      const [skill, setSkill] = useState(null)
      const [draft, setDraft] = useState('')
      const [createName, setCreateName] = useState('')
      const [createDescription, setCreateDescription] = useState('')
      const [createBody, setCreateBody] = useState('')
      const [busy, setBusy] = useState(null)
      const [toggling, setToggling] = useState(null)
      const [failure, setFailure] = useState(null)
      const [listFailure, setListFailure] = useState(null)
      const [expandedSkills, setExpandedSkills] = useState(() => new Set())
      const [note, setNote] = useState(null)
      const [confirming, setConfirming] = useState(false)
      const generation = useRef(0)

      useEffect(() => () => { generation.current += 1 }, [])

      const editDirty = mode === 'edit' && skill !== null && draft !== skill.content
      const createDirty = mode === 'create'
        && (createName !== '' || createDescription !== '' || createBody !== '')
      const dirty = editDirty || createDirty

      const resetEditor = useCallback(nextMode => {
        generation.current += 1
        setMode(nextMode)
        setSkillTarget(null)
        setSkill(null)
        setDraft('')
        setCreateName('')
        setCreateDescription('')
        setCreateBody('')
        setBusy(null)
        setToggling(null)
        setFailure(null)
        setListFailure(null)
        setNote(null)
        setConfirming(false)
      }, [])
      const closeEditor = useCallback(() => { resetEditor('idle') }, [resetEditor])

      const toggleDescription = identity => {
        setExpandedSkills(current => {
          const next = new Set(current)
          if (next.has(identity)) next.delete(identity)
          else next.add(identity)
          return next
        })
      }

      const openSkill = useCallback(async (root, key) => {
        resetEditor('edit')
        const id = generation.current
        setSkillTarget({ root, key })
        setBusy('load')
        try {
          const loaded = await api(`/skill?root=${encodeURIComponent(root)}&key=${encodeURIComponent(key)}`)
          if (generation.current !== id) return
          if (typeof loaded?.content !== 'string') {
            throw requestError('skill/invalid', 'The Host returned an invalid skill.', 0)
          }
          setSkill(loaded)
          setDraft(loaded.content)
        } catch (error) {
          if (generation.current === id) setFailure(error)
        } finally {
          if (generation.current === id) setBusy(null)
        }
      }, [resetEditor])

      const startCreate = () => { resetEditor('create') }

      const create = async () => {
        if (busy !== null) return
        const name = createName.trim()
        const description = createDescription.trim()
        if (name.length === 0 || description.length === 0) return
        setBusy('save')
        setFailure(null)
        setNote(null)
        try {
          const result = await api('/skill', {
            method: 'POST',
            body: { name, description, body: createBody },
          })
          if (typeof result?.skill?.content !== 'string') {
            throw requestError('skill/invalid', 'The Host returned an invalid skill.', 0)
          }
          setMode('edit')
          setSkillTarget({ root: result.skill.root, key: result.skill.key })
          setSkill(result.skill)
          setDraft(result.skill.content)
          setCreateName('')
          setCreateDescription('')
          setCreateBody('')
          setNote(t('skills.saved'))
          void reload()
        } catch (error) {
          setFailure(error)
        } finally {
          setBusy(null)
        }
      }

      const save = async () => {
        if (busy !== null || skill === null || !editDirty) return
        setBusy('save')
        setFailure(null)
        setNote(null)
        try {
          const result = await api('/skill', {
            method: 'POST',
            body: { root: skill.root, key: skill.key, content: draft, digest: skill.digest },
          })
          if (typeof result?.skill?.content !== 'string') {
            throw requestError('skill/invalid', 'The Host returned an invalid skill.', 0)
          }
          setSkill(result.skill)
          setDraft(result.skill.content)
          setNote(t('skills.saved'))
          void reload()
        } catch (error) {
          setFailure(error)
        } finally {
          setBusy(null)
        }
      }

      const remove = async () => {
        if (busy !== null || skill === null) return
        setBusy('delete')
        setFailure(null)
        setNote(null)
        try {
          const result = await api('/skill/delete', {
            method: 'POST',
            body: { root: skill.root, key: skill.key, digest: skill.digest },
          })
          resetEditor('idle')
          setNote(result?.directoryKept ? t('skills.keepFolder') : t('skills.deleted'))
          void reload()
        } catch (error) {
          setConfirming(false)
          setFailure(error)
        } finally {
          setBusy(null)
        }
      }

      const toggle = async item => {
        if (toggling !== null || busy !== null || mode !== 'idle') return
        const identity = skillId(item)
        const fullyEnabled = item.modelInvocable && item.userInvocable
        setToggling(identity)
        setListFailure(null)
        setNote(null)
        try {
          const result = await api('/skill/toggle', {
            method: 'POST',
            body: { root: item.root, key: item.key, disabled: fullyEnabled },
          })
          if (typeof result?.skill?.name !== 'string') {
            throw requestError('skill/invalid', 'The Host returned an invalid skill.', 0)
          }
          await reload()
          setNote(result.skill.disabled ? t('skills.toggledOff') : t('skills.toggledOn'))
        } catch (error) {
          setListFailure(error)
        } finally {
          setToggling(null)
        }
      }

      const editingName = skill?.name
        ?? data?.skills.find(item => skillTarget !== null && skillId(item) === skillId(skillTarget))?.name
        ?? skillTarget?.key
        ?? ''

      let editor = null
      if (mode === 'create') {
        editor = [
          h('h3', { key: 'title', className: 'dsh-plus-item-name' }, t('skills.newTitle')),
          h('label', { key: 'name', className: 'dsh-plus-field' },
            h('span', { className: 'dsh-plus-label' }, t('skills.name')),
            h('input', {
              type: 'text',
              className: 'dsh-plus-select',
              value: createName,
              disabled: busy !== null,
              placeholder: 'my-skill',
              onChange: event => { setCreateName(event.target.value); setNote(null); setFailure(null) },
            }),
            h('span', { className: 'dsh-plus-label' }, t('skills.nameHint'))),
          h('label', { key: 'description', className: 'dsh-plus-field' },
            h('span', { className: 'dsh-plus-label' }, t('skills.descriptionLabel')),
            h('input', {
              type: 'text',
              className: 'dsh-plus-select',
              value: createDescription,
              disabled: busy !== null,
              onChange: event => { setCreateDescription(event.target.value); setNote(null); setFailure(null) },
            })),
          h('label', { key: 'body', className: 'dsh-plus-field' },
            h('span', { className: 'dsh-plus-label' }, t('skills.bodyLabel')),
            h('textarea', {
              className: 'dsh-plus-textarea',
              value: createBody,
              disabled: busy !== null,
              spellCheck: false,
              onChange: event => { setCreateBody(event.target.value); setNote(null); setFailure(null) },
            })),
          h('div', { key: 'actions', className: 'dsh-plus-actions' },
            h('button', {
              type: 'button',
              className: 'dsh-plus-button dsh-plus-button--primary',
              disabled: busy !== null || createName.trim().length === 0 || createDescription.trim().length === 0,
              onClick: () => { void create() },
            }, busy === 'save' ? t('skills.saving') : t('skills.save')),
            h('button', {
              type: 'button',
              className: 'dsh-plus-button',
              disabled: busy !== null,
              onClick: closeEditor,
            }, t('common.cancel')),
            h('span', { className: 'dsh-plus-label' }, t('skills.sizeLimit', { bytes: skillLimit }))),
          failure === null ? null : h(ErrorNotice, { key: 'failure', message: failure.message }),
        ]
      } else if (mode === 'edit') {
        editor = (
          skill === null
            ? [
              h('h3', { key: 'title', className: 'dsh-plus-item-name' }, t('skills.editTitle', { name: editingName })),
              busy === 'load'
                ? h('p', { key: 'loading', className: 'dsh-plus-text' }, t('common.loading'))
                : h('div', { key: 'failed' },
                  h(ErrorNotice, { message: failure?.message ?? t('skills.loadFailed') }),
                  h('div', { className: 'dsh-plus-actions' },
                    h('button', {
                      type: 'button',
                      className: 'dsh-plus-button',
                      disabled: busy !== null || skillTarget === null,
                      onClick: () => { if (skillTarget !== null) void openSkill(skillTarget.root, skillTarget.key) },
                    }, t('common.retry')),
                    h('button', {
                      type: 'button',
                      className: 'dsh-plus-button',
                      disabled: busy !== null,
                      onClick: closeEditor,
                    }, t('common.close')))),
            ]
            : [
              h('div', { key: 'head', className: 'dsh-plus-item-row' },
                h('h3', { key: 'title', className: 'dsh-plus-item-name' }, t('skills.editTitle', { name: skill.name })),
                h('span', { key: 'meta', className: 'dsh-plus-role-id' }, `${skill.form === 'directory' ? t('skills.formFolder') : t('skills.formFile')} · ${skill.key}`)),
              h('span', { key: 'path', className: 'dsh-plus-path' }, skill.path),
              h('label', { key: 'content', className: 'dsh-plus-field' },
                h('span', { className: 'dsh-plus-label' }, t('skills.contentLabel')),
                h('textarea', {
                  className: 'dsh-plus-textarea',
                  value: draft,
                  disabled: busy !== null,
                  spellCheck: false,
                  onChange: event => { setDraft(event.target.value); setNote(null); setFailure(null) },
                })),
              h('div', { key: 'meta-row', className: 'dsh-plus-actions' },
                h('span', { className: 'dsh-plus-label' }, t('skills.bytes', {
                  bytes: new TextEncoder().encode(draft).length,
                  limit: skillLimit,
                })),
                h('span', { className: 'dsh-plus-label' }, t('skills.sizeLimit', { bytes: skillLimit }))),
              dirty ? h('p', { key: 'unsaved', className: 'dsh-plus-notice' }, t('skills.unsaved')) : null,
              h('div', { key: 'actions', className: 'dsh-plus-actions' },
                h('button', {
                  type: 'button',
                  className: 'dsh-plus-button dsh-plus-button--primary',
                  disabled: busy !== null || !editDirty,
                  onClick: () => { void save() },
                }, busy === 'save' ? t('skills.saving') : t('skills.save')),
                h('button', {
                  type: 'button',
                  className: 'dsh-plus-button',
                  disabled: busy !== null,
                  onClick: () => { void openSkill(skill.root, skill.key) },
                }, t('skills.reload')),
                h('button', {
                  type: 'button',
                  className: 'dsh-plus-button dsh-plus-button--danger',
                  disabled: busy !== null,
                  onClick: () => { setConfirming(true); setFailure(null); setNote(null) },
                }, t('skills.delete')),
                h('button', {
                  type: 'button',
                  className: 'dsh-plus-button',
                  disabled: busy !== null || dirty,
                  onClick: closeEditor,
                }, t('common.close'))),
              failure === null ? null : h(ErrorNotice, { key: 'failure', message: failure.message }),
            ])
      }

      const sourceLabel = source => t(`skills.${SKILL_SOURCE_LABEL_KEYS[source] ?? 'sourceCustom'}`)

      const skillRow = item => {
        const identity = skillId(item)
        const togglingThis = toggling === identity
        const expanded = expandedSkills.has(identity)
        const descriptionChars = Array.from(item.description)
        const longDescription = descriptionChars.length > SKILL_DESCRIPTION_PREVIEW
        const shownDescription = longDescription && !expanded
          ? `${descriptionChars.slice(0, SKILL_DESCRIPTION_PREVIEW).join('').trimEnd()}…`
          : item.description
        const fullyEnabled = item.modelInvocable && item.userInvocable
        return h('div', { className: 'dsh-plus-item-row' },
          h('div', { className: 'dsh-plus-item-main' },
            h('h3', { className: 'dsh-plus-item-name' }, item.name),
            h('p', { className: 'dsh-plus-text' }, shownDescription),
            longDescription
              ? h('button', {
                type: 'button',
                className: 'dsh-plus-link',
                'aria-expanded': expanded,
                onClick: () => { toggleDescription(identity) },
              }, expanded ? t('skills.showLess') : t('skills.showMore'))
              : null,
            h('div', { className: 'dsh-plus-skill-meta' },
              h('span', { className: 'dsh-plus-path' }, item.path),
              !fullyEnabled ? h('span', { className: 'dsh-plus-badge dsh-plus-badge--disabled' }, t('skills.disabled')) : null,
              item.readOnly ? h('span', { className: 'dsh-plus-badge' }, t('skills.readOnly')) : null)),
          h('div', { className: 'dsh-plus-skill-actions' },
            h('button', {
              type: 'button',
              className: 'dsh-plus-switch',
              role: 'switch',
              'aria-checked': fullyEnabled,
              'aria-label': item.readOnly
                ? t('skills.readOnly')
                : fullyEnabled
                  ? t('skills.disable', { name: item.name })
                  : t('skills.enable', { name: item.name }),
              disabled: item.readOnly || busy !== null || toggling !== null || mode !== 'idle',
              onClick: () => { void toggle(item) },
            }),
            h('span', { className: 'dsh-plus-label' },
              item.readOnly
                ? t('skills.readOnly')
                : togglingThis
                  ? t('common.loading')
                  : fullyEnabled
                    ? t('skills.enabled')
                    : t('skills.disabled')),
            item.readOnly
              ? null
              : h('button', {
                type: 'button',
                className: 'dsh-plus-button',
                disabled: dirty || busy !== null || toggling !== null,
                onClick: () => { void openSkill(item.root, item.key) },
              }, t('skills.edit'))))
      }

      const groups = []
      if (data !== null) {
        const grouped = new Map()
        for (const item of data.skills) {
          const items = grouped.get(item.root) ?? []
          items.push(item)
          grouped.set(item.root, items)
        }
        for (const root of data.roots ?? []) {
          const items = grouped.get(root.path)
          if (items === undefined || items.length === 0) continue
          groups.push(h('div', { key: root.path, className: 'dsh-plus-skill-group' },
            h('div', { className: 'dsh-plus-skill-group-head' },
              h('span', { className: 'dsh-plus-label' }, sourceLabel(root.source)),
              h('span', { className: 'dsh-plus-path' }, root.displayPath)),
            h('ul', { className: 'dsh-plus-list' },
              items.map(item => {
                const editing = mode === 'edit'
                  && skillTarget !== null
                  && skillId(item) === skillId(skillTarget)
                return h('li', {
                  key: skillId(item),
                  className: editing ? 'dsh-plus-item dsh-plus-item--editing' : 'dsh-plus-item',
                }, editing ? editor : skillRow(item))
              }))))
        }
      }
      const editingMissing = mode === 'edit'
        && data !== null
        && skillTarget !== null
        && !data.skills.some(item => skillId(item) === skillId(skillTarget))

      return h('div', { className: 'dsh-plus-section' },
        h(Styles),
        h('h2', { className: 'dsh-plus-heading' }, t('skills.title')),
        h('p', { className: 'dsh-plus-text' }, t('skills.description')),
        state.phase === 'error'
          ? h('div', { className: 'dsh-plus-card' },
            h(ErrorNotice, { message: state.error?.message ?? t('skills.failed') }),
            h('div', { className: 'dsh-plus-actions' },
              h('button', { type: 'button', className: 'dsh-plus-button', onClick: () => { void reload() } }, t('common.retry'))))
          : h('div', { className: 'dsh-plus-card' },
            data === null
              ? h('p', { className: 'dsh-plus-text' }, t('common.loading'))
              : [
                h('div', { key: 'bar', className: 'dsh-plus-item-row' },
                  h('div', { key: 'meta', className: 'dsh-plus-meta' },
                    h('span', { className: 'dsh-plus-label' }, t('skills.createFolder', { path: data.displayPath }))),
                  h('button', {
                    type: 'button',
                    className: 'dsh-plus-button dsh-plus-button--primary',
                    disabled: dirty || busy !== null || mode !== 'idle',
                    onClick: startCreate,
                  }, t('skills.newSkill'))),
                h('span', { key: 'count', className: 'dsh-plus-label' }, t('common.count', { count: data.skills.length })),
                note === null ? null : h('p', { key: 'note', className: 'dsh-plus-success', role: 'status' }, note),
                listFailure === null
                  ? null
                  : h(ErrorNotice, {
                    key: 'list-failure',
                    message: `${t('skills.toggleFailed')} ${listFailure.message}`,
                  }),
                ...(data.roots ?? [])
                  .filter(root => root.error !== undefined)
                  .map(root => h(ErrorNotice, {
                    key: `root-error:${root.path}`,
                    message: t('skills.rootFailed', { path: root.displayPath, message: root.error }),
                  })),
                !data.exists
                  ? h('p', { key: 'missing', className: 'dsh-plus-empty' }, t('skills.missing'))
                  : null,
                data.skills.length === 0 && mode !== 'create' && !editingMissing
                  ? h('p', { key: 'empty', className: 'dsh-plus-empty' }, t('skills.empty'))
                  : null,
                mode === 'create'
                  ? h('ul', { key: 'create', className: 'dsh-plus-list' },
                    h('li', { className: 'dsh-plus-item dsh-plus-item--editing' }, editor))
                  : null,
                editingMissing
                  ? h('ul', { key: 'editing-missing', className: 'dsh-plus-list' },
                    h('li', { className: 'dsh-plus-item dsh-plus-item--editing' }, editor))
                  : null,
                ...groups,
              ]),
        confirming && skill !== null
          ? h(ConfirmDialog, {
            title: t('skills.deleteTitle'),
            body: t('skills.deleteBody', { name: skill.name }),
            confirmLabel: busy === 'delete' ? t('skills.deleting') : t('skills.deleteConfirm'),
            cancelLabel: t('common.cancel'),
            danger: true,
            busy: busy !== null,
            onCancel: () => { if (busy === null) setConfirming(false) },
            onConfirm: () => { void remove() },
          })
          : null)
    }

    function rolePayload(role) {
      const payload = {
        ...(role.id === undefined || role.id === null ? {} : { id: role.id }),
        name: role.name,
        description: role.description,
        instructions: role.instructions ?? '',
        enabled: role.enabled,
        agentPreset: role.agentPreset,
        provider: role.provider,
        model: role.model,
        denyTools: Array.isArray(role.denyTools) ? role.denyTools : [],
      }
      if (typeof role.reasoningEffort === 'string' && role.reasoningEffort.length > 0) {
        payload.reasoningEffort = role.reasoningEffort
      }
      return payload
    }

    function roleSelectChoices(entries, current, missingLabel) {
      const choices = entries.map(entry => ({
        value: entry.id,
        label: entry.name ?? entry.id,
        disabled: entry.broken !== undefined,
      }))
      if (current !== undefined && current !== '' && !choices.some(choice => choice.value === current)) {
        choices.unshift({ value: current, label: missingLabel, disabled: true })
      }
      return choices
    }

    function useModelEfforts(provider, model, endpoint) {
      const [efforts, setEfforts] = useState({ phase: 'idle', data: null, error: null })
      useEffect(() => {
        if (!provider || !model) {
          setEfforts({ phase: 'idle', data: null, error: null })
          return undefined
        }
        let cancelled = false
        setEfforts({ phase: 'loading', data: null, error: null })
        api(`${endpoint}?provider=${encodeURIComponent(provider)}&model=${encodeURIComponent(model)}`)
          .then(data => {
            if (!cancelled) setEfforts({ phase: 'ready', data, error: null })
          })
          .catch(error => {
            if (!cancelled) setEfforts({ phase: 'error', data: null, error })
          })
        return () => { cancelled = true }
      }, [provider, model, endpoint])
      return efforts
    }

    function RoleCard({ role, options, t, saving, toolsState, loadTools, onChange, onRemove, collapsed, onToggleCollapsed }) {
      const efforts = useModelEfforts(role.provider, role.model, '/subagent-roles')

      const [toolDraft, setToolDraft] = useState('')
      const [toolFailure, setToolFailure] = useState(null)
      useEffect(() => {
        setToolDraft('')
        setToolFailure(null)
        loadTools(role.agentPreset)
      }, [role.agentPreset, loadTools])

      const tools = toolsState ?? { phase: 'loading', data: null, error: null }
      const denyTools = Array.isArray(role.denyTools) ? role.denyTools : []
      const listedTools = tools.phase === 'ready'
        && tools.data?.preset === role.agentPreset
        && Array.isArray(tools.data?.tools)
        ? tools.data.tools
        : []
      const knownTools = [...new Set([...listedTools, ...denyTools])]
      const setDeniedTools = next => { onChange({ ...role, denyTools: next }) }
      const toggleTool = (name, allowed) => {
        if (allowed) {
          setDeniedTools(denyTools.filter(value => value !== name))
        } else if (!denyTools.includes(name)) {
          if (denyTools.length >= MAX_DENY_TOOLS) {
            setToolFailure(t('roles.toolsLimit'))
            return
          }
          setToolFailure(null)
          setDeniedTools([...denyTools, name])
        }
      }
      const addTool = () => {
        const name = toolDraft.trim()
        if (name.length === 0) return
        if (name.length > 128 || /[\s\u0000-\u001f\u007f]/.test(name) || name === 'run_code') {
          setToolFailure(t('roles.toolInvalid'))
          return
        }
        if (!denyTools.includes(name) && denyTools.length >= MAX_DENY_TOOLS) {
          setToolFailure(t('roles.toolsLimit'))
          return
        }
        setToolDraft('')
        setToolFailure(null)
        if (!denyTools.includes(name)) setDeniedTools([...denyTools, name])
      }

      const suffix = role._key
      const fieldId = part => `dsh-plus-role-${suffix}-${part}`
      const presetChoices = roleSelectChoices(
        options.presets,
        role.agentPreset,
        t('roles.missing', { value: role.agentPreset }),
      )
      const providerChoices = roleSelectChoices(
        options.providers,
        role.provider,
        t('roles.missing', { value: role.provider }),
      )
      const modelChoices = roleSelectChoices(
        options.models[role.provider] ?? [],
        role.model,
        t('roles.missing', { value: role.model }),
      )
      const effortChoices = [{ value: '', label: t('roles.effortDefault') }]
      for (const effort of efforts.data?.efforts ?? []) {
        effortChoices.push({ value: effort.id, label: effort.name })
      }
      if (
        typeof role.reasoningEffort === 'string'
        && role.reasoningEffort.length > 0
        && !effortChoices.some(choice => choice.value === role.reasoningEffort)
      ) {
        effortChoices.push({
          value: role.reasoningEffort,
          label: t('roles.currentEffort', { effort: role.reasoningEffort }),
        })
      }
      const labelProps = text => ({ className: 'dsh-plus-label', children: text })
      const selectProps = (part, value, choices, onValue, placeholder) => ({
        id: fieldId(part),
        className: 'dsh-plus-select',
        value,
        disabled: saving,
        onChange: event => { onValue(event.target.value) },
        children: [
          h('option', { key: '__placeholder', value: '', disabled: true }, placeholder),
          ...choices.map(choice => h('option', {
            key: choice.value,
            value: choice.value,
            disabled: choice.disabled,
          }, choice.label)),
        ],
      })
      return h('div', { className: 'dsh-plus-role' },
        h('div', { className: 'dsh-plus-role-head' },
          h('div', { className: 'dsh-plus-role-title' },
            h('button', {
              type: 'button',
              className: 'dsh-plus-role-toggle',
              'aria-expanded': !collapsed,
              'aria-label': t(collapsed ? 'roles.expand' : 'roles.collapse'),
              title: t(collapsed ? 'roles.expand' : 'roles.collapse'),
              disabled: saving,
              onClick: onToggleCollapsed,
            },
              iconSvg(14, h('path', { d: collapsed ? 'M9 6l6 6-6 6' : 'M6 9l6 6 6-6' }))),
            h('h3', { className: 'dsh-plus-item-name' }, role.name.length > 0 ? role.name : t('roles.newRole')),
            collapsed && role.description.length > 0
              ? h('span', { className: 'dsh-plus-role-summary', title: role.description }, role.description)
              : null),
          h('div', { className: 'dsh-plus-actions' },
            role.id === undefined ? null : h('span', { className: 'dsh-plus-role-id' }, `${t('roles.roleId')}: ${role.id}`),
            h('button', {
              type: 'button',
              className: 'dsh-plus-button',
              disabled: saving,
              onClick: onRemove,
            }, t('roles.remove')))),
        collapsed ? null : h('div', { className: 'dsh-plus-role-body' },
        h('div', { className: 'dsh-plus-grid' },
          h('label', { className: 'dsh-plus-field' },
            h('span', labelProps(t('roles.name'))),
            h('input', {
              id: fieldId('name'),
              type: 'text',
              className: 'dsh-plus-select',
              value: role.name,
              disabled: saving,
              onChange: event => { onChange({ ...role, name: event.target.value }) },
            })),
          h('label', { className: 'dsh-plus-field' },
            h('span', labelProps(t('roles.preset'))),
            h('select', selectProps(
              'preset',
              role.agentPreset,
              presetChoices,
              value => { onChange({ ...role, agentPreset: value }) },
              t('roles.selectPreset'),
            )))),
        h('label', { className: 'dsh-plus-field' },
          h('span', labelProps(t('roles.descriptionLabel'))),
          h('textarea', {
            id: fieldId('description'),
            className: 'dsh-plus-input',
            rows: 2,
            value: role.description,
            disabled: saving,
            onChange: event => { onChange({ ...role, description: event.target.value }) },
          })),
        h('div', { className: 'dsh-plus-field' },
          h('span', labelProps(t('roles.instructionsLabel'))),
          h('p', { className: 'dsh-plus-text' }, t('roles.instructionsHint')),
          h('textarea', {
            id: fieldId('instructions'),
            className: 'dsh-plus-input',
            rows: 4,
            maxLength: MAX_ROLE_INSTRUCTIONS,
            value: role.instructions ?? '',
            disabled: saving,
            onChange: event => { onChange({ ...role, instructions: event.target.value }) },
          })),
        h('div', { className: 'dsh-plus-grid' },
          h('label', { className: 'dsh-plus-field' },
            h('span', labelProps(t('roles.provider'))),
            h('select', selectProps(
              'provider',
              role.provider,
              providerChoices,
              value => {
                const model = options.models[value]?.[0]?.id ?? ''
                onChange({ ...role, provider: value, model, reasoningEffort: undefined })
              },
              t('roles.selectProvider'),
            ))),
          h('label', { className: 'dsh-plus-field' },
            h('span', labelProps(t('roles.model'))),
            h('select', selectProps(
              'model',
              role.model,
              modelChoices,
              value => { onChange({ ...role, model: value, reasoningEffort: undefined }) },
              t('roles.selectModel'),
            ))),
          h('label', { className: 'dsh-plus-field' },
            h('span', labelProps(t('roles.effort'))),
            h('select', {
              id: fieldId('effort'),
              className: 'dsh-plus-select',
              value: role.reasoningEffort ?? '',
              disabled: saving,
              onChange: event => {
                const value = event.target.value
                onChange({ ...role, reasoningEffort: value === '' ? undefined : value })
              },
            }, effortChoices.map(choice => h('option', { key: choice.value, value: choice.value }, choice.label))),
            efforts.phase === 'loading'
              ? h('span', { className: 'dsh-plus-label' }, t('common.loading'))
              : efforts.phase === 'error'
                ? h('span', { className: 'dsh-plus-error', role: 'alert' }, t('roles.effortFailed'))
                : null)),
        h('div', { className: 'dsh-plus-field' },
          h('span', { className: 'dsh-plus-label' }, t('roles.toolsLabel')),
          h('p', { className: 'dsh-plus-text' }, t('roles.toolsHint')),
          tools.phase === 'loading'
            ? h('p', { className: 'dsh-plus-label' }, t('roles.toolsLoading'))
            : null,
          tools.phase === 'error'
            ? h('div', { className: 'dsh-plus-notice' },
              h('p', { className: 'dsh-plus-text' },
                tools.error?.message === undefined
                  ? t('roles.toolsFailed')
                  : `${t('roles.toolsFailed')} ${tools.error.message}`),
              h('button', {
                type: 'button',
                className: 'dsh-plus-button',
                onClick: () => { loadTools(role.agentPreset, true) },
              }, t('roles.toolsRetry')))
            : null,
          knownTools.length === 0
            ? null
            : h('div', { className: 'dsh-plus-tools' },
              knownTools.map(name => h('label', { key: name, className: 'dsh-plus-check' },
                h('input', {
                  type: 'checkbox',
                  checked: !denyTools.includes(name),
                  disabled: saving,
                  onChange: event => { toggleTool(name, event.target.checked) },
                }),
                h('span', null, tools.phase === 'ready' && !listedTools.includes(name)
                  ? `${name} (${t('roles.toolUnlisted')})`
                  : name)))),
          h('div', { className: 'dsh-plus-tool-add' },
            h('input', {
              type: 'text',
              className: 'dsh-plus-tool-input',
              placeholder: t('roles.addToolPlaceholder'),
              value: toolDraft,
              disabled: saving,
              onChange: event => { setToolDraft(event.target.value); setToolFailure(null) },
            }),
            h('button', {
              type: 'button',
              className: 'dsh-plus-button',
              disabled: saving || toolDraft.trim().length === 0,
              onClick: addTool,
            }, t('roles.addTool'))),
          toolFailure === null ? null : h('p', { className: 'dsh-plus-error', role: 'alert' }, toolFailure)),
        h('label', { className: 'dsh-plus-check' },
          h('input', {
            type: 'checkbox',
            checked: role.enabled !== false,
            disabled: saving,
            onChange: event => { onChange({ ...role, enabled: event.target.checked }) },
          }),
          t('roles.enabled'))))
    }

    function SubagentRoleSection({ t }) {
      const load = useCallback(() => api('/subagent-roles'), [])
      const { state, reload } = useLoader(load)
      const [draft, setDraft] = useState([])
      const [baseline, setBaseline] = useState('[]')
      const [saving, setSaving] = useState(false)
      const [note, setNote] = useState(null)
      const [failure, setFailure] = useState(null)
      const nextKey = useRef(0)
      const [toolsByPreset, setToolsByPreset] = useState({})
      const toolsCache = useRef(new Map())
      const toolsRequests = useRef(new Map())
      const mounted = useRef(true)
      useEffect(() => {
        mounted.current = true
        return () => { mounted.current = false }
      }, [])
      const loadPresetTools = useCallback((preset, force = false) => {
        const key = typeof preset === 'string' ? preset : ''
        if (key.length === 0) {
          if (toolsCache.current.has('')) return
          toolsCache.current.set('', { phase: 'ready', data: { preset: '', tools: [] }, error: null })
          if (mounted.current) setToolsByPreset(Object.fromEntries(toolsCache.current))
          return
        }
        if (!force && toolsCache.current.has(key)) return
        if (toolsRequests.current.has(key)) return
        const publish = value => {
          toolsCache.current.set(key, value)
          if (mounted.current) setToolsByPreset(Object.fromEntries(toolsCache.current))
        }
        publish({ phase: 'loading', data: null, error: null })
        const request = api(`/subagent-roles?preset=${encodeURIComponent(key)}`)
          .then(data => { publish({ phase: 'ready', data, error: null }) })
          .catch(error => { publish({ phase: 'error', data: null, error }) })
          .finally(() => { toolsRequests.current.delete(key) })
        toolsRequests.current.set(key, request)
      }, [])
      const reloadRoles = () => {
        toolsCache.current.clear()
        setToolsByPreset({})
        setNote(null)
        setFailure(null)
        void reload()
      }

      useEffect(() => {
        if (state.phase !== 'ready' || state.data === null) return
        const rows = state.data.roles.map(role => ({
          ...role,
          _key: role.id,
          _collapsed: true,
        }))
        setDraft(rows)
        setBaseline(JSON.stringify(rows.map(rolePayload)))
        setNote(null)
        setFailure(null)
      }, [state.phase, state.data])

      const data = state.data
      const dirty = JSON.stringify(draft.map(rolePayload)) !== baseline
      const addRole = () => {
        if (data === null) return
        const preset = data.presets.find(entry => entry.broken === undefined)?.id ?? ''
        const provider = data.providers[0]?.id ?? ''
        const model = data.models[provider]?.[0]?.id ?? ''
        nextKey.current += 1
        const key = `new-${nextKey.current}`
        setDraft(current => [
          ...current,
          {
            _key: key,
            name: '',
            description: '',
            instructions: '',
            enabled: true,
            agentPreset: preset,
            provider,
            model,
            denyTools: [],
            _collapsed: false,
          },
        ])
        setNote(null)
        setFailure(null)
      }
      const save = async () => {
        if (saving || !dirty) return
        const payload = draft.map(rolePayload)
        setSaving(true)
        setNote(null)
        setFailure(null)
        try {
          const result = await api('/subagent-roles', { method: 'POST', body: { roles: payload } })
          if (!Array.isArray(result?.roles)) throw requestError('roles/invalid', 'The Host returned an invalid role list.', 0)
          const rows = result.roles.map((role, index) => ({
            ...role,
            _key: role.id,
            _collapsed: draft[index]?._collapsed ?? true,
          }))
          setDraft(rows)
          setBaseline(JSON.stringify(rows.map(rolePayload)))
          setNote(t('roles.saved'))
        } catch (error) {
          setFailure(error)
        } finally {
          setSaving(false)
        }
      }

      if (state.phase === 'error') {
        return h('div', { className: 'dsh-plus-section' },
          h(Styles),
          h('h2', { className: 'dsh-plus-heading' }, t('roles.title')),
          h('p', { className: 'dsh-plus-text' }, t('roles.description')),
          h('div', { className: 'dsh-plus-card' },
            h(ErrorNotice, { message: state.error?.message ?? t('roles.failed') }),
            h('div', { className: 'dsh-plus-actions' },
              h('button', { type: 'button', className: 'dsh-plus-button', onClick: reloadRoles }, t('common.retry')))))
      }
      if (data === null) {
        return h('div', { className: 'dsh-plus-section' },
          h(Styles),
          h('h2', { className: 'dsh-plus-heading' }, t('roles.title')),
          h('p', { className: 'dsh-plus-text' }, t('roles.description')),
          h('div', { className: 'dsh-plus-card' }, h('p', { className: 'dsh-plus-text' }, t('common.loading'))))
      }
      const modelErrorEntries = Object.entries(data.modelErrors ?? {})
      const providerNames = new Map(data.providers.map(provider => [provider.id, provider.name]))
      const usablePresets = data.presets.filter(preset => preset.broken === undefined)
      return h('div', { className: 'dsh-plus-section' },
        h(Styles),
        h('h2', { className: 'dsh-plus-heading' }, t('roles.title')),
        h('p', { className: 'dsh-plus-text' }, t('roles.description')),
        h('p', { className: 'dsh-plus-text' }, t('roles.liveNote')),
        modelErrorEntries.length === 0
          ? null
          : h('div', { className: 'dsh-plus-notice' },
            t('roles.modelFailures', { providers: modelErrorEntries.map(([id]) => providerNames.get(id) ?? id).join(', ') })),
        usablePresets.length === 0 ? h('div', { className: 'dsh-plus-notice' }, t('roles.noPresets')) : null,
        data.providers.length === 0 ? h('div', { className: 'dsh-plus-notice' }, t('roles.noProviders')) : null,
        draft.length === 0
          ? h('p', { className: 'dsh-plus-empty' }, t('roles.empty'))
          : draft.map(role => h(RoleCard, {
            key: role._key,
            role,
            options: data,
            t,
            saving,
            toolsState: toolsByPreset[role.agentPreset],
            loadTools: loadPresetTools,
            collapsed: role._collapsed,
            onToggleCollapsed: () => {
              const next = !role._collapsed
              setDraft(current => current.map(row => row._key === role._key ? { ...row, _collapsed: next } : row))
            },
            onChange: next => {
              setDraft(current => current.map(row => row._key === role._key ? next : row))
              setNote(null)
              setFailure(null)
            },
            onRemove: () => {
              setDraft(current => current.filter(row => row._key !== role._key))
              setNote(null)
              setFailure(null)
            },
          })),
        h('div', { className: 'dsh-plus-actions' },
          h('button', {
            type: 'button',
            className: 'dsh-plus-button',
            disabled: saving,
            onClick: addRole,
          }, t('roles.add')),
          h('button', {
            type: 'button',
            className: 'dsh-plus-button dsh-plus-button--primary',
            disabled: saving || !dirty,
            onClick: () => { void save() },
          }, saving ? t('roles.saving') : t('roles.save')),
          h('button', {
            type: 'button',
            className: 'dsh-plus-button',
            disabled: saving,
            onClick: reloadRoles,
          }, t('roles.reload'))),
        note === null ? null : h('p', { className: 'dsh-plus-success', role: 'status' }, note),
        failure === null ? null : h(ErrorNotice, {
          message: `${t('roles.saveFailed')} ${failure.message}`,
        }))
    }

    function AiRenameSection({ t }) {
      const load = useCallback(() => api('/ai-rename'), [])
      const { state, reload } = useLoader(load)
      const [draft, setDraft] = useState(null)
      const [baseline, setBaseline] = useState('')
      const [saving, setSaving] = useState(false)
      const [note, setNote] = useState(null)
      const [failure, setFailure] = useState(null)
      const [autoRename, setAutoRename] = useState(false)
      const [autoSaving, setAutoSaving] = useState(false)
      const [autoFailure, setAutoFailure] = useState(null)

      useEffect(() => {
        if (state.phase !== 'ready' || state.data === null) return
        const preference = state.data.preference
        const modelPreference = { provider: preference.provider, model: preference.model, reasoningEffort: preference.reasoningEffort }
        setDraft(modelPreference)
        setBaseline(JSON.stringify(modelPreference))
        setAutoRename(preference.firstPrompt === true)
        setNote(null)
        setFailure(null)
        setAutoFailure(null)
      }, [state.phase, state.data])

      const provider = draft?.provider ?? ''
      const model = draft?.model ?? ''
      const efforts = useModelEfforts(provider, model, '/ai-rename')

      const data = state.data
      const dirty = draft !== null && JSON.stringify(draft) !== baseline
      const incomplete = provider.length > 0 && model.length === 0
      const update = next => {
        setDraft(next)
        setNote(null)
        setFailure(null)
      }
      const toggleAutoRename = async checked => {
        if (autoSaving) return
        setAutoRename(checked)
        setAutoSaving(true)
        setAutoFailure(null)
        try {
          const result = await api('/ai-rename/first-prompt', { method: 'POST', body: { firstPrompt: checked } })
          const saved = result?.preference?.firstPrompt
          if (typeof saved !== 'boolean') {
            throw requestError('rename/invalid', 'The Host returned an invalid preference.', 0)
          }
          setAutoRename(saved)
        } catch (error) {
          setAutoRename(!checked)
          setAutoFailure(error)
        } finally {
          setAutoSaving(false)
        }
      }
      const save = async () => {
        if (saving || !dirty || draft === null) return
        setSaving(true)
        setNote(null)
        setFailure(null)
        try {
          const result = await api('/ai-rename', { method: 'POST', body: draft })
          const preference = result?.preference
          if (preference === undefined || typeof preference !== 'object') {
            throw requestError('rename/invalid', 'The Host returned an invalid preference.', 0)
          }
          const modelPreference = { provider: preference.provider, model: preference.model, reasoningEffort: preference.reasoningEffort }
          setDraft(modelPreference)
          setBaseline(JSON.stringify(modelPreference))
          setNote(t('aiRename.saved'))
        } catch (error) {
          setFailure(error)
        } finally {
          setSaving(false)
        }
      }

      if (state.phase === 'error') {
        return h('div', { className: 'dsh-plus-section' },
          h(Styles),
          h('h2', { className: 'dsh-plus-heading' }, t('aiRename.title')),
          h('p', { className: 'dsh-plus-text' }, t('aiRename.description')),
          h('div', { className: 'dsh-plus-card' },
            h(ErrorNotice, { message: state.error?.message ?? t('aiRename.failed') }),
            h('div', { className: 'dsh-plus-actions' },
              h('button', { type: 'button', className: 'dsh-plus-button', onClick: () => { void reload() } }, t('common.retry')))))
      }
      if (data === null || draft === null) {
        return h('div', { className: 'dsh-plus-section' },
          h(Styles),
          h('h2', { className: 'dsh-plus-heading' }, t('aiRename.title')),
          h('p', { className: 'dsh-plus-text' }, t('aiRename.description')),
          h('div', { className: 'dsh-plus-card' }, h('p', { className: 'dsh-plus-text' }, t('common.loading'))))
      }
      const modelErrorEntries = Object.entries(data.modelErrors ?? {})
      const providerNames = new Map(data.providers.map(entry => [entry.id, entry.name]))
      const providerChoices = [{ value: '', label: t('aiRename.primaryModel') }]
      for (const entry of data.providers) providerChoices.push({ value: entry.id, label: entry.name })
      if (provider.length > 0 && !data.providers.some(entry => entry.id === provider)) {
        providerChoices.push({ value: provider, label: t('aiRename.missing', { value: provider }), disabled: true })
      }
      const modelChoices = provider.length === 0
        ? [{ value: '', label: t('aiRename.primaryModel') }]
        : roleSelectChoices(data.models[provider] ?? [], model, t('aiRename.missing', { value: model }))
      if (provider.length > 0 && model.length === 0) {
        modelChoices.unshift({ value: '', label: t('aiRename.selectModel'), disabled: true })
      }
      const effortChoices = [{ value: '', label: t('aiRename.effortDefault') }]
      for (const effort of efforts.data?.efforts ?? []) effortChoices.push({ value: effort.id, label: effort.name })
      if (
        typeof draft.reasoningEffort === 'string'
        && draft.reasoningEffort.length > 0
        && !effortChoices.some(choice => choice.value === draft.reasoningEffort)
      ) {
        effortChoices.push({
          value: draft.reasoningEffort,
          label: t('aiRename.currentEffort', { effort: draft.reasoningEffort }),
          disabled: true,
        })
      }
      return h('div', { className: 'dsh-plus-section' },
        h(Styles),
        h('h2', { className: 'dsh-plus-heading' }, t('aiRename.title')),
        h('p', { className: 'dsh-plus-text' }, t('aiRename.description')),
        h('div', { className: 'dsh-plus-card' },
          h('label', { className: 'dsh-plus-check' },
            h('input', {
              type: 'checkbox',
              checked: autoRename,
              disabled: autoSaving,
              onChange: event => { void toggleAutoRename(event.target.checked) },
            }),
            t('aiRename.firstPrompt')),
          h('p', { className: 'dsh-plus-text' }, t('aiRename.firstPromptHint')),
          autoFailure === null ? null : h(ErrorNotice, { message: `${t('aiRename.saveFailed')} ${autoFailure.message}` })),
        h('p', { className: 'dsh-plus-text' }, t('aiRename.hint')),
        modelErrorEntries.length === 0
          ? null
          : h('div', { className: 'dsh-plus-notice' },
            t('aiRename.modelFailures', { providers: modelErrorEntries.map(([id]) => providerNames.get(id) ?? id).join(', ') })),
        data.providers.length === 0 ? h('div', { className: 'dsh-plus-notice' }, t('roles.noProviders')) : null,
        h('div', { className: 'dsh-plus-card' },
          h('div', { className: 'dsh-plus-grid' },
            h('label', { className: 'dsh-plus-field' },
              h('span', { className: 'dsh-plus-label' }, t('aiRename.provider')),
              h('select', {
                className: 'dsh-plus-select',
                value: provider,
                disabled: saving,
                onChange: event => {
                  const nextProvider = event.target.value
                  update({
                    provider: nextProvider,
                    model: nextProvider.length === 0 ? '' : (data.models[nextProvider]?.[0]?.id ?? ''),
                    reasoningEffort: '',
                  })
                },
              }, providerChoices.map(choice => h('option', {
                key: choice.value,
                value: choice.value,
                disabled: choice.disabled,
              }, choice.label)))),
            h('label', { className: 'dsh-plus-field' },
              h('span', { className: 'dsh-plus-label' }, t('aiRename.model')),
              h('select', {
                className: 'dsh-plus-select',
                value: model,
                disabled: saving || provider.length === 0,
                onChange: event => { update({ ...draft, model: event.target.value, reasoningEffort: '' }) },
              }, modelChoices.map(choice => h('option', {
                key: choice.value,
                value: choice.value,
                disabled: choice.disabled,
              }, choice.label)))),
            h('label', { className: 'dsh-plus-field' },
              h('span', { className: 'dsh-plus-label' }, t('aiRename.effort')),
              h('select', {
                className: 'dsh-plus-select',
                value: draft.reasoningEffort ?? '',
                disabled: saving || provider.length === 0,
                onChange: event => { update({ ...draft, reasoningEffort: event.target.value }) },
              }, effortChoices.map(choice => h('option', {
                key: choice.value,
                value: choice.value,
                disabled: choice.disabled,
              }, choice.label))),
              efforts.phase === 'loading'
                ? h('span', { className: 'dsh-plus-label' }, t('common.loading'))
                : efforts.phase === 'error'
                  ? h('span', { className: 'dsh-plus-error', role: 'alert' }, t('aiRename.effortFailed'))
                  : null)),
          h('div', { className: 'dsh-plus-actions' },
            h('button', {
              type: 'button',
              className: 'dsh-plus-button dsh-plus-button--primary',
              disabled: saving || !dirty || incomplete,
              onClick: () => { void save() },
            }, saving ? t('aiRename.saving') : t('aiRename.save')),
            h('button', {
              type: 'button',
              className: 'dsh-plus-button',
              disabled: saving,
              onClick: () => { setNote(null); setFailure(null); setAutoFailure(null); void reload() },
            }, t('aiRename.reload'))),
          note === null ? null : h('p', { className: 'dsh-plus-success', role: 'status' }, note),
          failure === null ? null : h(ErrorNotice, { message: `${t('aiRename.saveFailed')} ${failure.message}` })))
    }

    function createStore(initial) {
      let value = initial
      const listeners = new Set()
      return {
        get: () => value,
        set(next) {
          value = next
          for (const listener of listeners) listener()
        },
        subscribe(listener) {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
      }
    }

    function useStore(store) {
      const [value, setValue] = useState(store.get)
      useEffect(() => store.subscribe(() => { setValue(store.get()) }), [store])
      return value
    }

    function plusErrorCode(error) {
      return typeof error?.code === 'string' ? error.code.replace(/^session\//, '') : ''
    }

    return {
      inject: ['contextMenus', 'locale', 'remote', 'sessions', 'slots', 'workspaces', 'uiWorkspace'],
      apply(ctx, config) {
        const t = ctx.locale.bind(NS)
        ctx.effect(() => ctx.locale.register(NS, { en: flattenLocale(en) }), 'dsh-plus: locale')

        const featuresRef = config?.features
        const featuresStore = createStore(normalizeFeatures(featuresRef?.get()))
        const featureOn = key => featuresStore.get()[key] !== false
        const registerFeatureSection = (slotsCtx, featureKey, options, component) => {
          slotsCtx.slots.inject('settings.section', () => {
            let disposeSection
            const sync = () => {
              const enabled = featureOn(featureKey)
              if (enabled && disposeSection === undefined) {
                disposeSection = slotsCtx.slots.register({ ...options }, component)
              } else if (!enabled && disposeSection !== undefined) {
                disposeSection()
                disposeSection = undefined
              }
            }
            sync()
            const unsubscribe = featuresStore.subscribe(sync)
            return () => {
              unsubscribe()
              if (disposeSection !== undefined) {
                disposeSection()
                disposeSection = undefined
              }
            }
          })
        }
        const registerSettingsIcon = (slotsCtx, id, icon) => {
          slotsCtx.slots.inject('settings.section.icon', () => slotsCtx.slots.register({
            name: 'settings.section.icon',
            id,
          }, icon))
        }
        ctx.effect(() => {
          if (featuresRef === undefined) return () => {}
          return featuresRef.subscribe(() => {
            featuresStore.set(normalizeFeatures(featuresRef.get()))
          })
        }, 'dsh-plus: features sync')

        function PlusSettingsSection({ t: sectionT }) {
          const features = useStore(featuresStore)
          const [saving, setSaving] = useState(false)
          const [failure, setFailure] = useState(null)

          const toggle = async key => {
            if (saving) return
            setSaving(true)
            setFailure(null)
            try {
              const result = await api('/features', { method: 'POST', body: { [key]: features[key] === false } })
              if (result?.features === undefined) throw requestError('features/invalid', 'The Host returned an invalid feature list.', 0)
              featuresStore.set(normalizeFeatures(result.features))
            } catch (error) {
              setFailure(error)
            } finally {
              setSaving(false)
            }
          }

          return h('div', { className: 'dsh-plus-section' },
            h(Styles),
            h('h2', { className: 'dsh-plus-heading' }, sectionT('plus.title')),
            h('p', { className: 'dsh-plus-text' }, sectionT('plus.description')),
            h('div', { className: 'dsh-plus-feature-list' },
              FEATURE_KEYS.map(key => {
                const name = sectionT(`plus.features.${key}.name`)
                const enabled = features[key] !== false
                return h('div', { key, className: 'dsh-plus-feature' },
                  h('div', { className: 'dsh-plus-feature-main' },
                    h('span', { className: 'dsh-plus-feature-icon' },
                      h(FEATURE_ICONS[key], { size: 18 })),
                    h('div', { className: 'dsh-plus-feature-copy' },
                      h('h3', { className: 'dsh-plus-item-name' }, name),
                      h('p', { className: 'dsh-plus-text' }, sectionT(`plus.features.${key}.description`)))),
                  h('button', {
                    type: 'button',
                    className: 'dsh-plus-switch',
                    role: 'switch',
                    'aria-checked': enabled,
                    'aria-label': name,
                    disabled: saving,
                    onClick: () => { void toggle(key) },
                  }))
              }),
              failure === null ? null : h(ErrorNotice, {
                message: `${sectionT('plus.saveFailed')} ${failure.message}`,
              })))
        }

        function HtmlDiagramFrame({ code, streaming, meta, children }) {
          const features = useStore(featuresStore)
          const enabled = features.richDiagrams === true
          const documentHtml = useMemo(() => {
            if (!enabled || streaming) return null
            return buildDiagramDocument(code)
          }, [enabled, code, streaming])
          if (!enabled || documentHtml === null) return children
          return h('div', {
            style: {
              height: `${diagramHeight(meta)}px`,
              border: '0.5px solid var(--dsw-alias-border-l1)',
              borderRadius: '12px',
              backgroundColor: 'var(--dsw-alias-bg-layer-1)',
              overflow: 'hidden',
            },
          }, h('iframe', {
            srcDoc: documentHtml,
            sandbox: '',
            title: t('diagrams.frameTitle'),
            loading: 'lazy',
            referrerPolicy: 'no-referrer',
            style: {
              display: 'block',
              width: '100%',
              height: '100%',
              border: 'none',
              background: 'transparent',
            },
          }))
        }

        const ENV_GIT_CSS = `
.dsh-plus-env-branch{max-width:110px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-secondary);font-size:12px}
.dsh-plus-env-diff{display:inline-flex;gap:4px;font-variant-numeric:tabular-nums;font-size:12px}
.dsh-plus-env-added{color:var(--dsw-alias-state-success-primary)}
.dsh-plus-env-deleted{color:var(--dsw-alias-state-error-primary)}
.dsh-plus-env-note{color:var(--dsw-alias-label-secondary);font-size:12px}
.dsh-plus-env-ab{color:var(--dsw-alias-label-secondary);font-size:12px}
.dsh-plus-env-trailing{display:inline-flex;align-items:center;gap:6px;min-width:0}
`

        function folderLabel(path) {
          const parts = String(path).split(/[\\/]/).filter(part => part !== '')
          return parts.length === 0 ? String(path) : parts[parts.length - 1]
        }

        function gitStatusRow({ key, title, icon, content, trailing = null }) {
          return h('div', {
            key,
            'data-session-panel-row': '',
            className: 'dsh-plus-env-git',
            title,
          },
            h('span', { 'data-row-part': 'body' },
              h('span', { 'data-row-part': 'icon', 'aria-hidden': 'true' }, h(icon, { size: 16 })),
              h('span', { 'data-row-part': 'content' }, content)),
            trailing === null ? null : h('span', { 'data-row-part': 'trailing', className: 'dsh-plus-env-trailing' }, trailing))
        }

        function GitStatusSection({ sessionId, useWorkspaces, useEnvironments, useProjection, useSessions, t }) {
          const features = useStore(featuresStore)
          const enabled = features.gitStatus !== false
          const createdIn = useSessions(snapshot => snapshot.byId[sessionId]?.cwd)
          const current = useProjection('workingDirectory')
          const workspacePath = useWorkspaces(snapshot => snapshot.items.find(item => item.sessionIds.includes(sessionId))?.path)
          const environmentId = useWorkspaces(snapshot => snapshot.items.find(item => item.sessionIds.includes(sessionId))?.defaultEnvironmentId)
          const resources = useEnvironments(list => list.find(row => row.environmentId === environmentId)?.resources)
          const folders = useMemo(() => {
            const list = []
            const add = value => {
              if (typeof value === 'string' && value !== '' && !list.includes(value)) list.push(value)
            }
            add(current)
            add(createdIn)
            add(workspacePath)
            for (const resource of resources ?? []) if (resource?.kind === 'dir') add(resource.path)
            return list
          }, [createdIn, current, workspacePath, resources])
          const [state, setState] = useState({ statuses: {}, error: null })
          const requestRef = useRef(0)
          const refresh = useCallback(async () => {
            if (!enabled || folders.length === 0) return
            const requestId = ++requestRef.current
            try {
              const result = await api('/git-status', { method: 'POST', body: { paths: folders } })
              if (requestId !== requestRef.current) return
              const statuses = {}
              for (const status of result?.statuses ?? []) {
                if (typeof status?.path === 'string') statuses[status.path] = status
              }
              setState({ statuses, error: null })
            } catch (error) {
              if (requestId !== requestRef.current) return
              setState({ statuses: {}, error })
            }
          }, [enabled, folders])
          useEffect(() => {
            if (!enabled || folders.length === 0) return undefined
            void refresh()
            const onFocus = () => { void refresh() }
            const onVisibility = () => { if (document.visibilityState === 'visible') void refresh() }
            window.addEventListener('focus', onFocus)
            document.addEventListener('visibilitychange', onVisibility)
            return () => {
              requestRef.current += 1
              window.removeEventListener('focus', onFocus)
              document.removeEventListener('visibilitychange', onVisibility)
            }
          }, [refresh])
          if (!enabled || folders.length === 0) return null
          const style = h('style', { key: 'dsh-plus-env-git-style' }, ENV_GIT_CSS)
          if (state.error !== null) {
            return h(React.Fragment, null,
              style,
              gitStatusRow({
                key: 'error',
                title: `${t('gitStatus.unavailable')}\n${state.error.message}`,
                icon: IconWarningTriangleOutlineRegular,
                content: t('gitStatus.unavailable'),
              }))
          }
          return h(React.Fragment, null,
            style,
            ...folders.map(path => {
              const status = state.statuses[path]
              if (status === undefined) {
                return gitStatusRow({
                  key: path,
                  title: path,
                  icon: IconGitBranchOutlineRegular,
                  content: folderLabel(path),
                  trailing: h('span', { className: 'dsh-plus-env-note' }, t('gitStatus.checking')),
                })
              }
              if (status.state !== 'repo') {
                const notRepo = status.state === 'not-repo'
                return gitStatusRow({
                  key: path,
                  title: notRepo ? `${path}\n${t('gitStatus.notRepository')}` : `${path}\n${status.message ?? t('gitStatus.error')}`,
                  icon: notRepo ? IconFolderCloseRegular : IconWarningTriangleOutlineRegular,
                  content: folderLabel(path),
                  trailing: h('span', { className: 'dsh-plus-env-note' }, notRepo ? t('gitStatus.notRepository') : t('gitStatus.error')),
                })
              }
              const branch = status.detached
                ? (typeof status.oid === 'string' && status.oid !== '(initial)' ? status.oid.slice(0, 7) : t('gitStatus.detached'))
                : (status.branch ?? '')
              const tooltip = [path]
              if (branch !== '') tooltip.push(`${t('gitStatus.branch')}: ${branch}`)
              if (status.upstream) {
                tooltip.push(`${t('gitStatus.upstream')}: ${status.upstream} (${t('gitStatus.ahead')} ${status.ahead ?? 0}, ${t('gitStatus.behind')} ${status.behind ?? 0})`)
              }
              const additions = typeof status.additions === 'number' ? status.additions : null
              const deletions = typeof status.deletions === 'number' ? status.deletions : null
              tooltip.push(additions === null || deletions === null
                ? `${t('gitStatus.changes')}: ${t('gitStatus.unavailable')}`
                : `${t('gitStatus.changes')}: +${additions} −${deletions}`)
              tooltip.push(`${t('gitStatus.modified')}: ${status.modified ?? 0}, ${t('gitStatus.untracked')}: ${status.untracked ?? 0}`)
              if (status.root) tooltip.push(`${t('gitStatus.root')}: ${status.root}`)
              if (status.worktree) tooltip.push(`${t('gitStatus.worktree')}: ${status.worktree}`)
              if (status.lastCommit) tooltip.push(`${t('gitStatus.lastCommit')}: ${status.lastCommit.hash} ${status.lastCommit.subject}`)
              const distance = []
              if ((status.ahead ?? 0) > 0) distance.push(`↑${status.ahead}`)
              if ((status.behind ?? 0) > 0) distance.push(`↓${status.behind}`)
              return gitStatusRow({
                key: path,
                title: tooltip.join('\n'),
                icon: IconGitBranchOutlineRegular,
                content: folderLabel(path),
                trailing: [
                  branch === '' ? null : h('span', { key: 'branch', className: 'dsh-plus-env-branch' }, branch),
                  distance.length === 0 ? null : h('span', { key: 'distance', className: 'dsh-plus-env-ab' }, distance.join(' ')),
                  additions === null || deletions === null
                    ? h('span', { key: 'diff', className: 'dsh-plus-env-note' }, '+? −?')
                    : h('span', { key: 'diff', className: 'dsh-plus-env-diff' },
                      h('span', { className: 'dsh-plus-env-added' }, `+${additions}`),
                      h('span', { className: 'dsh-plus-env-deleted' }, `−${deletions}`)),
                  (status.untracked ?? 0) > 0 ? h('span', { key: 'untracked', className: 'dsh-plus-env-note' }, `?${status.untracked}`) : null,
                ],
              })
            }))
        }

        ctx.slots.inject('conversation.session.panel.section', () => ctx.slots.register({
          name: 'conversation.session.panel.section',
          id: 'dsh-plus-git',
          order: 50,
          label: () => t('gitStatus.title'),
          locale: NS,
          inject: () => ({ hooks: { environments: ctx.workspaces.environments } }),
        }, GitStatusSection))

        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'dsh-plus-features',
          order: 21,
          label: () => t('sections.plus'),
          locale: NS,
        }, PlusSettingsSection))

        registerFeatureSection(ctx, 'globalBehaviour', {
          name: 'settings.section',
          id: 'dsh-plus-global-behaviour',
          order: 32,
          label: () => t('sections.globalBehaviour'),
          locale: NS,
        }, GlobalBehaviourSection)

        registerFeatureSection(ctx, 'skillCatalog', {
          name: 'settings.section',
          id: 'dsh-plus-skills',
          order: 35,
          label: () => t('sections.skills'),
          locale: NS,
        }, SkillSection)

        registerFeatureSection(ctx, 'subagentRoles', {
          name: 'settings.section',
          id: 'dsh-plus-subagent-roles',
          order: 36,
          label: () => t('sections.subagentRoles'),
          locale: NS,
        }, SubagentRoleSection)

        registerFeatureSection(ctx, 'aiRename', {
          name: 'settings.section',
          id: 'dsh-plus-ai-rename',
          order: 31,
          label: () => t('sections.aiRename'),
          locale: NS,
        }, AiRenameSection)

        registerFeatureSection(ctx, 'memoryVault', {
          name: 'settings.section',
          id: 'dsh-plus-memory-vault',
          order: 33,
          label: () => t('sections.memoryVault'),
          locale: NS,
        }, MemoryVaultSection)

        registerSettingsIcon(ctx, 'dsh-plus-features', DshPlusIcon)
        registerSettingsIcon(ctx, 'dsh-plus-remote', RemoteAccessIcon)
        registerSettingsIcon(ctx, 'dsh-plus-global-behaviour', GlobalBehaviourIcon)
        registerSettingsIcon(ctx, 'dsh-plus-skills', SkillCatalogIcon)
        registerSettingsIcon(ctx, 'dsh-plus-subagent-roles', SubagentRolesIcon)
        registerSettingsIcon(ctx, 'dsh-plus-ai-rename', AiRenameIcon)
        registerSettingsIcon(ctx, 'dsh-plus-memory-vault', MemoryVaultIcon)

        ctx.slots.inject('conversation.chat.markdown.fence', () => ctx.slots.register({
          name: 'conversation.chat.markdown.fence',
          id: 'dsh-plus/html-diagram',
          key: DIAGRAM_FENCE,
        }, HtmlDiagramFrame))

        if ('dshDesktop' in globalThis) {
          ctx.inject(['remote:remoteConnection'], scope => {
            const remote = scope.remote.remoteConnection

            function RemoteAccessSection({ t: sectionT }) {
              const [selected, setSelected] = useState('')
              const [port, setPort] = useState('')
              const [lanConfirm, setLanConfirm] = useState(false)
              const [busy, setBusy] = useState(null)
              const [persistBusy, setPersistBusy] = useState(false)
              const [failure, setFailure] = useState(null)
              const [qr, setQr] = useState(emptyQr)
              const [qrBusy, setQrBusy] = useState(false)
              const [copyNote, setCopyNote] = useState(null)
              const [pairing, setPairing] = useState({ phase: 'idle', requests: [], error: null })
              const [pairingBusy, setPairingBusy] = useState(false)
              const [pairingNotice, setPairingNotice] = useState(null)
              const decidedPairingIds = useRef(new Set())

              const load = useCallback(async () => {
                const host = await api('/remote/status')
                if (!host.enabled) return { host, deployment: null, deploymentError: null }
                try {
                  const result = await remote.status(null)
                  if (!result?.ok) {
                    return { host, deployment: null, deploymentError: result?.error?.message ?? '' }
                  }
                  return { host, deployment: result.value, deploymentError: null }
                } catch (error) {
                  return { host, deployment: null, deploymentError: error?.message ?? '' }
                }
              }, [])
              const { state, reload } = useLoader(load)
              const host = state.data?.host
              const deployment = state.data?.deployment ?? null
              const deploymentError = state.data?.deploymentError ?? null
              const selectedInfo = host?.addresses.find(entry => entry.address === selected)

              useEffect(() => {
                if (host === undefined) return
                if (host.enabled) {
                  if (host.address !== null && host.address !== undefined) setSelected(host.address.address)
                  return
                }
                if (host.addresses.length === 0) {
                  setSelected('')
                  return
                }
                if (!host.addresses.some(entry => entry.address === selected)) {
                  const savedAddress = host.saved?.address
                  const preferred = savedAddress !== null && savedAddress !== undefined
                    && host.addresses.some(entry => entry.address === savedAddress)
                    ? savedAddress
                    : host.addresses[0].address
                  setSelected(preferred)
                }
              }, [host, selected])

              useEffect(() => {
                if (host === undefined || host.enabled) return
                const savedPort = host.saved?.port
                setPort(current => current === '' && savedPort !== null && savedPort !== undefined
                  ? String(savedPort)
                  : current)
              }, [host])

              useEffect(() => { setLanConfirm(false) }, [selected])

              useEffect(() => {
                if (host !== undefined && !host.enabled && qr.phase !== 'idle') setQr(emptyQr())
              }, [host, qr.phase])

              useEffect(() => {
                if (copyNote === null) return undefined
                const timer = window.setTimeout(() => { setCopyNote(null) }, 3000)
                return () => { window.clearTimeout(timer) }
              }, [copyNote])

              useEffect(() => {
                if (host?.enabled !== true) {
                  decidedPairingIds.current.clear()
                  setPairing({ phase: 'idle', requests: [], error: null })
                  setPairingNotice(null)
                  return undefined
                }
                let cancelled = false
                let timer
                let controller
                const poll = async () => {
                  controller = new AbortController()
                  let result
                  try {
                    result = await remote.pairingRequests(controller.signal)
                  } catch (error) {
                    result = { ok: false, error: { message: error?.message ?? '' } }
                  }
                  if (cancelled) return
                  if (!result?.ok) {
                    setPairing({ phase: 'error', requests: [], error: result?.error?.message ?? '' })
                    timer = window.setTimeout(poll, 3000)
                    return
                  }
                  const requests = result.value.requests.filter(request => !decidedPairingIds.current.has(request.id))
                  setPairing({ phase: 'ready', requests, error: null })
                  timer = window.setTimeout(poll, Math.max(500, result.value.pollIntervalMs))
                }
                setPairing({ phase: 'loading', requests: [], error: null })
                void poll()
                return () => {
                  cancelled = true
                  controller?.abort()
                  window.clearTimeout(timer)
                }
              }, [host?.enabled])

              useEffect(() => {
                if (qr.phase !== 'pending') return undefined
                const update = () => {
                  const remaining = Math.max(0, Math.ceil((qr.expiresAt - Date.now()) / 1000))
                  if (remaining === 0) {
                    setQr(current => current.phase === 'pending'
                      ? { ...current, phase: 'expired', ticketId: null, dataUrl: null, remaining: 0 }
                      : current)
                    return
                  }
                  setQr(current => current.phase === 'pending' && current.remaining !== remaining
                    ? { ...current, remaining }
                    : current)
                }
                update()
                const timer = window.setInterval(update, 500)
                return () => { window.clearInterval(timer) }
              }, [qr.phase, qr.expiresAt])

              useEffect(() => {
                if (qr.phase !== 'pending' || qr.ticketId === null) return undefined
                const ticketId = qr.ticketId
                let cancelled = false
                let timer
                const poll = async () => {
                  let result
                  try {
                    result = await remote.status(ticketId)
                  } catch {
                    if (!cancelled) setQr(current => current.phase === 'pending' ? { ...current, statusError: true } : current)
                    if (!cancelled) timer = window.setTimeout(poll, 1000)
                    return
                  }
                  if (cancelled) return
                  if (!result?.ok) {
                    setQr(current => current.phase === 'pending' ? { ...current, statusError: true } : current)
                  } else if (result.value.ticket === 'pending') {
                    setQr(current => current.phase === 'pending' ? { ...current, statusError: false } : current)
                  } else {
                    setQr(current => {
                      if (current.phase !== 'pending') return current
                      const phase = result.value.ticket === 'used'
                        ? 'used'
                        : result.value.ticket === 'cancelled'
                          ? 'cancelled'
                          : result.value.ticket === 'replaced'
                            ? 'replaced'
                            : 'expired'
                      return { ...current, phase, ticketId: null, dataUrl: null, remaining: 0, statusError: false }
                    })
                  }
                  if (!cancelled) timer = window.setTimeout(poll, 1000)
                }
                timer = window.setTimeout(poll, 1000)
                return () => {
                  cancelled = true
                  window.clearTimeout(timer)
                }
              }, [qr.phase, qr.ticketId])

              const start = async () => {
                if (busy !== null || selectedInfo === undefined) return
                const trimmedPort = port.trim()
                let portValue = null
                if (trimmedPort !== '') {
                  if (!/^\d+$/.test(trimmedPort) || Number(trimmedPort) < 1 || Number(trimmedPort) > 65535) {
                    setFailure(new Error(sectionT('remote.portInvalid')))
                    return
                  }
                  portValue = Number(trimmedPort)
                }
                setBusy('start')
                setFailure(null)
                setCopyNote(null)
                try {
                  await api('/remote/start', {
                    method: 'POST',
                    body: {
                      address: selectedInfo.address,
                      ...(portValue === null ? {} : { port: portValue }),
                      ...(selectedInfo.kind === 'lan' ? { confirmLanHttp: lanConfirm } : {}),
                    },
                  })
                  setQr(emptyQr())
                  await reload()
                } catch (error) {
                  setFailure(error)
                } finally {
                  setBusy(null)
                }
              }

              const stop = async () => {
                if (busy !== null) return
                setBusy('stop')
                setFailure(null)
                setCopyNote(null)
                const ticketId = qr.ticketId
                try {
                  await api('/remote/stop', { method: 'POST', body: {} })
                  setQr(emptyQr())
                  if (ticketId !== null) {
                    try { await remote.cancel(ticketId) } catch { /* the invitation expires on its own */ }
                  }
                  await reload()
                } catch (error) {
                  setFailure(error)
                } finally {
                  setBusy(null)
                }
              }

              const togglePersist = async () => {
                if (persistBusy || busy !== null || host === undefined) return
                setPersistBusy(true)
                setFailure(null)
                setCopyNote(null)
                try {
                  await api('/remote/persist', {
                    method: 'POST',
                    body: { persist: host.persist !== true },
                  })
                  await reload()
                } catch (error) {
                  setFailure(error)
                } finally {
                  setPersistBusy(false)
                }
              }

              const copyUrl = async () => {
                if (host?.url === null || host?.url === undefined) return
                setFailure(null)
                const copied = await copyText(host.url)
                setCopyNote(sectionT(copied ? 'remote.copiedUrl' : 'remote.copyFailed'))
              }

              const copyLogin = async () => {
                setFailure(null)
                setCopyNote(null)
                try {
                  const result = await remote.loginUrl()
                  if (!result?.ok) throw new Error(result?.error?.message ?? sectionT('remote.loginLinkUnavailable'))
                  const copied = await copyText(result.value)
                  setCopyNote(sectionT(copied ? 'remote.copiedLogin' : 'remote.copyFailed'))
                } catch (error) {
                  setFailure(error)
                }
              }

              const decidePairing = async (id, decision) => {
                if (pairingBusy) return
                setPairingBusy(true)
                setPairingNotice(null)
                try {
                  const result = await remote.decidePairing(id, decision, new AbortController().signal)
                  if (!result?.ok) throw new Error(result?.error?.message ?? sectionT('remote.pairingFailed'))
                  decidedPairingIds.current.add(id)
                  setPairing(current => ({ ...current, requests: current.requests.filter(request => request.id !== id) }))
                  const outcome = result.value
                  const accepted = outcome === 'approved' || outcome === 'denied'
                  setPairingNotice({
                    kind: accepted ? 'success' : 'error',
                    message: sectionT(outcome === 'approved'
                      ? 'remote.pairingApproved'
                      : outcome === 'denied' ? 'remote.pairingDenied' : 'remote.pairingUnavailable'),
                  })
                } catch (error) {
                  setPairingNotice({ kind: 'error', message: error?.message ?? sectionT('remote.pairingFailed') })
                } finally {
                  setPairingBusy(false)
                }
              }

              const beginQr = async () => {
                if (qrBusy || busy !== null) return
                setFailure(null)
                setCopyNote(null)
                setQrBusy(true)
                setQr({ ...emptyQr(), phase: 'creating' })
                let ticket
                try {
                  const result = await remote.create()
                  if (!result?.ok) throw new Error(result?.error?.message ?? sectionT('remote.qrFailed'))
                  ticket = result.value
                  const image = await api('/remote/qr', { method: 'POST', body: { url: ticket.url } })
                  setQr({
                    ...emptyQr(),
                    phase: 'pending',
                    ticketId: ticket.id,
                    dataUrl: image.dataUrl,
                    expiresAt: Date.now() + ticket.lifetimeMs,
                    remaining: Math.ceil(ticket.lifetimeMs / 1000),
                  })
                } catch (error) {
                  if (ticket !== undefined) {
                    try { await remote.cancel(ticket.id) } catch { /* the invitation expires on its own */ }
                  }
                  setQr({ ...emptyQr(), phase: 'error', error: error?.message ?? sectionT('remote.qrFailed') })
                } finally {
                  setQrBusy(false)
                }
              }

              const cancelQr = async () => {
                if (qr.phase !== 'pending' || qr.ticketId === null) {
                  setQr(emptyQr())
                  return
                }
                setQrBusy(true)
                try {
                  const result = await remote.cancel(qr.ticketId)
                  if (!result?.ok) throw new Error(result?.error?.message ?? sectionT('remote.qrStatusFailed'))
                  const next = result.value === 'none' ? 'replaced' : result.value
                  const phase = ['used', 'expired', 'cancelled', 'replaced'].includes(next) ? next : 'cancelled'
                  setQr({ ...emptyQr(), phase })
                } catch (error) {
                  setFailure(error)
                } finally {
                  setQrBusy(false)
                }
              }

              const addressLabel = entry => {
                const kind = entry.kind === 'tailscale' ? sectionT('remote.tailscale') : sectionT('remote.lan')
                return `${kind} · ${entry.address}${entry.interface.length > 0 ? ` · ${entry.interface}` : ''}`
              }

              const deploymentProblem = deploymentError !== null
                ? `${sectionT('remote.statusUnavailable')}${deploymentError.length > 0 ? ` ${deploymentError}` : ''}`
                : deployment?.availability === 'untrusted-host'
                  ? sectionT('remote.statusUntrusted')
                  : deployment?.availability === 'unreachable-host'
                    ? sectionT('remote.statusUnreachable')
                    : null
              const canQr = host?.enabled === true && deployment?.availability === 'available'
              const qrMessage = qr.phase === 'used'
                ? sectionT('remote.qrUsed')
                : qr.phase === 'cancelled'
                  ? sectionT('remote.qrCancelled')
                  : qr.phase === 'replaced'
                    ? sectionT('remote.qrReplaced')
                    : sectionT('remote.qrExpired')

              const qrPanel = () => {
                if (qr.phase === 'idle') {
                  return h('div', { className: 'dsh-plus-actions' },
                    h('button', {
                      type: 'button',
                      className: 'dsh-plus-button dsh-plus-button--primary',
                      disabled: !canQr || qrBusy || busy !== null,
                      onClick: () => { void beginQr() },
                    }, sectionT('remote.createQr')))
                }
                if (qr.phase === 'creating') {
                  return h('p', { className: 'dsh-plus-text' }, sectionT('common.loading'))
                }
                if (qr.phase === 'error') {
                  return h('div', { className: 'dsh-plus-actions' },
                    h(ErrorNotice, { message: qr.error ?? sectionT('remote.qrFailed') }),
                    h('button', {
                      type: 'button',
                      className: 'dsh-plus-button dsh-plus-button--primary',
                      disabled: !canQr || qrBusy,
                      onClick: () => { void beginQr() },
                    }, sectionT('remote.qrNew')),
                    h('button', {
                      type: 'button',
                      className: 'dsh-plus-button',
                      onClick: () => { setQr(emptyQr()) },
                    }, sectionT('remote.qrClose')))
                }
                if (qr.phase !== 'pending') {
                  return h('div', { className: 'dsh-plus-actions' },
                    h(ErrorNotice, { message: qrMessage }),
                    h('button', {
                      type: 'button',
                      className: 'dsh-plus-button dsh-plus-button--primary',
                      disabled: !canQr || qrBusy,
                      onClick: () => { void beginQr() },
                    }, sectionT('remote.qrNew')),
                    h('button', {
                      type: 'button',
                      className: 'dsh-plus-button',
                      onClick: () => { setQr(emptyQr()) },
                    }, sectionT('remote.qrClose')))
                }
                return h('div', { className: 'dsh-plus-card' },
                  h('div', { className: 'dsh-plus-qr-layout' },
                    qr.dataUrl === null
                      ? null
                      : h('img', {
                        className: 'dsh-plus-qr',
                        alt: sectionT('remote.qrTitle'),
                        src: qr.dataUrl,
                      }),
                    h('div', { className: 'dsh-plus-qr-meta' },
                      h('h3', { className: 'dsh-plus-item-name' }, sectionT('remote.qrTitle')),
                      h('p', { className: 'dsh-plus-text' }, sectionT('remote.qrWarning')),
                      h('span', { className: 'dsh-plus-label' }, sectionT('remote.qrExpires', { seconds: qr.remaining })),
                      qr.statusError
                        ? h('p', { className: 'dsh-plus-error', role: 'alert' }, sectionT('remote.qrStatusFailed'))
                        : null,
                      h('div', { className: 'dsh-plus-actions' },
                        h('button', {
                          type: 'button',
                          className: 'dsh-plus-button',
                          disabled: qrBusy,
                          onClick: () => { void cancelQr() },
                        }, sectionT('remote.qrCancel'))))))
              }

              const formatPairingCode = code => code.length > 4 ? `${code.slice(0, 4)} ${code.slice(4)}` : code

              const pairingPanel = () => h('div', { className: 'dsh-plus-card' },
                h('h3', { className: 'dsh-plus-item-name' }, sectionT('remote.pairingTitle')),
                h('p', { className: 'dsh-plus-text' }, sectionT('remote.pairingDescription')),
                pairing.requests.length === 0
                  ? null
                  : h('p', { className: 'dsh-plus-text' }, sectionT('remote.pairingPermission')),
                pairing.phase === 'loading'
                  ? h('p', { className: 'dsh-plus-text' }, sectionT('remote.pairingLoading'))
                  : pairing.phase === 'error'
                    ? h(ErrorNotice, { message: pairing.error?.length > 0 ? pairing.error : sectionT('remote.pairingReadFailed') })
                    : pairing.requests.length === 0
                      ? h('p', { className: 'dsh-plus-empty' }, sectionT('remote.pairingEmpty'))
                      : pairing.requests.map(request => h('div', { key: request.id, className: 'dsh-plus-item' },
                        h('div', { className: 'dsh-plus-meta' },
                          h('span', { className: 'dsh-plus-label' }, sectionT('remote.pairingCode')),
                          h('code', { className: 'dsh-plus-url' }, formatPairingCode(request.code))),
                        h('p', { className: 'dsh-plus-text' }, `${sectionT('remote.pairingSourceIp')}: ${request.sourceIp ?? sectionT('remote.pairingSourceIpUnknown')}`),
                        h('div', { className: 'dsh-plus-actions' },
                          h('button', {
                            type: 'button',
                            className: 'dsh-plus-button dsh-plus-button--primary',
                            disabled: pairingBusy,
                            onClick: () => { void decidePairing(request.id, 'allow') },
                          }, sectionT('remote.pairingApprove')),
                          h('button', {
                            type: 'button',
                            className: 'dsh-plus-button',
                            disabled: pairingBusy,
                            onClick: () => { void decidePairing(request.id, 'deny') },
                          }, sectionT('remote.pairingDeny'))))),
                pairingNotice === null
                  ? null
                  : h('p', {
                    className: pairingNotice.kind === 'error' ? 'dsh-plus-error' : 'dsh-plus-success',
                    role: pairingNotice.kind === 'error' ? 'alert' : 'status',
                  }, pairingNotice.message))

              if (state.phase === 'error' && state.data === null) {
                return h('div', { className: 'dsh-plus-section' },
                  h(Styles),
                  h('h2', { className: 'dsh-plus-heading' }, sectionT('remote.title')),
                  h('p', { className: 'dsh-plus-text' }, sectionT('remote.description')),
                  h('div', { className: 'dsh-plus-card' },
                    h(ErrorNotice, { message: state.error?.message ?? sectionT('remote.failed') }),
                    h('div', { className: 'dsh-plus-actions' },
                      h('button', {
                        type: 'button',
                        className: 'dsh-plus-button',
                        onClick: () => { setFailure(null); void reload() },
                      }, sectionT('common.retry')))))
              }

              if (host === undefined) {
                return h('div', { className: 'dsh-plus-section' },
                  h(Styles),
                  h('h2', { className: 'dsh-plus-heading' }, sectionT('remote.title')),
                  h('p', { className: 'dsh-plus-text' }, sectionT('remote.description')),
                  h('div', { className: 'dsh-plus-card' }, h('p', { className: 'dsh-plus-text' }, sectionT('remote.loading'))))
              }

              return h('div', { className: 'dsh-plus-section' },
                h(Styles),
                h('h2', { className: 'dsh-plus-heading' }, sectionT('remote.title')),
                h('p', { className: 'dsh-plus-text' }, sectionT('remote.description')),
                h('div', { className: 'dsh-plus-notice' },
                  h('strong', null, sectionT('remote.warningTitle')),
                  h('br'),
                  sectionT('remote.warning')),
                h('div', { className: 'dsh-plus-feature' },
                  h('div', { className: 'dsh-plus-feature-main' },
                    h('div', { className: 'dsh-plus-feature-copy' },
                      h('h3', { className: 'dsh-plus-item-name' }, sectionT('remote.persistLabel')),
                      h('p', { className: 'dsh-plus-text' }, sectionT('remote.persistHint')))),
                  h('button', {
                    type: 'button',
                    className: 'dsh-plus-switch',
                    role: 'switch',
                    'aria-checked': host.persist === true,
                    'aria-label': sectionT('remote.persistLabel'),
                    disabled: persistBusy || busy !== null,
                    onClick: () => { void togglePersist() },
                  })),
                host.enabled
                  ? h('div', { className: 'dsh-plus-card' },
                    h('div', { className: 'dsh-plus-meta' },
                      h('span', { className: 'dsh-plus-label' }, sectionT('remote.current')),
                      h('span', { className: 'dsh-plus-text' }, addressLabel(host.address ?? { kind: 'lan', address: '', interface: '' }))),
                    h('div', { className: 'dsh-plus-meta' },
                      h('span', { className: 'dsh-plus-label' }, sectionT('remote.port')),
                      h('span', { className: 'dsh-plus-text' }, String(host.port ?? ''))),
                    h('div', { className: 'dsh-plus-meta' },
                      h('span', { className: 'dsh-plus-label' }, sectionT('remote.accessUrl')),
                      h('span', { className: 'dsh-plus-url' }, host.url ?? '')),
                    h('div', { className: 'dsh-plus-actions' },
                      h('button', {
                        type: 'button',
                        className: 'dsh-plus-button',
                        disabled: host.url === null || host.url === undefined,
                        onClick: () => { void copyUrl() },
                      }, sectionT('remote.copyUrl')),
                      h('button', {
                        type: 'button',
                        className: 'dsh-plus-button',
                        disabled: deployment === null || deployment.loginUrlAllowed !== true,
                        onClick: () => { void copyLogin() },
                      }, sectionT('remote.copyLogin'))),
                    h('p', { className: 'dsh-plus-text' }, sectionT('remote.loginLinkNote')),
                    deploymentProblem === null
                      ? null
                      : h('div', { className: 'dsh-plus-notice' }, deploymentProblem),
                    deployment === null || deployment.availability !== 'available'
                      ? null
                      : qrPanel(),
                    pairingPanel(),
                    h('div', { className: 'dsh-plus-actions' },
                      h('button', {
                        type: 'button',
                        className: 'dsh-plus-button dsh-plus-button--danger',
                        disabled: busy !== null,
                        onClick: () => { void stop() },
                      }, busy === 'stop' ? sectionT('remote.stopping') : sectionT('remote.stop')),
                      h('button', {
                        type: 'button',
                        className: 'dsh-plus-button',
                        disabled: busy !== null,
                        onClick: () => { setFailure(null); setCopyNote(null); void reload() },
                      }, sectionT('remote.checkAgain'))),
                    h('p', { className: 'dsh-plus-text' }, sectionT('remote.stopNote')),
                    h('p', { className: 'dsh-plus-text' }, sectionT('remote.manage')))
                  : h('div', { className: 'dsh-plus-card' },
                    host.addresses.length === 0
                      ? h('p', { className: 'dsh-plus-empty' }, sectionT('remote.noAddresses'))
                      : h('div', { className: 'dsh-plus-address-list', role: 'radiogroup', 'aria-label': sectionT('remote.address') },
                        host.addresses.map(entry => h('label', { key: `${entry.family}:${entry.address}`, className: 'dsh-plus-address' },
                          h('input', {
                            type: 'radio',
                            name: 'dsh-plus-remote-address',
                            value: entry.address,
                            checked: selected === entry.address,
                            disabled: busy !== null,
                            onChange: () => { setSelected(entry.address) },
                          }),
                          h('span', { className: 'dsh-plus-address-main' },
                            h('span', { className: 'dsh-plus-kicker' },
                              entry.kind === 'tailscale' ? sectionT('remote.tailscale') : sectionT('remote.lan'),
                              entry.kind === 'tailscale' ? ` · ${sectionT('remote.recommended')}` : ''),
                            h('span', { className: 'dsh-plus-text' }, entry.address),
                            h('span', { className: 'dsh-plus-label' }, `${entry.family} · ${entry.interface}`))))),
                    h('label', { className: 'dsh-plus-field' },
                      h('span', { className: 'dsh-plus-label' }, sectionT('remote.port')),
                      h('input', {
                        type: 'number',
                        min: 1,
                        max: 65535,
                        step: 1,
                        className: 'dsh-plus-select',
                        value: port,
                        disabled: busy !== null,
                        placeholder: sectionT('remote.portPlaceholder'),
                        onChange: event => { setPort(event.target.value) },
                      }),
                      h('span', { className: 'dsh-plus-label' }, sectionT('remote.portHint'))),
                    selectedInfo !== undefined && selectedInfo.kind === 'lan'
                      ? h('label', { className: 'dsh-plus-check' },
                        h('input', {
                          type: 'checkbox',
                          checked: lanConfirm,
                          disabled: busy !== null,
                          onChange: event => { setLanConfirm(event.target.checked) },
                        }),
                        sectionT('remote.lanConfirm'))
                      : null,
                    h('div', { className: 'dsh-plus-actions' },
                      h('button', {
                        type: 'button',
                        className: 'dsh-plus-button dsh-plus-button--primary',
                        disabled: busy !== null || selectedInfo === undefined
                          || (selectedInfo.kind === 'lan' && !lanConfirm),
                        onClick: () => { void start() },
                      }, busy === 'start' ? sectionT('remote.enabling') : sectionT('remote.enable')),
                      h('button', {
                        type: 'button',
                        className: 'dsh-plus-button',
                        disabled: busy !== null,
                        onClick: () => { setFailure(null); setCopyNote(null); void reload() },
                      }, sectionT('remote.checkAgain'))),
                    h('p', { className: 'dsh-plus-text' }, sectionT('remote.addressChangeNote'))),
                copyNote === null ? null : h('p', { className: 'dsh-plus-success', role: 'status' }, copyNote),
                failure === null ? null : h(ErrorNotice, { message: failure.message }))
            }

            registerFeatureSection(scope, 'remoteAccess', {
              name: 'settings.section',
              id: 'dsh-plus-remote',
              order: 34,
              label: () => t('sections.remoteAccess'),
              locale: NS,
            }, RemoteAccessSection)
          })
        }

        const deleteDialog = createStore(null)
        const closeDeleteDialog = () => {
          const state = deleteDialog.get()
          if (state !== null && state.busy) return
          deleteDialog.set(null)
        }
        ctx.effect(() => {
          const unsubscribe = featuresStore.subscribe(() => {
            if (featureOn('sessionDelete')) return
            const state = deleteDialog.get()
            if (state !== null && !state.busy) deleteDialog.set(null)
          })
          return unsubscribe
        }, 'dsh-plus: delete dialog feature gate')

        const refreshAfterDelete = async state => {
          try {
            await ctx.sessions.refresh()
            deleteDialog.set(null)
          } catch (error) {
            deleteDialog.set({ ...state, phase: 'deleted', busy: false, error })
          }
        }

        const confirmDelete = async () => {
          const state = deleteDialog.get()
          if (state === null || state.busy) return
          const sessions = ctx.sessions
          const list = sessions.list.getSnapshot()
          const currentId = Object.values(list.byId).find(row => (row.retainedBy?.mainView ?? 0) > 0)?.id
          const workspaceId = ctx.workspaces.list.getSnapshot().items
            .find(item => item.sessionIds.includes(state.target.sessionId))?.workspaceId
          deleteDialog.set({ ...state, busy: true, error: null, phase: 'deleting' })
          try {
            const result = await api('/session/delete', {
              method: 'POST',
              body: { sessionId: state.target.sessionId },
            })
            const deleted = Array.isArray(result?.deleted) ? result.deleted : []
            let refreshError
            try {
              await sessions.refresh()
            } catch (error) {
              refreshError = error
            }
            if (currentId !== undefined && deleted.includes(currentId)) ctx.uiWorkspace.startSession(workspaceId)
            if (refreshError === undefined) deleteDialog.set(null)
            else deleteDialog.set({ ...state, phase: 'deleted', busy: false, error: refreshError })
          } catch (error) {
            const current = deleteDialog.get()
            if (current === null) return
            deleteDialog.set({ ...current, phase: 'confirm', busy: false, error })
          }
        }

        function DeleteDialog({ t: sectionT }) {
          const state = useStore(deleteDialog)
          const dialogRef = useRef(null)
          const cancelRef = useRef(null)
          const open = state !== null
          useDialogFocus(dialogRef, cancelRef, open, closeDeleteDialog)

          if (state === null) return null
          const refreshFailed = state.phase === 'deleted'
          const title = refreshFailed ? sectionT('deleteSession.deletedTitle') : sectionT('deleteSession.title')
          const errorCode = plusErrorCode(state.error)
          const errorKeys = {
            unknown: 'deleteSession.errors.unknown',
            'subagent-root': 'deleteSession.errors.subagent-root',
            'delete-unsupported': 'deleteSession.errors.delete-unsupported',
            'delete-timeout': 'deleteSession.errors.delete-timeout',
            'in-use': 'deleteSession.errors.in-use',
            'delete-failed': 'deleteSession.errors.delete-failed',
          }
          const errorKey = errorKeys[errorCode]
          const errorMessage = refreshFailed
            ? sectionT('deleteSession.deletedRefreshFailed')
            : errorKey !== undefined
              ? sectionT(errorKey)
              : state.error?.message ?? (state.error === null ? null : sectionT('deleteSession.failed'))
          return h(React.Fragment, null,
            h(Styles),
            h('div', { className: 'dsh-plus-overlay', role: 'presentation' },
            h('div', {
              ref: dialogRef,
              className: 'dsh-plus-dialog',
              role: 'dialog',
              'aria-modal': 'true',
              'aria-labelledby': 'dsh-plus-delete-title',
              'aria-busy': state.busy ? 'true' : undefined,
            },
            h('h2', { id: 'dsh-plus-delete-title', className: 'dsh-plus-dialog-title' }, title),
            refreshFailed
              ? h(ErrorNotice, { message: errorMessage })
              : h('p', { className: 'dsh-plus-text' }, sectionT('deleteSession.body', { title: state.target.displayTitle ?? state.target.sessionId })),
            refreshFailed ? null : errorMessage === null
              ? null
              : h(ErrorNotice, { message: errorMessage }),
            h('div', { className: 'dsh-plus-dialog-actions' },
              h('button', {
                ref: cancelRef,
                type: 'button',
                className: 'dsh-plus-button',
                disabled: state.busy,
                onClick: closeDeleteDialog,
              }, refreshFailed ? sectionT('common.close') : sectionT('common.cancel')),
              refreshFailed
                ? h('button', {
                  type: 'button',
                  className: 'dsh-plus-button dsh-plus-button--primary',
                  disabled: state.busy,
                  onClick: () => { void refreshAfterDelete(state) },
                }, sectionT('deleteSession.retryRefresh'))
                : h('button', {
                  type: 'button',
                  className: 'dsh-plus-button dsh-plus-button--danger',
                  disabled: state.busy,
                  onClick: () => { void confirmDelete() },
                }, state.busy ? sectionT('deleteSession.deleting') : sectionT('deleteSession.confirm'))))))
        }

        function SessionHeaderDelete({ sessionId, useSessions, t: sectionT }) {
          const features = useStore(featuresStore)
          const displayTitle = useSessions(state => state.byId[sessionId]?.displayTitle)
          if (features.sessionDelete === false) return null
          const label = sectionT('menu.deleteSession')
          return h(React.Fragment, null,
            h(Styles),
            h('button', {
              type: 'button',
              className: 'dsh-plus-header-delete',
              'aria-label': label,
              title: label,
              onClick: () => {
                deleteDialog.set({
                  target: { sessionId, displayTitle: displayTitle ?? sessionId },
                  phase: 'confirm',
                  busy: false,
                  error: null,
                })
              },
            }, h(IconTrashOutlineRegular, { size: 14 })))
        }

        ctx.effect(() => ctx.contextMenus.register({
          id: 'session.delete',
          target: 'session',
          order: 700,
          observe: () => [ctx.locale],
          resolve: target => {
            if (!featureOn('sessionDelete')) return []
            return [{
              id: 'delete',
              label: t('menu.deleteSession'),
              icon: { key: 'workspace.delete' },
              separatorBefore: true,
              afterContent: true,
              danger: true,
              run: () => {
                deleteDialog.set({ target, phase: 'confirm', busy: false, error: null })
              },
            }]
          },
        }), 'dsh-plus: delete session menu')

        ctx.effect(() => ctx.contextMenus.register({
          id: 'session.aiRename',
          target: 'session',
          order: 210,
          observe: () => [ctx.locale],
          resolve: target => {
            if (!featureOn('aiRename')) return []
            return [{
              id: 'rename-ai',
              label: t('menu.aiRename'),
              icon: { key: 'workspace.rename' },
              run: async () => {
                try {
                  const result = await api('/session/ai-rename', {
                    method: 'POST',
                    body: { sessionId: target.sessionId },
                  })
                  try {
                    await ctx.sessions.refresh()
                  } catch {
                    // The title event still reaches the open session; a list refresh failure is not a rename failure.
                  }
                  ctx.contextMenus.notify(t('aiRename.done', { title: result?.title ?? '' }), true)
                } catch (error) {
                  ctx.contextMenus.notify(error?.message ?? t('aiRename.failed'), false)
                }
              },
            }]
          },
        }), 'dsh-plus: ai rename session menu')

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'dsh-plus-delete-dialog',
          order: 900,
          locale: NS,
        }, DeleteDialog))

        ctx.slots.inject('conversation.session.header.actions', () => ctx.slots.register({
          name: 'conversation.session.header.actions',
          id: 'dsh-plus-delete-session',
          order: 0,
          locale: NS,
        }, SessionHeaderDelete))
      },
    }
  },
})
