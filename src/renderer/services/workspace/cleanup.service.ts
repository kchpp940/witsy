
import { CleanupTask } from './types'

export class WorkspaceCleanupService {
  private static instance: WorkspaceCleanupService
  private tasks: Map<string, CleanupTask> = new Map()

  private constructor() {
    this.registerBuiltInTasks()
  }

  public static getInstance(): WorkspaceCleanupService {
    if (!WorkspaceCleanupService.instance) {
      WorkspaceCleanupService.instance = new WorkspaceCleanupService()
    }
    return WorkspaceCleanupService.instance
  }

  private registerBuiltInTasks(): void {
    this.registerTask({
      id: 'stop-agents',
      name: 'Stop running agents',
      priority: 90,
      execute: () => this.stopRunningAgents()
    })
    this.registerTask({
      id: 'cancel-mcp-tools',
      name: 'Cancel MCP tool calls',
      priority: 80,
      execute: () => this.cancelMcpTools()
    })
    this.registerTask({
      id: 'close-webviews',
      name: 'Close webview sessions',
      priority: 70,
      execute: () => this.closeWebviewSessions()
    })
    this.registerTask({
      id: 'save-history',
      name: 'Save current history',
      priority: 50,
      execute: () => this.saveCurrentHistory()
    })
  }

  public registerTask(task: CleanupTask): void {
    this.tasks.set(task.id, task)
  }

  public unregisterTask(taskId: string): void {
    this.tasks.delete(taskId)
  }

  public hasTask(taskId: string): boolean {
    return this.tasks.has(taskId)
  }

  public getCleanupTasks(): CleanupTask[] {
    return Array.from(this.tasks.values()).sort((a, b) => b.priority - a.priority)
  }

  public async executeCleanup(): Promise<{ success: boolean; failedTasks: string[] }> {
    const tasks = this.getCleanupTasks()
    const failedTasks: string[] = []

    for (const task of tasks) {
      try {
        await task.execute()
      } catch (error) {
        console.error(`Cleanup task "${task.name}" failed:`, error)
        failedTasks.push(task.id)
      }
    }

    return {
      success: failedTasks.length === 0,
      failedTasks
    }
  }

  private async stopRunningAgents(): Promise<void> {
    try {
      const runningRuns = window.api.agents.getRunningRuns()
      if (runningRuns) {
        for (const [agentId, runs] of Object.entries(runningRuns)) {
          for (const run of runs) {
            try {
              window.api.agents.abortRun(agentId, run.runId)
            } catch {
              // Continue with other runs
            }
          }
        }
      }
    } catch {
      // Ignore errors during cleanup
    }
  }

  private async cancelMcpTools(): Promise<void> {
    try {
      // MCP tool cancellation would go here
      // window.api.mcp.cancelTool?.()
    } catch {
      // Ignore errors during cleanup
    }
  }

  private async closeWebviewSessions(): Promise<void> {
    // Webview cleanup would go here
  }

  private async saveCurrentHistory(): Promise<void> {
    try {
      const { store } = await import('@services/store')
      store.saveHistory?.()
    } catch {
      // Ignore errors during cleanup
    }
  }

  public reset(): void {
    this.tasks.clear()
    this.registerBuiltInTasks()
  }
}

export default WorkspaceCleanupService.getInstance()
