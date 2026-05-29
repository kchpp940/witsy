
import type { ToolSelection } from './llm'
import type { Agent } from './agents'
import type { Workspace } from './workspace'
import type { CustomInstruction } from './index'

export type ContextItemType = 'model' | 'tools' | 'docrepo' | 'agent' | 'instructions' | 'workspace'

export interface ContextItem {
  type: ContextItemType
  id: string
  name: string
  enabled: boolean
  tempDisabled?: boolean
}

export interface ContextSnapshotDisabledItems {
  model: boolean
  tools: string[]
  docrepos: string[]
  instructions: boolean
  agent: boolean
  workspace: boolean
}

export interface ContextSnapshot {
  model: {
    engine: string
    model: string
    modelName?: string
    disabled: boolean
  }
  tools: {
    selection: ToolSelection
    toolList: Array<{
      id: string
      name: string
      type: string
      disabled: boolean
    }>
  }
  docrepos: Array<{
    id: string
    name: string
    disabled: boolean
  }>
  agent?: {
    id: string
    name: string
    disabled: boolean
  }
  instructions?: {
    id: string
    label: string
    disabled: boolean
  }
  workspace?: {
    id: string
    name: string
    disabled: boolean
  }
  disabledItems: ContextSnapshotDisabledItems
  timestamp: number
}

export interface ContextPanelState {
  model: {
    engine: string
    model: string
    modelName: string
    enabled: boolean
  }
  tools: {
    enabled: boolean
    selection: ToolSelection
    availableTools: Array<{
      id: string
      name: string
      type: 'plugin' | 'mcp'
      enabled: boolean
    }>
  }
  docrepos: Array<{
    id: string
    name: string
    enabled: boolean
  }>
  agent: {
    agent: Agent | null
    enabled: boolean
  }
  instructions: {
    instruction: CustomInstruction | null
    enabled: boolean
  }
  workspace: {
    workspace: Workspace | null
    enabled: boolean
  }
}

export interface TemporarilyDisabledItems {
  model: boolean
  tools: string[]
  docrepos: string[]
  instructions: boolean
  agent: boolean
  workspace: boolean
}

export const DEFAULT_TEMP_DISABLED: TemporarilyDisabledItems = {
  model: false,
  tools: [],
  docrepos: [],
  instructions: false,
  agent: false,
  workspace: false,
}
