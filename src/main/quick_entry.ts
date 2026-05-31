
import { App } from 'electron'
import { QuickEntryNormalizedParams, QuickEntryParams, anyDict } from 'types/index'
import {
  parseQuickEntry,
  buildViewParamsFromQuickEntry
} from 'types/quick_entry'
import * as config from './config'
import * as window from './window'
import * as workspace from './workspace'

const switchWorkspaceIfNeeded = async (app: App, workspaceId?: string): Promise<boolean> => {
  if (!workspaceId) return false

  const settings = config.loadSettings(app)
  if (settings.workspaceId === workspaceId) return false

  console.log(`[QuickEntry] Switching to workspace: ${workspaceId}`)
  workspace.initializeWorkspace(app, workspaceId)
  settings.workspaceId = workspaceId
  config.saveSettings(app, settings)
  config.clearAppSettingsCache()
  return true
}

export const executeQuickEntry = async (app: App, params: QuickEntryParams | anyDict): Promise<boolean> => {
  const parsed = parseQuickEntry(params)
  if (!parsed.success || !parsed.params) {
    console.error('[QuickEntry] Parse error:', parsed.error)
    return false
  }

  const normalized = parsed.params as QuickEntryNormalizedParams

  console.log('[QuickEntry] Executing:', JSON.stringify(normalized))

  const workspaceSwitched = await switchWorkspaceIfNeeded(app, normalized.workspaceId)
  if (workspaceSwitched) {
    console.log('[QuickEntry] Workspace switched, reloading settings')
  }

  const queryParams = buildViewParamsFromQuickEntry(normalized)

  console.log(`[QuickEntry] Opening main window with view: ${queryParams.view}`)
  window.openMainWindow({ queryParams })

  return true
}

export {
  parseQuickEntry,
  normalizeQuickEntry,
  buildViewParamsFromQuickEntry
} from 'types/quick_entry'
