import { AgentRun, AgentRunTrigger } from 'types/agents'
import { Configuration } from 'types/config'
import { Chat } from 'types/index'
import { McpTool } from 'types/mcp'
import Agent from '@models/agent'
import AgentA2AExecutor from './agent_executor_a2a'
import AgentWorkflowExecutor from './agent_executor_workflow'
import { GenerationCallback } from './generator'
import { t } from './i18n'
import { store } from './store'
import { allPluginsTools } from '@renderer/utils/tool_selection'
import { useMcpState } from '@composables/useMcpState'

export interface AgentExecutor {
  run(trigger: AgentRunTrigger, values: Record<string, string>, opts?: any, generationCallback?: GenerationCallback): Promise<AgentRun>
}

export function createAgentExecutor(
  config: Configuration,
  workspaceId: string,
  agent: Agent
): AgentExecutor {
  return agent.source === 'a2a'
    ? new AgentA2AExecutor(config, workspaceId, agent)
    : new AgentWorkflowExecutor(config, workspaceId, agent)
}

export function isAgentConversation(chat: Chat): Agent|null {

  const message = chat.lastMessage()
  if (!message) return null
  if (!message.agentId) return null

  const agent = store.agents.find((a) => a.uuid === message.agentId)
  if (!agent) return null

  if (agent && agent.source === 'a2a') {
    return agent
  }

  return null

}

export async function remapAgentMcpTools(agent: Agent): Promise<{ agent: Agent, warnings: string[] }> {

  const warnings: string[] = []

  const { getServersWithTools, originalToolName } = useMcpState()
  const allTools: McpTool[] = getServersWithTools().flatMap(s => s.tools)

  const pluginTools = await allPluginsTools()

  agent.steps.forEach((step, stepIndex) => {
    if (!step.tools || step.tools.length === 0) return

    const remappedTools: string[] = []

    step.tools.forEach((toolFunction) => {

      if (pluginTools.includes(toolFunction)) {
        remappedTools.push(toolFunction)
        return
      }

      const resolvedName = originalToolName(toolFunction)

      const matches = allTools.filter(tool => tool.name === resolvedName)

      if (matches.length === 1) {
        remappedTools.push(matches[0].function)
      } else {
        warnings.push(t('agent.forge.import.toolNotFound', { step: stepIndex + 1, tool: resolvedName }))
      }
    })

    step.tools = remappedTools
  })

  return { agent, warnings }
}
