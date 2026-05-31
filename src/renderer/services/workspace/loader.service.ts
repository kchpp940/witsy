
import { Workspace } from 'types/workspace'

export interface WorkspaceLoadResult {
  workspace: Workspace | null
  success: boolean
  errors: string[]
}

export class WorkspaceLoaderService {
  private static instance: WorkspaceLoaderService

  private constructor() {}

  public static getInstance(): WorkspaceLoaderService {
    if (!WorkspaceLoaderService.instance) {
      WorkspaceLoaderService.instance = new WorkspaceLoaderService()
    }
    return WorkspaceLoaderService.instance
  }

  public async loadWorkspace(workspaceId: string): Promise<WorkspaceLoadResult> {
    const result: WorkspaceLoadResult = {
      workspace: null,
      success: false,
      errors: []
    }

    try {
      const workspace = window.api.workspace.load(workspaceId)
      if (workspace) {
        result.workspace = workspace
        result.success = true
      } else {
        result.errors.push('Workspace not found')
      }
    } catch (error) {
      result.errors.push(`Failed to load workspace: ${(error as Error).message}`)
    }

    return result
  }

  public async loadWorkspaceData(workspaceId: string): Promise<{
    history: any
    experts: any[]
    expertCategories: any[]
    agents: any[]
    commands: any[]
  }> {
    const [history, experts, expertCategories, agents, commands] = await Promise.all([
      this.loadHistory(workspaceId),
      this.loadExperts(workspaceId),
      this.loadExpertCategories(workspaceId),
      this.loadAgents(workspaceId),
      this.loadCommands()
    ])

    return { history, experts, expertCategories, agents, commands }
  }

  private async loadHistory(workspaceId: string): Promise<any> {
    try {
      return window.api.history.load(workspaceId)
    } catch {
      return { version: undefined, folders: [], chats: [], quickPrompts: [] }
    }
  }

  private async loadExperts(workspaceId: string): Promise<any[]> {
    try {
      return window.api.experts.load(workspaceId)
    } catch {
      return []
    }
  }

  private async loadExpertCategories(workspaceId: string): Promise<any[]> {
    try {
      return window.api.experts.loadCategories(workspaceId)
    } catch {
      return []
    }
  }

  private async loadAgents(workspaceId: string): Promise<any[]> {
    try {
      return window.api.agents.list(workspaceId)
    } catch {
      return []
    }
  }

  private async loadCommands(): Promise<any[]> {
    try {
      return window.api.commands.load()
    } catch {
      return []
    }
  }
}

export default WorkspaceLoaderService.getInstance()
