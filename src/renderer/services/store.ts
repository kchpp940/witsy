
import { kHistoryVersion } from '@/consts'
import Chat from '@models/chat'
import features from '@root/defaults/features.json'
import { Configuration } from 'types/config'
import { Folder, History, Store, StoreEvent } from 'types/index'
import { Workspace } from 'types/workspace'
import { reactive } from 'vue'
import { loadAgents } from './agents'
import { loadCommands } from './commands'
import LlmFactory, { ILlmManager } from './llms/llm'
import LlmManager from './llms/manager'
import { workspaceSwitcher } from './workspace'

export { kDefaultWorkspaceId, kMediaChatId } from '@/consts'
export const kReferenceParamValue = '<media>'

let settingsListenerRegistered = false
let historyListenerRegistered = false

export const resetStoreListeners = () => {
  settingsListenerRegistered = false
  historyListenerRegistered = false
}

export const store: Store = reactive({

  config: {} as Configuration,
  workspace: {} as Workspace,
  commands: [],
  experts: [],
  expertCategories: [],
  agents: [],
  history: null,
  listeners: {},
  
  rootFolder: {
    id: 'root',
    name: 'Unsorted',
    chats: null
  } as Folder,

  transcribeState: {
    transcription: ''
  },

  isFeatureEnabled(feature: string): boolean {
    const tokens = feature.split('.')
    let current = (features as Record<string, any>)[tokens[0]]
    for (let i=1; i<tokens.length; i++) {
      current = current?.[tokens[i]]
    }
    return current !== false
  },

  addListener: (event: StoreEvent, listener: CallableFunction): void => {
    if (!store.listeners[event]) {
      store.listeners[event] = []
    }
    store.listeners[event].push(listener)
  },

  removeListener: (event: StoreEvent, listener: CallableFunction): void => {
    if (!store.listeners[event]) return
    store.listeners[event] = store.listeners[event].filter(l => l !== listener)
  },

  activateWorkspace: async (workspaceId: string): Promise<void> => {
    const success = await workspaceSwitcher.switchWorkspace(workspaceId)
    if (success) {
      for (const listener of store.listeners['workspaceSwitched'] || []) {
        listener()
      }
    }
  },

  loadWorkspace: (): void => {
    loadWorkspace()
  },

  loadSettings: (): void => {

    loadSettings()
    loadWorkspace()

    const llmManager = LlmFactory.manager(store.config) as LlmManager
    llmManager.checkModelsCapabilities()

    if (!settingsListenerRegistered) {
      settingsListenerRegistered = true
      window.api._on('file-modified', (file) => {
        if (file === 'settings') {
          loadSettings()
        } else if (file === 'commands') {
          loadCommands()
        } else if (file === 'experts') {
          void store.loadExperts()
        } else if (file === 'agents') {
          loadAgents()
        }
      })
    }

  },

  loadHistory: (): void => {

    loadHistory()

    if (!historyListenerRegistered) {
      historyListenerRegistered = true
      window.api._on('file-modified', (file) => {
        if (file === 'history') {
          mergeHistory(window.api.history.load(store.config.workspaceId))
        }
      })
    }

  },

  loadCommands: (): void => {
    loadCommands()
  },

  loadExperts: async (): Promise<void> => {
    store.experts = window.api.experts.load(store.config.workspaceId)
    store.expertCategories = window.api.experts.loadCategories(store.config.workspaceId)
  },

  loadAgents: (): void => {
    loadAgents()
  },

  load: async (): Promise<void> => {

    store.loadSettings()
    store.loadWorkspace()
    store.loadCommands()
    store.loadHistory()
    store.loadExperts()
    store.loadAgents()

    const llmManager: ILlmManager = LlmFactory.manager(store.config)
    await llmManager.initModels()
    if (!llmManager.isEngineReady(store.config.llm.engine)) {
      for (const engine of llmManager.getChatEngines({ favorites: false })) {
        if (llmManager.isEngineReady(engine)) {
          console.log(`Selected engine not ready, selecting ${engine} as default`)
          store.config.llm.engine = engine
          break
        }
      }
    }

  },

  saveSettings: (): void => {
    window.api.config.save(JSON.parse(JSON.stringify(store.config)))
  },

  initChatWithDefaults(chat: Chat): void {

    const defaults = store.config.llm.defaults.find(d => d.engine === chat.engine && d.model === chat.model)
    if (defaults) {
      chat.disableStreaming = defaults.disableStreaming
      chat.tools = defaults.tools !== undefined ? defaults.tools : (defaults.disableTools ? [] : null)
      chat.locale = defaults.locale || chat.locale
      chat.instructions = defaults.instructions || chat.instructions
      chat.modelOpts = defaults.modelOpts
    } else {
      chat.disableStreaming = false
      chat.tools = store.config.engines[chat.engine]?.disableTools ? [] : null
      chat.locale = chat.locale || null
      chat.instructions = chat.instructions || null
      chat.modelOpts = undefined
    }
  },

  addChat: (chat: Chat, folderId?: string): void => {

    if (folderId) {
      const folder = store.history.folders.find((f) => f.id === folderId)
      if (folder) {
        folder.chats.push(chat.uuid)
      }
    }

    store.history.chats.push(chat)
    store.saveHistory()

  },

  removeChat: (chat: Chat): void => {

    for (const folder of store.history.folders) {
      folder.chats = folder.chats.filter((id) => id !== chat.uuid)
    }

    store.history.chats = store.history.chats.filter((c) => c.uuid !== chat.uuid)
    store.saveHistory()

  },

  addQuickPrompt: (prompt: string): void => {
    if (prompt.trim().length === 0) return
    store.history.quickPrompts = store.history.quickPrompts.filter((p) => p !== prompt)
    store.history.quickPrompts.push(prompt)
    store.history.quickPrompts = store.history.quickPrompts.slice(-100)
    store.saveHistory()
  },

  saveHistory: (): void => {

    try {

      if (store.history.version > kHistoryVersion) {
        return
      }

      const history = {
        version: store.history.version,
        folders: JSON.parse(JSON.stringify(store.history.folders)),
        chats: JSON.parse(JSON.stringify(store.history.chats)).filter((chat: Chat) => {
          return chat.messages.length > 1 || store.history.folders.find((folder) => folder.chats.includes(chat.uuid))
        }),
        quickPrompts: JSON.parse(JSON.stringify(store.history.quickPrompts || [])),
      }
      for (const chat of history.chats) {
        for (const message of chat.messages) {
          for (const attachment of message.attachments) {
            attachment.content = null
          }
        }
      }
      
      window.api.history.save(store.config.workspaceId, history)
  
    } catch (error) {
      console.log('Error saving history data', error)
    }
  
  },
  
  dump: (): void => {
    console.dir(JSON.parse(JSON.stringify(store.config)))
  },

})

const loadSettings = (): void => {
  const updated = window.api.config.load()
  const newKeys = Object.keys(updated)
  const obsoleteKeys = Object.keys(store.config).filter((key) => !newKeys.includes(key))
  for (const key of obsoleteKeys) {
    // @ts-expect-error direct key access
    delete store.config[key]
  }
  for (const key of Object.keys(updated)) {
    // @ts-expect-error direct key access
    store.config[key] = updated[key]
  }
}

const loadWorkspace = (): void => {
  const loaded = window.api.workspace.load(store.config.workspaceId)
  if (loaded) {
    store.workspace = loaded
  } else {
    store.workspace = {
      uuid: store.config.workspaceId,
      name: 'Default Workspace'
    }
  }
}

const loadHistory = (): void => {

  try {

    store.history = { version: undefined, folders: [], chats: [], quickPrompts: [] }

    const history = window.api.history.load(store.config.workspaceId)
    if (history.version > kHistoryVersion) {
      store.history.version = history.version
      return
    }

    store.history.version = history.version
    store.history.folders = history.folders || []
    store.history.quickPrompts = history.quickPrompts || []
    for (const jsonChat of history.chats) {
      const chat = Chat.fromJson(jsonChat)
      store.history.chats.push(chat)
    }

  } catch (error) {
    if (error.code !== 'ENOENT') {
      console.log('Error retrieving history data', error)
    }
  }

}

const mergeHistory = (jsonHistory: History): void => {

  if (!store.history) {
    return
  }

  store.history.folders = jsonHistory.folders || []
  store.history.quickPrompts = jsonHistory.quickPrompts || []
  
  const currentIds = store.history.chats.map((chat) => chat.uuid)
  const newIds = jsonHistory.chats.map((chat) => chat.uuid)

  const deletedIds = currentIds.filter((id) => !newIds.includes(id))
  if (deletedIds.length > 0) {
    store.history.chats = store.history.chats.filter((chat) => !deletedIds.includes(chat.uuid))
  }

  const addedIds = newIds.filter((id) => !currentIds.includes(id))
  for (const addedId of addedIds) {
    const chat = Chat.fromJson(jsonHistory.chats.find((chat) => chat.uuid === addedId))
    store.history.chats.push(chat)
  }

  for (const chat of store.history.chats) {
    const jsonChat = jsonHistory.chats.find((c) => c.uuid === chat.uuid)
    if (jsonChat) {
      chat.patchFromJson(jsonChat)
    }
  }

}
