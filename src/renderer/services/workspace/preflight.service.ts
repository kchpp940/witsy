
import { PreflightCheckResult } from './types'

export class WorkspacePreflightService {
  private static instance: WorkspacePreflightService

  private constructor() {}

  public static getInstance(): WorkspacePreflightService {
    if (!WorkspacePreflightService.instance) {
      WorkspacePreflightService.instance = new WorkspacePreflightService()
    }
    return WorkspacePreflightService.instance
  }

  public async checkCanSwitch(fromWorkspaceId: string, toWorkspaceId: string): Promise<PreflightCheckResult> {
    const result: PreflightCheckResult = {
      canSwitch: true,
      blockingReasons: [],
      warnings: [],
      requiresConfirmation: false
    }

    if (fromWorkspaceId === toWorkspaceId) {
      result.canSwitch = false
      result.blockingReasons.push('Same workspace')
      return result
    }

    const workspaceExists = await this.checkWorkspaceExists(toWorkspaceId)
    if (!workspaceExists) {
      result.canSwitch = false
      result.blockingReasons.push('Target workspace does not exist')
      return result
    }

    const hasUnsavedChanges = await this.checkForUnsavedChanges()
    if (hasUnsavedChanges) {
      result.warnings.push('Unsaved changes may be lost')
      result.requiresConfirmation = true
    }

    const hasActiveGenerations = await this.checkForActiveGenerations()
    if (hasActiveGenerations) {
      result.warnings.push('Active generations will be cancelled')
      result.requiresConfirmation = true
    }

    const hasRunningAgents = await this.checkForRunningAgents()
    if (hasRunningAgents) {
      result.warnings.push('Running agents will be stopped')
      result.requiresConfirmation = true
    }

    return result
  }

  private async checkWorkspaceExists(workspaceId: string): Promise<boolean> {
    try {
      const workspace = window.api.workspace.load(workspaceId)
      return workspace !== null
    } catch {
      return false
    }
  }

  private async checkForUnsavedChanges(): Promise<boolean> {
    return false
  }

  private async checkForActiveGenerations(): Promise<boolean> {
    return false
  }

  private async checkForRunningAgents(): Promise<boolean> {
    try {
      const runningRuns = window.api.agents.getRunningRuns()
      if (!runningRuns) return false
      return Object.values(runningRuns).some(runs => runs.length > 0)
    } catch {
      return false
    }
  }

  public validateWorkspaceId(workspaceId: string): boolean {
    if (!workspaceId || typeof workspaceId !== 'string') {
      return false
    }
    return workspaceId.trim().length > 0
  }
}

export default WorkspacePreflightService.getInstance()
