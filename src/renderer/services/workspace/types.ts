
import type { Chat, Folder, Command, Expert } from 'types/index'
import type { Agent } from 'types/agents'

export type WorkspaceSwitchPhase = 
  | 'preflight'
  | 'cleanup'
  | 'migration'
  | 'load'
  | 'rebind'
  | 'refresh'
  | 'complete'

export interface WorkspaceSwitchContext {
  fromWorkspaceId: string
  toWorkspaceId: string
  phase: WorkspaceSwitchPhase
  errors: SwitchError[]
  warnings: string[]
  metadata: Record<string, any>
  refreshResult?: WorkspaceRefreshResult
}

export interface WorkspaceRefreshResult {
  history: {
    chats: Chat[]
    folders: Folder[]
    quickPrompts: string[]
    count: number
    folderCount: number
    quickPromptCount: number
  }
  experts: {
    items: Expert[]
    categories: string[]
    count: number
    categoryCount: number
  }
  agents: {
    items: Agent[]
    count: number
  }
  commands: {
    items: Command[]
    count: number
  }
}

export interface SwitchError {
  phase: WorkspaceSwitchPhase
  message: string
  recoverable: boolean
  originalError?: Error
}

export interface PreflightCheckResult {
  canSwitch: boolean
  blockingReasons: string[]
  warnings: string[]
  requiresConfirmation: boolean
}

export interface CleanupTask {
  id: string
  name: string
  execute: () => Promise<void> | void
  priority: number
}

export interface MigrationPlan {
  tasks: MigrationTask[]
  estimatedDuration: number
  requiresConfirmation: boolean
}

export interface MigrationTask {
  id: string
  name: string
  description: string
  execute: () => Promise<boolean>
  rollback?: () => Promise<void>
}

export interface RefreshTarget {
  id: string
  component: string
  refresh: () => Promise<void> | void
}
