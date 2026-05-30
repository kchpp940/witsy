
import { McpHealthStatus, McpServerHealth, McpServer, McpServerWithTools, McpStatus } from 'types/mcp'
import { ToolSelection } from 'types/llm'
import { reactive, onUnmounted } from 'vue'
import { store } from '@services/store'

export interface McpStore {
  healthStatus: McpHealthStatus
  servers: McpServer[]
  status: McpStatus
  serversWithTools: McpServerWithTools[]
  initialized: boolean
  init: () => void
  loadServers: () => void
  loadStatus: () => void
  loadServersWithTools: () => Promise<void>
  reload: () => void
  getServerHealth: (serverUuid: string) => McpServerHealth | undefined
  getServersWithHealth: () => Array<McpServer & { health?: McpServerHealth }>
  findServerByToolName: (toolName: string) => McpServer | undefined
  isToolAvailable: (toolName: string) => boolean
  getAvailableToolFunctionNames: () => string[]
  removeInvalidTools: (toolSelection: ToolSelection) => ToolSelection
  hasAnyErrors: () => boolean
  getTotalFailures: () => number
  clearServerFailures: (serverUuid: string) => Promise<void>
  clearToolChanges: (serverUuid: string) => Promise<void>
  restartServer: (serverUuid: string) => Promise<boolean>
  reauthorizeServer: (serverUuid: string) => Promise<boolean>
}

let listenersRegistered = false

export const resetMcpStoreListeners = () => {
  listenersRegistered = false
}

const removeInvalidToolsFromAllLocations = (removedToolNames: string[]): void => {
  if (removedToolNames.length === 0) return

  if (store.config.prompt.tools && Array.isArray(store.config.prompt.tools)) {
    const originalLength = store.config.prompt.tools.length
    store.config.prompt.tools = store.config.prompt.tools.filter(t => !removedToolNames.includes(t))
    if (store.config.prompt.tools.length !== originalLength) {
      store.saveSettings()
    }
  }

  if (store.config.llm.defaults && Array.isArray(store.config.llm.defaults)) {
    let defaultsChanged = false
    store.config.llm.defaults.forEach(defaults => {
      if (defaults.tools && Array.isArray(defaults.tools)) {
        const originalLength = defaults.tools.length
        defaults.tools = defaults.tools.filter(t => !removedToolNames.includes(t))
        if (defaults.tools.length !== originalLength) {
          defaultsChanged = true
        }
      }
    })
    if (defaultsChanged) {
      store.saveSettings()
    }
  }

  if (store.config.mcp.servers && Array.isArray(store.config.mcp.servers)) {
    let serversChanged = false
    store.config.mcp.servers.forEach(server => {
      if (server.toolSelection && Array.isArray(server.toolSelection)) {
        const originalLength = server.toolSelection.length
        server.toolSelection = server.toolSelection.filter(t => !removedToolNames.includes(t))
        if (server.toolSelection.length !== originalLength) {
          serversChanged = true
        }
      }
      if (server.toolMappings && typeof server.toolMappings === 'object') {
        const originalKeys = Object.keys(server.toolMappings)
        Object.keys(server.toolMappings).forEach(key => {
          if (removedToolNames.includes(server.toolMappings![key])) {
            delete server.toolMappings![key]
          }
        })
        if (Object.keys(server.toolMappings).length !== originalKeys.length) {
          serversChanged = true
        }
      }
    })
    if (serversChanged) {
      store.saveSettings()
    }
  }

  if (store.agents && Array.isArray(store.agents)) {
    store.agents.forEach(agent => {
      let agentChanged = false
      if (agent.steps && Array.isArray(agent.steps)) {
        agent.steps.forEach(step => {
          if (step.tools && Array.isArray(step.tools)) {
            const originalLength = step.tools.length
            step.tools = step.tools.filter(t => !removedToolNames.includes(t))
            if (step.tools.length !== originalLength) {
              agentChanged = true
            }
          }
        })
      }
      if (agentChanged) {
        window.api.agents.save(store.config.workspaceId, JSON.parse(JSON.stringify(agent)))
      }
    })
  }
}

const handleToolChanges = (previousHealth: McpHealthStatus, newHealth: McpHealthStatus): void => {
  const removedTools: string[] = []
  let hasAddedTools = false
  let hasModifiedTools = false

  Object.keys(newHealth.servers).forEach(serverUuid => {
    const newServerHealth = newHealth.servers[serverUuid]
    const oldServerHealth = previousHealth.servers[serverUuid]

    if (!oldServerHealth) return

    newServerHealth.toolChanges.forEach(change => {
      if (change.type === 'removed' && change.toolFunction) {
        removedTools.push(change.toolFunction)
      } else if (change.type === 'added') {
        hasAddedTools = true
      } else if (change.type === 'modified') {
        hasModifiedTools = true
      }
    })
  })

  if (removedTools.length > 0) {
    removeInvalidToolsFromAllLocations(removedTools)
  }

  if (hasAddedTools || hasModifiedTools) {
    mcpStore.loadServersWithTools()
  }
}

export const mcpStore: McpStore = reactive({
  healthStatus: {
    servers: {},
    lastUpdated: 0
  },
  servers: [],
  status: { servers: [], logs: {} },
  serversWithTools: [],
  initialized: false,

  init: () => {
    if (mcpStore.initialized) return

    mcpStore.loadServers()
    mcpStore.loadStatus()
    mcpStore.healthStatus = window.api.mcp.getHealthStatus()

    if (!listenersRegistered) {
      listenersRegistered = true
      window.api._on('mcp-health-updated', (status: McpHealthStatus) => {
        const previousHealth = mcpStore.healthStatus
        mcpStore.healthStatus = status
        handleToolChanges(previousHealth, status)
      })
      window.api._on('mcp-servers-updated', () => {
        mcpStore.loadServers()
        mcpStore.loadStatus()
        mcpStore.loadServersWithTools()
      })
    }

    mcpStore.initialized = true
  },

  loadServers: () => {
    mcpStore.servers = window.api.mcp.getServers()
  },

  loadStatus: () => {
    mcpStore.status = window.api.mcp.getStatus()
  },

  loadServersWithTools: async () => {
    mcpStore.serversWithTools = await window.api.mcp.getAllServersWithTools()
  },

  reload: () => {
    mcpStore.loadServers()
    mcpStore.loadStatus()
    mcpStore.healthStatus = window.api.mcp.getHealthStatus()
    mcpStore.loadServersWithTools()
  },

  getServerHealth: (serverUuid: string) => {
    return mcpStore.healthStatus.servers[serverUuid]
  },

  getServersWithHealth: () => {
    return mcpStore.servers.map(server => ({
      ...server,
      health: mcpStore.healthStatus.servers[server.uuid || '']
    }))
  },

  findServerByToolName: (toolName: string) => {
    const serverWithTools = mcpStore.serversWithTools.find(s =>
      s.tools.some(t => t.function === toolName || t.name === toolName)
    )
    if (serverWithTools) {
      return mcpStore.servers.find(s => s.uuid === serverWithTools.uuid)
    }
    return undefined
  },

  isToolAvailable: (toolName: string) => {
    return mcpStore.serversWithTools.some(s =>
      s.tools.some(t => t.function === toolName || t.name === toolName)
    )
  },

  getAvailableToolFunctionNames: () => {
    return mcpStore.serversWithTools.flatMap(s => s.tools.map(t => t.function))
  },

  removeInvalidTools: (toolSelection: ToolSelection) => {
    if (!toolSelection || !Array.isArray(toolSelection)) {
      return toolSelection
    }
    const availableNames = mcpStore.getAvailableToolFunctionNames()
    return toolSelection.filter(t => availableNames.includes(t))
  },

  hasAnyErrors: () => {
    return Object.values(mcpStore.healthStatus.servers).some(
      health => health.connectionStatus === 'error' || health.recentFailures.length > 0
    )
  },

  getTotalFailures: () => {
    return Object.values(mcpStore.healthStatus.servers).reduce(
      (total, health) => total + health.recentFailures.length, 0
    )
  },

  clearServerFailures: async (serverUuid: string) => {
    await window.api.mcp.clearServerFailures(serverUuid)
  },

  clearToolChanges: async (serverUuid: string) => {
    await window.api.mcp.clearToolChanges(serverUuid)
  },

  restartServer: async (serverUuid: string) => {
    return await window.api.mcp.restartServer(serverUuid)
  },

  reauthorizeServer: async (serverUuid: string) => {
    const server = mcpStore.servers.find(s => s.uuid === serverUuid)
    if (!server || !server.oauth) {
      return false
    }

    try {
      const oauthCheck = await window.api.mcp.detectOAuth(server.type as 'http' | 'sse', server.url, server.headers || {})
      if (!oauthCheck.requiresOAuth) {
        return true
      }

      const oauthResult = await window.api.mcp.startOAuthFlow(
        server.type as 'http' | 'sse',
        server.url,
        oauthCheck.metadata,
        server.oauth.clientId && server.oauth.clientSecret
          ? { client_id: server.oauth.clientId, client_secret: server.oauth.clientSecret }
          : undefined
      )

      if (oauthResult) {
        const oauthData = JSON.parse(oauthResult)
        const updatedServer: McpServer = {
          ...JSON.parse(JSON.stringify(server)),
          oauth: {
            ...server.oauth,
            tokens: oauthData.tokens,
            clientId: oauthData.clientInformation?.client_id,
            clientSecret: oauthData.clientInformation?.client_secret,
            scope: oauthData.clientMetadata?.scope
          }
        }
        await window.api.mcp.editServer(updatedServer)
        return true
      }

      return false
    } catch (error) {
      console.error('Reauthorization failed:', error)
      return false
    }
  }
})

export function useMcpStore() {
  if (!mcpStore.initialized) {
    mcpStore.init()
  }

  onUnmounted(() => {
  })

  return {
    mcpStore
  }
}
