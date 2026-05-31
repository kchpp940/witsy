
import { Attachment as IAttachmentBase, Message as IMessageBase, LlmChunkTool, LlmModelOpts, LlmToolCall, LlmUsage } from 'multi-llm-ts'
import { Configuration } from './config'
import { FileContents } from './file'
import { ToolSelection } from './llm'
import { Skill } from './skills'
import { Workspace } from './workspace'
import { A2APromptOpts, Agent } from './agents'
import type { WindowApiShape } from '../ipc_consts'

export type strDict = Record<string, string>
export type anyDict = Record<string, any>

export type MainWindowMode = 'none' | 'chat' | 'studio' | 'scratchpad' | 'booth' | 'agents' | 'voice-mode' | 'docrepos' | 'mcp' | 'settings' | `webapp-${string}`

export type ScratchpadHeader = {
  uuid: string
  title: string
  lastModified: number
}

export type ScratchpadVersion = {
  name: string
  content: string
}

export type ScratchpadData = {
  uuid: string
  title: string
  contents: any
  chat: any
  createdAt: number
  lastModified: number
  versions?: ScratchpadVersion[]
}

export interface Attachment extends IAttachmentBase {
  url: string
  extracted: boolean
  saved: boolean
  filepath: string
  get filename(): string
  get filenameShort(): string
  extractText(): Promise<void>
  loadContents(): Promise<void>
  b64Contents(): string
}

export type ToolCall = LlmToolCall & {
  state?: 'preparing' | 'running' | 'completed' | 'canceled' | 'error'
  status?: string
  done: boolean
  result: any
}

export type ToolCallInfo = {
  calls: ToolCall[]
}

export type MessageType = 'text' | 'image'

export type MessageExecutionMode = 'prompt' | 'deepresearch' | 'agent'

export interface Message extends IMessageBase {
  uuid: string
  type: MessageType
  uiOnly: boolean
  execMode: MessageExecutionMode
  createdAt: number
  engine: string
  model: string
  expert?: Expert
  skill?: Skill
  agentId?: string
  agentRunId?: string
  a2aContext?: A2APromptOpts
  transient: boolean
  status?: string
  toolCalls: ToolCall[]
  usage?: LlmUsage
  edited: boolean
  attachments: Attachment[]
  contentForUI: string
  setStatus(status: string|null): void
  setExpert(expert: Expert): void
  setSkill(skill: Skill|null): void
  setText(text: string): void
  setImage(url: string): void
  addToolCall(toolCall: LlmChunkTool): void
  clearToolCalls(): void
  isVideo(): boolean
  delete(): void
  updateContent(newContent: string): void
}

export type CustomInstruction = {
  id: string
  label: string
  instructions: string
}

export interface Chat {
  uuid: string
  title?: string
  createdAt: number
  lastModified: number
  engine?: string
  model?: string
  instructions?: string
  disableStreaming: boolean
  tools: ToolSelection
  locale?: string
  docrepos?: string[]
  modelOpts?: LlmModelOpts
  messages: Message[]
  temporary: boolean
  patchFromJson(jsonChat: any): boolean
  disableTools(): void
  enableAllTools(): void
  setEngineModel(engine: string, model: string): void
  initTitle(): void
  hasTitle(): boolean
  hasMessages(): boolean
  addMessage(message: Message): void
  deleteMessagesStarting(message: Message): void
  fork(message: Message): Chat
  lastMessage(): Message
  subtitle(): string
  delete(): void
}

export type Folder = {
  id: string
  name: string
  chats: string[]
  defaults?: {
    engine: string
    model: string
    disableStreaming: boolean
    tools: ToolSelection
    instructions?: string
    locale?: string
    docrepos?: string[]
    expert?: string
    modelOpts?: LlmModelOpts
  }
}

export type History = {
  version: number
  folders: Folder[]
  chats: Chat[]
  quickPrompts: string[]
  //padPrompts: string[]
}

export type Command = {
  id: string,
  type: 'system' | 'user',
  icon: string,
  label?: string,
  action: 'chat_window' | 'paste_below' | 'paste_in_place' | 'clipboard_copy',
  template?: string,
  shortcut: string,
  state: 'enabled' | 'disabled' | 'deleted',
  engine: string,
  model: string,
}

export const disabledShortcutKey: string = 'none'

// Electron shortcuts - handled by Electron's globalShortcut
// Cannot distinguish left/right modifiers
export type ElectronShortcut = {
  type: 'electron'
  alt?: boolean
  ctrl?: boolean
  shift?: boolean
  meta?: boolean
  key: string
}

// Native shortcuts - handled by our native key monitor
// Can distinguish left/right modifiers, always sends down/up events
export type NativeShortcut = {
  type: 'native'
  leftCommand?: boolean
  rightCommand?: boolean
  leftShift?: boolean
  rightShift?: boolean
  leftOption?: boolean
  rightOption?: boolean
  leftControl?: boolean
  rightControl?: boolean
  key?: string // optional: if omitted with single modifier, it's modifier-only
}

export type Shortcut = ElectronShortcut | NativeShortcut

export type TranscribeState = {
  transcription: string
}

export type StoreEvent = 'workspaceSwitched'

export interface Store {

  workspace: Workspace

  commands: Command[]
  experts: Expert[]
  expertCategories: ExpertCategory[]
  agents: Agent[]
  config: Configuration
  history: History
  rootFolder: Folder

  transcribeState: TranscribeState

  listeners: Record<string, CallableFunction[]>
  addListener: (event: StoreEvent, listener: CallableFunction) => void
  removeListener: (event: StoreEvent, listener: CallableFunction) => void

  isFeatureEnabled(feature: string): boolean

  saveHistory(): void
  saveSettings(): void
  load(): void
  loadWorkspace(): void
  loadSettings(): void
  loadCommands(): void
  loadExperts(): void
  loadAgents(): void
  loadHistory(): void
  initChatWithDefaults(chat: Chat): void
  addChat(chat: Chat, folderId?: string): void
  removeChat(chat: Chat): void
  addQuickPrompt(prompt: string): void
  // addPadPrompt(prompt: string): void
  // mergeHistory(chats: any[]): void
  activateWorkspace(workspaceId: string): void
  dump?(): void
}

export type ExternalApp = {
  name: string
  identifier: string
  icon: FileContents
}

export type ExpertCategory = {
  id: string
  type: 'system' | 'user'
  state: 'enabled' | 'disabled'
  name?: string
  icon?: string
}

export type Expert = {
  id: string,
  type: 'system' | 'user',
  name?: string
  prompt?: string
  description?: string
  categoryId?: string
  engine?: string
  model?: string
  docrepos?: string[]
  state: 'enabled' | 'disabled' | 'deleted',
  triggerApps: ExternalApp[]
  stats?: {
    timesUsed: number
    lastUsed?: number
  }
}

export type ExpertData = {
  categories: ExpertCategory[]
  experts: Expert[]
}

export type ComputerAction = {
  action: 'key' | 'type' | 'mouse_move' | 'left_click' | 'left_click_drag' | 'right_click' | 'middle_click' | 'double_click' | 'screenshot' | 'cursor_position'
  coordinate?: number[]
  text?: string
}

export type MemoryFact = {
  uuid: string
  content: string
}

export type MediaCreationEngine = {
  id: string
  name: string
}

export type MediaReference = {
  mimeType: string
  contents: string
}

export interface MediaCreator {
  getEngines(checkApiKey: boolean): MediaCreationEngine[]
  execute(engine: string, model: string, parameters: anyDict, reference?: MediaReference[]): Promise<any>
}

export type DesignStudioMediaType = 'image' | 'video' | 'imageEdit' | 'videoEdit'

export type OpenSettingsPayload = {
  initialTab?: string
  engine?: string
}

// ViewParams for programmatic view navigation and actions
export type ViewParams = {
  mode?: MainWindowMode
  action?: string
  [key: string]: any
}

// Specific action payloads for each view
export type DocReposViewParams = ViewParams & {
  action?: 'create' | 'search' | 'select' | 'addDocument'
  repoId?: string
  query?: string
}

export type LocalSearchResponse = {
  error?: 'captcha' | 'unknown'
  results?: LocalSearchResult[]
}

export type LocalSearchResult = {
  url: string
  title: string
  content?: string  // For PDFs/files (extracted text)
  html?: string     // For HTML pages (raw HTML)
}

declare global {
  interface Window {
    api: WindowApiShape
  }
}

export interface NetworkRequest {
  id: string
  type?: 'http' | 'websocket'
  url: string
  method: string
  headers: Record<string, string>
  postData?: string
  statusCode?: number
  statusText?: string
  responseHeaders?: Record<string, string>
  mimeType?: string
  responseBody?: string
  errorMessage?: string
  frames?: WebSocketFrame[]
  startTime: number
  endTime?: number
}

export interface WebSocketFrame {
  type: 'sent' | 'received'
  timestamp: number
  opcode: number
  mask: boolean
  payloadData: string
  payloadLength: number
}

export type TTSVoice = {
  id: string
  label: string
}
