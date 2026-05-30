
import { App } from 'electron'
import PromptAnywhere from './automations/anywhere'
import Commander from './automations/commander'
import Dictation from './automations/dictation'
import ReadAloud from './automations/readaloud'
import { disabledShortcutKey } from 'types/index'
import { QuickEntry, QuickEntryTarget } from 'types/config'
import * as config from './config'
import * as window from './window'

export type ValidationError = {
  type: 'required' | 'duplicate' | 'invalid'
  field?: string
  entryId?: string
  entryIndex?: number
  message: string
}

const VALID_TARGETS: QuickEntryTarget[] = [
  'mainView', 'mainWindow', 'promptAnywhere', 'aiCommand',
  'readAloud', 'dictation', 'studio', 'audioBooth', 'realtime', 'forge'
]

const VALID_VIEWS = ['chat', 'scratchpad', 'docrepos', 'mcp', 'agents', 'settings']

const shortcutToKey = (shortcut: any): string => {
  if (!shortcut || shortcut.key === disabledShortcutKey) return ''
  const parts = []
  if (shortcut.ctrl) parts.push('ctrl')
  if (shortcut.shift) parts.push('shift')
  if (shortcut.alt) parts.push('alt')
  if (shortcut.meta) parts.push('meta')
  if (shortcut.key) parts.push(shortcut.key.toLowerCase())
  return parts.join('+')
}

export const normalizeQuickEntry = (entry: QuickEntry): QuickEntry => {
  const normalized: QuickEntry = { ...entry }

  if (!normalized.id) {
    normalized.id = `entry-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  }

  if (typeof normalized.label === 'string') {
    normalized.label = normalized.label.trim()
  }

  if (!VALID_TARGETS.includes(normalized.target)) {
    normalized.target = 'mainWindow'
  }

  if (normalized.target === 'mainView') {
    if (!normalized.view || !VALID_VIEWS.includes(normalized.view)) {
      normalized.view = 'chat'
    }
  }

  if (normalized.target === 'mainView' || normalized.target === 'mainWindow') {
    if (!normalized.params || typeof normalized.params !== 'object') {
      normalized.params = {}
    }
    if (normalized.params.workspaceId === '') {
      delete normalized.params.workspaceId
    }
  }

  if (typeof normalized.httpPath === 'string') {
    normalized.httpPath = normalized.httpPath.trim()
  }

  if (normalized.showInHttp && !normalized.httpPath) {
    normalized.showInHttp = false
  }

  if (typeof normalized.showInTray !== 'boolean') {
    normalized.showInTray = true
  }
  if (typeof normalized.showInHttp !== 'boolean') {
    normalized.showInHttp = false
  }

  return normalized
}

export const normalizeQuickEntries = (entries: QuickEntry[]): QuickEntry[] => {
  return entries.map(entry => normalizeQuickEntry(entry))
}

export const validateQuickEntry = (entry: QuickEntry, index?: number): ValidationError[] => {
  const errors: ValidationError[] = []
  const idx = index !== undefined ? index + 1 : undefined
  const label = entry.label || (idx ? `#${idx}` : entry.id)

  if (!entry.label?.trim()) {
    errors.push({
      type: 'required',
      field: 'label',
      entryId: entry.id,
      entryIndex: idx,
      message: `Entry ${idx ? `#${idx}` : entry.id} is missing a label`
    })
  }

  if (entry.target === 'mainView' && !entry.view) {
    errors.push({
      type: 'required',
      field: 'view',
      entryId: entry.id,
      entryIndex: idx,
      message: `Entry '${label}' (mainView target) is missing a view`
    })
  }

  if (entry.showInHttp && !entry.httpPath?.trim()) {
    errors.push({
      type: 'required',
      field: 'httpPath',
      entryId: entry.id,
      entryIndex: idx,
      message: `Entry '${label}' has HTTP API enabled but no HTTP path`
    })
  }

  return errors
}

export const validateQuickEntries = (entries: QuickEntry[]): ValidationError[] => {
  const errors: ValidationError[] = []
  const httpPathMap = new Map<string, number[]>()
  const shortcutMap = new Map<string, number[]>()

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]

    errors.push(...validateQuickEntry(entry, i))

    if (entry.showInHttp && entry.httpPath?.trim()) {
      const path = entry.httpPath.trim()
      if (httpPathMap.has(path)) {
        httpPathMap.get(path)!.push(i)
      } else {
        httpPathMap.set(path, [i])
      }
    }

    if (entry.shortcut && entry.shortcut.key !== disabledShortcutKey) {
      const key = shortcutToKey(entry.shortcut)
      if (key) {
        if (shortcutMap.has(key)) {
          shortcutMap.get(key)!.push(i)
        } else {
          shortcutMap.set(key, [i])
        }
      }
    }
  }

  for (const [path, indices] of httpPathMap.entries()) {
    if (indices.length > 1) {
      errors.push({
        type: 'duplicate',
        field: 'httpPath',
        message: `Duplicate HTTP path '${path}' in entries: #${indices.map(i => i + 1).join(', #')}`
      })
    }
  }

  for (const [key, indices] of shortcutMap.entries()) {
    if (indices.length > 1) {
      errors.push({
        type: 'duplicate',
        field: 'shortcut',
        message: `Duplicate shortcut '${key}' in entries: #${indices.map(i => i + 1).join(', #')}`
      })
    }
  }

  return errors
}

export const executeQuickEntry = (app: App, entry: QuickEntry): void => {
  const normalized = normalizeQuickEntry(entry)
  const errors = validateQuickEntry(normalized)
  if (errors.length > 0) {
    console.warn('[quickEntry] Validation errors:', errors)
    return
  }

  switch (normalized.target) {
    case 'mainView':
      window.openMainWindow({
        queryParams: {
          view: normalized.view || 'chat',
          ...normalized.params,
        }
      })
      break

    case 'mainWindow':
      window.openMainWindow({
        queryParams: normalized.params || {}
      })
      break

    case 'promptAnywhere':
      PromptAnywhere.open()
      break

    case 'aiCommand':
      Commander.initCommand(app)
      break

    case 'readAloud':
      ReadAloud.read(app)
      break

    case 'dictation':
      Dictation.initDictation()
      break

    case 'studio':
      window.openDesignStudioWindow()
      break

    case 'audioBooth':
      window.openAudioBooth()
      break

    case 'realtime':
      window.openRealtimeChatWindow()
      break

    case 'forge':
      window.openAgentForgeWindow()
      break

    default:
      console.warn(`[quickEntry] Unknown target: ${normalized.target}`)
  }
}

export const executeQuickEntryByPath = (app: App, path: string): boolean => {
  const settings = config.loadSettings(app)
  const entry = settings.quickEntries?.find((e: QuickEntry) => e.showInHttp && e.httpPath?.trim() === path.trim())
  if (!entry) return false
  executeQuickEntry(app, entry)
  return true
}

export const getQuickEntryTargets = (): { value: QuickEntryTarget; label: string }[] => {
  return [
    { value: 'mainView', label: 'Main Window (view)' },
    { value: 'mainWindow', label: 'Main Window' },
    { value: 'promptAnywhere', label: 'Prompt Anywhere' },
    { value: 'aiCommand', label: 'AI Command' },
    { value: 'readAloud', label: 'Read Aloud' },
    { value: 'dictation', label: 'Dictation' },
    { value: 'studio', label: 'Design Studio' },
    { value: 'audioBooth', label: 'Audio Booth' },
    { value: 'realtime', label: 'Voice Mode' },
    { value: 'forge', label: 'Agent Forge' },
  ]
}
