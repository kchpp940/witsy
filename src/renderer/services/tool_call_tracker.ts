import { reactive } from 'vue'
import Message from '@models/message'
import { t } from './i18n'

type ToolCallTrackingInfo = {
  messageId: string
  toolCallId: string
  message: Message
  serverUuid?: string
}

type ToolCallFailureEvent = {
  toolName: string
  serverUuid: string | null
  error: string
  isAuthError?: boolean
}

let listenersRegistered = false

export const toolCallTracker = reactive({
  runningCalls: new Map<string, ToolCallTrackingInfo>(),

  addRunningToolCall(toolName: string, info: ToolCallTrackingInfo): void {
    this.runningCalls.set(toolName, info)
  },

  removeRunningToolCall(toolName: string): void {
    this.runningCalls.delete(toolName)
  },

  getRunningToolCall(toolName: string): ToolCallTrackingInfo | undefined {
    return this.runningCalls.get(toolName)
  },

  handleToolCallFailure(event: ToolCallFailureEvent): boolean {
    const info = this.getRunningToolCall(event.toolName)
    if (!info) return false

    const { message, toolCallId } = info
    const toolCall = message.toolCalls.find((c: any) => c.id === toolCallId)
    if (!toolCall) {
      this.removeRunningToolCall(event.toolName)
      return false
    }

    const statusText = event.isAuthError
      ? t('plugins.mcp.authError', { tool: event.toolName, error: event.error })
      : t('plugins.mcp.error', { tool: event.toolName, error: event.error })

    toolCall.state = 'completed'
    toolCall.done = true
    toolCall.status = statusText
    toolCall.result = { error: event.error }

    message.appendText({
      type: 'content',
      text: '',
      done: true,
    })

    this.removeRunningToolCall(event.toolName)
    return true
  },
})

export function registerToolCallIpcListeners(): void {
  if (listenersRegistered) return
  listenersRegistered = true

  window.api._on('mcp-tool-call-failed', (data: any) => {
    toolCallTracker.handleToolCallFailure(data)
  })
}

export const resetToolCallListeners = () => {
  listenersRegistered = false
}
