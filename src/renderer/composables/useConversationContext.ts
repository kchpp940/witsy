
import { computed, ref, watch, type ComputedRef, type Ref } from 'vue'
import Chat from '@models/chat'
import { store } from '@services/store'
import { t } from '@services/i18n'
import LlmFactory from '@services/llms/llm'
import { availablePlugins, pluginTools } from '@services/plugins/plugins'
import * as ts from '@renderer/utils/tool_selection'
import { DEFAULT_TEMP_DISABLED, type TemporarilyDisabledItems, type ContextPanelState, type ContextSnapshot, type ContextSnapshotDisabledItems } from 'types/context_panel'
import type { CustomInstruction } from 'types/index'
import type { McpServerWithTools } from 'types/mcp'

export interface UseConversationContextOptions {
  chat: Ref<Chat>
  isGenerating?: ComputedRef<boolean>
}

export function useConversationContext(options: UseConversationContextOptions) {
  const { chat } = options

  const temporarilyDisabled = ref<TemporarilyDisabledItems>({ ...DEFAULT_TEMP_DISABLED })
  const mcpServersWithTools = ref<McpServerWithTools[]>([])
  const docRepos = ref<Array<{ uuid: string; name: string }>>([])
  const isPanelVisible = ref(false)

  const llmManager = LlmFactory.manager(store.config)

  const loadMcpServers = async () => {
    try {
      mcpServersWithTools.value = await window.api.mcp.getAllServersWithTools()
    } catch (e) {
      console.error('Failed to load MCP servers:', e)
      mcpServersWithTools.value = []
    }
  }

  const loadDocRepos = () => {
    try {
      docRepos.value = window.api.docrepo.list(store.config.workspaceId)
    } catch (e) {
      console.error('Failed to load doc repos:', e)
      docRepos.value = []
    }
  }

  const matchInstructions = (instructionsText?: string): CustomInstruction | null => {
    if (!instructionsText) return null

    const customInstructions = store.config.llm.customInstructions || []
    for (const custom of customInstructions) {
      if (custom.instructions === instructionsText) {
        return {
          id: custom.id,
          label: custom.label,
          instructions: custom.instructions
        }
      }
    }

    const instructionIds = ['standard', 'structured', 'playful', 'empathic', 'uplifting', 'reflective', 'visionary']
    for (const instructionId of instructionIds) {
      const standardInstructions = t(`instructions.chat.${instructionId}`)
      if (standardInstructions === instructionsText) {
        return {
          id: instructionId,
          label: t(`settings.llm.instructions.${instructionId}`) || instructionId,
          instructions: instructionsText
        }
      }
    }

    return {
      id: 'custom',
      label: t('common.customize'),
      instructions: instructionsText
    }
  }

  const getDocRepoName = (uuid: string): string => {
    const doc = docRepos.value.find(d => d.uuid === uuid)
    return doc?.name || t('common.docRepo')
  }

  const getPluginToolDisplayName = (toolId: string): string => {
    for (const pluginName in availablePlugins) {
      const prefix = pluginName + '_'
      if (toolId.startsWith(prefix)) {
        const toolName = toolId.substring(prefix.length)
        return `${pluginName}: ${toolName}`
      }
    }
    return toolId
  }

  const getMcpToolDisplayName = (toolId: string): string => {
    for (const server of mcpServersWithTools.value) {
      const tool = server.tools.find(t => t.function === toolId)
      if (tool) {
        const serverName = server.label || server.command || server.url || 'MCP'
        return `${serverName}: ${tool.name || tool.function}`
      }
    }
    return toolId
  }

  const getToolDisplayName = (toolId: string): string => {
    if (toolId.includes('_') && !toolId.startsWith('mcp:')) {
      return getPluginToolDisplayName(toolId)
    }
    return getMcpToolDisplayName(toolId)
  }

  const isToolEnabledInSelection = (toolId: string, selection: any): boolean => {
    if (selection === null || selection === undefined) return true
    if (Array.isArray(selection) && selection.length === 0) return false
    return Array.isArray(selection) && selection.includes(toolId)
  }

  const contextState = computed<ContextPanelState>(() => {
    const currentChat = chat.value
    const engine = currentChat?.engine || llmManager.getChatEngineModel().engine
    const model = currentChat?.model || llmManager.getChatEngineModel().model
    const modelInfo = llmManager.getChatModel(engine, model)

    const allTools: ContextPanelState['tools']['availableTools'] = []

    for (const pluginName in availablePlugins) {
      if (pluginName === 'mcp') continue
      try {
        ts.pluginStatus(currentChat?.tools, pluginName)
        const pluginToolIds = (currentChat?.tools === null || currentChat?.tools === undefined)
          ? []
          : currentChat.tools.filter(t => t.startsWith(pluginName + '_'))
        if (pluginToolIds.length > 0 || (currentChat?.tools === null || currentChat?.tools === undefined)) {
          for (const toolId of pluginToolIds) {
            allTools.push({
              id: toolId,
              name: getToolDisplayName(toolId),
              type: 'plugin',
              enabled: isToolEnabledInSelection(toolId, currentChat?.tools)
            })
          }
        }
      } catch {
        // ignore
      }
    }

    for (const server of mcpServersWithTools.value) {
      for (const tool of server.tools) {
        allTools.push({
          id: tool.function,
          name: getToolDisplayName(tool.function),
          type: 'mcp',
          enabled: isToolEnabledInSelection(tool.function, currentChat?.tools)
        })
      }
    }

    const activeDocrepos = currentChat?.docrepos || []
    const docreposState = activeDocrepos.map(id => ({
      id,
      name: getDocRepoName(id),
      enabled: !temporarilyDisabled.value.docrepos.includes(id)
    }))

    const instruction = matchInstructions(currentChat?.instructions)

    const activeAgent = currentChat?.lastMessage()?.agentId
      ? store.agents.find(a => a.uuid === currentChat.lastMessage()?.agentId) || null
      : null

    return {
      model: {
        engine,
        model,
        modelName: modelInfo?.name || model,
        enabled: !temporarilyDisabled.value.model
      },
      tools: {
        enabled: temporarilyDisabled.value.tools.length === 0,
        selection: currentChat?.tools || null,
        availableTools: allTools.map(t => ({
          ...t,
          enabled: t.enabled && !temporarilyDisabled.value.tools.includes(t.id)
        }))
      },
      docrepos: docreposState,
      agent: {
        agent: activeAgent,
        enabled: true
      },
      instructions: {
        instruction,
        enabled: instruction ? !temporarilyDisabled.value.instructions : false
      },
      workspace: {
        workspace: store.workspace,
        enabled: true
      }
    }
  })

  const hasActiveContext = computed(() => {
    const state = contextState.value
    return (
      state.model.enabled ||
      state.tools.availableTools.some(t => t.enabled) ||
      state.docrepos.some(d => d.enabled) ||
      state.agent.agent !== null ||
      state.instructions.enabled
    )
  })

  const activeContextCount = computed(() => {
    const state = contextState.value
    let count = 0
    if (state.model.enabled) count++
    count += state.tools.availableTools.filter(t => t.enabled).length
    count += state.docrepos.filter(d => d.enabled).length
    if (state.agent.agent) count++
    if (state.instructions.enabled) count++
    return count
  })

  const toggleToolTempDisabled = (toolId: string) => {
    const index = temporarilyDisabled.value.tools.indexOf(toolId)
    if (index === -1) {
      temporarilyDisabled.value.tools.push(toolId)
    } else {
      temporarilyDisabled.value.tools.splice(index, 1)
    }
  }

  const toggleDocrepoTempDisabled = (docrepoId: string) => {
    const index = temporarilyDisabled.value.docrepos.indexOf(docrepoId)
    if (index === -1) {
      temporarilyDisabled.value.docrepos.push(docrepoId)
    } else {
      temporarilyDisabled.value.docrepos.splice(index, 1)
    }
  }

  const toggleModelTempDisabled = () => {
    temporarilyDisabled.value.model = !temporarilyDisabled.value.model
  }

  const toggleInstructionsTempDisabled = () => {
    temporarilyDisabled.value.instructions = !temporarilyDisabled.value.instructions
  }

  const resetTempDisabled = () => {
    temporarilyDisabled.value = { ...DEFAULT_TEMP_DISABLED }
  }

  const getEffectiveToolSelection = (): any => {
    const original = chat.value?.tools
    if (temporarilyDisabled.value.tools.length === 0) {
      return original
    }

    if (original === null || original === undefined) {
      const allTools: string[] = []
      for (const pluginName in availablePlugins) {
        if (pluginName === 'mcp') continue
        try {
          const tools = pluginTools(store.config, pluginName)
          allTools.push(...tools as any)
        } catch {
          // ignore
        }
      }
      for (const server of mcpServersWithTools.value) {
        for (const tool of server.tools) {
          allTools.push(tool.function)
        }
      }
      return allTools.filter(t => !temporarilyDisabled.value.tools.includes(t))
    }

    if (Array.isArray(original)) {
      return original.filter(t => !temporarilyDisabled.value.tools.includes(t))
    }

    return original
  }

  const getEffectiveDocrepos = (): string[] | undefined => {
    const original = chat.value?.docrepos
    if (!original || temporarilyDisabled.value.docrepos.length === 0) {
      return original
    }
    return original.filter(id => !temporarilyDisabled.value.docrepos.includes(id))
  }

  const getEffectiveInstructions = (): string | undefined => {
    const original = chat.value?.instructions
    if (temporarilyDisabled.value.instructions) {
      return undefined
    }
    return original
  }

  const getEffectiveContextSnapshot = (engine?: string, model?: string): ContextSnapshot => {
    const currentChat = chat.value
    const effectiveEngine = engine || currentChat?.engine || llmManager.getChatEngineModel().engine
    const effectiveModel = model || currentChat?.model || llmManager.getChatEngineModel().model
    const modelInfo = llmManager.getChatModel(effectiveEngine, effectiveModel)

    const disabled = temporarilyDisabled.value

    const disabledItems: ContextSnapshotDisabledItems = {
      model: disabled.model,
      tools: [...disabled.tools],
      docrepos: [...disabled.docrepos],
      instructions: disabled.instructions,
      agent: false,
      workspace: false,
    }

    const toolList: ContextSnapshot['tools']['toolList'] = []
    const chatTools = currentChat?.tools
    for (const pluginName in availablePlugins) {
      if (pluginName === 'mcp') continue
      try {
        ts.pluginStatus(chatTools, pluginName)
        const pluginToolIds = (chatTools === null || chatTools === undefined)
          ? []
          : chatTools.filter((t: string) => t.startsWith(pluginName + '_'))
        if (pluginToolIds.length > 0 || (chatTools === null || chatTools === undefined)) {
          for (const toolId of pluginToolIds) {
            const isToolDisabled = disabled.tools.includes(toolId)
            toolList.push({
              id: toolId,
              name: getToolDisplayName(toolId),
              type: 'plugin',
              disabled: isToolDisabled,
            })
          }
        }
      } catch {
        // ignore
      }
    }
    for (const server of mcpServersWithTools.value) {
      for (const tool of server.tools) {
        const isToolDisabled = disabled.tools.includes(tool.function)
        toolList.push({
          id: tool.function,
          name: getToolDisplayName(tool.function),
          type: 'mcp',
          disabled: isToolDisabled,
        })
      }
    }

    const activeDocrepos = currentChat?.docrepos || []
    const docrepos: ContextSnapshot['docrepos'] = activeDocrepos.map((id: string) => ({
      id,
      name: getDocRepoName(id),
      disabled: disabled.docrepos.includes(id),
    }))

    const instruction = matchInstructions(currentChat?.instructions)
    const instructionSnapshot: ContextSnapshot['instructions'] = instruction
      ? { id: instruction.id, label: instruction.label, disabled: disabled.instructions }
      : undefined

    const activeAgent = currentChat?.lastMessage()?.agentId
      ? store.agents.find(a => a.uuid === currentChat.lastMessage()?.agentId) || null
      : null
    const agentSnapshot: ContextSnapshot['agent'] = activeAgent
      ? { id: activeAgent.uuid, name: activeAgent.name, disabled: false }
      : undefined

    const workspace = store.workspace
    const workspaceSnapshot: ContextSnapshot['workspace'] = workspace
      ? { id: workspace.uuid, name: workspace.name, disabled: false }
      : undefined

    return {
      model: {
        engine: effectiveEngine,
        model: effectiveModel,
        modelName: modelInfo?.name || effectiveModel,
        disabled: disabled.model,
      },
      tools: {
        selection: chatTools || null,
        toolList,
      },
      docrepos,
      agent: agentSnapshot,
      instructions: instructionSnapshot,
      workspace: workspaceSnapshot,
      disabledItems,
      timestamp: Date.now(),
    }
  }

  const showPanel = () => {
    isPanelVisible.value = true
    loadMcpServers()
    loadDocRepos()
  }

  const hidePanel = () => {
    isPanelVisible.value = false
  }

  const togglePanel = () => {
    if (isPanelVisible.value) {
      hidePanel()
    } else {
      showPanel()
    }
  }

  watch(
    () => chat.value?.uuid,
    () => {
      resetTempDisabled()
    }
  )

  return {
    isPanelVisible,
    contextState,
    hasActiveContext,
    activeContextCount,
    temporarilyDisabled,
    toggleToolTempDisabled,
    toggleDocrepoTempDisabled,
    toggleModelTempDisabled,
    toggleInstructionsTempDisabled,
    resetTempDisabled,
    getEffectiveToolSelection,
    getEffectiveDocrepos,
    getEffectiveInstructions,
    getEffectiveContextSnapshot,
    showPanel,
    hidePanel,
    togglePanel,
    loadMcpServers,
    loadDocRepos
  }
}

export type UseConversationContextReturn = ReturnType<typeof useConversationContext>
