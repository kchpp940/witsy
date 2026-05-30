import { anyDict } from 'types/index'
import { McpCacheInfo, McpCacheStatus, McpOAuthInfo, McpOAuthStatus, McpServer, McpServerEntry, McpServerHealth, McpServerType, McpState, McpTool } from 'types/mcp'
import { reactive } from 'vue'

const state: McpState = reactive({
  servers: [],
})

let ipcListenerRegistered = false

export function useMcpState() {

  const refresh = (): void => {
    const newState = window.api.mcp.getState()
    state.servers = newState.servers
  }

  if (!ipcListenerRegistered) {
    ipcListenerRegistered = true
    window.api._on('mcp-servers-updated', () => refresh())
    refresh()
  }

  const getServer = (uuid: string): McpServerEntry | undefined => {
    return state.servers.find(s => s.uuid === uuid)
  }

  const getServerHealth = (uuid: string): McpServerHealth => {
    return getServer(uuid)?.health ?? 'starting'
  }

  const isRunning = (server: McpServer): boolean => {
    if (server.state === 'disabled') return false
    return getServerHealth(server.uuid) === 'running'
  }

  const getServerTools = (uuid: string): McpTool[] => {
    return getServer(uuid)?.tools ?? []
  }

  const getServerLogs = (uuid: string): string[] => {
    return getServer(uuid)?.logs ?? []
  }

  const hasLogs = (server: McpServer): boolean => {
    return getServerLogs(server.uuid).length > 0
  }

  const getServerError = (uuid: string): string | null => {
    return getServer(uuid)?.lastError ?? null
  }

  const getRunningServers = (): McpServerEntry[] => {
    return state.servers.filter(s => s.health === 'running')
  }

  const getServersWithTools = (): McpServerEntry[] => {
    return state.servers.filter(s => s.health === 'running' && s.tools.length > 0)
  }

  const originalToolName = (name: string): string => {
    for (const server of state.servers) {
      if (server.toolMappings) {
        for (const [original, mapped] of Object.entries(server.toolMappings)) {
          if (mapped === name) {
            return original
          }
        }
      }
    }
    return name.replace(/___....$/, '')
  }

  const findToolServer = (toolFunction: string): McpServerEntry | undefined => {
    return state.servers.find(s => s.tools.some(t => t.function === toolFunction))
  }

  const isCacheStale = (uuid: string): boolean => {
    const server = getServer(uuid)
    if (!server) return true
    const status = server.cacheState.status
    return status === 'stale' || status === 'invalidated' || status === 'loading' || status === 'failed'
  }

  const getCacheInfo = (uuid: string): McpCacheInfo | undefined => {
    return getServer(uuid)?.cacheState
  }

  const getCacheStatus = (uuid: string): McpCacheStatus => {
    return getServer(uuid)?.cacheState.status ?? 'loading'
  }

  const isCacheValid = (uuid: string): boolean => {
    return getCacheStatus(uuid) === 'valid'
  }

  const isCacheInvalidated = (uuid: string): boolean => {
    return getCacheStatus(uuid) === 'invalidated'
  }

  const isCacheLoading = (uuid: string): boolean => {
    return getCacheStatus(uuid) === 'loading'
  }

  const getOAuthInfo = (uuid: string): McpOAuthInfo | undefined => {
    return getServer(uuid)?.oauthState
  }

  const getOAuthStatus = (uuid: string): McpOAuthStatus => {
    return getServer(uuid)?.oauthState.status ?? 'none'
  }

  const needsReauth = (uuid: string): boolean => {
    return getOAuthStatus(uuid) === 'needs_reauth'
  }

  const isOauthConfigured = (uuid: string): boolean => {
    return getServer(uuid)?.oauthState.configured ?? false
  }

  const isOauthPending = (uuid: string): boolean => {
    return getOAuthStatus(uuid) === 'pending'
  }

  const isOauthExpired = (uuid: string): boolean => {
    return getOAuthStatus(uuid) === 'expired'
  }

  const isOauthRefreshFailed = (uuid: string): boolean => {
    return getOAuthStatus(uuid) === 'refresh_failed'
  }

  const isOauthRefreshSucceeded = (uuid: string): boolean => {
    return getOAuthStatus(uuid) === 'refresh_succeeded'
  }

  const setOAuthPending = (uuid: string, pending: boolean): void => {
    window.api.mcp.setOAuthPending(uuid, pending)
  }

  const isOauthRequired = async (type: McpServerType, url: string, headers: Record<string, string>, oauthConfig?: any): Promise<boolean> => {
    if (!['http', 'sse'].includes(type) || !url || oauthConfig) {
      return false
    }
    try {
      const oauthCheck = await window.api.mcp.detectOAuth(type as 'http' | 'sse', url, JSON.parse(JSON.stringify(headers)))
      return oauthCheck.requiresOAuth
    } catch (e) {
      console.error('Failed to detect OAuth requirement:', e)
      return false
    }
  }

  const startOAuthFlow = async (type: McpServerType, url: string, metadata: any, clientId?: string, clientSecret?: string, serverUuid?: string): Promise<anyDict | null> => {
    try {
      if (serverUuid) {
        setOAuthPending(serverUuid, true)
      }
      const clientCredentials = (clientId || clientSecret) ? {
        client_id: clientId,
        client_secret: clientSecret
      } : undefined
      const oauthResult = await window.api.mcp.startOAuthFlow(
        type as 'http' | 'sse',
        url,
        JSON.parse(JSON.stringify(metadata)),
        clientCredentials
      )
      const oauthData = JSON.parse(oauthResult)
      if (serverUuid) {
        setOAuthPending(serverUuid, false)
      }
      return {
        tokens: oauthData.tokens,
        clientId: oauthData.clientInformation?.client_id,
        clientSecret: oauthData.clientInformation?.client_secret,
        scope: oauthData.clientMetadata?.scope
      }
    } catch (error) {
      if (serverUuid) {
        setOAuthPending(serverUuid, false)
      }
      console.error('OAuth setup failed:', error)
      throw error
    }
  }

  return {
    state,
    refresh,
    getServer,
    getServerHealth,
    isRunning,
    getServerTools,
    getServerLogs,
    hasLogs,
    getServerError,
    getRunningServers,
    getServersWithTools,
    originalToolName,
    findToolServer,
    isCacheStale,
    getCacheInfo,
    getCacheStatus,
    isCacheValid,
    isCacheInvalidated,
    isCacheLoading,
    getOAuthInfo,
    getOAuthStatus,
    needsReauth,
    isOauthConfigured,
    isOauthPending,
    isOauthExpired,
    isOauthRefreshFailed,
    isOauthRefreshSucceeded,
    setOAuthPending,
    isOauthRequired,
    startOAuthFlow,
  }
}
