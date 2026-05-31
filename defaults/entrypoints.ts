export type EntrypointConfig = {
  windowModes: WindowModeConfig[]
  settingsTabs: SettingsTabConfig[]
  sidebarFeatures: SidebarFeatureConfig[]
  trayMenuItems: TrayMenuItemConfig[]
  shortcuts: ShortcutConfig[]
  ipcNamespaces: IpcNamespaceConfig[]
  ipcSignals: IpcSignalConfig[]
}

export type IpcNamespaceConfig = {
  namespace: string
  description: string
  methods: IpcMethodConfig[]
}

export type IpcMethodConfig = {
  name: string
  constant: string
  value: string
  description?: string
}

export type IpcSignalConfig = {
  name: string
  description: string
}

export type WindowModeConfig = {
  id: string
  label: string
  i18nKey: string
  featureFlag?: string
  component?: string
  route?: string
}

export type SettingsTabConfig = {
  id: string
  labelI18nKey: string
  icon: string
  featureFlag?: string
  component: string
}

export type SidebarFeatureConfig = {
  key: string
  labelI18nKey: string
  featureFlag?: string
  windowMode?: string
}

export type TrayMenuItemConfig = {
  id: string
  labelI18nKey: string
  shortcutKey?: string
  action: 'openWindow' | 'openSettings' | 'openPrompt' | 'openCommand' | 'openDictation' | 'openReadAloud' | 'installUpdate' | 'quit'
  windowMode?: string
  separatorAfter?: boolean
  separatorBefore?: boolean
  condition?: 'updateAvailable'
}

export type ShortcutConfig = {
  key: string
  defaultElectron: {
    alt?: boolean
    ctrl?: boolean
    shift?: boolean
    meta?: boolean
    key: string
  }
  labelI18nKey: string
}

export const entrypoints: EntrypointConfig = {
  windowModes: [
    { id: 'none', label: 'None', i18nKey: 'common.none' },
    { id: 'chat', label: 'Chat', i18nKey: 'common.chat', component: 'Chat' },
    { id: 'studio', label: 'Design Studio', i18nKey: 'designStudio.title', component: 'DesignStudio' },
    { id: 'scratchpad', label: 'Scratchpad', i18nKey: 'scratchpad.title', component: 'ScratchPad' },
    { id: 'booth', label: 'Audio Booth', i18nKey: 'audioBooth.title', component: 'AudioBooth' },
    { id: 'agents', label: 'Agent Forge', i18nKey: 'agentForge.title', component: 'AgentForge' },
    { id: 'voice-mode', label: 'Voice Mode', i18nKey: 'realtimeChat.title', featureFlag: 'voiceMode', component: 'RealtimeChat' },
    { id: 'docrepos', label: 'Document Repos', i18nKey: 'docrepos.title', component: 'DocRepos' },
    { id: 'mcp', label: 'MCP Servers', i18nKey: 'mcp.title', component: 'McpServers' },
    { id: 'settings', label: 'Settings', i18nKey: 'common.settings', component: 'Settings' },
  ],

  settingsTabs: [
    { id: 'general', labelI18nKey: 'settings.tabs.general', icon: 'AppWindowMacIcon', component: 'SettingsGeneral' },
    { id: 'sidebar', labelI18nKey: 'settings.tabs.sidebar', icon: 'PanelsTopLeftIcon', featureFlag: 'webapps', component: 'SettingsSidebar' },
    { id: 'llm', labelI18nKey: 'settings.tabs.llm', icon: 'BoxIcon', component: 'SettingsLLM' },
    { id: 'favorites', labelI18nKey: 'settings.tabs.favorites', icon: 'StarIcon', component: 'SettingsFavorites' },
    { id: 'chat', labelI18nKey: 'settings.tabs.chat', icon: 'AppWindowIcon', component: 'SettingsChat' },
    { id: 'deepresearch', labelI18nKey: 'settings.tabs.deepResearch', icon: 'TelescopeIcon', component: 'SettingsDeepResearch' },
    { id: 'models', labelI18nKey: 'settings.tabs.models', icon: 'BoxIcon', component: 'SettingsModels' },
    { id: 'plugins', labelI18nKey: 'settings.tabs.plugins', icon: 'BlocksIcon', component: 'SettingsPlugins' },
    { id: 'skills', labelI18nKey: 'settings.tabs.skills', icon: 'ZapIcon', component: 'SettingsSkills' },
    { id: 'commands', labelI18nKey: 'settings.tabs.commands', icon: 'WandIcon', component: 'SettingsCommands' },
    { id: 'experts', labelI18nKey: 'settings.tabs.experts', icon: 'BrainIcon', component: 'SettingsExperts' },
    { id: 'voice', labelI18nKey: 'settings.tabs.voice', icon: 'MicIcon', component: 'SettingsVoice' },
    { id: 'shortcuts', labelI18nKey: 'settings.tabs.shortcuts', icon: 'CommandIcon', component: 'SettingsShortcuts' },
    { id: 'advanced', labelI18nKey: 'settings.tabs.advanced', icon: 'BadgePlusIcon', component: 'SettingsAdvanced' },
  ],

  sidebarFeatures: [
    { key: 'studio', labelI18nKey: 'designStudio.title', windowMode: 'studio' },
    { key: 'scratchpad', labelI18nKey: 'scratchpad.title', windowMode: 'scratchpad' },
    { key: 'dictation', labelI18nKey: 'transcribe.title' },
    { key: 'voiceMode', labelI18nKey: 'realtimeChat.title', featureFlag: 'voiceMode', windowMode: 'voice-mode' },
    { key: 'computerUse', labelI18nKey: 'computerUse.title' },
  ],

  trayMenuItems: [
    { id: 'installUpdate', labelI18nKey: 'tray.menu.installUpdate', action: 'installUpdate', condition: 'updateAvailable', separatorAfter: true },
    { id: 'mainWindow', labelI18nKey: 'tray.menu.mainWindow', shortcutKey: 'main', action: 'openWindow', windowMode: 'chat' },
    { id: 'quickPrompt', labelI18nKey: 'tray.menu.quickPrompt', shortcutKey: 'prompt', action: 'openPrompt' },
    { id: 'runAiCommand', labelI18nKey: 'tray.menu.runAiCommand', shortcutKey: 'command', action: 'openCommand', separatorAfter: true },
    { id: 'scratchpad', labelI18nKey: 'tray.menu.scratchpad', shortcutKey: 'scratchpad', action: 'openWindow', windowMode: 'scratchpad' },
    { id: 'designStudio', labelI18nKey: 'tray.menu.designStudio', shortcutKey: 'studio', action: 'openWindow', windowMode: 'studio' },
    { id: 'audioBooth', labelI18nKey: 'tray.menu.audioBooth', shortcutKey: 'audioBooth', action: 'openWindow', windowMode: 'booth' },
    { id: 'voiceMode', labelI18nKey: 'tray.menu.voiceMode', shortcutKey: 'realtime', action: 'openWindow', windowMode: 'voice-mode', separatorAfter: true },
    { id: 'startDictation', labelI18nKey: 'tray.menu.startDictation', shortcutKey: 'dictation', action: 'openDictation' },
    { id: 'readAloud', labelI18nKey: 'tray.menu.readAloud', shortcutKey: 'readaloud', action: 'openReadAloud', separatorAfter: true },
    { id: 'settings', labelI18nKey: 'tray.menu.settings', action: 'openSettings', separatorAfter: true },
    { id: 'quit', labelI18nKey: 'tray.menu.quit', action: 'quit' },
  ],

  shortcuts: [
    { key: 'main', labelI18nKey: 'shortcuts.main', defaultElectron: { ctrl: true, key: 'Space' } },
    { key: 'prompt', labelI18nKey: 'shortcuts.prompt', defaultElectron: { meta: true, shift: true, key: 'P' } },
    { key: 'scratchpad', labelI18nKey: 'shortcuts.scratchpad', defaultElectron: { meta: true, alt: true, key: 'N' } },
    { key: 'command', labelI18nKey: 'shortcuts.command', defaultElectron: { alt: true, ctrl: true, key: 'Space' } },
    { key: 'readaloud', labelI18nKey: 'shortcuts.readaloud', defaultElectron: { alt: true, ctrl: true, meta: true, key: 'Space' } },
    { key: 'dictation', labelI18nKey: 'shortcuts.dictation', defaultElectron: { key: 'none' } },
    { key: 'audioBooth', labelI18nKey: 'shortcuts.audioBooth', defaultElectron: { alt: true, ctrl: true, shift: true, key: 'Space' } },
    { key: 'realtime', labelI18nKey: 'shortcuts.realtime', defaultElectron: { key: 'none' } },
    { key: 'studio', labelI18nKey: 'shortcuts.studio', defaultElectron: { meta: true, alt: true, key: 'I' } },
    { key: 'forge', labelI18nKey: 'shortcuts.forge', defaultElectron: { meta: true, alt: true, key: 'F' } },
  ],

  ipcNamespaces: [
    {
      namespace: 'APP',
      description: 'Application-level IPC methods',
      methods: [
        { name: 'GET_APP_PATH', constant: 'GET_APP_PATH', value: 'get-app-path' },
        { name: 'GET_ASSET_PATH', constant: 'GET_ASSET_PATH', value: 'get-asset-path' },
        { name: 'GET_VERSION', constant: 'GET_VERSION', value: 'get-version' },
        { name: 'GET_HTTP_PORT', constant: 'GET_HTTP_PORT', value: 'app-get-http-port' },
        { name: 'PRINT_TO_PDF', constant: 'PRINT_TO_PDF', value: 'app-print-to-pdf' },
        { name: 'SET_APPEARANCE_THEME', constant: 'SET_APPEARANCE_THEME', value: 'set-appearance-theme' },
        { name: 'SHOW_ABOUT', constant: 'SHOW_ABOUT', value: 'show-about' },
        { name: 'FONTS_LIST', constant: 'FONTS_LIST', value: 'fonts-list' },
        { name: 'FULLSCREEN', constant: 'FULLSCREEN', value: 'fullscreen' },
        { name: 'RUN_AT_LOGIN_GET', constant: 'RUN_AT_LOGIN_GET', value: 'run-at-login-get' },
        { name: 'RUN_AT_LOGIN_SET', constant: 'RUN_AT_LOGIN_SET', value: 'run-at-login-set' },
      ]
    },
    {
      namespace: 'MAIN_WINDOW',
      description: 'Main window control methods',
      methods: [
        { name: 'UPDATE_MODE', constant: 'UPDATE_MODE', value: 'main-window-update-mode' },
        { name: 'SET_CONTEXT_MENU_CONTEXT', constant: 'SET_CONTEXT_MENU_CONTEXT', value: 'main-window-set-menu-context' },
        { name: 'CLOSE', constant: 'CLOSE', value: 'main-window-close' },
        { name: 'HIDE_WINDOW_BUTTONS', constant: 'HIDE_WINDOW_BUTTONS', value: 'main-window-hide-buttons' },
        { name: 'SHOW_WINDOW_BUTTONS', constant: 'SHOW_WINDOW_BUTTONS', value: 'main-window-show-buttons' },
        { name: 'MOVE_WINDOW', constant: 'MOVE_WINDOW', value: 'main-window-move' },
      ]
    },
    {
      namespace: 'DEBUG',
      description: 'Debug and development tools',
      methods: [
        { name: 'SHOW_CONSOLE', constant: 'SHOW_CONSOLE', value: 'show-debug-console' },
        { name: 'GET_NETWORK_HISTORY', constant: 'GET_NETWORK_HISTORY', value: 'get-network-history' },
        { name: 'CLEAR_NETWORK_HISTORY', constant: 'CLEAR_NETWORK_HISTORY', value: 'clear-network-history' },
        { name: 'OPEN_APP_FOLDER', constant: 'OPEN_APP_FOLDER', value: 'open-app-folder' },
      ]
    },
    {
      namespace: 'UPDATE',
      description: 'Application update methods',
      methods: [
        { name: 'CHECK', constant: 'CHECK', value: 'update-check' },
        { name: 'IS_AVAILABLE', constant: 'IS_AVAILABLE', value: 'update-is-available' },
        { name: 'APPLY', constant: 'APPLY', value: 'update-apply' },
      ]
    },
    {
      namespace: 'STORE',
      description: 'Electron store methods',
      methods: [
        { name: 'GET_VALUE', constant: 'GET_VALUE', value: 'store-get-value' },
        { name: 'SET_VALUE', constant: 'SET_VALUE', value: 'store-set-value' },
      ]
    },
    {
      namespace: 'FILE',
      description: 'File system operations',
      methods: [
        { name: 'READ_FILE', constant: 'READ_FILE', value: 'read-file' },
        { name: 'READ_ICON', constant: 'READ_ICON', value: 'read-icon' },
        { name: 'SAVE_FILE', constant: 'SAVE_FILE', value: 'save-file' },
        { name: 'PICK_FILE', constant: 'PICK_FILE', value: 'pick-file' },
        { name: 'PICK_DIRECTORY', constant: 'PICK_DIRECTORY', value: 'pick-directory' },
        { name: 'DOWNLOAD', constant: 'DOWNLOAD', value: 'download' },
        { name: 'DELETE_FILE', constant: 'DELETE_FILE', value: 'delete-file' },
        { name: 'FIND_PROGRAM', constant: 'FIND_PROGRAM', value: 'find-program' },
        { name: 'FIND_FILES', constant: 'FIND_FILES', value: 'find-files' },
        { name: 'GET_TEXT_CONTENT', constant: 'GET_TEXT_CONTENT', value: 'get-text-content' },
        { name: 'GET_APP_INFO', constant: 'GET_APP_INFO', value: 'get-app-info' },
        { name: 'LIST_DIRECTORY', constant: 'LIST_DIRECTORY', value: 'list-directory' },
        { name: 'FILE_EXISTS', constant: 'FILE_EXISTS', value: 'file-exists' },
        { name: 'FILE_STATS', constant: 'FILE_STATS', value: 'file-stats' },
        { name: 'WRITE_FILE', constant: 'WRITE_FILE', value: 'write-file' },
        { name: 'NORMALIZE_PATH', constant: 'NORMALIZE_PATH', value: 'normalize-path' },
        { name: 'OPEN_IN_EXPLORER', constant: 'OPEN_IN_EXPLORER', value: 'open-in-explorer' },
      ]
    },
    {
      namespace: 'CONFIG',
      description: 'Configuration management',
      methods: [
        { name: 'GET_LOCALE_UI', constant: 'GET_LOCALE_UI', value: 'config-get-locale-ui' },
        { name: 'GET_LOCALE_LLM', constant: 'GET_LOCALE_LLM', value: 'config-get-locale-llm' },
        { name: 'GET_I18N_MESSAGES', constant: 'GET_I18N_MESSAGES', value: 'config-get-i18n-messages' },
        { name: 'LOAD', constant: 'LOAD', value: 'config-load' },
        { name: 'SAVE', constant: 'SAVE', value: 'config-save' },
      ]
    },
    {
      namespace: 'HISTORY',
      description: 'Chat history management',
      methods: [
        { name: 'LOAD', constant: 'LOAD', value: 'history-load' },
        { name: 'SAVE', constant: 'SAVE', value: 'history-save' },
      ]
    },
    {
      namespace: 'COMMANDS',
      description: 'AI commands management',
      methods: [
        { name: 'LOAD', constant: 'LOAD', value: 'commands-load' },
        { name: 'SAVE', constant: 'SAVE', value: 'commands-save' },
        { name: 'EXPORT', constant: 'EXPORT', value: 'commands-export' },
        { name: 'IMPORT', constant: 'IMPORT', value: 'commands-import' },
        { name: 'ASK_ME_ANYTHING_ID', constant: 'ASK_ME_ANYTHING_ID', value: 'commands-ask-me-anything-id' },
        { name: 'IS_PROMPT_EDITABLE', constant: 'IS_PROMPT_EDITABLE', value: 'commands-is-prompt-editable' },
        { name: 'RUN', constant: 'RUN', value: 'command-run' },
        { name: 'PICKER_CLOSE', constant: 'PICKER_CLOSE', value: 'command-picker-close' },
      ]
    },
    {
      namespace: 'EXPERTS',
      description: 'Expert profiles management',
      methods: [
        { name: 'LOAD', constant: 'LOAD', value: 'experts-load' },
        { name: 'SAVE', constant: 'SAVE', value: 'experts-save' },
        { name: 'LOAD_CATEGORIES', constant: 'LOAD_CATEGORIES', value: 'experts-load-categories' },
        { name: 'SAVE_CATEGORIES', constant: 'SAVE_CATEGORIES', value: 'experts-save-categories' },
        { name: 'EXPORT', constant: 'EXPORT', value: 'experts-export' },
        { name: 'IMPORT', constant: 'IMPORT', value: 'experts-import' },
      ]
    },
    {
      namespace: 'AGENTS',
      description: 'AI agents management',
      methods: [
        { name: 'OPEN_FORGE', constant: 'OPEN_FORGE', value: 'agents-open-forge' },
        { name: 'LIST', constant: 'LIST', value: 'agents-list' },
        { name: 'LOAD', constant: 'LOAD', value: 'agents-load' },
        { name: 'SAVE', constant: 'SAVE', value: 'agents-save' },
        { name: 'DELETE', constant: 'DELETE', value: 'agents-delete' },
        { name: 'GET_RUNS', constant: 'GET_RUNS', value: 'agents-get-runs' },
        { name: 'GET_RUN', constant: 'GET_RUN', value: 'agents-get-run' },
        { name: 'SAVE_RUN', constant: 'SAVE_RUN', value: 'agents-save-run' },
        { name: 'DELETE_RUN', constant: 'DELETE_RUN', value: 'agents-delete-run' },
        { name: 'DELETE_RUNS', constant: 'DELETE_RUNS', value: 'agents-delete-runs' },
        { name: 'GET_RUNNING_RUNS', constant: 'GET_RUNNING_RUNS', value: 'agents-get-running-runs' },
        { name: 'ABORT_RUN', constant: 'ABORT_RUN', value: 'agents-abort-run' },
        { name: 'GENERATE_WEBHOOK_TOKEN', constant: 'GENERATE_WEBHOOK_TOKEN', value: 'agents-generate-webhook-token' },
        { name: 'GET_API_BASE_PATH', constant: 'GET_API_BASE_PATH', value: 'agents-get-api-base-path' },
      ]
    },
    {
      namespace: 'DOCREPO',
      description: 'Document repository management',
      methods: [
        { name: 'OPEN', constant: 'OPEN', value: 'docrepo-open' },
        { name: 'LIST', constant: 'LIST', value: 'docrepo-list' },
        { name: 'CONNECT', constant: 'CONNECT', value: 'docrepo-connect' },
        { name: 'DISCONNECT', constant: 'DISCONNECT', value: 'docrepo-disconnect' },
        { name: 'CREATE', constant: 'CREATE', value: 'docrepo-create' },
        { name: 'UPDATE', constant: 'UPDATE', value: 'docrepo-update' },
        { name: 'DELETE', constant: 'DELETE', value: 'docrepo-delete' },
        { name: 'ADD_DOCUMENT', constant: 'ADD_DOCUMENT', value: 'docrepo-add-document' },
        { name: 'CANCEL_TASK', constant: 'CANCEL_TASK', value: 'docrepo-cancel-task' },
        { name: 'REMOVE_DOCUMENT', constant: 'REMOVE_DOCUMENT', value: 'docrepo-remove-document' },
        { name: 'QUERY', constant: 'QUERY', value: 'docrepo-query' },
        { name: 'IS_EMBEDDING_AVAILABLE', constant: 'IS_EMBEDDING_AVAILABLE', value: 'docrepo-is-embedding-available' },
        { name: 'GET_CURRENT_QUEUE_ITEM', constant: 'GET_CURRENT_QUEUE_ITEM', value: 'docrepo-get-current-queue-item' },
        { name: 'IS_SOURCE_SUPPORTED', constant: 'IS_SOURCE_SUPPORTED', value: 'docrepo-is-source-supported' },
        { name: 'SCAN_FOR_UPDATES', constant: 'SCAN_FOR_UPDATES', value: 'docrepo-scan-for-updates' },
      ]
    },
    {
      namespace: 'AUTOMATION',
      description: 'System automation methods',
      methods: [
        { name: 'GET_TEXT', constant: 'GET_TEXT', value: 'automation-get-text' },
        { name: 'INSERT', constant: 'INSERT', value: 'automation-insert' },
        { name: 'REPLACE', constant: 'REPLACE', value: 'automation-replace' },
      ]
    },
    {
      namespace: 'PERMISSIONS',
      description: 'System permissions checking',
      methods: [
        { name: 'CHECK_ACCESSIBILITY', constant: 'CHECK_ACCESSIBILITY', value: 'permissions-check-accessibility' },
        { name: 'CHECK_AUTOMATION', constant: 'CHECK_AUTOMATION', value: 'permissions-check-automation' },
        { name: 'OPEN_ACCESSIBILITY_SETTINGS', constant: 'OPEN_ACCESSIBILITY_SETTINGS', value: 'permissions-open-accessibility-settings' },
        { name: 'OPEN_AUTOMATION_SETTINGS', constant: 'OPEN_AUTOMATION_SETTINGS', value: 'permissions-open-automation-settings' },
      ]
    },
    {
      namespace: 'CLIPBOARD',
      description: 'Clipboard operations',
      methods: [
        { name: 'READ_TEXT', constant: 'READ_TEXT', value: 'clipboard-read-text' },
        { name: 'WRITE_TEXT', constant: 'WRITE_TEXT', value: 'clipboard-write-text' },
        { name: 'WRITE_IMAGE', constant: 'WRITE_IMAGE', value: 'clipboard-write-image' },
      ]
    },
    {
      namespace: 'SHORTCUTS',
      description: 'Global shortcut management',
      methods: [
        { name: 'REGISTER', constant: 'REGISTER', value: 'shortcuts-register' },
        { name: 'UNREGISTER', constant: 'UNREGISTER', value: 'shortcuts-unregister' },
        { name: 'IS_NATIVE_SUPPORTED', constant: 'IS_NATIVE_SUPPORTED', value: 'shortcuts-is-native-supported' },
        { name: 'IS_VALID_NATIVE', constant: 'IS_VALID_NATIVE', value: 'shortcuts-is-valid-native' },
      ]
    },
    {
      namespace: 'CHAT',
      description: 'Chat window operations',
      methods: [
        { name: 'OPEN', constant: 'OPEN', value: 'chat-open' },
      ]
    },
    {
      namespace: 'ANYWHERE',
      description: 'Prompt Anywhere feature',
      methods: [
        { name: 'PROMPT', constant: 'PROMPT', value: 'anywhere-prompt' },
        { name: 'CLOSE', constant: 'CLOSE', value: 'anywhere-close' },
        { name: 'RESIZE', constant: 'RESIZE', value: 'anywhere-resize' },
      ]
    },
    {
      namespace: 'READALOUD',
      description: 'Read Aloud feature',
      methods: [
        { name: 'CLOSE_PALETTE', constant: 'CLOSE_PALETTE', value: 'readaloud-close-palette' },
      ]
    },
    {
      namespace: 'DICTATION',
      description: 'Dictation feature',
      methods: [
        { name: 'CLOSE', constant: 'CLOSE', value: 'dictation-close' },
      ]
    },
    {
      namespace: 'TRANSCRIBE',
      description: 'Transcription methods',
      methods: [
        { name: 'INSERT', constant: 'INSERT', value: 'transcribe-insert' },
        { name: 'APPLE_CLI', constant: 'APPLE_CLI', value: 'transcribe-apple-cli' },
      ]
    },
    {
      namespace: 'MARKDOWN',
      description: 'Markdown rendering',
      methods: [
        { name: 'RENDER', constant: 'RENDER', value: 'markdown-render' },
      ]
    },
    {
      namespace: 'INTERPRETER',
      description: 'Code interpreter',
      methods: [
        { name: 'PYTHON_RUN', constant: 'PYTHON_RUN', value: 'code-python-run' },
        { name: 'PYODIDE_RUN', constant: 'PYODIDE_RUN', value: 'code-pyodide-run' },
        { name: 'PYODIDE_DOWNLOAD', constant: 'PYODIDE_DOWNLOAD', value: 'code-pyodide-download' },
        { name: 'PYODIDE_IS_CACHED', constant: 'PYODIDE_IS_CACHED', value: 'code-pyodide-is-cached' },
        { name: 'PYODIDE_CLEAR_CACHE', constant: 'PYODIDE_CLEAR_CACHE', value: 'code-pyodide-clear-cache' },
      ]
    },
    {
      namespace: 'MCP',
      description: 'Model Context Protocol',
      methods: [
        { name: 'IS_AVAILABLE', constant: 'IS_AVAILABLE', value: 'mcp-is-available' },
        { name: 'GET_SERVERS', constant: 'GET_SERVERS', value: 'mcp-get-servers' },
        { name: 'EDIT_SERVER', constant: 'EDIT_SERVER', value: 'mcp-edit-server' },
        { name: 'DELETE_SERVER', constant: 'DELETE_SERVER', value: 'mcp-delete-server' },
        { name: 'GET_INSTALL_COMMAND', constant: 'GET_INSTALL_COMMAND', value: 'mcp-get-install-command' },
        { name: 'INSTALL_SERVER', constant: 'INSTALL_SERVER', value: 'mcp-install-server' },
        { name: 'RELOAD', constant: 'RELOAD', value: 'mcp-reload' },
        { name: 'RESTART_SERVER', constant: 'RESTART_SERVER', value: 'mcp-restart-server' },
        { name: 'GET_STATUS', constant: 'GET_STATUS', value: 'mcp-get-status' },
        { name: 'GET_ALL_SERVERS_WITH_TOOLS', constant: 'GET_ALL_SERVERS_WITH_TOOLS', value: 'mcp-get-all-servers-with-tools' },
        { name: 'GET_SERVER_TOOLS', constant: 'GET_SERVER_TOOLS', value: 'mcp-get-server-tools' },
        { name: 'GET_LLM_TOOLS', constant: 'GET_LLM_TOOLS', value: 'mcp-get-tools' },
        { name: 'CALL_TOOL', constant: 'CALL_TOOL', value: 'mcp-call-tool' },
        { name: 'CANCEL_TOOL', constant: 'CANCEL_TOOL', value: 'mcp-cancel-tool' },
        { name: 'ORIGINAL_TOOL_NAME', constant: 'ORIGINAL_TOOL_NAME', value: 'mcp-original-tool-name' },
        { name: 'DETECT_OAUTH', constant: 'DETECT_OAUTH', value: 'mcp-detect-oauth' },
        { name: 'START_OAUTH_FLOW', constant: 'START_OAUTH_FLOW', value: 'mcp-start-oauth-flow' },
        { name: 'COMPLETE_OAUTH_FLOW', constant: 'COMPLETE_OAUTH_FLOW', value: 'mcp-complete-oauth-flow' },
      ]
    },
    {
      namespace: 'SCRATCHPAD',
      description: 'Scratchpad feature',
      methods: [
        { name: 'OPEN', constant: 'OPEN', value: 'scratchpad-open' },
        { name: 'CREATE', constant: 'CREATE', value: 'scratchpad-create' },
        { name: 'LIST', constant: 'LIST', value: 'scratchpad-list' },
        { name: 'LOAD', constant: 'LOAD', value: 'scratchpad-load' },
        { name: 'SAVE', constant: 'SAVE', value: 'scratchpad-save' },
        { name: 'RENAME', constant: 'RENAME', value: 'scratchpad-rename' },
        { name: 'DELETE', constant: 'DELETE', value: 'scratchpad-delete' },
        { name: 'IMPORT', constant: 'IMPORT', value: 'scratchpad-import' },
      ]
    },
    {
      namespace: 'COMPUTER',
      description: 'Computer use feature',
      methods: [
        { name: 'IS_AVAILABLE', constant: 'IS_AVAILABLE', value: 'computer-is-available' },
        { name: 'GET_SCALED_SCREEN_SIZE', constant: 'GET_SCALED_SCREEN_SIZE', value: 'computer-get-scaled-screen-size' },
        { name: 'GET_SCREEN_NUMBER', constant: 'GET_SCREEN_NUMBER', value: 'computer-get-screen-number' },
        { name: 'GET_SCREENSHOT', constant: 'GET_SCREENSHOT', value: 'computer-get-screenshot' },
        { name: 'EXECUTE_ACTION', constant: 'EXECUTE_ACTION', value: 'computer-execute-action' },
        { name: 'START', constant: 'START', value: 'computer-start' },
        { name: 'CLOSE', constant: 'CLOSE', value: 'computer-close' },
        { name: 'STOP', constant: 'STOP', value: 'computer-stop' },
        { name: 'STATUS', constant: 'STATUS', value: 'computer-status' },
      ]
    },
    {
      namespace: 'MEMORY',
      description: 'Memory system',
      methods: [
        { name: 'RESET', constant: 'RESET', value: 'memory-reset' },
        { name: 'HAS_FACTS', constant: 'HAS_FACTS', value: 'memory-has-facts' },
        { name: 'FACTS', constant: 'FACTS', value: 'memory-facts' },
        { name: 'STORE', constant: 'STORE', value: 'memory-store' },
        { name: 'RETRIEVE', constant: 'RETRIEVE', value: 'memory-retrieve' },
        { name: 'DELETE', constant: 'DELETE', value: 'memory-delete' },
      ]
    },
    {
      namespace: 'SEARCH',
      description: 'Web search',
      methods: [
        { name: 'QUERY', constant: 'QUERY', value: 'search-query' },
        { name: 'TEST', constant: 'TEST', value: 'search-test' },
        { name: 'CANCEL', constant: 'CANCEL', value: 'search-cancel' },
      ]
    },
    {
      namespace: 'SKILLS',
      description: 'Skills management',
      methods: [
        { name: 'DEFAULT_LOCATIONS', constant: 'DEFAULT_LOCATIONS', value: 'skills-default-locations' },
        { name: 'LIST', constant: 'LIST', value: 'skills-list' },
        { name: 'LOAD', constant: 'LOAD', value: 'skills-load' },
        { name: 'GET_FILE', constant: 'GET_FILE', value: 'skills-get-file' },
        { name: 'INSTALL_FROM_URL', constant: 'INSTALL_FROM_URL', value: 'skills-install-from-url' },
        { name: 'UNINSTALL', constant: 'UNINSTALL', value: 'skills-uninstall' },
        { name: 'CREATE', constant: 'CREATE', value: 'skills-create' },
        { name: 'UPDATE', constant: 'UPDATE', value: 'skills-update' },
      ]
    },
    {
      namespace: 'STUDIO',
      description: 'Design Studio',
      methods: [
        { name: 'START', constant: 'START', value: 'studio-start' },
      ]
    },
    {
      namespace: 'VOICE_MODE',
      description: 'Voice Mode',
      methods: [
        { name: 'START', constant: 'START', value: 'voice-mode-start' },
      ]
    },
    {
      namespace: 'SETTINGS',
      description: 'Settings window',
      methods: [
        { name: 'OPEN', constant: 'OPEN', value: 'settings-open' },
      ]
    },
    {
      namespace: 'BACKUP',
      description: 'Backup and restore',
      methods: [
        { name: 'EXPORT', constant: 'EXPORT', value: 'backup-export' },
        { name: 'IMPORT', constant: 'IMPORT', value: 'backup-import' },
      ]
    },
    {
      namespace: 'IMPORT',
      description: 'Data import',
      methods: [
        { name: 'MARKDOWN', constant: 'MARKDOWN', value: 'import-markdown' },
        { name: 'OPENAI', constant: 'OPENAI', value: 'import-openai' },
      ]
    },
    {
      namespace: 'OLLAMA',
      description: 'Ollama integration',
      methods: [
        { name: 'DOWNLOAD_START', constant: 'DOWNLOAD_START', value: 'ollama-download-start' },
        { name: 'DOWNLOAD_PROGRESS', constant: 'DOWNLOAD_PROGRESS', value: 'ollama-download-progress' },
        { name: 'DOWNLOAD_COMPLETE', constant: 'DOWNLOAD_COMPLETE', value: 'ollama-download-complete' },
        { name: 'DOWNLOAD_ERROR', constant: 'DOWNLOAD_ERROR', value: 'ollama-download-error' },
        { name: 'DOWNLOAD_CANCEL', constant: 'DOWNLOAD_CANCEL', value: 'ollama-download-cancel' },
      ]
    },
    {
      namespace: 'GOOGLE',
      description: 'Google integration',
      methods: [
        { name: 'DOWNLOAD_MEDIA', constant: 'DOWNLOAD_MEDIA', value: 'google-download-media' },
      ]
    },
    {
      namespace: 'YOUTUBE',
      description: 'YouTube integration',
      methods: [
        { name: 'GET_TRANSCRIPT', constant: 'GET_TRANSCRIPT', value: 'youtube-get-transcript' },
      ]
    },
    {
      namespace: 'WORKSPACE',
      description: 'Workspace management',
      methods: [
        { name: 'LIST', constant: 'LIST', value: 'workspace-list' },
        { name: 'LOAD', constant: 'LOAD', value: 'workspace-load' },
        { name: 'SAVE', constant: 'SAVE', value: 'workspace-save' },
        { name: 'DELETE', constant: 'DELETE', value: 'workspace-delete' },
      ]
    },
    {
      namespace: 'CLI',
      description: 'CLI tools',
      methods: [
        { name: 'INSTALL', constant: 'INSTALL', value: 'cli-install' },
      ]
    },
    {
      namespace: 'WEBVIEW',
      description: 'WebView control',
      methods: [
        { name: 'SET_LINK_BEHAVIOR', constant: 'SET_LINK_BEHAVIOR', value: 'webview-set-link-behavior' },
        { name: 'SET_SPELL_CHECK', constant: 'SET_SPELL_CHECK', value: 'webview-set-spell-check' },
      ]
    },
    {
      namespace: 'CODE_EXECUTION',
      description: 'Code execution settings',
      methods: [
        { name: 'LOAD', constant: 'LOAD', value: 'code-execution-load' },
        { name: 'SAVE', constant: 'SAVE', value: 'code-execution-save' },
      ]
    },
  ],

  ipcSignals: [
    { name: 'show', description: 'Window shown with params (Anywhere, Commands, Dictation)' },
    { name: 'window-opened', description: 'Main window opened' },
    { name: 'window-closed', description: 'Main window closed' },
    { name: 'query-params', description: 'Query params passed to window' },
    { name: 'new-chat', description: 'Create new chat (menu)' },
    { name: 'delete-chat', description: 'Delete current chat (menu)' },
    { name: 'search-chat', description: 'Toggle chat search (menu)' },
    { name: 'search-chats', description: 'Search chats (menu)' },
    { name: 'delete-media', description: 'Delete selected media (menu)' },
    { name: 'select-all-media', description: 'Select all media (menu)' },
    { name: 'start-dictation', description: 'Start dictation mode' },
    { name: 'stop-and-transcribe', description: 'Stop recording and transcribe' },
    { name: 'read-aloud-selection', description: 'Read selected text aloud (context menu)' },
    { name: 'update-available', description: 'App update available' },
    { name: 'run-onboarding', description: 'Run onboarding flow' },
    { name: 'file-modified', description: 'Config/data file modified (settings, history, experts, commands)' },
    { name: 'computer-stop', description: 'Stop computer use session' },
    { name: 'computer-status', description: 'Computer use status update' },
    { name: 'docrepo-modified', description: 'Doc repo list modified' },
    { name: 'docrepo-model-downloaded', description: 'Embedding model downloaded' },
    { name: 'docrepo-process-item-start', description: 'Doc processing started' },
    { name: 'docrepo-process-item-done', description: 'Doc processing completed' },
    { name: 'docrepo-add-document-done', description: 'Document added successfully' },
    { name: 'docrepo-add-document-error', description: 'Document add failed' },
    { name: 'docrepo-del-document-done', description: 'Document deleted' },
    { name: 'docrepo-del-document-error', description: 'Document delete failed' },
    { name: 'workspaces-updated', description: 'Workspaces list changed' },
    { name: 'agents-updated', description: 'Agents list changed' },
    { name: 'agent-run-update', description: 'Agent run status update' },
    { name: 'mcp-servers-updated', description: 'MCP servers list changed' },
    { name: 'ollama-download-progress', description: 'Ollama model download progress' },
    { name: 'ollama-download-complete', description: 'Ollama model download complete' },
    { name: 'ollama-download-error', description: 'Ollama model download error' },
    { name: 'network', description: 'Network request logged (debug)' },
  ],
}

export default entrypoints
