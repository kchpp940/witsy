
import { reactive } from 'vue'
import { 
  WorkspaceSwitchContext, 
  WorkspaceSwitchPhase, 
  SwitchError,
  WorkspaceRefreshResult
} from './types'
import preflightService from './preflight.service'
import cleanupService from './cleanup.service'
import migrationService from './migration.service'
import loaderService from './loader.service'

export type WorkspaceSwitchState = 'idle' | 'switching' | 'success' | 'error'

export interface WorkspaceSwitchStatus {
  state: WorkspaceSwitchState
  phase: WorkspaceSwitchPhase | null
  progress: number
  totalPhases: number
  currentPhaseName: string
  errors: SwitchError[]
}

export class WorkspaceSwitcherService {
  private static instance: WorkspaceSwitcherService
  private isSwitching = false
  private listeners: Map<string, (context: WorkspaceSwitchContext) => void> = new Map()

  public status: WorkspaceSwitchStatus = reactive({
    state: 'idle',
    phase: null,
    progress: 0,
    totalPhases: 6,
    currentPhaseName: '',
    errors: []
  })

  private constructor() {}

  public static getInstance(): WorkspaceSwitcherService {
    if (!WorkspaceSwitcherService.instance) {
      WorkspaceSwitcherService.instance = new WorkspaceSwitcherService()
    }
    return WorkspaceSwitcherService.instance
  }

  public onPhaseChange(listenerId: string, callback: (context: WorkspaceSwitchContext) => void): void {
    this.listeners.set(listenerId, callback)
  }

  public offPhaseChange(listenerId: string): void {
    this.listeners.delete(listenerId)
  }

  private notifyListeners(context: WorkspaceSwitchContext): void {
    this.listeners.forEach(callback => {
      try {
        callback(context)
      } catch (error) {
        console.error('Error in workspace switch listener:', error)
      }
    })
  }

  public async switchWorkspace(toWorkspaceId: string): Promise<boolean> {
    if (this.isSwitching) {
      console.warn('Workspace switch already in progress')
      return false
    }

    const { store } = await import('@services/store')
    const fromWorkspaceId = store.config.workspaceId

    if (fromWorkspaceId === toWorkspaceId) {
      return true
    }

    this.isSwitching = true
    this.resetStatus()

    const context: WorkspaceSwitchContext = {
      fromWorkspaceId,
      toWorkspaceId,
      phase: 'preflight',
      errors: [],
      warnings: [],
      metadata: {}
    }

    try {
      this.updatePhase(context, 'preflight', 'Preflight checks')
      const preflightResult = await preflightService.checkCanSwitch(fromWorkspaceId, toWorkspaceId)
      
      if (!preflightResult.canSwitch) {
        throw new Error(preflightResult.blockingReasons.join(', '))
      }
      context.warnings.push(...preflightResult.warnings)

      this.updatePhase(context, 'cleanup', 'Cleaning up current state')
      await cleanupService.executeCleanup()

      this.updatePhase(context, 'migration', 'Running migrations')
      const migrationPlan = migrationService.createMigrationPlan()
      if (migrationPlan.tasks.length > 0) {
        await migrationService.executeMigrations(migrationPlan.tasks)
      }

      this.updatePhase(context, 'load', 'Loading workspace data')
      const loadResult = await loaderService.loadWorkspace(toWorkspaceId)
      if (!loadResult.success || !loadResult.workspace) {
        throw new Error('Failed to load workspace')
      }

      const workspaceData = await loaderService.loadWorkspaceData(toWorkspaceId)

      this.updatePhase(context, 'rebind', 'Rebinding data to store')
      context.refreshResult = await this.updateStoreState(store, toWorkspaceId, loadResult.workspace, workspaceData)

      this.updatePhase(context, 'refresh', 'Refreshing components')

      this.updatePhase(context, 'complete', 'Switch complete')
      this.status.state = 'success'
      this.notifyListeners(context)

      return true

    } catch (error) {
      const switchError: SwitchError = {
        phase: context.phase,
        message: (error as Error).message,
        recoverable: true,
        originalError: error as Error
      }
      context.errors.push(switchError)
      this.status.errors.push(switchError)
      this.status.state = 'error'
      this.notifyListeners(context)

      console.error('Workspace switch failed:', error)
      return false

    } finally {
      this.isSwitching = false
    }
  }

  private async updateStoreState(
    store: any,
    workspaceId: string,
    workspace: any,
    workspaceData: any
  ): Promise<WorkspaceRefreshResult> {
    store.config.workspaceId = workspaceId
    store.workspace = workspace

    const refreshResult: WorkspaceRefreshResult = {
      history: { chats: [], folders: [], quickPrompts: [], count: 0, folderCount: 0, quickPromptCount: 0 },
      experts: { items: [], categories: [], count: 0, categoryCount: 0 },
      agents: { items: [], count: 0 },
      commands: { items: [], count: 0 }
    }

    if (workspaceData.history) {
      const { kHistoryVersion } = await import('@/consts')
      const Chat = (await import('@models/chat')).default

      store.history = { version: undefined, folders: [], chats: [], quickPrompts: [] }

      if (workspaceData.history.version > kHistoryVersion) {
        store.history.version = workspaceData.history.version
      } else {
        store.history.version = workspaceData.history.version
        store.history.folders = workspaceData.history.folders || []
        store.history.quickPrompts = workspaceData.history.quickPrompts || []
        for (const jsonChat of workspaceData.history.chats || []) {
          const chat = Chat.fromJson(jsonChat)
          store.history.chats.push(chat)
        }
      }

      refreshResult.history = {
        chats: store.history.chats,
        folders: store.history.folders,
        quickPrompts: store.history.quickPrompts,
        count: store.history.chats.length,
        folderCount: store.history.folders.length,
        quickPromptCount: store.history.quickPrompts.length
      }
    }

    store.experts = workspaceData.experts || []
    store.expertCategories = workspaceData.expertCategories || []
    store.agents = workspaceData.agents || []
    store.commands = workspaceData.commands || []

    refreshResult.experts = {
      items: store.experts,
      categories: store.expertCategories,
      count: store.experts.length,
      categoryCount: store.expertCategories.length
    }
    refreshResult.agents = { items: store.agents, count: store.agents.length }
    refreshResult.commands = { items: store.commands, count: store.commands.length }

    store.saveSettings()

    return refreshResult
  }

  private updatePhase(
    context: WorkspaceSwitchContext,
    phase: WorkspaceSwitchPhase,
    phaseName: string
  ): void {
    context.phase = phase
    this.status.phase = phase
    this.status.currentPhaseName = phaseName

    const phaseOrder: WorkspaceSwitchPhase[] = ['preflight', 'cleanup', 'migration', 'load', 'rebind', 'refresh', 'complete']
    const phaseIndex = phaseOrder.indexOf(phase)
    this.status.progress = Math.round((phaseIndex / (phaseOrder.length - 1)) * 100)

    this.notifyListeners(context)
  }

  private resetStatus(): void {
    this.status.state = 'switching'
    this.status.phase = null
    this.status.progress = 0
    this.status.currentPhaseName = ''
    this.status.errors = []
  }

  public canSwitch(): boolean {
    return !this.isSwitching
  }

  public reset(): void {
    this.isSwitching = false
    this.resetStatus()
    this.status.state = 'idle'
    this.listeners.clear()
  }
}

export default WorkspaceSwitcherService.getInstance()
