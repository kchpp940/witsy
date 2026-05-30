
import { kHistoryVersion } from '@/consts'
import Chat from '@models/chat'
import features from '@root/defaults/features.json'
import Dialog from '@renderer/utils/dialog'
import { Configuration } from 'types/config'
import { Folder, History, MigratableItem, MigratableItemType, SettingsEditState, Store, StoreEvent, WorkspaceMigrationPlan, WorkspaceSwitchPendingItem, WorkspaceSwitchState } from 'types/index'
import { Workspace } from 'types/workspace'
import { reactive } from 'vue'
import { loadAgents } from './agents'
import { loadCommands } from './commands'
import { t } from './i18n'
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

  activeChatBinding: {
    chatId: null,
    agentId: null,
    agentName: null,
    docrepoIds: [],
    docrepoNames: [],
    hasWebappTools: false,
    webappNames: [],
  },

  settingsEditState: {
    sidebarWebapp: false,
    experts: false,
    commands: false,
    agents: false,
    engines: false,
    general: false,
    plugins: false,
    features: false,
    about: false,
  },

  lastMigrationPlan: null,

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

  updateActiveChatBinding: (chatId: string | null): void => {
    if (!chatId || !store.history?.chats) {
      store.activeChatBinding = {
        chatId: null,
        agentId: null,
        agentName: null,
        docrepoIds: [],
        docrepoNames: [],
        hasWebappTools: false,
        webappNames: [],
      }
      return
    }

    const chat = store.history.chats.find((c: Chat) => c.uuid === chatId)
    if (!chat) return

    const binding = {
      chatId,
      agentId: null as string | null,
      agentName: null as string | null,
      docrepoIds: [] as string[],
      docrepoNames: [] as string[],
      hasWebappTools: false,
      webappNames: [] as string[],
    }

    const lastMessage = chat.lastMessage()
    if (lastMessage?.agentId) {
      const agent = store.agents.find((a: any) => a.uuid === lastMessage.agentId)
      binding.agentId = lastMessage.agentId
      binding.agentName = agent?.name || lastMessage.agentId
    }

    if (chat.docrepos?.length) {
      binding.docrepoIds = [...chat.docrepos]
      const allDocRepos = window.api.docrepo?.list(store.config.workspaceId) || []
      binding.docrepoNames = chat.docrepos.map((id: string) => {
        const docrepo = allDocRepos.find((d: any) => d.uuid === id)
        return docrepo?.name || id
      })
    }

    const webappToolNames: string[] = []
    for (const msg of chat.messages) {
      if (msg.toolCalls?.length) {
        for (const tc of msg.toolCalls) {
          if (tc.function?.startsWith('webapp_')) {
            const webappId = tc.function.replace('webapp_', '')
            const webapp = store.workspace.webapps?.find((w: any) => w.id === webappId)
            const name = webapp?.name || webappId
            if (!webappToolNames.includes(name)) {
              webappToolNames.push(name)
            }
          }
        }
      }
    }
    binding.hasWebappTools = webappToolNames.length > 0
    binding.webappNames = webappToolNames

    store.activeChatBinding = binding
  },

  setSettingsEditState: (key: keyof SettingsEditState, value: boolean): void => {
    (store.settingsEditState as any)[key] = value
  },

  checkWorkspaceSwitchState: (): WorkspaceSwitchState => {
    const pendingItems: WorkspaceSwitchPendingItem[] = []

    if (store.activeChatBinding.agentId) {
      pendingItems.push({
        type: 'agent',
        name: store.activeChatBinding.agentName || store.activeChatBinding.agentId,
        detail: t('workspace.switch.pendingDetail.agent'),
      })
    }

    if (store.activeChatBinding.docrepoIds.length) {
      for (const name of store.activeChatBinding.docrepoNames) {
        pendingItems.push({
          type: 'docrepo',
          name,
          detail: t('workspace.switch.pendingDetail.docrepo'),
        })
      }
    }

    if (store.activeChatBinding.hasWebappTools) {
      for (const name of store.activeChatBinding.webappNames) {
        pendingItems.push({
          type: 'webapp',
          name,
          detail: t('workspace.switch.pendingDetail.webapp'),
        })
      }
    }

    if (store.history?.chats) {
      const unsavedChats = store.history.chats.filter(
        (chat: Chat) => chat.temporary === false && chat.messages.length > 1
      )
      for (const chat of unsavedChats.slice(0, 3)) {
        pendingItems.push({
          type: 'chat',
          name: chat.title || t('workspace.switch.unnamedChat'),
          detail: t('workspace.switch.pendingDetail.chat'),
        })
      }
      if (unsavedChats.length > 3) {
        pendingItems.push({
          type: 'chat',
          name: t('workspace.switch.moreChats', { count: unsavedChats.length - 3 }),
        })
      }
    }

    const settingsWithEdits: string[] = []
    if (store.settingsEditState.sidebarWebapp) settingsWithEdits.push(t('workspace.switch.settingsLabel.webapp'))
    if (store.settingsEditState.experts) settingsWithEdits.push(t('workspace.switch.settingsLabel.experts'))
    if (store.settingsEditState.commands) settingsWithEdits.push(t('workspace.switch.settingsLabel.commands'))
    if (store.settingsEditState.agents) settingsWithEdits.push(t('workspace.switch.settingsLabel.agents'))
    if (store.settingsEditState.engines) settingsWithEdits.push(t('workspace.switch.settingsLabel.engines'))
    if (store.settingsEditState.general) settingsWithEdits.push(t('workspace.switch.settingsLabel.general'))
    if (store.settingsEditState.plugins) settingsWithEdits.push(t('workspace.switch.settingsLabel.plugins'))

    for (const name of settingsWithEdits) {
      pendingItems.push({
        type: 'settings',
        name,
        detail: t('workspace.switch.pendingDetail.settings'),
      })
    }

    return {
      hasPendingItems: pendingItems.length > 0,
      pendingItems,
      hasUnsavedChat: pendingItems.some(i => i.type === 'chat'),
      hasActiveAgents: pendingItems.some(i => i.type === 'agent'),
      hasActiveDocRepos: pendingItems.some(i => i.type === 'docrepo'),
      hasActiveWebapps: pendingItems.some(i => i.type === 'webapp'),
      hasUnsavedSettings: pendingItems.some(i => i.type === 'settings'),
    }
  },

  resetWorkspaceSwitchState: (): void => {
    store.activeChatBinding = {
      chatId: null,
      agentId: null,
      agentName: null,
      docrepoIds: [],
      docrepoNames: [],
      hasWebappTools: false,
      webappNames: [],
    }
    for (const key of Object.keys(store.settingsEditState) as (keyof SettingsEditState)[]) {
      (store.settingsEditState as any)[key] = false
    }
  },

  getMigratedId: (type: MigratableItemType, sourceId: string): { targetId: string | null; discarded: boolean; hasMatch: boolean } => {
    if (!store.lastMigrationPlan?.items) {
      return { targetId: null, discarded: false, hasMatch: false }
    }

    const item = store.lastMigrationPlan.items.find(
      (i: MigratableItem) => i.type === type && i.sourceId === sourceId
    )

    if (!item) {
      return { targetId: null, discarded: false, hasMatch: false }
    }

    return {
      targetId: item.willBeDiscarded ? null : (item.targetId || sourceId),
      discarded: item.willBeDiscarded,
      hasMatch: item.hasMatch,
    }
  },

  buildMigrationPlan: (targetWorkspaceId: string): WorkspaceMigrationPlan => {
    const items: MigratableItem[] = []

    const sourceAgents = store.agents
    const targetAgents = window.api.agents.list(targetWorkspaceId)
    if (store.activeChatBinding.agentId) {
      const sourceAgent = sourceAgents.find((a: any) => a.uuid === store.activeChatBinding.agentId)
      if (sourceAgent) {
        const targetAgent = targetAgents.find((a: any) => 
          a.name && sourceAgent.name && a.name.toLowerCase() === sourceAgent.name.toLowerCase()
        )
        items.push({
          type: 'agent',
          sourceId: sourceAgent.uuid,
          sourceName: sourceAgent.name,
          targetId: targetAgent?.uuid,
          targetName: targetAgent?.name,
          hasMatch: !!targetAgent,
          action: targetAgent ? 'auto' : 'keep',
          willBeDiscarded: false,
        })
      }
    }

    const sourceDocRepos = window.api.docrepo?.list(store.config.workspaceId) || []
    const targetDocRepos = window.api.docrepo?.list(targetWorkspaceId) || []
    for (const docrepoId of store.activeChatBinding.docrepoIds) {
      const sourceDocRepo = sourceDocRepos.find((d: any) => d.uuid === docrepoId)
      if (sourceDocRepo) {
        const targetDocRepo = targetDocRepos.find((d: any) => 
          d.name && sourceDocRepo.name && d.name.toLowerCase() === sourceDocRepo.name.toLowerCase()
        )
        items.push({
          type: 'docrepo',
          sourceId: sourceDocRepo.uuid,
          sourceName: sourceDocRepo.name,
          targetId: targetDocRepo?.uuid,
          targetName: targetDocRepo?.name,
          hasMatch: !!targetDocRepo,
          action: targetDocRepo ? 'auto' : 'keep',
          willBeDiscarded: false,
        })
      }
    }

    const targetWorkspace = window.api.workspace.load(targetWorkspaceId)
    const targetWebapps = targetWorkspace?.webapps || []
    for (const webappName of store.activeChatBinding.webappNames) {
      const targetWebapp = targetWebapps.find((w: any) => 
        w.name && w.name.toLowerCase() === webappName.toLowerCase()
      )
      items.push({
        type: 'webapp',
        sourceId: webappName,
        sourceName: webappName,
        targetId: targetWebapp?.id,
        targetName: targetWebapp?.name,
        hasMatch: !!targetWebapp,
        action: targetWebapp ? 'auto' : 'keep',
        willBeDiscarded: false,
      })
    }

    return {
      items,
      hasMigratableItems: items.length > 0,
      hasAutoMatches: items.some(i => i.hasMatch),
      hasKeepCandidates: items.some(i => !i.hasMatch),
    }
  },

  applyMigration: (migrationPlan: WorkspaceMigrationPlan, targetWorkspaceId: string): void => {
    const targetWorkspace = window.api.workspace.load(targetWorkspaceId)
    if (!targetWorkspace || !store.history?.chats) return

    for (const chat of store.history.chats) {
      for (const item of migrationPlan.items) {
        if (item.willBeDiscarded) continue

        if (item.type === 'agent') {
          for (const msg of chat.messages) {
            if (msg.agentId === item.sourceId && item.targetId) {
              msg.agentId = item.targetId
            }
          }
        } else if (item.type === 'docrepo') {
          if (chat.docrepos) {
            const idx = chat.docrepos.indexOf(item.sourceId)
            if (idx !== -1 && item.targetId) {
              chat.docrepos[idx] = item.targetId
            }
          }
        } else if (item.type === 'webapp') {
          for (const msg of chat.messages) {
            if (msg.toolCalls) {
              for (const tc of msg.toolCalls) {
                if (tc.function === `webapp_${item.sourceId}` && item.targetId) {
                  tc.function = `webapp_${item.targetId}`
                }
              }
            }
          }
        }
      }
    }
  },

  confirmWorkspaceSwitch: async (targetWorkspaceId: string): Promise<{ confirmed: boolean; migrationPlan: WorkspaceMigrationPlan | null }> => {
    if (targetWorkspaceId === store.config.workspaceId) {
      return { confirmed: false, migrationPlan: null }
    }

    const state = store.checkWorkspaceSwitchState()
    const migrationPlan = store.buildMigrationPlan(targetWorkspaceId)

    if (!state.hasPendingItems && !migrationPlan.hasMigratableItems) {
      return { confirmed: true, migrationPlan: null }
    }

    const pendingItemsHtml = state.pendingItems.length ? state.pendingItems.map(item => {
      const icon = item.type === 'chat' ? '💬' :
                   item.type === 'agent' ? '🤖' :
                   item.type === 'docrepo' ? '📚' :
                   item.type === 'webapp' ? '🌐' : '⚙️'
      const detail = item.detail ? `<span style="color: var(--dimmed-text-color); font-size: 0.85rem;"> - ${item.detail}</span>` : ''
      return `<li style="margin-bottom: 0.5rem;">${icon} <strong>${item.name}</strong>${detail}</li>`
    }).join('') : ''

    const migrationItemsHtml = migrationPlan.hasMigratableItems ? migrationPlan.items.map(item => {
      const icon = item.type === 'agent' ? '🤖' : item.type === 'docrepo' ? '📚' : '🌐'
      const status = item.hasMatch 
        ? `<span style="color: var(--color-success);">✓ ${t('workspace.migration.autoMatch', { name: item.targetName })}</span>`
        : `<span style="color: var(--color-warning);">⚠ ${t('workspace.migration.noMatch')}</span>`
      return `<li style="margin-bottom: 0.5rem;">${icon} <strong>${item.sourceName}</strong> - ${status}</li>`
    }).join('') : ''

    const html = `
      <p style="text-align: left;">${t('workspace.switch.description')}</p>
      ${pendingItemsHtml ? `<ul style="text-align: left; margin: 1rem 0; padding-left: 1.5rem; list-style: none;">${pendingItemsHtml}</ul>` : ''}
      ${migrationPlan.hasMigratableItems ? `
        <p style="text-align: left; margin-top: 1rem; font-weight: var(--font-weight-medium);">${t('workspace.migration.title')}</p>
        <ul style="text-align: left; margin: 0.5rem 0; padding-left: 1.5rem; list-style: none;">
          ${migrationItemsHtml}
        </ul>
      ` : ''}
      <p style="color: var(--color-error); font-size: 0.9rem; text-align: left; margin-top: 1rem;">${t('workspace.switch.warning')}</p>
    `

    const hasUnmatchedItems = migrationPlan.items.some(i => !i.hasMatch)

    const result = await Dialog.show({
      title: t('workspace.switch.title'),
      html,
      showCancelButton: true,
      showDenyButton: hasUnmatchedItems,
      confirmButtonText: hasUnmatchedItems ? t('workspace.migration.keepRefs') : t('workspace.switch.confirm'),
      denyButtonText: hasUnmatchedItems ? t('workspace.migration.discardRefs') : undefined,
      cancelButtonText: t('common.cancel'),
      customClass: {
        popup: 'workspace-switch-dialog',
      },
    })

    if (!result.isConfirmed && !result.isDenied) {
      return { confirmed: false, migrationPlan: null }
    }

    if (result.isDenied) {
      for (const item of migrationPlan.items) {
        if (!item.hasMatch) {
          item.willBeDiscarded = true
          item.action = 'discard'
        }
      }
    }

    return { confirmed: true, migrationPlan }
  },

  activateWorkspace: async (workspaceId: string): Promise<boolean> => {

    if (workspaceId === store.config.workspaceId) {
      return false
    }

    const result = await store.confirmWorkspaceSwitch(workspaceId)
    if (!result.confirmed) {
      return false
    }

    // Save migration plan before clearing state - UI components will read this in workspaceSwitched
    store.lastMigrationPlan = result.migrationPlan

    // Save chats that need migration before clearing state
    const chatsToMigrate = result.migrationPlan?.hasMigratableItems 
      ? JSON.parse(JSON.stringify(store.history?.chats || []))
      : []

    // Clear current workspace state BEFORE updating workspaceId
    store.history = { version: undefined, folders: [], chats: [], quickPrompts: [] }
    store.agents = []
    store.experts = []
    store.expertCategories = []
    store.commands = []

    // Reset UI tracking state
    store.resetWorkspaceSwitchState()

    // update settings - only change workspaceId AFTER confirmation
    store.config.workspaceId = workspaceId
    store.saveSettings()

    // reload data for the new workspace
    store.loadWorkspace()
    store.loadHistory()
    store.loadExperts()
    store.loadAgents()
    store.loadCommands()

    // Apply migration if needed
    if (result.migrationPlan && chatsToMigrate.length > 0) {
      const migrationPlan = result.migrationPlan

      // Apply migration to the saved chats
      for (const chat of chatsToMigrate) {
        for (const item of migrationPlan.items) {
          if (item.willBeDiscarded) continue

          if (item.type === 'agent') {
            for (const msg of chat.messages) {
              if (msg.agentId === item.sourceId) {
                msg.agentId = item.targetId || item.sourceId
              }
            }
          } else if (item.type === 'docrepo') {
            if (chat.docrepos) {
              const idx = chat.docrepos.indexOf(item.sourceId)
              if (idx !== -1) {
                chat.docrepos[idx] = item.targetId || item.sourceId
              }
            }
          } else if (item.type === 'webapp') {
            for (const msg of chat.messages) {
              if (msg.toolCalls) {
                for (const tc of msg.toolCalls) {
                  if (tc.function === `webapp_${item.sourceId}`) {
                    tc.function = item.targetId ? `webapp_${item.targetId}` : tc.function
                  }
                }
              }
            }
          }
        }
      }

      // Merge migrated chats into new workspace history
      if (store.history.chats) {
        for (const migratedChat of chatsToMigrate) {
          const existingIdx = store.history.chats.findIndex((c: any) => c.uuid === migratedChat.uuid)
          if (existingIdx !== -1) {
            store.history.chats[existingIdx] = migratedChat
          } else {
            store.history.chats.push(migratedChat)
          }
        }
        store.saveHistory()
      }
    }

    // notify listeners
    for (const listener of store.listeners['workspaceSwitched'] || []) {
      listener()
    }

    // Clear migration plan after all components have had time to process
    setTimeout(() => {
      store.lastMigrationPlan = null
    }, 100)

    return true
  },

  loadWorkspace: (): void => {
    loadWorkspace()
  },

  loadSettings: (): void => {

    // load settings
    loadSettings()
    loadWorkspace()

    // we need to check the model list versions
    const llmManager = LlmFactory.manager(store.config) as LlmManager
    llmManager.checkModelsCapabilities()

    // subscribe to file changes (only once)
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

    // load history
    loadHistory()

    // subscribe to file changes (only once)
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

const loadWorkspace = (): void => {
  const loaded = window.api.workspace.load(store.config.workspaceId)
  if (loaded) {
    store.workspace = loaded
  } else {
    // Initialize default workspace if none exists
    store.workspace = {
      uuid: store.config.workspaceId,
      name: 'Default Workspace'
    }
  }
}

const loadHistory = (): void => {

  try {

    // reset
    store.history = { version: undefined, folders: [], chats: [], quickPrompts: [], /*padPrompts: []*/ }

    // load and check version
    const history = window.api.history.load(store.config.workspaceId)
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
