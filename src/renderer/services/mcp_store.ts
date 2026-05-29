import { McpServer, McpServerWithTools, McpStatus, McpServerStatus, McpServerErrorStatus, McpPluginTool } from 'types/mcp'
import { reactive } from 'vue'

type McpServerStatusChange = {
  serverUuid: string
  status: 'connected' | 'disconnected' | 'auth-error' | 'tokens-refreshed' | 'connection-error'
  tools?: string[]
  error?: string
}

type McpToolCallFailure = {
  toolName: string
  serverUuid: string | null
  error: string
  isAuthError?: boolean
}

let ipcListenersRegistered = false

export const mcpStore = reactive({
  status: null as McpStatus | null,
  servers: [] as McpServer[],
  serversWithTools: [] as McpServerWithTools[],
  llmTools: [] as McpPluginTool[],
  lastStatusChange: null as McpServerStatusChange | null,
  lastToolCallFailure: null as McpToolCallFailure | null,
  version: 0,

  refreshStatus(): McpStatus | null {
    try {
      this.status = window.api.mcp.getStatus()
    } catch {
      this.status = null
    }
    this.version++
    return this.status
  },

  refreshServers(): McpServer[] {
    try {
      this.servers = window.api.mcp.getServers()
    } catch {
      this.servers = []
    }
    this.version++
    return this.servers
  },

  async refreshServersWithTools(): Promise<McpServerWithTools[]> {
    try {
      this.serversWithTools = await window.api.mcp.getAllServersWithTools()
    } catch {
      this.serversWithTools = []
    }
    this.version++
    return this.serversWithTools
  },

  async refreshLlmTools(): Promise<McpPluginTool[]> {
    try {
      this.llmTools = await window.api.mcp.getLlmTools() as McpPluginTool[]
    } catch {
      this.llmTools = []
    }
    this.version++
    return this.llmTools
  },

  async refreshAll(): Promise<void> {
    this.refreshStatus()
    this.refreshServers()
    await this.refreshServersWithTools()
    await this.refreshLlmTools()
  },

  getServerStatus(uuid: string): McpServerStatus | undefined {
    return this.status?.servers.find((s: McpServerStatus) => s.uuid === uuid)
  },

  getServerError(uuid: string): { errorStatus: McpServerErrorStatus; errorMessage: string } | undefined {
    return this.status?.serverErrors?.[uuid]
  },

  isServerRunning(uuid: string): boolean {
    const s = this.getServerStatus(uuid)
    return s ? Array.isArray(s.tools) : false
  },

  isServerFailed(uuid: string): boolean {
    const s = this.getServerStatus(uuid)
    return s?.tools === null
  },

  isServerStarting(uuid: string): boolean {
    const s = this.getServerStatus(uuid)
    return s?.tools === undefined
  },

  isServerAuthError(uuid: string): boolean {
    const err = this.getServerError(uuid)
    return err?.errorStatus === 'auth-error'
  },

  isServerConnectionError(uuid: string): boolean {
    const err = this.getServerError(uuid)
    return err?.errorStatus === 'connection-error'
  },

  getServerErrorMessage(uuid: string): string | undefined {
    return this.getServerError(uuid)?.errorMessage
  },

  getDisabledToolIds(): string[] {
    const disabledIds: string[] = []
    for (const tool of this.llmTools) {
      const serverUuid = (tool as any).mcp_server_uuid
      if (!serverUuid) continue
      const errorStatus = this.status?.serverErrors?.[serverUuid]?.errorStatus
      if (errorStatus === 'auth-error' || errorStatus === 'connection-error') {
        disabledIds.push(tool.name)
      }
    }
    return disabledIds
  },

  cleanupToolSelection(selection: string[] | null): string[] | null {
    if (!selection) return selection
    const disabledIds = this.getDisabledToolIds()
    if (disabledIds.length === 0) return selection
    const cleaned = selection.filter(id => !disabledIds.includes(id))
    return cleaned.length === selection.length ? selection : cleaned
  },
})

export function registerMcpIpcListeners(): void {
  if (ipcListenersRegistered) return
  ipcListenersRegistered = true

  window.api._on('mcp-servers-updated', async () => {
    await mcpStore.refreshAll()
  })

  window.api._on('mcp-server-status-changed', async (data: any) => {
    mcpStore.lastStatusChange = data as McpServerStatusChange
    await mcpStore.refreshAll()
  })

  window.api._on('mcp-tool-cache-invalidated', async () => {
    await mcpStore.refreshAll()
  })

  window.api._on('mcp-tool-call-failed', (data: any) => {
    mcpStore.lastToolCallFailure = data as McpToolCallFailure
  })
}

export const resetMcpStoreListeners = () => {
  ipcListenersRegistered = false
}
