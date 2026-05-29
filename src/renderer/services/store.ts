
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

export { kDefaultWorkspaceId, kMediaChatId } from '@/consts'
export const kReferenceParamValue = '<media>'

// Flags to ensure IPC listeners are only registered once
let settingsListenerRegistered = false
let historyListenerRegistered = false

// Reset function for testing - allows re-registration of listeners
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

    // Clear all workspace-scoped data FIRST to prevent cross-workspace contamination
    store.workspace = {} as Workspace
    store.history = { version: undefined, folders: [], chats: [], quickPrompts: [] }
    store.experts = []
    store.expertCategories = []
    store.agents = []
    store.commands = []
    store.rootFolder = { id: 'root', name: 'Unsorted', chats: null } as Folder

    // Update settings with new workspaceId
    store.config.workspaceId = workspaceId
    store.saveSettings()

    // Reload data for the new workspace with explicit workspaceId parameter
    store.loadWorkspace(workspaceId)
    store.loadHistory(workspaceId)
    store.loadExperts(workspaceId)
    store.loadAgents(workspaceId)
    store.loadCommands(workspaceId)

    // Notify listeners after data is fully loaded
    for (const listener of store.listeners['workspaceSwitched'] || []) {
      listener()
    }
  },

  loadWorkspace: (workspaceId?: string): void => {
    const id = workspaceId ?? store.config.workspaceId
    loadWorkspace(id)
  },

  loadSettings: (): void => {

    // load settings
    loadSettings()
    loadWorkspace(store.config.workspaceId)

    // we need to check the model list versions
    const llmManager = LlmFactory.manager(store.config) as LlmManager
    llmManager.checkModelsCapabilities()

    // subscribe to file changes (only once)
    if (!settingsListenerRegistered) {
      settingsListenerRegistered = true
      window.api._on('file-modified', (file) => {
        // Always use the latest workspaceId from store.config
        const currentWorkspaceId = store.config.workspaceId
        if (file === 'settings') {
          loadSettings()
        } else if (file === 'commands') {
          loadCommands(currentWorkspaceId)
        } else if (file === 'experts') {
          void store.loadExperts(currentWorkspaceId)
        } else if (file === 'agents') {
          loadAgents(currentWorkspaceId)
        }
      })
    }

  },

  loadHistory: (workspaceId?: string): void => {
    const id = workspaceId ?? store.config.workspaceId

    // load history
    loadHistory(id)

    // subscribe to file changes (only once)
    if (!historyListenerRegistered) {
      historyListenerRegistered = true
      window.api._on('file-modified', (file) => {
        if (file === 'history') {
          // Always use the latest workspaceId from store.config
          mergeHistory(window.api.history.load(store.config.workspaceId))
        }
      })
    }

  },

  loadCommands: (workspaceId?: string): void => {
    const id = workspaceId ?? store.config.workspaceId
    loadCommands(id)
  },

  loadExperts: async (workspaceId?: string): Promise<void> => {
    const id = workspaceId ?? store.config.workspaceId
    store.experts = window.api.experts.load(id)
    store.expertCategories = window.api.experts.loadCategories(id)
  },

  loadAgents: (workspaceId?: string): void => {
    const id = workspaceId ?? store.config.workspaceId
    loadAgents(id)
  },

  load: async (): Promise<void> => {

    //perf
    //const start = Date.now()

    // load data
    store.loadSettings()
    store.loadWorkspace()
    store.loadCommands()
    store.loadHistory()
    store.loadExperts()
    store.loadAgents()

    // load models and select valid engine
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

    // perf
    //console.log(`Store loaded in ${Date.now() - start}ms`)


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

    // add to folder
    if (folderId) {
      const folder = store.history.folders.find((f) => f.id === folderId)
      if (folder) {
        folder.chats.push(chat.uuid)
      }
    }

    // add to history
    store.history.chats.push(chat)
    store.saveHistory()

  },

  removeChat: (chat: Chat): void => {

    // remove from folders
    for (const folder of store.history.folders) {
      folder.chats = folder.chats.filter((id) => id !== chat.uuid)
    }

    // remove from history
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

  // addPadPrompt: (prompt: string): void => {
  //   store.history.padPrompts = store.history.padPrompts.filter((p) => p !== prompt)
  //   store.history.padPrompts.push(prompt)
  //   store.history.padPrompts = store.history.padPrompts.slice(-100)
  //   store.saveHistory()
  // },

  saveHistory: (): void => {

    try {

      // do not overwrite newer version
      if (store.history.version > kHistoryVersion) {
        return
      }

      // we need to srip attachment contents
      const history = {
        version: store.history.version,
        folders: JSON.parse(JSON.stringify(store.history.folders)),
        chats: JSON.parse(JSON.stringify(store.history.chats)).filter((chat: Chat) => {
          return chat.messages.length > 1 || store.history.folders.find((folder) => folder.chats.includes(chat.uuid))
        }),
        quickPrompts: JSON.parse(JSON.stringify(store.history.quickPrompts || [])),
        //padPrompts: JSON.parse(JSON.stringify(store.history.padPrompts || [])),
      }
      for (const chat of history.chats) {
        for (const message of chat.messages) {
          for (const attachment of message.attachments) {
            attachment.content = null
          }
        }
      }
      
      // save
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
  
  // we don't want to reassign store.config
  // as others are referencing it directly
  // so we update locally instead
  // in store.test.ts: expect(store.config).toBe(backup)
  // checks exactly for that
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

const loadWorkspace = (workspaceId: string): void => {
  const loaded = window.api.workspace.load(workspaceId)
  if (loaded) {
    store.workspace = loaded
  } else {
    // Initialize default workspace if none exists
    store.workspace = {
      uuid: workspaceId,
      name: 'Default Workspace'
    }
  }
}

const loadHistory = (workspaceId: string): void => {

  try {

    // reset
    store.history = { version: undefined, folders: [], chats: [], quickPrompts: [], /*padPrompts: []*/ }

    // load and check version
    const history = window.api.history.load(workspaceId)
    if (history.version > kHistoryVersion) {
      store.history.version = history.version
      return
    }

    // update local
    store.history.version = history.version
    store.history.folders = history.folders || []
    store.history.quickPrompts = history.quickPrompts || []
    //store.history.padPrompts = history.padPrompts || []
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

// 
const mergeHistory = (jsonHistory: History): void => {

  // only if loaded
  if (!store.history) {
    return
  }

  // overwrite folders and prompts
  store.history.folders = jsonHistory.folders || []
  store.history.quickPrompts = jsonHistory.quickPrompts || []
  //store.history.padPrompts = jsonHistory.padPrompts || []
  
  // get the current ids and new ids
  const currentIds = store.history.chats.map((chat) => chat.uuid)
  const newIds = jsonHistory.chats.map((chat) => chat.uuid)

  // remove deleted chats
  const deletedIds = currentIds.filter((id) => !newIds.includes(id))
  //console.log(`Deleting ${deletedIds.length} chats`)
  if (deletedIds.length > 0) {
    store.history.chats = store.history.chats.filter((chat) => !deletedIds.includes(chat.uuid))
  }

  // add the new chats
  const addedIds = newIds.filter((id) => !currentIds.includes(id))
  //console.log(`Adding ${addedIds.length} chats`)
  for (const addedId of addedIds) {
    const chat = Chat.fromJson(jsonHistory.chats.find((chat) => chat.uuid === addedId))
    store.history.chats.push(chat)
  }

  // patch the existing chats
  for (const chat of store.history.chats) {
    const jsonChat = jsonHistory.chats.find((c) => c.uuid === chat.uuid)
    if (jsonChat) {
      //console.log(`Patching chat ${chat.uuid}`)
      chat.patchFromJson(jsonChat)
    }
  }

}
