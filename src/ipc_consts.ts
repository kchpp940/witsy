// IPC Constants organized into logical namespaces for better organization and maintainability

import type { LlmChunk, PluginTool } from 'multi-llm-ts'
import type { Agent, AgentRun, RunningAgentRuns } from './types/agents'
import type { Application, RunCommandParams } from './types/automation'
import type { Configuration } from './types/config'
import type { FileContents, FileDownloadParams, FilePickParams, FileSaveParams, FileStats } from './types/file'
import type { ListDirectoryResponse } from './types/filesystem'
import type { Command, ComputerAction, Expert, ExpertCategory, ExternalApp, History, MainWindowMode, NativeShortcut, NetworkRequest, OpenSettingsPayload, anyDict, strDict, LocalSearchResponse, ScratchpadData, ScratchpadHeader } from './types/index'
import type { McpInstallStatus, McpServer, McpServerWithTools, McpStatus, McpTool } from './types/mcp'
import type { AddDocumentOptions, DocRepoQueryResponseItem, DocumentBase, DocumentQueueItem, SourceType } from './types/rag'
import type { Skill, SkillFileReadResult, SkillHeader, SkillInstallResult, SkillSaveResult, SkillUninstallResult } from './types/skills'
import type { Workspace, WorkspaceHeader } from './types/workspace'
import type { Size } from './main/computer'
import type { YoutubeVideoInfo } from './main/youtube'

// ============================================================================
// Unified IPC Contract Type System (Single Source of Truth)
// ============================================================================

export type IpcMethodType = 'invoke' | 'sendSync' | 'send'

export interface IpcMethodContract {
  readonly channel: string
  readonly method: IpcMethodType
  readonly apiArgs: readonly unknown[]
  readonly wireArgs: readonly unknown[]
  readonly return: unknown
}

export interface IpcNamespaceContract {
  readonly [methodName: string]: IpcMethodContract
}

type ExtractApiArgs<T> = T extends { readonly apiArgs: infer A } ? A : never
type ExtractWireArgs<T> = T extends { readonly wireArgs: infer A } ? A : never
type ExtractMethod<T> = T extends { readonly method: infer M } ? M : never
type ExtractReturn<T> = T extends { readonly return: infer R } ? R : never
type ExtractChannel<T> = T extends { readonly channel: infer C } ? C : never

export type PreloadApiFromContract<T extends IpcNamespaceContract> = {
  [K in keyof T]: (...args: ExtractApiArgs<T[K]>) =>
    ExtractMethod<T[K]> extends 'invoke'
      ? Promise<ExtractReturn<T[K]>>
      : ExtractReturn<T[K]>
}

export type MainHandlerFromContract<T extends IpcNamespaceContract> = {
  [K in keyof T]:
    ExtractMethod<T[K]> extends 'invoke'
      ? (event: Electron.IpcMainInvokeEvent, ...args: ExtractWireArgs<T[K]>) => Promise<ExtractReturn<T[K]>> | ExtractReturn<T[K]>
      : (event: Electron.IpcMainEvent, ...args: ExtractWireArgs<T[K]>) => void
}

type FlattenToChannels<T extends IpcNamespaceContract> = {
  [K in keyof T as ExtractChannel<T[K]>]:
    ExtractMethod<T[K]> extends 'invoke'
      ? (event: Electron.IpcMainInvokeEvent, ...args: ExtractWireArgs<T[K]>) => Promise<ExtractReturn<T[K]>> | ExtractReturn<T[K]>
      : (event: Electron.IpcMainEvent, ...args: ExtractWireArgs<T[K]>) => void
}

type KeysMissingFrom<A, B> = Exclude<keyof A, keyof B>
type KeysExtraIn<A, B> = Exclude<keyof B, keyof A>

export type ValidatePreloadMatchesContract<
  TContract extends IpcNamespaceContract,
  TPreload extends object
> = KeysMissingFrom<PreloadApiFromContract<TContract>, TPreload> extends never
  ? KeysExtraIn<PreloadApiFromContract<TContract>, TPreload> extends never
    ? true
    : { __error: 'Extra keys in preload'; __extra: KeysExtraIn<PreloadApiFromContract<TContract>, TPreload> }
  : { __error: 'Missing keys in preload'; __missing: KeysMissingFrom<PreloadApiFromContract<TContract>, TPreload> }

// ============================================================================
// Namespace Contracts - SINGLE SOURCE OF TRUTH
// ============================================================================

export const APP = {
  GET_ASSET_PATH: 'get-asset-path',
  GET_VERSION: 'get-version',
  GET_HTTP_PORT: 'app-get-http-port',
  PRINT_TO_PDF: 'app-print-to-pdf',
  SET_APPEARANCE_THEME: 'set-appearance-theme',
  SHOW_ABOUT: 'show-about',
  FONTS_LIST: 'fonts-list',
  FULLSCREEN: 'fullscreen',
} as const

export const AppContract = {
  getVersion: {
    channel: APP.GET_VERSION,
    method: 'sendSync' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: '' as string,
  },
  setAppearanceTheme: {
    channel: APP.SET_APPEARANCE_THEME,
    method: 'sendSync' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: undefined as void,
  },
  printToPdf: {
    channel: APP.PRINT_TO_PDF,
    method: 'invoke' as const,
    apiArgs: [{} as string, {} as boolean | undefined],
    wireArgs: [{} as { html: string; landscape?: boolean }],
    return: '' as string,
  },
  showAbout: {
    channel: APP.SHOW_ABOUT,
    method: 'send' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: undefined as void,
  },
  getAssetPath: {
    channel: APP.GET_ASSET_PATH,
    method: 'sendSync' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: '' as string,
  },
  listFonts: {
    channel: APP.FONTS_LIST,
    method: 'sendSync' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: [] as string[],
  },
  fullscreen: {
    channel: APP.FULLSCREEN,
    method: 'send' as const,
    apiArgs: [{} as string, {} as boolean],
    wireArgs: [{} as { window: string; state: boolean }],
    return: undefined as void,
  },
  getHttpPort: {
    channel: APP.GET_HTTP_PORT,
    method: 'sendSync' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: 0 as number,
  },
} as const

export type AppContractType = typeof AppContract
export type PreloadAppApi = PreloadApiFromContract<AppContractType>

export const APP_ROOT = {
  GET_USER_DATA_PATH: 'get-user-data-path',
} as const

export const AppRootContract = {
  getUserDataPath: {
    channel: APP_ROOT.GET_USER_DATA_PATH,
    method: 'sendSync' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: '' as string,
  },
} as const

export type AppRootContractType = typeof AppRootContract

export const RUN_AT_LOGIN = {
  GET: 'run-at-login-get',
  SET: 'run-at-login-set',
} as const

export const RunAtLoginContract = {
  get: {
    channel: RUN_AT_LOGIN.GET,
    method: 'sendSync' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: {} as { openAtLogin: boolean },
  },
  set: {
    channel: RUN_AT_LOGIN.SET,
    method: 'send' as const,
    apiArgs: [{} as boolean],
    wireArgs: [{} as boolean],
    return: undefined as void,
  },
} as const

export type RunAtLoginContractType = typeof RunAtLoginContract
export type PreloadRunAtLoginApi = PreloadApiFromContract<RunAtLoginContractType>

export const MAIN_WINDOW = {
  UPDATE_MODE: 'main-window-update-mode',
  SET_CONTEXT_MENU_CONTEXT: 'main-window-set-menu-context',
  CLOSE: 'main-window-close',
  HIDE_WINDOW_BUTTONS: 'main-window-hide-buttons',
  SHOW_WINDOW_BUTTONS: 'main-window-show-buttons',
  MOVE_WINDOW: 'main-window-move',
} as const

export const MainWindowContract = {
  updateMode: {
    channel: MAIN_WINDOW.UPDATE_MODE,
    method: 'send' as const,
    apiArgs: [{} as MainWindowMode],
    wireArgs: [{} as MainWindowMode],
    return: undefined as void,
  },
  setContextMenuContext: {
    channel: MAIN_WINDOW.SET_CONTEXT_MENU_CONTEXT,
    method: 'send' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: undefined as void,
  },
  close: {
    channel: MAIN_WINDOW.CLOSE,
    method: 'send' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: undefined as void,
  },
  hideWindowButtons: {
    channel: MAIN_WINDOW.HIDE_WINDOW_BUTTONS,
    method: 'send' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: undefined as void,
  },
  showWindowButtons: {
    channel: MAIN_WINDOW.SHOW_WINDOW_BUTTONS,
    method: 'send' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: undefined as void,
  },
  moveWindow: {
    channel: MAIN_WINDOW.MOVE_WINDOW,
    method: 'send' as const,
    apiArgs: [{} as number, {} as number],
    wireArgs: [{} as { deltaX: number; deltaY: number }],
    return: undefined as void,
  },
} as const

export type MainWindowContractType = typeof MainWindowContract
export type PreloadMainApi = PreloadApiFromContract<MainWindowContractType>

export const DEBUG = {
  SHOW_CONSOLE: 'show-debug-console',
  GET_NETWORK_HISTORY: 'get-network-history',
  CLEAR_NETWORK_HISTORY: 'clear-network-history',
  OPEN_APP_FOLDER: 'open-app-folder',
} as const

export const DebugContract = {
  showConsole: {
    channel: DEBUG.SHOW_CONSOLE,
    method: 'send' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: undefined as void,
  },
  getNetworkHistory: {
    channel: DEBUG.GET_NETWORK_HISTORY,
    method: 'sendSync' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: [] as NetworkRequest[],
  },
  clearNetworkHistory: {
    channel: DEBUG.CLEAR_NETWORK_HISTORY,
    method: 'send' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: undefined as void,
  },
  openFolder: {
    channel: DEBUG.OPEN_APP_FOLDER,
    method: 'send' as const,
    apiArgs: [{} as 'userData' | 'downloads' | 'home' | 'appData' | 'sessionData' | 'temp' | 'documents' | 'assets' | 'exe' | 'module' | 'desktop' | 'music' | 'pictures' | 'videos' | 'recent' | 'logs' | 'crashDumps'],
    wireArgs: [{} as 'userData' | 'downloads' | 'home' | 'appData' | 'sessionData' | 'temp' | 'documents' | 'assets' | 'exe' | 'module' | 'desktop' | 'music' | 'pictures' | 'videos' | 'recent' | 'logs' | 'crashDumps'],
    return: undefined as void,
  },
} as const

export type DebugContractType = typeof DebugContract
export type PreloadDebugApi = PreloadApiFromContract<DebugContractType>

export const UPDATE = {
  CHECK: 'update-check',
  IS_AVAILABLE: 'update-is-available',
  APPLY: 'update-apply',
} as const

export const UpdateContract = {
  check: {
    channel: UPDATE.CHECK,
    method: 'send' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: undefined as void,
  },
  isAvailable: {
    channel: UPDATE.IS_AVAILABLE,
    method: 'sendSync' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: false as boolean,
  },
  apply: {
    channel: UPDATE.APPLY,
    method: 'send' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: undefined as void,
  },
} as const

export type UpdateContractType = typeof UpdateContract
export type PreloadUpdateApi = PreloadApiFromContract<UpdateContractType>

export const STORE = {
  GET_VALUE: 'store-get-value',
  SET_VALUE: 'store-set-value',
} as const

export const StoreContract = {
  get: {
    channel: STORE.GET_VALUE,
    method: 'sendSync' as const,
    apiArgs: [{} as string, {} as any],
    wireArgs: [{} as { key: string; fallback: any }],
    return: null as any,
  },
  set: {
    channel: STORE.SET_VALUE,
    method: 'send' as const,
    apiArgs: [{} as string, {} as any],
    wireArgs: [{} as { key: string; value: any }],
    return: undefined as void,
  },
} as const

export type StoreContractType = typeof StoreContract
export type PreloadStoreApi = PreloadApiFromContract<StoreContractType>

export const FILE = {
  READ_FILE: 'read-file',
  READ_ICON: 'read-icon',
  SAVE_FILE: 'save-file',
  PICK_FILE: 'pick-file',
  PICK_DIRECTORY: 'pick-directory',
  DOWNLOAD: 'download',
  DELETE_FILE: 'delete-file',
  FIND_PROGRAM: 'find-program',
  FIND_FILES: 'find-files',
  GET_TEXT_CONTENT: 'get-text-content',
  GET_APP_INFO: 'get-app-info',
  LIST_DIRECTORY: 'list-directory',
  FILE_EXISTS: 'file-exists',
  FILE_STATS: 'file-stats',
  WRITE_FILE: 'write-file',
  NORMALIZE_PATH: 'normalize-path',
  OPEN_IN_EXPLORER: 'open-in-explorer',
} as const

export const FileContract = {
  normalize: {
    channel: FILE.NORMALIZE_PATH,
    method: 'sendSync' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: '' as string,
  },
  exists: {
    channel: FILE.FILE_EXISTS,
    method: 'sendSync' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: false as boolean,
  },
  stats: {
    channel: FILE.FILE_STATS,
    method: 'sendSync' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: null as FileStats | null,
  },
  read: {
    channel: FILE.READ_FILE,
    method: 'sendSync' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: {} as FileContents,
  },
  readIcon: {
    channel: FILE.READ_ICON,
    method: 'sendSync' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: {} as FileContents,
  },
  extractText: {
    channel: FILE.GET_TEXT_CONTENT,
    method: 'invoke' as const,
    apiArgs: [{} as string, {} as string],
    wireArgs: [{} as string, {} as string],
    return: '' as string,
  },
  getAppInfo: {
    channel: FILE.GET_APP_INFO,
    method: 'sendSync' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: {} as ExternalApp,
  },
  save: {
    channel: FILE.SAVE_FILE,
    method: 'sendSync' as const,
    apiArgs: [{} as FileSaveParams],
    wireArgs: [{} as string],
    return: '' as string,
  },
  download: {
    channel: FILE.DOWNLOAD,
    method: 'sendSync' as const,
    apiArgs: [{} as FileDownloadParams],
    wireArgs: [{} as string],
    return: '' as string,
  },
  write: {
    channel: FILE.WRITE_FILE,
    method: 'sendSync' as const,
    apiArgs: [{} as string, {} as string],
    wireArgs: [{} as string, {} as string],
    return: null as any,
  },
  delete: {
    channel: FILE.DELETE_FILE,
    method: 'sendSync' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: false as boolean,
  },
  find: {
    channel: FILE.FIND_PROGRAM,
    method: 'sendSync' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: '' as string,
  },
  findFiles: {
    channel: FILE.FIND_FILES,
    method: 'invoke' as const,
    apiArgs: [{} as string, {} as string, {} as number | undefined],
    wireArgs: [{} as string, {} as string, {} as number | undefined],
    return: [] as string[],
  },
  listDirectory: {
    channel: FILE.LIST_DIRECTORY,
    method: 'sendSync' as const,
    apiArgs: [{} as string, {} as boolean | undefined],
    wireArgs: [{} as string, {} as boolean | undefined],
    return: {} as ListDirectoryResponse,
  },
  pickFile: {
    channel: FILE.PICK_FILE,
    method: 'sendSync' as const,
    apiArgs: [{} as FilePickParams],
    wireArgs: [{} as string],
    return: '' as string | strDict | string[],
  },
  pickDirectory: {
    channel: FILE.PICK_DIRECTORY,
    method: 'sendSync' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: '' as string,
  },
  openInExplorer: {
    channel: FILE.OPEN_IN_EXPLORER,
    method: 'sendSync' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: {} as { success: boolean; error?: string },
  },
} as const

export type FileContractType = typeof FileContract
export type PreloadFileApi = PreloadApiFromContract<FileContractType>

export const SETTINGS = {
  OPEN: 'settings-open',
} as const

export const SettingsContract = {
  open: {
    channel: SETTINGS.OPEN,
    method: 'send' as const,
    apiArgs: [{} as OpenSettingsPayload | undefined],
    wireArgs: [{} as OpenSettingsPayload | undefined],
    return: undefined as void,
  },
} as const

export type SettingsContractType = typeof SettingsContract
export type PreloadSettingsApi = PreloadApiFromContract<SettingsContractType>

export const CLIPBOARD = {
  READ_TEXT: 'clipboard-read-text',
  WRITE_TEXT: 'clipboard-write-text',
  WRITE_IMAGE: 'clipboard-write-image',
} as const

export const ClipboardContract = {
  readText: {
    channel: CLIPBOARD.READ_TEXT,
    method: 'sendSync' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: '' as string,
  },
  writeText: {
    channel: CLIPBOARD.WRITE_TEXT,
    method: 'sendSync' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: false as boolean,
  },
  writeImage: {
    channel: CLIPBOARD.WRITE_IMAGE,
    method: 'sendSync' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: false as boolean,
  },
} as const

export type ClipboardContractType = typeof ClipboardContract
export type PreloadClipboardApi = PreloadApiFromContract<ClipboardContractType>

export const SHORTCUTS = {
  REGISTER: 'shortcuts-register',
  UNREGISTER: 'shortcuts-unregister',
  IS_NATIVE_SUPPORTED: 'shortcuts-is-native-supported',
  IS_VALID_NATIVE: 'shortcuts-is-valid-native',
} as const

export const ShortcutsContract = {
  areNativeShortcutsSupported: {
    channel: SHORTCUTS.IS_NATIVE_SUPPORTED,
    method: 'sendSync' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: false as boolean,
  },
  isValidNativeShortcut: {
    channel: SHORTCUTS.IS_VALID_NATIVE,
    method: 'sendSync' as const,
    apiArgs: [{} as NativeShortcut],
    wireArgs: [{} as NativeShortcut],
    return: false as boolean,
  },
  register: {
    channel: SHORTCUTS.REGISTER,
    method: 'send' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: undefined as void,
  },
  unregister: {
    channel: SHORTCUTS.UNREGISTER,
    method: 'send' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: undefined as void,
  },
} as const

export type ShortcutsContractType = typeof ShortcutsContract
export type PreloadShortcutsApi = PreloadApiFromContract<ShortcutsContractType>

export const CONFIG = {
  GET_LOCALE_UI: 'config-get-locale-ui',
  GET_LOCALE_LLM: 'config-get-locale-llm',
  GET_I18N_MESSAGES: 'config-get-i18n-messages',
  LOAD: 'config-load',
  SAVE: 'config-save',
} as const

export const ConfigContract = {
  localeUI: {
    channel: CONFIG.GET_LOCALE_UI,
    method: 'sendSync' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: '' as string,
  },
  localeLLM: {
    channel: CONFIG.GET_LOCALE_LLM,
    method: 'sendSync' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: '' as string,
  },
  getI18nMessages: {
    channel: CONFIG.GET_I18N_MESSAGES,
    method: 'sendSync' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: {} as anyDict,
  },
  load: {
    channel: CONFIG.LOAD,
    method: 'sendSync' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: {} as Configuration,
  },
  save: {
    channel: CONFIG.SAVE,
    method: 'send' as const,
    apiArgs: [{} as Configuration],
    wireArgs: [{} as string],
    return: undefined as void,
  },
} as const

export type ConfigContractType = typeof ConfigContract
export type PreloadConfigApi = PreloadApiFromContract<ConfigContractType>

export const HISTORY = {
  LOAD: 'history-load',
  SAVE: 'history-save',
} as const

export const HistoryContract = {
  load: {
    channel: HISTORY.LOAD,
    method: 'sendSync' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: {} as History,
  },
  save: {
    channel: HISTORY.SAVE,
    method: 'send' as const,
    apiArgs: [{} as string, {} as History],
    wireArgs: [{} as string],
    return: undefined as void,
  },
} as const

export type HistoryContractType = typeof HistoryContract
export type PreloadHistoryApi = PreloadApiFromContract<HistoryContractType>

export const AUTOMATION = {
  GET_TEXT: 'automation-get-text',
  INSERT: 'automation-insert',
  REPLACE: 'automation-replace',
} as const

export const AutomationContract = {
  getText: {
    channel: AUTOMATION.GET_TEXT,
    method: 'sendSync' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: '' as string,
  },
  insert: {
    channel: AUTOMATION.INSERT,
    method: 'sendSync' as const,
    apiArgs: [{} as string, {} as Application],
    wireArgs: [{} as { text: string; sourceApp: Application }],
    return: false as boolean,
  },
  replace: {
    channel: AUTOMATION.REPLACE,
    method: 'sendSync' as const,
    apiArgs: [{} as string, {} as Application],
    wireArgs: [{} as { text: string; sourceApp: Application }],
    return: false as boolean,
  },
} as const

export type AutomationContractType = typeof AutomationContract
export type PreloadAutomationApi = PreloadApiFromContract<AutomationContractType>

export const PERMISSIONS = {
  CHECK_ACCESSIBILITY: 'permissions-check-accessibility',
  CHECK_AUTOMATION: 'permissions-check-automation',
  OPEN_ACCESSIBILITY_SETTINGS: 'permissions-open-accessibility-settings',
  OPEN_AUTOMATION_SETTINGS: 'permissions-open-automation-settings',
} as const

export const PermissionsContract = {
  checkAccessibility: {
    channel: PERMISSIONS.CHECK_ACCESSIBILITY,
    method: 'invoke' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: false as boolean,
  },
  checkAutomation: {
    channel: PERMISSIONS.CHECK_AUTOMATION,
    method: 'invoke' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: false as boolean,
  },
  openAccessibilitySettings: {
    channel: PERMISSIONS.OPEN_ACCESSIBILITY_SETTINGS,
    method: 'invoke' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: undefined as void,
  },
  openAutomationSettings: {
    channel: PERMISSIONS.OPEN_AUTOMATION_SETTINGS,
    method: 'invoke' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: undefined as void,
  },
} as const

export type PermissionsContractType = typeof PermissionsContract
export type PreloadPermissionsApi = PreloadApiFromContract<PermissionsContractType>

export const CHAT = {
  OPEN: 'chat-open',
} as const

export const ChatContract = {
  open: {
    channel: CHAT.OPEN,
    method: 'send' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: undefined as void,
  },
} as const

export type ChatContractType = typeof ChatContract
export type PreloadChatApi = PreloadApiFromContract<ChatContractType>

export const COMMANDS = {
  LOAD: 'commands-load',
  SAVE: 'commands-save',
  EXPORT: 'commands-export',
  IMPORT: 'commands-import',
  ASK_ME_ANYTHING_ID: 'commands-ask-me-anything-id',
  IS_PROMPT_EDITABLE: 'commands-is-prompt-editable',
  RUN: 'command-run',
  PICKER_CLOSE: 'command-picker-close',
} as const

export const CommandsContract = {
  load: {
    channel: COMMANDS.LOAD,
    method: 'sendSync' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: [] as Command[],
  },
  save: {
    channel: COMMANDS.SAVE,
    method: 'send' as const,
    apiArgs: [{} as Command[]],
    wireArgs: [{} as string],
    return: undefined as void,
  },
  export: {
    channel: COMMANDS.EXPORT,
    method: 'sendSync' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: false as boolean,
  },
  import: {
    channel: COMMANDS.IMPORT,
    method: 'sendSync' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: false as boolean,
  },
  askMeAnythingId: {
    channel: COMMANDS.ASK_ME_ANYTHING_ID,
    method: 'sendSync' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: '' as string,
  },
  isPromptEditable: {
    channel: COMMANDS.IS_PROMPT_EDITABLE,
    method: 'sendSync' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: false as boolean,
  },
  run: {
    channel: COMMANDS.RUN,
    method: 'send' as const,
    apiArgs: [{} as RunCommandParams],
    wireArgs: [{} as string],
    return: undefined as void,
  },
  closePicker: {
    channel: COMMANDS.PICKER_CLOSE,
    method: 'send' as const,
    apiArgs: [{} as Application],
    wireArgs: [{} as Application],
    return: undefined as void,
  },
} as const

export type CommandsContractType = typeof CommandsContract
export type PreloadCommandsApi = PreloadApiFromContract<CommandsContractType>

export const ANYWHERE = {
  PROMPT: 'anywhere-prompt',
  CLOSE: 'anywhere-close',
  RESIZE: 'anywhere-resize',
} as const

export const AnywhereContract = {
  prompt: {
    channel: ANYWHERE.PROMPT,
    method: 'send' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: undefined as void,
  },
  close: {
    channel: ANYWHERE.CLOSE,
    method: 'send' as const,
    apiArgs: [{} as Application],
    wireArgs: [{} as Application],
    return: undefined as void,
  },
  resize: {
    channel: ANYWHERE.RESIZE,
    method: 'send' as const,
    apiArgs: [{} as number, {} as number],
    wireArgs: [{} as { deltaX: number; deltaY: number }],
    return: undefined as void,
  },
} as const

export type AnywhereContractType = typeof AnywhereContract
export type PreloadAnywhereApi = PreloadApiFromContract<AnywhereContractType>

export const EXPERTS = {
  LOAD: 'experts-load',
  SAVE: 'experts-save',
  LOAD_CATEGORIES: 'experts-load-categories',
  SAVE_CATEGORIES: 'experts-save-categories',
  EXPORT: 'experts-export',
  IMPORT: 'experts-import',
} as const

export const ExpertsContract = {
  load: {
    channel: EXPERTS.LOAD,
    method: 'sendSync' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: [] as Expert[],
  },
  save: {
    channel: EXPERTS.SAVE,
    method: 'send' as const,
    apiArgs: [{} as string, {} as Expert[]],
    wireArgs: [{} as string],
    return: undefined as void,
  },
  loadCategories: {
    channel: EXPERTS.LOAD_CATEGORIES,
    method: 'sendSync' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: [] as ExpertCategory[],
  },
  saveCategories: {
    channel: EXPERTS.SAVE_CATEGORIES,
    method: 'send' as const,
    apiArgs: [{} as string, {} as ExpertCategory[]],
    wireArgs: [{} as string],
    return: undefined as void,
  },
  export: {
    channel: EXPERTS.EXPORT,
    method: 'sendSync' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: false as boolean,
  },
  import: {
    channel: EXPERTS.IMPORT,
    method: 'sendSync' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: false as boolean,
  },
} as const

export type ExpertsContractType = typeof ExpertsContract
export type PreloadExpertsApi = PreloadApiFromContract<ExpertsContractType>

export const AGENTS = {
  OPEN_FORGE: 'agents-open-forge',
  LIST: 'agents-list',
  LOAD: 'agents-load',
  SAVE: 'agents-save',
  DELETE: 'agents-delete',
  GET_RUNS: 'agents-get-runs',
  GET_RUN: 'agents-get-run',
  SAVE_RUN: 'agents-save-run',
  DELETE_RUN: 'agents-delete-run',
  DELETE_RUNS: 'agents-delete-runs',
  GET_RUNNING_RUNS: 'agents-get-running-runs',
  ABORT_RUN: 'agents-abort-run',
  GENERATE_WEBHOOK_TOKEN: 'agents-generate-webhook-token',
  GET_API_BASE_PATH: 'agents-get-api-base-path',
} as const

export const AgentsContract = {
  forge: {
    channel: AGENTS.OPEN_FORGE,
    method: 'send' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: undefined as void,
  },
  list: {
    channel: AGENTS.LIST,
    method: 'sendSync' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: [] as Agent[],
  },
  load: {
    channel: AGENTS.LOAD,
    method: 'sendSync' as const,
    apiArgs: [{} as string, {} as string],
    wireArgs: [{} as string],
    return: null as Agent | null,
  },
  save: {
    channel: AGENTS.SAVE,
    method: 'sendSync' as const,
    apiArgs: [{} as string, {} as Agent],
    wireArgs: [{} as string],
    return: false as boolean,
  },
  delete: {
    channel: AGENTS.DELETE,
    method: 'sendSync' as const,
    apiArgs: [{} as string, {} as string],
    wireArgs: [{} as string],
    return: false as boolean,
  },
  getRuns: {
    channel: AGENTS.GET_RUNS,
    method: 'sendSync' as const,
    apiArgs: [{} as string, {} as string],
    wireArgs: [{} as string],
    return: [] as AgentRun[],
  },
  getRun: {
    channel: AGENTS.GET_RUN,
    method: 'sendSync' as const,
    apiArgs: [{} as string, {} as string, {} as string],
    wireArgs: [{} as string],
    return: null as AgentRun | null,
  },
  saveRun: {
    channel: AGENTS.SAVE_RUN,
    method: 'sendSync' as const,
    apiArgs: [{} as string, {} as AgentRun],
    wireArgs: [{} as string],
    return: false as boolean,
  },
  deleteRun: {
    channel: AGENTS.DELETE_RUN,
    method: 'sendSync' as const,
    apiArgs: [{} as string, {} as string, {} as string],
    wireArgs: [{} as string],
    return: false as boolean,
  },
  deleteRuns: {
    channel: AGENTS.DELETE_RUNS,
    method: 'sendSync' as const,
    apiArgs: [{} as string, {} as string],
    wireArgs: [{} as string],
    return: false as boolean,
  },
  getRunningRuns: {
    channel: AGENTS.GET_RUNNING_RUNS,
    method: 'sendSync' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: {} as RunningAgentRuns,
  },
  abortRun: {
    channel: AGENTS.ABORT_RUN,
    method: 'sendSync' as const,
    apiArgs: [{} as string, {} as string],
    wireArgs: [{} as string],
    return: false as boolean,
  },
  generateWebhookToken: {
    channel: AGENTS.GENERATE_WEBHOOK_TOKEN,
    method: 'invoke' as const,
    apiArgs: [{} as string, {} as string],
    wireArgs: [{} as string, {} as string],
    return: '' as string,
  },
  getApiBasePath: {
    channel: AGENTS.GET_API_BASE_PATH,
    method: 'sendSync' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: '' as string,
  },
} as const

export type AgentsContractType = typeof AgentsContract
export type PreloadAgentsApi = PreloadApiFromContract<AgentsContractType>

export const DOCREPO = {
  OPEN: 'docrepo-open',
  LIST: 'docrepo-list',
  CONNECT: 'docrepo-connect',
  DISCONNECT: 'docrepo-disconnect',
  CREATE: 'docrepo-create',
  UPDATE: 'docrepo-update',
  DELETE: 'docrepo-delete',
  ADD_DOCUMENT: 'docrepo-add-document',
  CANCEL_TASK: 'docrepo-cancel-task',
  REMOVE_DOCUMENT: 'docrepo-remove-document',
  QUERY: 'docrepo-query',
  IS_EMBEDDING_AVAILABLE: 'docrepo-is-embedding-available',
  GET_CURRENT_QUEUE_ITEM: 'docrepo-get-current-queue-item',
  IS_SOURCE_SUPPORTED: 'docrepo-is-source-supported',
  SCAN_FOR_UPDATES: 'docrepo-scan-for-updates',
} as const

export const DocRepoContract = {
  open: {
    channel: DOCREPO.OPEN,
    method: 'send' as const,
    apiArgs: [{} as boolean | undefined],
    wireArgs: [{} as boolean | undefined],
    return: undefined as void,
  },
  list: {
    channel: DOCREPO.LIST,
    method: 'sendSync' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: [] as DocumentBase[],
  },
  connect: {
    channel: DOCREPO.CONNECT,
    method: 'send' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: undefined as void,
  },
  disconnect: {
    channel: DOCREPO.DISCONNECT,
    method: 'send' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: undefined as void,
  },
  create: {
    channel: DOCREPO.CREATE,
    method: 'sendSync' as const,
    apiArgs: [{} as string, {} as string, {} as string, {} as string],
    wireArgs: [{} as { workspaceId: string; title: string; embeddingEngine: string; embeddingModel: string }],
    return: '' as string,
  },
  update: {
    channel: DOCREPO.UPDATE,
    method: 'sendSync' as const,
    apiArgs: [{} as string, {} as string, {} as string | undefined],
    wireArgs: [{} as { baseId: string; title: string; description?: string }],
    return: undefined as void,
  },
  delete: {
    channel: DOCREPO.DELETE,
    method: 'sendSync' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: undefined as void,
  },
  addDocument: {
    channel: DOCREPO.ADD_DOCUMENT,
    method: 'invoke' as const,
    apiArgs: [{} as string, {} as SourceType, {} as string, {} as AddDocumentOptions | undefined],
    wireArgs: [{} as { baseId: string; type: SourceType; origin: string; opts?: AddDocumentOptions }],
    return: '' as string,
  },
  cancelTask: {
    channel: DOCREPO.CANCEL_TASK,
    method: 'invoke' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as { taskId: string }],
    return: undefined as void,
  },
  removeDocument: {
    channel: DOCREPO.REMOVE_DOCUMENT,
    method: 'invoke' as const,
    apiArgs: [{} as string, {} as string],
    wireArgs: [{} as { baseId: string; docId: string }],
    return: false as boolean,
  },
  query: {
    channel: DOCREPO.QUERY,
    method: 'invoke' as const,
    apiArgs: [{} as string, {} as string],
    wireArgs: [{} as { baseId: string; text: string }],
    return: [] as DocRepoQueryResponseItem[],
  },
  isEmbeddingAvailable: {
    channel: DOCREPO.IS_EMBEDDING_AVAILABLE,
    method: 'sendSync' as const,
    apiArgs: [{} as string, {} as string],
    wireArgs: [{} as { engine: string; model: string }],
    return: false as boolean,
  },
  getCurrentQueueItem: {
    channel: DOCREPO.GET_CURRENT_QUEUE_ITEM,
    method: 'invoke' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: null as DocumentQueueItem | null,
  },
  isSourceSupported: {
    channel: DOCREPO.IS_SOURCE_SUPPORTED,
    method: 'sendSync' as const,
    apiArgs: [{} as SourceType, {} as string],
    wireArgs: [{} as { type: SourceType; origin: string }],
    return: false as boolean,
  },
  scanForUpdates: {
    channel: DOCREPO.SCAN_FOR_UPDATES,
    method: 'invoke' as const,
    apiArgs: [{} as string, {} as boolean | undefined],
    wireArgs: [{} as { baseId: string; forceWebRescan?: boolean }],
    return: undefined as void,
  },
} as const

export type DocRepoContractType = typeof DocRepoContract
export type PreloadDocRepoApi = PreloadApiFromContract<DocRepoContractType>

export const READALOUD = {
  CLOSE_PALETTE: 'readaloud-close-palette',
} as const

export const ReadAloudContract = {
  closePalette: {
    channel: READALOUD.CLOSE_PALETTE,
    method: 'send' as const,
    apiArgs: [{} as Application],
    wireArgs: [{} as Application],
    return: undefined as void,
  },
} as const

export type ReadAloudContractType = typeof ReadAloudContract
export type PreloadReadAloudApi = PreloadApiFromContract<ReadAloudContractType>

export const DICTATION = {
  CLOSE: 'dictation-close',
} as const

export const DictationContract = {
  close: {
    channel: DICTATION.CLOSE,
    method: 'send' as const,
    apiArgs: [{} as string, {} as Application],
    wireArgs: [{} as { text: string; sourceApp: Application }],
    return: undefined as void,
  },
} as const

export type DictationContractType = typeof DictationContract
export type PreloadDictationApi = PreloadApiFromContract<DictationContractType>

export const TRANSCRIBE = {
  INSERT: 'transcribe-insert',
  APPLE_CLI: 'transcribe-apple-cli',
} as const

export const TranscribeContract = {
  insert: {
    channel: TRANSCRIBE.INSERT,
    method: 'send' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: undefined as void,
  },
  appleCli: {
    channel: TRANSCRIBE.APPLE_CLI,
    method: 'invoke' as const,
    apiArgs: [{} as ArrayBuffer, {} as { locale?: string; live?: boolean } | undefined],
    wireArgs: [{} as ArrayBuffer, {} as { locale?: string; live?: boolean } | undefined],
    return: {} as { text: string; error?: string },
  },
} as const

export type TranscribeContractType = typeof TranscribeContract
export type PreloadTranscribeApi = PreloadApiFromContract<TranscribeContractType>

export const MARKDOWN = {
  RENDER: 'markdown-render',
} as const

export const MarkdownContract = {
  render: {
    channel: MARKDOWN.RENDER,
    method: 'sendSync' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: '' as string,
  },
} as const

export type MarkdownContractType = typeof MarkdownContract
export type PreloadMarkdownApi = PreloadApiFromContract<MarkdownContractType>

export const INTERPRETER = {
  PYTHON_RUN: 'code-python-run',
  PYODIDE_RUN: 'code-pyodide-run',
  PYODIDE_DOWNLOAD: 'code-pyodide-download',
  PYODIDE_IS_CACHED: 'code-pyodide-is-cached',
  PYODIDE_CLEAR_CACHE: 'code-pyodide-clear-cache',
} as const

export const InterpreterContract = {
  python: {
    channel: INTERPRETER.PYTHON_RUN,
    method: 'invoke' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: null as any,
  },
  pyodide: {
    channel: INTERPRETER.PYODIDE_RUN,
    method: 'invoke' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: null as any,
  },
  downloadPyodide: {
    channel: INTERPRETER.PYODIDE_DOWNLOAD,
    method: 'invoke' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: null as any,
  },
  isPyodideCached: {
    channel: INTERPRETER.PYODIDE_IS_CACHED,
    method: 'invoke' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: false as boolean,
  },
  clearPyodideCache: {
    channel: INTERPRETER.PYODIDE_CLEAR_CACHE,
    method: 'invoke' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: false as boolean,
  },
} as const

export type InterpreterContractType = typeof InterpreterContract
export type PreloadInterpreterApi = PreloadApiFromContract<InterpreterContractType>

export const MCP = {
  IS_AVAILABLE: 'mcp-is-available',
  GET_SERVERS: 'mcp-get-servers',
  EDIT_SERVER: 'mcp-edit-server',
  DELETE_SERVER: 'mcp-delete-server',
  GET_INSTALL_COMMAND: 'mcp-get-install-command',
  INSTALL_SERVER: 'mcp-install-server',
  RELOAD: 'mcp-reload',
  RESTART_SERVER: 'mcp-restart-server',
  GET_STATUS: 'mcp-get-status',
  GET_ALL_SERVERS_WITH_TOOLS: 'mcp-get-all-servers-with-tools',
  GET_SERVER_TOOLS: 'mcp-get-server-tools',
  GET_LLM_TOOLS: 'mcp-get-tools',
  CALL_TOOL: 'mcp-call-tool',
  CANCEL_TOOL: 'mcp-cancel-tool',
  ORIGINAL_TOOL_NAME: 'mcp-original-tool-name',
  DETECT_OAUTH: 'mcp-detect-oauth',
  START_OAUTH_FLOW: 'mcp-start-oauth-flow',
  COMPLETE_OAUTH_FLOW: 'mcp-complete-oauth-flow',
} as const

export const McpContract = {
  isAvailable: {
    channel: MCP.IS_AVAILABLE,
    method: 'sendSync' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: false as boolean,
  },
  getServers: {
    channel: MCP.GET_SERVERS,
    method: 'sendSync' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: [] as McpServer[],
  },
  editServer: {
    channel: MCP.EDIT_SERVER,
    method: 'invoke' as const,
    apiArgs: [{} as McpServer],
    wireArgs: [{} as string],
    return: false as boolean,
  },
  deleteServer: {
    channel: MCP.DELETE_SERVER,
    method: 'invoke' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: false as boolean,
  },
  getInstallCommand: {
    channel: MCP.GET_INSTALL_COMMAND,
    method: 'sendSync' as const,
    apiArgs: [{} as string, {} as string],
    wireArgs: [{} as string, {} as string],
    return: '' as string,
  },
  installServer: {
    channel: MCP.INSTALL_SERVER,
    method: 'invoke' as const,
    apiArgs: [{} as string, {} as string, {} as string],
    wireArgs: [{} as string, {} as string, {} as string],
    return: 'success' as McpInstallStatus,
  },
  reload: {
    channel: MCP.RELOAD,
    method: 'invoke' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: undefined as void,
  },
  restartServer: {
    channel: MCP.RESTART_SERVER,
    method: 'invoke' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: false as boolean,
  },
  getStatus: {
    channel: MCP.GET_STATUS,
    method: 'sendSync' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: null as McpStatus | null,
  },
  getAllServersWithTools: {
    channel: MCP.GET_ALL_SERVERS_WITH_TOOLS,
    method: 'invoke' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: [] as McpServerWithTools[],
  },
  getServerTools: {
    channel: MCP.GET_SERVER_TOOLS,
    method: 'invoke' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: [] as McpTool[],
  },
  getLlmTools: {
    channel: MCP.GET_LLM_TOOLS,
    method: 'invoke' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: [] as PluginTool[],
  },
  callTool: {
    channel: MCP.CALL_TOOL,
    method: 'invoke' as const,
    apiArgs: [{} as string, {} as anyDict, {} as string | undefined],
    wireArgs: [{} as string, {} as anyDict, {} as string | undefined],
    return: null as any,
  },
  cancelTool: {
    channel: MCP.CANCEL_TOOL,
    method: 'send' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: undefined as void,
  },
  originalToolName: {
    channel: MCP.ORIGINAL_TOOL_NAME,
    method: 'sendSync' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: '' as string,
  },
  detectOAuth: {
    channel: MCP.DETECT_OAUTH,
    method: 'invoke' as const,
    apiArgs: [{} as 'http' | 'sse', {} as string, {} as Record<string, string>],
    wireArgs: [{} as 'http' | 'sse', {} as string, {} as Record<string, string>],
    return: null as any,
  },
  startOAuthFlow: {
    channel: MCP.START_OAUTH_FLOW,
    method: 'invoke' as const,
    apiArgs: [{} as 'http' | 'sse', {} as string, {} as any, {} as { client_id: string; client_secret: string } | undefined],
    wireArgs: [{} as 'http' | 'sse', {} as string, {} as any, {} as { client_id: string; client_secret: string } | undefined],
    return: '' as string,
  },
  completeOAuthFlow: {
    channel: MCP.COMPLETE_OAUTH_FLOW,
    method: 'invoke' as const,
    apiArgs: [{} as string, {} as string],
    wireArgs: [{} as string, {} as string],
    return: false as boolean,
  },
} as const

export type McpContractType = typeof McpContract
export type PreloadMcpApi = PreloadApiFromContract<McpContractType>

export const SCRATCHPAD = {
  OPEN: 'scratchpad-open',
  CREATE: 'scratchpad-create',
  LIST: 'scratchpad-list',
  LOAD: 'scratchpad-load',
  SAVE: 'scratchpad-save',
  RENAME: 'scratchpad-rename',
  DELETE: 'scratchpad-delete',
  IMPORT: 'scratchpad-import',
} as const

export const ScratchpadContract = {
  create: {
    channel: SCRATCHPAD.CREATE,
    method: 'sendSync' as const,
    apiArgs: [{} as string, {} as string],
    wireArgs: [{} as { workspaceId: string; text: string }],
    return: '' as string,
  },
  open: {
    channel: SCRATCHPAD.OPEN,
    method: 'send' as const,
    apiArgs: [{} as string, {} as string],
    wireArgs: [{} as { workspaceId: string; uuid: string }],
    return: undefined as void,
  },
  list: {
    channel: SCRATCHPAD.LIST,
    method: 'sendSync' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: [] as ScratchpadHeader[],
  },
  load: {
    channel: SCRATCHPAD.LOAD,
    method: 'sendSync' as const,
    apiArgs: [{} as string, {} as string],
    wireArgs: [{} as { workspaceId: string; uuid: string }],
    return: null as ScratchpadData | null,
  },
  save: {
    channel: SCRATCHPAD.SAVE,
    method: 'sendSync' as const,
    apiArgs: [{} as string, {} as ScratchpadData],
    wireArgs: [{} as { workspaceId: string; data: ScratchpadData }],
    return: false as boolean,
  },
  rename: {
    channel: SCRATCHPAD.RENAME,
    method: 'sendSync' as const,
    apiArgs: [{} as string, {} as string, {} as string],
    wireArgs: [{} as { workspaceId: string; uuid: string; newTitle: string }],
    return: false as boolean,
  },
  delete: {
    channel: SCRATCHPAD.DELETE,
    method: 'sendSync' as const,
    apiArgs: [{} as string, {} as string],
    wireArgs: [{} as { workspaceId: string; uuid: string }],
    return: false as boolean,
  },
  import: {
    channel: SCRATCHPAD.IMPORT,
    method: 'sendSync' as const,
    apiArgs: [{} as string, {} as string, {} as string],
    wireArgs: [{} as { workspaceId: string; filePath: string; title: string }],
    return: null as string | null,
  },
} as const

export type ScratchpadContractType = typeof ScratchpadContract
export type PreloadScratchpadApi = PreloadApiFromContract<ScratchpadContractType>

export const COMPUTER = {
  IS_AVAILABLE: 'computer-is-available',
  GET_SCALED_SCREEN_SIZE: 'computer-get-scaled-screen-size',
  GET_SCREEN_NUMBER: 'computer-get-screen-number',
  GET_SCREENSHOT: 'computer-get-screenshot',
  EXECUTE_ACTION: 'computer-execute-action',
  START: 'computer-start',
  CLOSE: 'computer-close',
  STOP: 'computer-stop',
  STATUS: 'computer-status',
} as const

export const ComputerContract = {
  isAvailable: {
    channel: COMPUTER.IS_AVAILABLE,
    method: 'sendSync' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: false as boolean,
  },
  getScaledScreenSize: {
    channel: COMPUTER.GET_SCALED_SCREEN_SIZE,
    method: 'sendSync' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: {} as Size,
  },
  getScreenNumber: {
    channel: COMPUTER.GET_SCREEN_NUMBER,
    method: 'sendSync' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: 0 as number,
  },
  takeScreenshot: {
    channel: COMPUTER.GET_SCREENSHOT,
    method: 'sendSync' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: '' as string,
  },
  executeAction: {
    channel: COMPUTER.EXECUTE_ACTION,
    method: 'sendSync' as const,
    apiArgs: [{} as ComputerAction],
    wireArgs: [{} as ComputerAction],
    return: {} as anyDict,
  },
  start: {
    channel: COMPUTER.START,
    method: 'send' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: undefined as void,
  },
  close: {
    channel: COMPUTER.CLOSE,
    method: 'send' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: undefined as void,
  },
  stop: {
    channel: COMPUTER.STOP,
    method: 'send' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: undefined as void,
  },
  updateStatus: {
    channel: COMPUTER.STATUS,
    method: 'send' as const,
    apiArgs: [{} as LlmChunk],
    wireArgs: [{} as LlmChunk],
    return: undefined as void,
  },
} as const

export type ComputerContractType = typeof ComputerContract
export type PreloadComputerApi = PreloadApiFromContract<ComputerContractType>

export const MEMORY = {
  RESET: 'memory-reset',
  HAS_FACTS: 'memory-has-facts',
  FACTS: 'memory-facts',
  STORE: 'memory-store',
  RETRIEVE: 'memory-retrieve',
  DELETE: 'memory-delete',
} as const

export const MemoryContract = {
  reset: {
    channel: MEMORY.RESET,
    method: 'send' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: undefined as void,
  },
  isNotEmpty: {
    channel: MEMORY.HAS_FACTS,
    method: 'sendSync' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: false as boolean,
  },
  facts: {
    channel: MEMORY.FACTS,
    method: 'sendSync' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: [] as string[],
  },
  store: {
    channel: MEMORY.STORE,
    method: 'sendSync' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: false as boolean,
  },
  retrieve: {
    channel: MEMORY.RETRIEVE,
    method: 'sendSync' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: [] as string[],
  },
  delete: {
    channel: MEMORY.DELETE,
    method: 'sendSync' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: undefined as void,
  },
} as const

export type MemoryContractType = typeof MemoryContract
export type PreloadMemoryApi = PreloadApiFromContract<MemoryContractType>

export const CODE_EXECUTION = {
  LOAD: 'code-execution-load',
  SAVE: 'code-execution-save',
} as const

export const CodeExecutionContract = {
  load: {
    channel: CODE_EXECUTION.LOAD,
    method: 'sendSync' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: {} as { schemas: Record<string, any> },
  },
  save: {
    channel: CODE_EXECUTION.SAVE,
    method: 'send' as const,
    apiArgs: [{} as { schemas: Record<string, any> }],
    wireArgs: [{} as string],
    return: undefined as void,
  },
} as const

export type CodeExecutionContractType = typeof CodeExecutionContract
export type PreloadCodeExecutionApi = PreloadApiFromContract<CodeExecutionContractType>

export const SEARCH = {
  QUERY: 'search-query',
  TEST: 'search-test',
  CANCEL: 'search-cancel',
} as const

export const SearchContract = {
  query: {
    channel: SEARCH.QUERY,
    method: 'invoke' as const,
    apiArgs: [{} as string, {} as number, {} as string | undefined],
    wireArgs: [{} as { query: string; num: number; signalId?: string }],
    return: {} as LocalSearchResponse,
  },
  cancel: {
    channel: SEARCH.CANCEL,
    method: 'send' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: undefined as void,
  },
  test: {
    channel: SEARCH.TEST,
    method: 'invoke' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: false as boolean,
  },
} as const

export type SearchContractType = typeof SearchContract
export type PreloadSearchApi = PreloadApiFromContract<SearchContractType>

export const SKILLS = {
  DEFAULT_LOCATIONS: 'skills-default-locations',
  LIST: 'skills-list',
  LOAD: 'skills-load',
  GET_FILE: 'skills-get-file',
  INSTALL_FROM_URL: 'skills-install-from-url',
  UNINSTALL: 'skills-uninstall',
  CREATE: 'skills-create',
  UPDATE: 'skills-update',
} as const

export const SkillsContract = {
  defaultLocations: {
    channel: SKILLS.DEFAULT_LOCATIONS,
    method: 'sendSync' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: [] as string[],
  },
  list: {
    channel: SKILLS.LIST,
    method: 'sendSync' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: [] as SkillHeader[],
  },
  load: {
    channel: SKILLS.LOAD,
    method: 'sendSync' as const,
    apiArgs: [{} as string, {} as string],
    wireArgs: [{} as { workspaceId: string; skillId: string }],
    return: null as Skill | null,
  },
  getFile: {
    channel: SKILLS.GET_FILE,
    method: 'sendSync' as const,
    apiArgs: [{} as string, {} as string, {} as string, {} as number | undefined, {} as number | undefined],
    wireArgs: [{} as { workspaceId: string; skillId: string; relativePath: string; startLine?: number; endLine?: number }],
    return: {} as SkillFileReadResult,
  },
  installFromUrl: {
    channel: SKILLS.INSTALL_FROM_URL,
    method: 'invoke' as const,
    apiArgs: [{} as string, {} as string],
    wireArgs: [{} as { url: string; installPath: string }],
    return: {} as SkillInstallResult,
  },
  uninstall: {
    channel: SKILLS.UNINSTALL,
    method: 'sendSync' as const,
    apiArgs: [{} as string, {} as string],
    wireArgs: [{} as { workspaceId: string; skillId: string }],
    return: {} as SkillUninstallResult,
  },
  create: {
    channel: SKILLS.CREATE,
    method: 'sendSync' as const,
    apiArgs: [{} as string, {} as { name: string; description?: string; instructions: string }],
    wireArgs: [{} as { workspaceId: string; payload: { name: string; description?: string; instructions: string } }],
    return: {} as SkillSaveResult,
  },
  update: {
    channel: SKILLS.UPDATE,
    method: 'sendSync' as const,
    apiArgs: [{} as string, {} as string, {} as { name: string; description?: string; instructions: string }],
    wireArgs: [{} as { workspaceId: string; skillId: string; payload: { name: string; description?: string; instructions: string } }],
    return: {} as SkillSaveResult,
  },
} as const

export type SkillsContractType = typeof SkillsContract
export type PreloadSkillsApi = PreloadApiFromContract<SkillsContractType>

export const STUDIO = {
  START: 'studio-start',
} as const

export const StudioContract = {
  start: {
    channel: STUDIO.START,
    method: 'send' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: undefined as void,
  },
} as const

export type StudioContractType = typeof StudioContract
export type PreloadStudioApi = PreloadApiFromContract<StudioContractType>

export const VOICE_MODE = {
  START: 'voice-mode-start',
} as const

export const VoiceModeContract = {
  start: {
    channel: VOICE_MODE.START,
    method: 'send' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: undefined as void,
  },
} as const

export type VoiceModeContractType = typeof VoiceModeContract
export type PreloadVoiceModeApi = PreloadApiFromContract<VoiceModeContractType>

export const BACKUP = {
  EXPORT: 'backup-export',
  IMPORT: 'backup-import',
} as const

export const BackupContract = {
  export: {
    channel: BACKUP.EXPORT,
    method: 'sendSync' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: false as boolean,
  },
  import: {
    channel: BACKUP.IMPORT,
    method: 'sendSync' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: false as boolean,
  },
} as const

export type BackupContractType = typeof BackupContract
export type PreloadBackupApi = PreloadApiFromContract<BackupContractType>

export const IMPORT = {
  MARKDOWN: 'import-markdown',
  OPENAI: 'import-openai',
} as const

export const ImportContract = {
  markdown: {
    channel: IMPORT.MARKDOWN,
    method: 'sendSync' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: null as any,
  },
  openai: {
    channel: IMPORT.OPENAI,
    method: 'sendSync' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: false as boolean,
  },
} as const

export type ImportContractType = typeof ImportContract
export type PreloadImportApi = PreloadApiFromContract<ImportContractType>

export const OLLAMA = {
  DOWNLOAD_START: 'ollama-download-start',
  DOWNLOAD_PROGRESS: 'ollama-download-progress',
  DOWNLOAD_COMPLETE: 'ollama-download-complete',
  DOWNLOAD_ERROR: 'ollama-download-error',
  DOWNLOAD_CANCEL: 'ollama-download-cancel',
} as const

export const OllamaContract = {
  downloadStart: {
    channel: OLLAMA.DOWNLOAD_START,
    method: 'invoke' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: {} as { success: boolean; downloadId?: string; error?: string },
  },
  downloadCancel: {
    channel: OLLAMA.DOWNLOAD_CANCEL,
    method: 'invoke' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: {} as { success: boolean },
  },
} as const

export type OllamaContractType = typeof OllamaContract
export type PreloadOllamaApi = PreloadApiFromContract<OllamaContractType>

export const GOOGLE = {
  DOWNLOAD_MEDIA: 'google-download-media',
} as const

export const GoogleContract = {
  downloadMedia: {
    channel: GOOGLE.DOWNLOAD_MEDIA,
    method: 'invoke' as const,
    apiArgs: [{} as string, {} as string],
    wireArgs: [{} as { url: string; mimeType: string }],
    return: '' as string,
  },
} as const

export type GoogleContractType = typeof GoogleContract
export type PreloadGoogleApi = PreloadApiFromContract<GoogleContractType>

export const YOUTUBE = {
  GET_TRANSCRIPT: 'youtube-get-transcript',
} as const

export const YoutubeContract = {
  getTranscript: {
    channel: YOUTUBE.GET_TRANSCRIPT,
    method: 'invoke' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: {} as YoutubeVideoInfo,
  },
} as const

export type YoutubeContractType = typeof YoutubeContract
export type PreloadYoutubeApi = PreloadApiFromContract<YoutubeContractType>

export const WORKSPACE = {
  LIST: 'workspace-list',
  LOAD: 'workspace-load',
  SAVE: 'workspace-save',
  DELETE: 'workspace-delete',
} as const

export const WorkspaceContract = {
  list: {
    channel: WORKSPACE.LIST,
    method: 'sendSync' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: [] as WorkspaceHeader[],
  },
  load: {
    channel: WORKSPACE.LOAD,
    method: 'sendSync' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: null as Workspace | null,
  },
  save: {
    channel: WORKSPACE.SAVE,
    method: 'sendSync' as const,
    apiArgs: [{} as Workspace],
    wireArgs: [{} as string],
    return: false as boolean,
  },
  delete: {
    channel: WORKSPACE.DELETE,
    method: 'sendSync' as const,
    apiArgs: [{} as string],
    wireArgs: [{} as string],
    return: false as boolean,
  },
} as const

export type WorkspaceContractType = typeof WorkspaceContract
export type PreloadWorkspaceApi = PreloadApiFromContract<WorkspaceContractType>

export const CLI = {
  INSTALL: 'cli-install',
} as const

export const CliContract = {
  install: {
    channel: CLI.INSTALL,
    method: 'invoke' as const,
    apiArgs: [] as const,
    wireArgs: [] as const,
    return: {} as { success: boolean },
  },
} as const

export type CliContractType = typeof CliContract
export type PreloadCliApi = PreloadApiFromContract<CliContractType>

export const WEBVIEW = {
  SET_LINK_BEHAVIOR: 'webview-set-link-behavior',
  SET_SPELL_CHECK: 'webview-set-spell-check',
} as const

export const WebviewContract = {
  setLinkBehavior: {
    channel: WEBVIEW.SET_LINK_BEHAVIOR,
    method: 'invoke' as const,
    apiArgs: [{} as number, {} as boolean],
    wireArgs: [{} as number, {} as boolean],
    return: undefined as void,
  },
  setSpellCheckEnabled: {
    channel: WEBVIEW.SET_SPELL_CHECK,
    method: 'invoke' as const,
    apiArgs: [{} as number, {} as boolean],
    wireArgs: [{} as number, {} as boolean],
    return: undefined as void,
  },
} as const

export type WebviewContractType = typeof WebviewContract
export type PreloadWebviewApi = PreloadApiFromContract<WebviewContractType>

// ============================================================================
// Window API Shape - Derived from all contracts
// ============================================================================

export type AllIpcContracts =
  & PreloadAppApi
  & PreloadMainApi
  & PreloadDebugApi
  & PreloadUpdateApi
  & PreloadStoreApi
  & PreloadFileApi
  & PreloadSettingsApi
  & PreloadClipboardApi
  & PreloadShortcutsApi
  & PreloadConfigApi
  & PreloadHistoryApi
  & PreloadAutomationApi
  & PreloadPermissionsApi
  & PreloadChatApi
  & PreloadCommandsApi
  & PreloadAnywhereApi
  & PreloadExpertsApi
  & PreloadAgentsApi
  & PreloadDocRepoApi
  & PreloadReadAloudApi
  & PreloadDictationApi
  & PreloadTranscribeApi
  & PreloadMarkdownApi
  & PreloadInterpreterApi
  & PreloadMcpApi
  & PreloadScratchpadApi
  & PreloadComputerApi
  & PreloadMemoryApi
  & PreloadCodeExecutionApi
  & PreloadSearchApi
  & PreloadSkillsApi
  & PreloadStudioApi
  & PreloadVoiceModeApi
  & PreloadBackupApi
  & PreloadImportApi
  & PreloadOllamaApi
  & PreloadGoogleApi
  & PreloadYoutubeApi
  & PreloadWorkspaceApi
  & PreloadCliApi
  & PreloadWebviewApi

export type IpcSignal =
  | 'show'
  | 'window-opened'
  | 'window-closed'
  | 'query-params'
  | 'new-chat'
  | 'delete-chat'
  | 'search-chat'
  | 'search-chats'
  | 'delete-media'
  | 'select-all-media'
  | 'start-dictation'
  | 'stop-and-transcribe'
  | 'read-aloud-selection'
  | 'update-available'
  | 'run-onboarding'
  | 'file-modified'
  | 'computer-stop'
  | 'computer-status'
  | 'docrepo-modified'
  | 'docrepo-model-downloaded'
  | 'docrepo-process-item-start'
  | 'docrepo-process-item-done'
  | 'docrepo-add-document-done'
  | 'docrepo-add-document-error'
  | 'docrepo-del-document-done'
  | 'docrepo-del-document-error'
  | 'workspaces-updated'
  | 'agents-updated'
  | 'agent-run-update'
  | 'mcp-servers-updated'
  | 'ollama-download-progress'
  | 'ollama-download-complete'
  | 'ollama-download-error'
  | 'network'

export type WindowApiShape = {
  licensed: boolean
  platform: 'win32' | 'darwin' | 'linux'
  userDataPath: ExtractReturn<AppRootContractType['getUserDataPath']>
  _on: (signal: string, callback: (value: any) => void) => string
  _off: (signal: string, id: string) => void
  app: PreloadAppApi
  main: PreloadMainApi
  debug: PreloadDebugApi & { isDebug: boolean }
  update: PreloadUpdateApi
  store: PreloadStoreApi
  runAtLogin: {
    get: () => ExtractReturn<RunAtLoginContractType['get']>['openAtLogin']
    set: PreloadRunAtLoginApi['set']
  }
  base64: {
    encode: (data: string) => string
    decode: (data: string) => string
  }
  file: PreloadFileApi
  settings: PreloadSettingsApi
  clipboard: PreloadClipboardApi
  shortcuts: PreloadShortcutsApi
  config: PreloadConfigApi
  history: PreloadHistoryApi
  automation: PreloadAutomationApi
  permissions: PreloadPermissionsApi
  chat: PreloadChatApi
  commands: PreloadCommandsApi
  anywhere: PreloadAnywhereApi
  experts: PreloadExpertsApi
  agents: PreloadAgentsApi
  docrepo: Omit<PreloadDocRepoApi, 'open' | 'addDocument' | 'scanForUpdates'> & {
    open: (forceNewWindow?: boolean) => void
    addDocument: (baseId: string, type: SourceType, origin: string, opts?: AddDocumentOptions) => Promise<string>
    scanForUpdates: (baseId: string, forceWebRescan?: boolean) => Promise<void>
  }
  readaloud: PreloadReadAloudApi
  dictation: PreloadDictationApi
  transcribe: PreloadTranscribeApi
  markdown: PreloadMarkdownApi
  interpreter: PreloadInterpreterApi
  mcp: Omit<PreloadMcpApi, 'callTool'> & {
    callTool: (name: string, parameters: anyDict, signalId?: string) => Promise<any>
  }
  scratchpad: PreloadScratchpadApi
  computer: PreloadComputerApi
  memory: PreloadMemoryApi
  codeExecution: PreloadCodeExecutionApi
  search: PreloadSearchApi
  skills: PreloadSkillsApi
  studio: PreloadStudioApi
  voiceMode: PreloadVoiceModeApi
  backup: PreloadBackupApi
  import: PreloadImportApi
  ollama: PreloadOllamaApi
  google: PreloadGoogleApi
  youtube: PreloadYoutubeApi
  workspace: PreloadWorkspaceApi
  cli: PreloadCliApi
  webview: PreloadWebviewApi
}

// ============================================================================
// Main Process IPC Handlers - Derived from all contracts
// ============================================================================

export type IpcMainHandlers =
  & FlattenToChannels<AppRootContractType>
  & FlattenToChannels<AppContractType>
  & FlattenToChannels<RunAtLoginContractType>
  & FlattenToChannels<MainWindowContractType>
  & FlattenToChannels<DebugContractType>
  & FlattenToChannels<UpdateContractType>
  & FlattenToChannels<StoreContractType>
  & FlattenToChannels<FileContractType>
  & FlattenToChannels<SettingsContractType>
  & FlattenToChannels<ClipboardContractType>
  & FlattenToChannels<ShortcutsContractType>
  & FlattenToChannels<ConfigContractType>
  & FlattenToChannels<HistoryContractType>
  & FlattenToChannels<AutomationContractType>
  & FlattenToChannels<PermissionsContractType>
  & FlattenToChannels<ChatContractType>
  & FlattenToChannels<CommandsContractType>
  & FlattenToChannels<AnywhereContractType>
  & FlattenToChannels<ExpertsContractType>
  & FlattenToChannels<AgentsContractType>
  & FlattenToChannels<DocRepoContractType>
  & FlattenToChannels<ReadAloudContractType>
  & FlattenToChannels<DictationContractType>
  & FlattenToChannels<TranscribeContractType>
  & FlattenToChannels<MarkdownContractType>
  & FlattenToChannels<InterpreterContractType>
  & FlattenToChannels<McpContractType>
  & FlattenToChannels<ScratchpadContractType>
  & FlattenToChannels<ComputerContractType>
  & FlattenToChannels<MemoryContractType>
  & FlattenToChannels<CodeExecutionContractType>
  & FlattenToChannels<SearchContractType>
  & FlattenToChannels<SkillsContractType>
  & FlattenToChannels<StudioContractType>
  & FlattenToChannels<VoiceModeContractType>
  & FlattenToChannels<BackupContractType>
  & FlattenToChannels<ImportContractType>
  & FlattenToChannels<OllamaContractType>
  & FlattenToChannels<GoogleContractType>
  & FlattenToChannels<YoutubeContractType>
  & FlattenToChannels<WorkspaceContractType>
  & FlattenToChannels<CliContractType>
  & FlattenToChannels<WebviewContractType>

// ============================================================================
// Aggregate contract type + channel extraction + compile-time registration check
// ============================================================================

export type AllContracts =
  & AppRootContractType
  & AppContractType
  & RunAtLoginContractType
  & MainWindowContractType
  & DebugContractType
  & UpdateContractType
  & StoreContractType
  & FileContractType
  & SettingsContractType
  & ClipboardContractType
  & ShortcutsContractType
  & ConfigContractType
  & HistoryContractType
  & AutomationContractType
  & PermissionsContractType
  & ChatContractType
  & CommandsContractType
  & AnywhereContractType
  & ExpertsContractType
  & AgentsContractType
  & DocRepoContractType
  & ReadAloudContractType
  & DictationContractType
  & TranscribeContractType
  & MarkdownContractType
  & InterpreterContractType
  & McpContractType
  & ScratchpadContractType
  & ComputerContractType
  & MemoryContractType
  & CodeExecutionContractType
  & SearchContractType
  & SkillsContractType
  & StudioContractType
  & VoiceModeContractType
  & BackupContractType
  & ImportContractType
  & OllamaContractType
  & GoogleContractType
  & YoutubeContractType
  & WorkspaceContractType
  & CliContractType
  & WebviewContractType

export type AllContractChannels = keyof IpcMainHandlers

export type MissingHandlerChannels<TRegistered extends string> =
  Exclude<AllContractChannels, TRegistered>

export type ExtraHandlerChannels<TRegistered extends string> =
  Exclude<TRegistered, AllContractChannels>

export type RequireAllHandlersRegistered<TRegistered extends string> =
  MissingHandlerChannels<TRegistered> extends never
    ? ExtraHandlerChannels<TRegistered> extends never
      ? true
      : { __error: 'Extra handlers not in contract'; __channels: ExtraHandlerChannels<TRegistered> }
    : { __error: 'Missing handlers for contract channels'; __channels: MissingHandlerChannels<TRegistered> }