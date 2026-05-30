
import { anyDict } from 'types/index'
import { McpTool } from 'types/mcp'
import { PluginConfig } from './plugin'
import { MultiToolPlugin, PluginExecutionContext, PluginParameter, PluginTool } from 'multi-llm-ts'
import { t } from '../i18n'
import { executeIpcWithAbort } from './ipc_abort_helper'
import { useMcpState } from '@composables/useMcpState'

function mcpSchemaToParameters(properties: Record<string, any>, required: string[]): PluginParameter[] {
  const parameters: PluginParameter[] = []
  for (const [key, prop] of Object.entries<any>(properties)) {
    const param: PluginParameter = {
      name: key,
      type: prop.type || 'string',
      description: prop.description || key,
      required: required.includes(key),
    }
    if (prop.enum) {
      param.enum = prop.enum
    }
    if (prop.type === 'array') {
      const items = prop.items || { type: 'string' }
      if (items.type === 'object' && items.properties) {
        param.items = { type: 'object', properties: mcpSchemaToParameters(items.properties, items.required ?? []) }
      } else if (items.type === 'array' && items.items) {
        param.items = { type: 'array', items: { type: items.items.type || 'string' } }
      } else {
        param.items = { type: items.type || 'string' }
      }
    }
    if (prop.type === 'object' && prop.properties) {
      param.items = { type: 'object', properties: mcpSchemaToParameters(prop.properties, prop.required ?? []) }
    }
    parameters.push(param)
  }
  return parameters
}

function mcpToolToPluginTool(tool: McpTool): PluginTool {
  const required = tool.inputSchema?.required ?? []
  const parameters = tool.inputSchema?.properties
    ? mcpSchemaToParameters(tool.inputSchema.properties as Record<string, any>, required as string[])
    : []
  return {
    name: tool.function,
    description: tool.description || tool.name,
    parameters,
  }
}

export default class extends MultiToolPlugin {

  config: PluginConfig
  workspaceId: string
  tools: PluginTool[]
  
  constructor(config: PluginConfig, workspaceId: string) {
    super()
    this.config = config
    this.workspaceId = workspaceId
    this.tools = []
  }

  isEnabled(): boolean {
    return /*this.config?.enabled && */window.api.mcp.isAvailable()
  }

  getName(): string {
    return 'Model Context Protocol'
  }

  getPreparationDescription(name: string): string {
    const { originalToolName } = useMcpState()
    return t('plugins.mcp.starting', { tool: originalToolName(name) })
  }
  
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  getRunningDescription(name: string, args: any): string {
    const { originalToolName } = useMcpState()
    return t('plugins.mcp.running', { tool: originalToolName(name) })
  }

  getCompletedDescription(name: string, args: any, results: any): string | undefined {
    const { originalToolName, findToolServer, getOAuthInfo, getCacheInfo } = useMcpState()
    const tool = originalToolName(name)
    if (results.error) {
      const server = findToolServer(name)
      if (server) {
        const oauthInfo = getOAuthInfo(server.uuid)
        if (oauthInfo?.status === 'needs_reauth' || oauthInfo?.status === 'expired') {
          return t('plugins.mcp.errorReauth', { tool: tool, server: server.label || server.url })
        }
        if (oauthInfo?.status === 'refresh_failed') {
          return t('plugins.mcp.errorOAuthRefreshFailed', { tool: tool, server: server.label || server.url, error: oauthInfo.lastRefreshError || '' })
        }
        const cacheInfo = getCacheInfo(server.uuid)
        if (cacheInfo?.status === 'invalidated' || cacheInfo?.status === 'failed') {
          return t('plugins.mcp.errorCacheInvalid', { tool: tool, server: server.label || server.url })
        }
      }
      return t('plugins.mcp.error', { tool: tool, error: results.error })
    } else {
      return t('plugins.mcp.completed', { tool: tool, args, results })
    }
  }

  async getTools(): Promise<PluginTool[]> {
    try {
      const { state } = useMcpState()
      const allTools: PluginTool[] = []
      for (const server of state.servers) {
        if (server.health !== 'running') continue
        if (server.tools.length === 0) continue
        const cacheStatus = server.cacheState.status
        if (cacheStatus === 'invalidated' || cacheStatus === 'failed') continue
        const oauthStatus = server.oauthState.status
        if (oauthStatus === 'needs_reauth' || oauthStatus === 'expired' || oauthStatus === 'refresh_failed') continue
        allTools.push(...server.tools.map(mcpToolToPluginTool))
      }
      this.tools = allTools
      if (this.toolsEnabled) {
        return this.tools.filter((tool) => {
          return this.toolsEnabled.includes(tool.name)
        })
      } else {
        return this.tools
      }
    } catch (error) {
      console.error(error)
      this.tools = []
      return []
    }
  }

  handlesTool(name: string): boolean {
    const handled = this.tools.find((tool) => tool.name === name) !== undefined
    return handled && (!this.toolsEnabled || this.toolsEnabled.includes(name))
  }

  async execute(context: PluginExecutionContext, parameters: anyDict): Promise<anyDict> {

    if (!this.handlesTool(parameters.tool)) {
      return { error: `Tool ${parameters.tool} is not handled by this plugin or has been disabled` }
    }

    const { findToolServer, getOAuthInfo, getCacheInfo } = useMcpState()
    const server = findToolServer(parameters.tool)

    if (server) {
      const oauthInfo = getOAuthInfo(server.uuid)
      if (oauthInfo?.status === 'needs_reauth' || oauthInfo?.status === 'expired') {
        return { error: t('plugins.mcp.errorReauth', { tool: parameters.tool, server: server.label || server.url }) }
      }
      if (oauthInfo?.status === 'refresh_failed') {
        return { error: t('plugins.mcp.errorOAuthRefreshFailed', { tool: parameters.tool, server: server.label || server.url, error: oauthInfo.lastRefreshError || '' }) }
      }
      if (oauthInfo?.status === 'pending') {
        return { error: t('plugins.mcp.errorOAuthPending', { tool: parameters.tool, server: server.label || server.url }) }
      }
      const cacheInfo = getCacheInfo(server.uuid)
      if (cacheInfo?.status === 'invalidated' || cacheInfo?.status === 'failed') {
        return { error: t('plugins.mcp.errorCacheInvalid', { tool: parameters.tool, server: server.label || server.url }) }
      }
    }

    try {
      const result: any = await executeIpcWithAbort(
        (signalId) => window.api.mcp.callTool(parameters.tool, parameters.parameters, signalId),
        (signalId) => window.api.mcp.cancelTool(signalId),
        context.abortSignal
      )
      
      if ('content' in result && Array.isArray(result.content) && result.content.length == 1 && result.content[0].text) {
        return { result: result.content[0].text }
      } else {
        return result
      }
    
    } catch (error) {
      console.error(error)
      if (server) {
        const oauthInfo = getOAuthInfo(server.uuid)
        if (oauthInfo?.status === 'needs_reauth' || oauthInfo?.status === 'expired') {
          return { error: t('plugins.mcp.errorReauth', { tool: parameters.tool, server: server.label || server.url }) }
        }
        if (oauthInfo?.status === 'refresh_failed') {
          return { error: t('plugins.mcp.errorOAuthRefreshFailed', { tool: parameters.tool, server: server.label || server.url, error: oauthInfo.lastRefreshError || '' }) }
        }
      }
      return { error: error.message }
    }
  }

}
