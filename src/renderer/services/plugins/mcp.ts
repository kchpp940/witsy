
import { anyDict } from 'types/index'
import { PluginConfig } from './plugin'
import { MultiToolPlugin, PluginExecutionContext, PluginTool } from 'multi-llm-ts'
import { t } from '../i18n'
import { executeIpcWithAbort } from './ipc_abort_helper'
import { mcpStore } from '@services/mcp_store'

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
    const tool = window.api.mcp.originalToolName(name)
    return t('plugins.mcp.starting', { tool: tool })
  }
  
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  getRunningDescription(name: string, args: any): string {
    const tool = window.api.mcp.originalToolName(name)
    return t('plugins.mcp.running', { tool: tool })
  }

  getCompletedDescription(name: string, args: any, results: any): string | undefined {
    const tool = window.api.mcp.originalToolName(name)
    if (results.error) {
      return t('plugins.mcp.error', { tool: tool, error: results.error })
    } else {
      return t('plugins.mcp.completed', { tool: tool, args, results })
    }
  }

  async getTools(): Promise<PluginTool[]> {
    try {
      if (mcpStore.llmTools.length > 0) {
        this.tools = [...mcpStore.llmTools]
      } else {
        this.tools = await window.api.mcp.getLlmTools()
      }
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

    const serverUuid = this.getToolServerUuid(parameters.tool)
    if (serverUuid) {
      const serverError = mcpStore.getServerError(serverUuid)
      if (serverError) {
        const errorStatus = serverError.errorStatus
        const errorMessage = serverError.errorMessage
        if (errorStatus === 'auth-error') {
          return { error: t('plugins.mcp.authError', { tool: parameters.tool }) }
        } else if (errorStatus === 'connection-error') {
          return { error: t('plugins.mcp.connectionError', { tool: parameters.tool, error: errorMessage }) }
        }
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
      const errorMessage = error.message || String(error)
      const isAuthError = this.isAuthError(errorMessage)
      if (isAuthError) {
        this.tools = []
        mcpStore.refreshAll()
      }
      return { error: errorMessage }
    }
  }

  private getToolServerUuid(toolName: string): string | undefined {
    const llmTool = mcpStore.llmTools.find((t: any) => t.name === toolName)
    return llmTool?.mcp_server_uuid
  }

  private isAuthError(errorMessage: string): boolean {
    const lower = errorMessage.toLowerCase()
    return lower.includes('unauthorized') ||
           lower.includes('401') ||
           lower.includes('token') ||
           lower.includes('auth') ||
           lower.includes('expired') ||
           lower.includes('not found')
  }

}
