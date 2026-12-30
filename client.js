window.__ModuleLoader__.load({
  id: 'dsh-plus',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState } = React
    const NS = 'dshPlus'
    const API = '/dsh-plus/api'
    const FEATURE_KEYS = ['remoteAccess', 'sessionDelete', 'globalBehaviour', 'skillCatalog', 'subagentRoles', 'richDiagrams']

    const en = {
      sections: {
        plus: 'DSH Plus',
        remoteAccess: 'Remote access',
        globalBehaviour: 'Global behaviour',
        skills: 'Skill catalog',
        subagentRoles: 'Subagent roles',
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
            description: 'Add “Delete session…” to the session context menu. Deletion is permanent.',
          },
          globalBehaviour: {
            name: 'Global behaviour',
            description: 'Edit the DSH-home AGENTS.md file from Settings.',
          },
          skillCatalog: {
            name: 'Skill catalog',
            description: 'Show the skills in the DSH-home skills folder.',
          },
          subagentRoles: {
            name: 'Subagent roles',
            description: 'Offer the subagent_role tool for the configured roles.',
          },
          richDiagrams: {
            name: 'Rich diagrams',
            description: 'Show self-contained HTML diagrams in assistant replies. The assistant writes an html-diagram block; DSH renders it as a static, script-free frame. Turning this off shows the block as code and removes the instruction.',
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
        description: 'Skills found in the DSH home skills folder. Other skill roots, including project, shared agents, custom, and bundled roots, are not shown.',
        folder: 'Folder',
        empty: 'No valid skills found in this folder.',
        missing: 'The DSH home skills folder does not exist.',
        failed: 'The skill catalog could not be loaded.',
        readOnly: 'Read-only',
      },
      roles: {
        title: 'Subagent roles',
        description: 'Define named subagents the assistant can choose when it delegates work. Each role fixes an agent preset (prompt, tools, and skills), an LLM provider, a model, and a reasoning effort. The assistant chooses the role; there is no manual role picker.',
        liveNote: 'Changes apply after Save. Subagents already running keep the composition they were created with. Disabled roles are not offered to the assistant.',
        add: 'Add role',
        empty: 'No roles configured.',
        newRole: 'New role',
        name: 'Name',
        descriptionLabel: 'Description',
        preset: 'Agent preset',
        provider: 'Provider',
        model: 'Model',
        effort: 'Reasoning effort',
        effortDefault: 'Model default',
        enabled: 'Enabled',
        roleId: 'Role id',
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
        manage: 'Pairing requests and device sign-out are available from Settings → Remote connection in a remote browser.',
        addressChangeNote: 'One address is active at a time. To switch between LAN and Tailscale, turn remote access off and enable it again; the new address needs a new sign-in.',
        checkAgain: 'Check again',
      },
      menu: {
        deleteSession: 'Delete session…',
      },
      deleteSession: {
        title: 'Delete session?',
        deletedTitle: 'Session deleted',
        body: 'This permanently deletes “{title}”, its subagent sessions, linked side conversations, and any running work. Ordinary forks remain. This cannot be undone.',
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

    const FEATURE_ICONS = {
      remoteAccess: RemoteAccessIcon,
      sessionDelete: SessionDeleteIcon,
      globalBehaviour: GlobalBehaviourIcon,
      skillCatalog: SkillCatalogIcon,
      subagentRoles: SubagentRolesIcon,
      richDiagrams: RichDiagramsIcon,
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
.dsh-plus-empty{margin:0;font-size:14px;line-height:22px;color:var(--dsw-alias-label-secondary)}
.dsh-plus-role{border:0.5px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1);padding:16px;display:flex;flex-direction:column;gap:12px}
.dsh-plus-role-head{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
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
.dsh-plus-dialog{width:min(460px,100%);box-sizing:border-box;border:0.5px solid var(--dsw-alias-border-l2);border-radius:14px;background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);padding:20px;display:flex;flex-direction:column;gap:14px}
.dsh-plus-dialog-title{margin:0;font-size:16px;font-weight:500;line-height:24px}
.dsh-plus-dialog-actions{display:flex;justify-content:flex-end;flex-wrap:wrap;gap:8px}
`

    function requestError(code, message, status) {
      const error = new Error(message)
      error.name = 'PlusRequestError'
      error.code = code
      error.status = status
      return error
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

    function SkillSection({ t }) {
      const load = useCallback(() => api('/skills'), [])
      const { state, reload } = useLoader(load)
      const data = state.phase === 'ready' ? state.data : null
      const rows = data === null || !data.exists || data.skills.length === 0
        ? null
        : h('ul', { className: 'dsh-plus-list' },
          data.skills.map(skill => h('li', { key: skill.path, className: 'dsh-plus-item' },
            h('h3', { className: 'dsh-plus-item-name' }, skill.name),
            h('p', { className: 'dsh-plus-text' }, skill.description),
            h('span', { className: 'dsh-plus-path' }, skill.path))))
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
                h('div', { key: 'root', className: 'dsh-plus-meta' },
                  h('span', { className: 'dsh-plus-label' }, t('skills.folder')),
                  h('span', { className: 'dsh-plus-path' }, data.root)),
                h('span', { key: 'count', className: 'dsh-plus-label' },
                  `${t('common.count', { count: data.skills.length })} · ${t('skills.readOnly')}`),
                !data.exists
                  ? h('p', { key: 'missing', className: 'dsh-plus-empty' }, t('skills.missing'))
                  : data.skills.length === 0
                    ? h('p', { key: 'empty', className: 'dsh-plus-empty' }, t('skills.empty'))
                    : h('div', { key: 'rows' }, rows),
              ]))
    }

    function rolePayload(role) {
      const payload = {
        ...(role.id === undefined || role.id === null ? {} : { id: role.id }),
        name: role.name,
        description: role.description,
        enabled: role.enabled,
        agentPreset: role.agentPreset,
        provider: role.provider,
        model: role.model,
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

    function RoleCard({ role, options, t, saving, onChange, onRemove }) {
      const [efforts, setEfforts] = useState({ phase: 'idle', data: null, error: null })
      useEffect(() => {
        if (!role.provider || !role.model) {
          setEfforts({ phase: 'idle', data: null, error: null })
          return undefined
        }
        let cancelled = false
        setEfforts({ phase: 'loading', data: null, error: null })
        api(`/subagent-roles?provider=${encodeURIComponent(role.provider)}&model=${encodeURIComponent(role.model)}`)
          .then(data => {
            if (!cancelled) setEfforts({ phase: 'ready', data, error: null })
          })
          .catch(error => {
            if (!cancelled) setEfforts({ phase: 'error', data: null, error })
          })
        return () => { cancelled = true }
      }, [role.provider, role.model])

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
          h('h3', { className: 'dsh-plus-item-name' }, role.name.length > 0 ? role.name : t('roles.newRole')),
          h('div', { className: 'dsh-plus-actions' },
            role.id === undefined ? null : h('span', { className: 'dsh-plus-role-id' }, `${t('roles.roleId')}: ${role.id}`),
            h('button', {
              type: 'button',
              className: 'dsh-plus-button',
              disabled: saving,
              onClick: onRemove,
            }, t('roles.remove')))),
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
        h('label', { className: 'dsh-plus-check' },
          h('input', {
            type: 'checkbox',
            checked: role.enabled !== false,
            disabled: saving,
            onChange: event => { onChange({ ...role, enabled: event.target.checked }) },
          }),
          t('roles.enabled')))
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

      useEffect(() => {
        if (state.phase !== 'ready' || state.data === null) return
        const rows = state.data.roles.map(role => ({ ...role, _key: role.id }))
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
        setDraft(current => [
          ...current,
          {
            _key: `new-${nextKey.current}`,
            name: '',
            description: '',
            enabled: true,
            agentPreset: preset,
            provider,
            model,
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
          const rows = result.roles.map(role => ({ ...role, _key: role.id }))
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
              h('button', { type: 'button', className: 'dsh-plus-button', onClick: () => { setNote(null); setFailure(null); void reload() } }, t('common.retry')))))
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
            onClick: () => { setNote(null); setFailure(null); void reload() },
          }, t('roles.reload'))),
        note === null ? null : h('p', { className: 'dsh-plus-success', role: 'status' }, note),
        failure === null ? null : h(ErrorNotice, {
          message: `${t('roles.saveFailed')} ${failure.message}`,
        }))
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
          order: 31,
          label: () => t('sections.globalBehaviour'),
          locale: NS,
        }, GlobalBehaviourSection)

        registerFeatureSection(ctx, 'skillCatalog', {
          name: 'settings.section',
          id: 'dsh-plus-skills',
          order: 32,
          label: () => t('sections.skills'),
          locale: NS,
        }, SkillSection)

        registerFeatureSection(ctx, 'subagentRoles', {
          name: 'settings.section',
          id: 'dsh-plus-subagent-roles',
          order: 33,
          label: () => t('sections.subagentRoles'),
          locale: NS,
        }, SubagentRoleSection)

        registerSettingsIcon(ctx, 'dsh-plus-features', DshPlusIcon)
        registerSettingsIcon(ctx, 'dsh-plus-remote', RemoteAccessIcon)
        registerSettingsIcon(ctx, 'dsh-plus-global-behaviour', GlobalBehaviourIcon)
        registerSettingsIcon(ctx, 'dsh-plus-skills', SkillCatalogIcon)
        registerSettingsIcon(ctx, 'dsh-plus-subagent-roles', SubagentRolesIcon)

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
              const [lanConfirm, setLanConfirm] = useState(false)
              const [busy, setBusy] = useState(null)
              const [failure, setFailure] = useState(null)
              const [qr, setQr] = useState(emptyQr)
              const [qrBusy, setQrBusy] = useState(false)
              const [copyNote, setCopyNote] = useState(null)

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
                  setSelected(host.addresses[0].address)
                }
              }, [host, selected])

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
                setBusy('start')
                setFailure(null)
                setCopyNote(null)
                try {
                  await api('/remote/start', {
                    method: 'POST',
                    body: {
                      address: selectedInfo.address,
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
                host.enabled
                  ? h('div', { className: 'dsh-plus-card' },
                    h('div', { className: 'dsh-plus-meta' },
                      h('span', { className: 'dsh-plus-label' }, sectionT('remote.current')),
                      h('span', { className: 'dsh-plus-text' }, addressLabel(host.address ?? { kind: 'lan', address: '', interface: '' }))),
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
              order: 25,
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
          useEffect(() => {
            if (!open) return
            const previous = document.activeElement
            const timer = window.setTimeout(() => { cancelRef.current?.focus() }, 0)
            const onKeyDown = event => {
              if (event.key === 'Escape') {
                event.preventDefault()
                event.stopPropagation()
                closeDeleteDialog()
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

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'dsh-plus-delete-dialog',
          order: 900,
          locale: NS,
        }, DeleteDialog))
      },
    }
  },
})
